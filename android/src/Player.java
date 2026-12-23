package io.github.ayr1k.timbre;

import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.*;
import android.media.*;
import android.net.Uri;
import android.os.*;
import android.provider.DocumentsContract;
import android.webkit.*;
import android.view.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;
import org.json.*;

public final class Player extends Activity {
    private Library library;
    private WebView web;
    private final ExecutorService pool=Executors.newFixedThreadPool(3);
    private final ExecutorService playback=Executors.newSingleThreadExecutor();
    private final Links links=new Links();
    private ValueCallback<Uri[]> fileChooser;
    private Intent pendingIntent;
    private int picker=-1,mode;
    private JSONObject saveInfo;
    private volatile boolean copying,cancelCopy;
    private boolean started;
    private volatile boolean ready;
    private String lastRoute="";
    private AudioManager manager;
    private final AudioDeviceCallback devices=new AudioDeviceCallback(){
        public void onAudioDevicesAdded(AudioDeviceInfo[] a){event("route");}
        public void onAudioDevicesRemoved(AudioDeviceInfo[] a){event("route");}
    };
    @Override protected void onCreate(Bundle state){
        super.onCreate(state);
        library=new Library(this);
        manager=getSystemService(AudioManager.class);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        web=new WebView(this){
            // Keep the media document active when the screen turns off. The visual
            // loop is idled separately and the session owns the foreground lifecycle.
            @Override protected void onWindowVisibilityChanged(int visible){
                if(visible==View.VISIBLE||!started)super.onWindowVisibilityChanged(visible);
            }
        };
        web.setBackgroundColor(Color.rgb(19,20,23));web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);s.setAllowFileAccess(false);s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setTextZoom(100);
        web.setWebViewClient(new WebViewClient(){
            @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest r){return library.serve(r);}
            @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){return true;}
            @Override public boolean onRenderProcessGone(WebView w,RenderProcessGoneDetail detail){
                if(w!=web)return true;
                ready=false;started=false;pendingState=null;
                String note=detail.didCrash()?"播放页面异常退出":"系统回收了播放页面";
                android.util.Log.w("Timbre",note);
                getSharedPreferences("playback",0).edit().putString("error",note).apply();
                releaseWeb();
                if(!isFinishing()&&!isDestroyed()){
                    if(hasWindowFocus())recreate();else finish();
                }
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView w,ValueCallback<Uri[]> cb,FileChooserParams p){
                if(picker!=-1||fileChooser!=null)return false;
                String accept=String.join(",",p.getAcceptTypes());
                Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType(accept.contains("image/")||accept.contains(".jpg")?"image/*":"*/*")
                    .putExtra(Intent.EXTRA_ALLOW_MULTIPLE,p.getMode()==FileChooserParams.MODE_OPEN_MULTIPLE);
                fileChooser=cb;try{startActivityForResult(intent,31);}catch(Exception e){fileChooser=null;cb.onReceiveValue(null);}
                return true;
            }
            @Override public boolean onConsoleMessage(ConsoleMessage m){
                if(m.messageLevel()==ConsoleMessage.MessageLevel.ERROR)android.util.Log.e("Timbre","Playback page, line "+m.lineNumber()+": "+m.message().substring(0,Math.min(160,m.message().length())));
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(),"TimbreHost");
        FrameLayoutCompat host=new FrameLayoutCompat(this);host.addView(web);
        if(Build.VERSION.SDK_INT>=30){
            getWindow().setDecorFitsSystemWindows(false);
            host.setOnApplyWindowInsetsListener((v,in)->{
                android.graphics.Insets a=in.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
                v.setPadding(a.left,a.top,a.right,a.bottom);return WindowInsets.CONSUMED;
            });
        }
        setContentView(host);Session.owner=new java.lang.ref.WeakReference<>(this);
        manager.registerAudioDeviceCallback(devices,new Handler(Looper.getMainLooper()));
        pendingIntent=getIntent();web.loadUrl(Library.ORIGIN);
    }
    private static class FrameLayoutCompat extends android.widget.FrameLayout{
        FrameLayoutCompat(Context c){super(c);setBackgroundColor(Color.rgb(19,20,23));}
    }
    private void js(String code){runOnUiThread(()->{if(web!=null&&!isDestroyed())web.evaluateJavascript(code,null);});}
    void event(String value){if(ready)js("window.timbreEvent("+JSONObject.quote(value)+")");}
    private void send(int id,Object value,String error){
        String result;
        try{result=new JSONArray().put(id).put(value==null?JSONObject.NULL:value).put(error==null?JSONObject.NULL:error).toString();}
        catch(Exception e){return;}
        js("window.timbreReply("+result+")");
    }
    private void fail(int id,Exception e){
        String note=e.getMessage();send(id,null,note!=null&&note.matches("(?s).*[\\u4e00-\\u9fa5].*")?note.substring(0,Math.min(170,note.length())):"操作未完成，请检查文件授权、可用空间或网络连接。");
    }
    private void choose(int id,int action,JSONObject details){
        if(picker!=-1||fileChooser!=null){send(id,null,"请先关闭已打开的选择器");return;}
        picker=id;mode=action;saveInfo=details;
        try{
            Intent intent;
            if(action==6){
                if(copying)throw new IOException("正在另存音乐");
                intent=new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            }
            else if(action==1||action==2)intent=new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).addFlags(Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION|Intent.FLAG_GRANT_READ_URI_PERMISSION);
            else if(action==3){
                String format=details.getString("format");
                String name=details.getString("name")+"."+format;
                intent=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(Library.isAudio(name)?Library.mime(name):"application/octet-stream").putExtra(Intent.EXTRA_TITLE,name);
            }else if(action==4){
                if(checkSelfPermission(android.Manifest.permission.CAMERA)!=PackageManager.PERMISSION_GRANTED){requestPermissions(new String[]{android.Manifest.permission.CAMERA},8);return;}
                intent=new Intent(this,Scanner.class);
            }else if(action==5){
                intent=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*");
            }else intent=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("audio/*")
                .putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true).addFlags(Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION|Intent.FLAG_GRANT_READ_URI_PERMISSION);
            startActivityForResult(intent,30);
        }catch(Exception e){picker=-1;fail(id,e);}
    }
    @Override public void onRequestPermissionsResult(int code,String[] names,int[] ok){
        super.onRequestPermissionsResult(code,names,ok);
        if(code==8&&picker!=-1){
            if(ok.length>0&&ok[0]==PackageManager.PERMISSION_GRANTED)startActivityForResult(new Intent(this,Scanner.class),30);
            else{send(picker,null,"扫码需要相机权限，也可以打开离线随身包。");picker=-1;}
        }
    }
    private List<Uri> selected(Intent data){
        List<Uri> out=new ArrayList<>();
        if(data!=null){
            if(data.getClipData()!=null){ClipData d=data.getClipData();for(int p=0;p<d.getItemCount();p++)out.add(d.getItemAt(p).getUri());}
            else if(data.getData()!=null)out.add(data.getData());
        }
        out.removeIf(u->u==null||!"content".equals(u.getScheme()));return out;
    }
    @Override protected void onActivityResult(int code,int result,Intent data){
        super.onActivityResult(code,result,data);
        List<Uri> uris=selected(data);
        if(code==31&&fileChooser!=null){
            fileChooser.onReceiveValue(result==RESULT_OK&&!uris.isEmpty()?uris.toArray(new Uri[0]):null);fileChooser=null;return;
        }
        if(code!=30)return;
        int action=mode,id=picker;picker=-1;JSONObject info=saveInfo;
        if(result!=RESULT_OK||data==null||action!=4&&uris.isEmpty()){send(id,action==1?new JSONArray():null,null);return;}
        if(action==6){
            if(uris.isEmpty()){send(id,null,null);return;}
            copying=true;cancelCopy=false;
            pool.execute(()->copyReceived(id,info,uris.get(0)));
            return;
        }
        pool.execute(()->{
            try{
                if(action==4){links.connect(data.getStringExtra("code"));send(id,true,null);return;}
                Uri uri=uris.get(0);
                if(action==5){links.connect(Scanner.fromImage(this,uri));send(id,true,null);return;}
                if(action==3){send(id,library.write("start",info,uri),null);return;}
                Set<String> keys=new LinkedHashSet<>();
                for(Uri u:uris){library.storePick(u,action!=0);keys.add(u.toString());}
                if(action==1){send(id,new JSONArray().put(library.label(uri)),null);return;}
                if(action==2)library.add("trees",uri.toString());
                send(id,library.scan(false,keys),null);
            }catch(Exception e){fail(id,e);}
        });
    }
    private void copyReceived(int id,JSONObject info,Uri tree){
        try{
            Uri folder=DocumentsContract.buildDocumentUriUsingTree(tree,DocumentsContract.getTreeDocumentId(tree));
            JSONArray rows=info.getJSONArray("tracks");
            Set<String> names=library.destinationNames(folder);
            int done=0,consecutiveErrors=0;
            for(int i=0;i<rows.length();i++){
                if(cancelCopy||Thread.currentThread().isInterrupted())break;
                js("window.timbreCopyProgress("+i+","+rows.length()+")");
                try{library.copyReceived(rows.getJSONObject(i),folder,names);done++;consecutiveErrors=0;}
                catch(Exception e){
                    consecutiveErrors++;
                    android.util.Log.w("Timbre","Saving audio: "+e.getClass().getSimpleName());
                    if(consecutiveErrors>=3)break;
                }
            }
            send(id,new JSONObject().put("count",done).put("cancelled",cancelCopy).put("folder",library.label(tree)),null);
        }catch(Exception e){fail(id,e);}
        finally{copying=false;}
    }
    private void handleIncoming(){
        Intent data=pendingIntent;pendingIntent=null;
        if(data==null||!Intent.ACTION_VIEW.equals(data.getAction())||data.getData()==null||!"content".equals(data.getScheme()))return;
        pool.execute(()->{try{
            Uri uri=data.getData();Library.Entry t=library.item(uri);if(!Library.isAudio(t.name))return;
            library.storePick(uri,false);
            JSONObject batch=library.scan(false,Collections.singleton(uri.toString())).put("playId",t.key);
            js("window.timbreFiles("+batch+")");
        }catch(Exception ignored){event("openError");}});
    }
    @Override protected void onNewIntent(Intent intent){super.onNewIntent(intent);pendingIntent=intent;if(ready)handleIncoming();}
    @Override public void onBackPressed(){
        if(!ready){moveTaskToBack(true);return;}
        web.evaluateJavascript("window.timbreBack()",r->{if(!"true".equals(r))moveTaskToBack(true);});
    }
    @Override protected void onPause(){event("background");super.onPause();}
    @Override protected void onResume(){super.onResume();event("foreground");event("route");}
    private void releaseWeb(){
        WebView old=web;web=null;
        if(old==null)return;
        if(old.getParent() instanceof ViewGroup)((ViewGroup)old.getParent()).removeView(old);
        old.removeJavascriptInterface("TimbreHost");
        old.destroy();
    }
    @Override protected void onDestroy(){
        manager.unregisterAudioDeviceCallback(devices);
        if(Session.owner.get()==this){
            Session.owner.clear();
            if(!launching)stopService(new Intent(this,Session.class));
        }
        ready=false;releaseWeb();pool.shutdownNow();playback.shutdownNow();super.onDestroy();
    }
    private JSONObject route()throws Exception{
        List<AudioDeviceInfo> devices=Arrays.asList(manager.getDevices(AudioManager.GET_DEVICES_OUTPUTS));
        if(Build.VERSION.SDK_INT>=33)try{
            List<AudioDeviceInfo> active=manager.getAudioDevicesForAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).build());
            if(!active.isEmpty())devices=active;
        }catch(Exception ignored){}
        for(int type:new int[]{8,26,22,11,4,3,23,27,12,9,2})for(AudioDeviceInfo d:devices)if(d.getType()==type){
            String label=String.valueOf(d.getProductName());
            if(type==2)label="手机扬声器";else if(type==3||type==4)label="有线耳机";
            else if(label.isEmpty()||label.equals(Build.MODEL))label=(type==8||type==26)?"蓝牙音频":"USB 音频";
            return new JSONObject().put("id",Library.id(type+"/"+label+"/"+d.getAddress())).put("label",label);
        }
        return new JSONObject().put("id","").put("label","系统输出");
    }
    // Called on the main thread. Only one foreground start may be outstanding.
    // While Android creates the service retain the newest state here, including
    // any pause issued before onStartCommand. Never send artwork over Binder.
    private JSONObject pendingState;
    private boolean launching;
    JSONObject takePendingState(){
        launching=false;
        JSONObject state=pendingState;pendingState=null;
        return state;
    }
    void sessionFailed(RuntimeException e){
        android.util.Log.e("Timbre","Media session",e);
        getSharedPreferences("playback",0).edit().putString("error","播放服务 · "+e.getClass().getSimpleName()).apply();
        boolean notify=started;
        started=false;takePendingState();
        if(notify)event("sessionError");
    }
    private void now(JSONObject row){
        if(isDestroyed()||isFinishing()||web==null||Session.owner.get()!=this)return;
        boolean play=row.optBoolean("playing");
        if(!play&&!started&&!launching)return;
        started=play;
        if(launching){pendingState=row;return;}
        if(Session.publish(row)||!play)return;
        pendingState=row;launching=true;
        try{
            if(startForegroundService(new Intent(this,Session.class))==null)
                throw new IllegalStateException("missing playback service");
        }catch(RuntimeException e){sessionFailed(e);}
    }
    private String previousExit(){
        SharedPreferences log=getSharedPreferences("playback",0);
        String result=log.getString("error","");
        if(!result.isEmpty())log.edit().remove("error").apply();
        if(Build.VERSION.SDK_INT>=30)try{
            List<ApplicationExitInfo> history=getSystemService(ActivityManager.class)
                .getHistoricalProcessExitReasons(getPackageName(),0,1);
            if(!history.isEmpty()){
                ApplicationExitInfo info=history.get(0);
                String reason;
                switch(info.getReason()){
                    case ApplicationExitInfo.REASON_CRASH:reason="应用异常";break;
                    case ApplicationExitInfo.REASON_CRASH_NATIVE:reason="原生进程异常";break;
                    case ApplicationExitInfo.REASON_ANR:reason="应用无响应";break;
                    case ApplicationExitInfo.REASON_LOW_MEMORY:reason="系统内存不足";break;
                    default:return result;
                }
                result+=(result.isEmpty()?"":"\n")+"上次进程退出 · "+new Date(info.getTimestamp())+" · "+reason+" · "+info.getStatus();
            }
        }catch(RuntimeException ignored){}
        return result;
    }
    private final class Bridge {
        @JavascriptInterface public void call(int id,String op,String raw){
            if(raw.length()>9000000){send(id,null,"内容过大");return;}
            try{("now".equals(op)?playback:pool).execute(()->{
                try{
                    JSONArray a=new JSONArray(raw);
                    Object value=null;
                    switch(op){
                        case "ready": value=previousExit();runOnUiThread(()->{if(web!=null){ready=true;handleIncoming();}});break;
                        case "route":value=route();break;
                        case "now":JSONObject state=a.getJSONObject(0);runOnUiThread(()->now(state));break;
                        case "boot":value=library.scan(a.optBoolean(0,false),null);break;
                        case "folder":case "choose":int mode="folder".equals(op)?1:a.optBoolean(0)?2:0;runOnUiThread(()->choose(id,mode,null));return;
                        case "acceptFolders":{
                            JSONArray dirs=a.getJSONArray(0);
                            for(int k=0;k<dirs.length();k++){Uri u=library.picks.get(dirs.getString(k));if(u!=null)library.add("trees",u.toString());}
                            value=library.scan(false,null);break;
                        }
                        case "disconnect":library.disconnect(a.getString(0));value=library.scan(false,null);break;
                        case "forget":library.add("hidden",a.getString(0));break;
                        case "aux":byte[] bytes=library.aux(a.getString(0),a.getString(1));if(bytes!=null)value=android.util.Base64.encodeToString(bytes,2);break;
                        case "lyricRead":value=library.lyrics(a.getString(0),a.getInt(1),null,false);break;
                        case "lyricWrite":value=library.lyrics(a.getString(0),0,a.getString(1),a.optBoolean(2));break;
                        case "fileJob":{
                            String job=a.getString(0);JSONObject o=a.getJSONObject(1);
                            if(job.equals("start")){runOnUiThread(()->choose(id,3,o));return;}
                            value=library.write(job,o,null);break;
                        }
                        case "saveMusic":JSONObject copies=a.getJSONObject(0);runOnUiThread(()->choose(id,6,copies));return;
                        case "cancelCopy":cancelCopy=true;break;
                        case "scanPicture":runOnUiThread(()->choose(id,5,null));return;
                        case "scan":runOnUiThread(()->choose(id,4,null));return;
                        case "exchange":value=links.exchange(a.getJSONObject(0));break;
                        case "source":{
                            Uri uri=Links.source(a.getString(0),a.optString(1));
                            if(uri!=null)runOnUiThread(()->{try{startActivity(new Intent(Intent.ACTION_VIEW,uri));}catch(Exception ignored){}});
                            break;
                        }
                        case "lookup":value=Links.lookup(a.getString(0),a.getString(1));break;
                        default:throw new IOException("此操作不可用");
                    }
                    send(id,value,null);
                }catch(Exception e){fail(id,e);}
            });}catch(java.util.concurrent.RejectedExecutionException ignored){
                // The activity has already disposed the playback page.
            }
        }
    }
}
