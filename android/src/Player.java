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
    private boolean started,ready;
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
            if(action==1||action==2)intent=new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).addFlags(Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION|Intent.FLAG_GRANT_READ_URI_PERMISSION);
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
    @Override protected void onDestroy(){
        manager.unregisterAudioDeviceCallback(devices);
        if(Session.owner.get()==this){Session.owner.clear();stopService(new Intent(this,Session.class));}
        pool.shutdownNow();playback.shutdownNow();ready=false;web.removeJavascriptInterface("TimbreHost");web.destroy();web=null;super.onDestroy();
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
    private void now(JSONObject row){
        boolean play=row.optBoolean("playing");
        if(!play&&!started)return;
        Intent i=new Intent(this,Session.class).putExtra("title",row.optString("title")).putExtra("artist",row.optString("artist"))
           .putExtra("playing",play).putExtra("duration",row.optLong("duration")).putExtra("position",row.optLong("position"))
           .putExtra("speed",(float)row.optDouble("speed",1)).putExtra("live",row.optBoolean("live")).putExtra("key",row.optString("key"));
        if(row.has("art"))i.putExtra("art",android.util.Base64.decode(row.optString("art"),2));
        try{
            if(play)startForegroundService(i);else startService(i);started=play;
        }catch(Exception e){if(play)event("focusError");}
    }
    private final class Bridge {
        @JavascriptInterface public void call(int id,String op,String raw){
            if(raw.length()>9000000){send(id,null,"内容过大");return;}
            ("now".equals(op)?playback:pool).execute(()->{
                try{
                    JSONArray a=new JSONArray(raw);
                    Object value=null;
                    switch(op){
                        case "ready": ready=true;runOnUiThread(Player.this::handleIncoming);break;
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
            });
        }
    }
}
