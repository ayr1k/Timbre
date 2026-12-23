package io.github.ayr1k.timbre;

import android.content.*;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;
import android.provider.OpenableColumns;
import android.webkit.*;
import android.os.ParcelFileDescriptor;
import org.json.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.*;

final class Library {
    static final String ORIGIN="https://player.timbre.invalid/";
    private static final Pattern MUSIC=Pattern.compile("(?i).+\\.(flac|mp3|aac|aiff?|m4[ab]|wav|wave|ogg|oga|opus|webm|mp4|alac|wma|ape|wv)$");
    static boolean isAudio(String name){return name!=null&&MUSIC.matcher(name).matches();}
    final Context context;
    final ContentResolver resolver;
    final SharedPreferences prefs;
    final Map<String,Entry> catalog=new ConcurrentHashMap<>();
    final Map<String,Uri> nearby=new ConcurrentHashMap<>();
    final Map<String,Uri> picks=new ConcurrentHashMap<>();
    private final Map<String,FileOutputStream> writes=new HashMap<>();
    private final Map<String,File> partial=new HashMap<>();
    private final Map<String,Uri> destinations=new HashMap<>();
    Library(Context c){
        context=c;resolver=c.getContentResolver();prefs=c.getSharedPreferences("sources",0);
        File[] old=c.getCacheDir().listFiles((f,n)->n.startsWith("timbre-")&&n.endsWith(".part"));
        if(old!=null)for(File f:old)f.delete();
    }
    static String id(String s)throws Exception{
        byte[] d=MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8));
        StringBuilder r=new StringBuilder();for(int k=0;k<16;k++)r.append(String.format(Locale.ROOT,"%02x",d[k]&255));return r.toString();
    }
    static final class Entry{
        final String name,key,parent;
        final long size,modified;
        final Uri uri;
        Entry(Uri u,String n,String p,long bytes,long mod)throws Exception{
            name=n;key=id(u.toString());uri=u;size=bytes;modified=mod;parent=p;
        }
        JSONObject json()throws Exception{
            // Only Carry uses file: URIs. For opaque providers keep the real
            // document URI instead of inventing a filesystem location.
            boolean received="file".equals(uri.getScheme());
            String path=received?uri.getPath():uri.toString();
            if("com.android.externalstorage.documents".equals(uri.getAuthority()))try{
                String doc=DocumentsContract.getDocumentId(uri);
                if(doc.startsWith("primary:")){
                    path=new File(android.os.Environment.getExternalStorageDirectory(),doc.substring(8)).getAbsolutePath();
                }
            }catch(IllegalArgumentException ignored){}
            return new JSONObject().put("id",key).put("name",name).put("path",path).put("received",received)
                .put("size",size).put("lastModified",modified).put("url",ORIGIN+"audio/"+key);
        }
    }
    Set<String> list(String k){return new LinkedHashSet<>(prefs.getStringSet(k,Collections.emptySet()));}
    void save(String k,Set<String> set){prefs.edit().putStringSet(k,set).apply();}
    void add(String k,String value){Set<String> s=list(k);s.add(value);save(k,s);}
    String label(Uri tree){String path=DocumentsContract.getTreeDocumentId(tree);return path.replace("primary:","内部存储 / ");}
    void disconnect(String display){
        Set<String> dirs=list("trees");
        for(String s:new ArrayList<>(dirs))if(label(Uri.parse(s)).equals(display)){
            dirs.remove(s);
            try{resolver.releasePersistableUriPermission(Uri.parse(s),Intent.FLAG_GRANT_READ_URI_PERMISSION);}catch(Exception ignored){}
        }
        save("trees",dirs);
    }
    void storePick(Uri u,boolean dir){
        if(u==null||!"content".equals(u.getScheme()))return;
        try{resolver.takePersistableUriPermission(u,Intent.FLAG_GRANT_READ_URI_PERMISSION);}catch(Exception ignored){}
        if(dir)picks.put(label(u),u);else add("single",u.toString());
    }
    Entry item(Uri uri)throws Exception{
        if("file".equals(uri.getScheme())){
            File f=new File(uri.getPath());return new Entry(uri,f.getName(),"",f.length(),f.lastModified());
        }
        try(Cursor c=resolver.query(uri,new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE,Document.COLUMN_LAST_MODIFIED},null,null,null)){
            if(c==null||!c.moveToFirst())throw new IOException("无法读取文件");
            long n=c.getLong(1);
            if(n<=0)try(ParcelFileDescriptor fd=resolver.openFileDescriptor(uri,"r")){n=fd.getStatSize();}
            return new Entry(uri,c.getString(0),"",n,c.getLong(2));
        }
    }
    void walk(Uri tree,Map<String,Entry> map)throws Exception{
        ArrayDeque<String> queue=new ArrayDeque<>();Set<String> visited=new HashSet<>();
        queue.add(DocumentsContract.getTreeDocumentId(tree));
        while(!queue.isEmpty()){
            String p=queue.remove();if(!visited.add(p))continue;
            Uri children=DocumentsContract.buildChildDocumentsUriUsingTree(tree,p);
            try(Cursor c=resolver.query(children,new String[]{Document.COLUMN_DOCUMENT_ID,Document.COLUMN_DISPLAY_NAME,Document.COLUMN_MIME_TYPE,Document.COLUMN_SIZE,Document.COLUMN_LAST_MODIFIED},null,null,null)){
                if(c==null)continue;
                while(c.moveToNext()){
                    String key=c.getString(0),name=c.getString(1),type=c.getString(2);
                    if(name==null||name.startsWith("."))continue;
                    if(Document.MIME_TYPE_DIR.equals(type)){queue.add(key);continue;}
                    Uri uri=DocumentsContract.buildDocumentUriUsingTree(tree,key);
                    if(MUSIC.matcher(name).matches()){
                        Entry e=new Entry(uri,name,p,c.getLong(3),c.getLong(4));map.put(e.key,e);
                    }else if(name.matches("(?i).*\\.(png|webp|jpe?g|lrc)$"))nearby.put(p+"/"+name.toLowerCase(Locale.ROOT),uri);
                }
            }
        }
    }
    JSONObject scan(boolean first,Set<String> only)throws Exception{
        Map<String,Entry> items=new LinkedHashMap<>();JSONArray roots=new JSONArray(),files=new JSONArray(),errors=new JSONArray();
        Set<String> hidden=list("hidden");
        for(String raw:list("trees")){
            Uri tree=Uri.parse(raw);roots.put(label(tree));
            if(only!=null&&!only.contains(raw))continue;
            try{walk(tree,items);}catch(Exception e){errors.put(label(tree));}
        }
        for(String raw:only==null?list("single"):only){
            if(list("trees").contains(raw))continue;
            try{Entry t=item(Uri.parse(raw));if(MUSIC.matcher(t.name).matches())items.put(t.key,t);}
            catch(Exception ex){errors.put("文件已移动或授权已失效");}
        }
        if(only==null){
            File[] imported=new File(context.getFilesDir(),"Carry").listFiles();
            if(imported!=null)for(File f:imported)if(MUSIC.matcher(f.getName()).matches()){Entry t=item(Uri.fromFile(f));items.put(t.key,t);}
        }
        for(Entry t:items.values()){
            if(only!=null)hidden.remove(t.key);
            if(hidden.contains(t.key))continue;
            if(t.size<=0){errors.put(t.name);continue;}
            catalog.put(t.key,t);files.put(t.json());
        }
        if(only!=null)save("hidden",hidden);
        return new JSONObject().put("firstLaunch",first).put("items",files).put("roots",roots).put("errors",errors);
    }
    static byte[] read(InputStream source,int limit)throws Exception{
        try(InputStream in=source;ByteArrayOutputStream result=new ByteArrayOutputStream()){
            byte[] buffer=new byte[32768];int n;
            while((n=in.read(buffer))!=-1){if(n+result.size()>limit)throw new IOException("文件过大");result.write(buffer,0,n);}
            return result.toByteArray();
        }
    }
    byte[] aux(String id,String mode)throws Exception{
        Entry t=catalog.get(id);if(t==null||t.parent.isEmpty())return null;
        String base=t.name.substring(0,t.name.lastIndexOf('.')).toLowerCase(Locale.ROOT);
        boolean words="lyric".equals(mode);
        for(String name:"folder".equals(mode)?new String[]{"cover","front","folder"}:new String[]{base}){
            for(String ext:words?new String[]{".lrc"}:new String[]{".jpg",".jpeg",".png",".webp"}){
                Uri u=nearby.get(t.parent+"/"+name+ext);
                if(u!=null)return read(resolver.openInputStream(u),words?1000000:24000000);
            }
        }
        return null;
    }
    JSONObject lyrics(String id,int index,String raw,boolean auto)throws Exception{
        Entry t=catalog.get(id);if(t==null)return null;
        File dir=new File(context.getFilesDir(),"Lyrics");dir.mkdirs();index=Math.max(0,Math.min(index,9999));
        File f=new File(dir,id+"-"+index+".lrc");
        if(raw!=null&&auto&&f.isFile())return new JSONObject().put("exists",true);
        if(raw!=null){
            if(raw.length()>500000)throw new IOException("歌词文件过大");
            while(f.exists())f=new File(dir,id+"-"+(++index)+".lrc");
            try(FileOutputStream out=new FileOutputStream(f)){out.write(raw.getBytes(StandardCharsets.UTF_8));}
        }
        if(!f.isFile())return null;
        return new JSONObject().put("name",t.name.replaceFirst("\\.[^.]+$","")+(index>0?" ("+index+")":"")+".lrc").put("number",index)
         .put("bytes",android.util.Base64.encodeToString(read(new FileInputStream(f),2000000),2));
    }
    static String mime(String s){
        String ext=s.substring(s.lastIndexOf('.')+1).toLowerCase(Locale.ROOT);
        switch(ext){case "mp3":return "audio/mpeg";case "m4a":case "m4b":return "audio/mp4";case "opus":case "oga":return "audio/ogg";case "wave":return "audio/wav";case "timbre":return "application/octet-stream";default:return "audio/"+ext;}
    }
    static WebResourceResponse deny(){return new WebResourceResponse("text/plain","utf-8",404,"Not Found",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));}
    WebResourceResponse serve(WebResourceRequest req){
        String url=req.getUrl().toString();
        try{
            if(url.equals(ORIGIN))return new WebResourceResponse("text/html","utf-8",context.getAssets().open("index.html"));
            if(!url.startsWith(ORIGIN+"audio/"))return deny();
            Entry t=catalog.get(req.getUrl().getLastPathSegment());if(t==null)return deny();
            long lo=0,hi=t.size-1;
            String slice=req.getUrl().getQueryParameter("slice");
            if(slice!=null){
                String[] parts=slice.split("-");
                lo=Long.parseLong(parts[0]);hi=Math.min(hi,Long.parseLong(parts[1]));
                if(lo<0||lo>hi)return deny();
            }
            // The web client requests byte slices explicitly. Media playback uses a local Blob.
            if(hi<lo)return deny();
            InputStream original=resolver.openInputStream(t.uri);

            try{long skipped=0;while(skipped<lo){long s=original.skip(lo-skipped);if(s==0){if(original.read()<0)throw new EOFException();s++;}skipped+=s;}}
            catch(Exception ex){original.close();throw ex;}
            final long length=hi-lo+1;
            InputStream range=new FilterInputStream(original){
                long left=length;
                public int available()throws IOException{return (int)Math.min(left,in.available());}
                public int read()throws IOException{if(left<=0)return -1;left--;return in.read();}
                public int read(byte[] b,int off,int count)throws IOException{if(left<=0)return -1;int n=in.read(b,off,(int)Math.min(count,left));if(n>0)left-=n;return n;}
                public long skip(long n)throws IOException{long r=in.skip(Math.min(left,n));left-=r;return r;}
            };
            Map<String,String> headers=new HashMap<>();headers.put("Content-Length",String.valueOf(length));headers.put("Accept-Ranges","bytes");
            headers.put("Cache-Control","no-store");headers.put("X-Content-Type-Options","nosniff");

            return new WebResourceResponse(mime(t.name),null,200,"OK",headers,range);
        }catch(Exception e){return deny();}
    }
    // A copy never changes the private file, its URI, or its library key.
    // Only use the destination returned by the system folder picker.
    Set<String> destinationNames(Uri folder)throws Exception{
        Uri children=DocumentsContract.buildChildDocumentsUriUsingTree(folder,DocumentsContract.getDocumentId(folder));
        Set<String> names=new TreeSet<>(String.CASE_INSENSITIVE_ORDER);
        try(Cursor c=resolver.query(children,new String[]{Document.COLUMN_DISPLAY_NAME},null,null,null)){
            if(c==null)throw new IOException("无法查看目标文件夹");
            while(c.moveToNext())if(!c.isNull(0))names.add(c.getString(0));
        }
        return names;
    }
    void copyReceived(JSONObject row,Uri folder,Set<String> names)throws Exception{
        Entry track=catalog.get(row.getString("id"));
        if(track==null||!"file".equals(track.uri.getScheme()))throw new IOException("未找到接收的文件");
        File source=new File(track.uri.getPath()).getCanonicalFile();
        if(!new File(context.getFilesDir(),"Carry").getCanonicalFile().equals(source.getParentFile())
                ||!source.isFile()||source.length()!=track.size)throw new IOException("源文件已更改");
        String stem=row.optString("name","Timbre").replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]","_").trim();
        if(stem.isEmpty()||stem.equals(".")||stem.equals(".."))stem="Timbre";
        if(stem.codePointCount(0,stem.length())>60)stem=stem.substring(0,stem.offsetByCodePoints(0,60));
        String suffix=track.name.substring(track.name.lastIndexOf('.'));
        String filename=stem+suffix;
        for(int i=2;!names.add(filename);i++)filename=stem+" ("+i+")"+suffix;
        try(InputStream in=new FileInputStream(source)){
            Uri outFile=DocumentsContract.createDocument(resolver,folder,mime(track.name),filename);
            if(outFile==null)throw new IOException("无法在所选文件夹内新建文件");
            try(OutputStream out=resolver.openOutputStream(outFile,"w")){
                if(out==null)throw new IOException("无法写入所选文件夹");
                byte[] bytes=new byte[131072];long written=0;int n;
                while((n=in.read(bytes))!=-1){
                    if(Thread.currentThread().isInterrupted())throw new InterruptedIOException();
                    out.write(bytes,0,n);written+=n;
                }
                if(written!=track.size)throw new IOException("文件未能完整复制");
            }catch(Exception e){
                try{DocumentsContract.deleteDocument(resolver,outFile);}catch(Exception ignored){}
                throw e;
            }
        }
    }
    synchronized Object write(String op,JSONObject obj,Uri dest)throws Exception{
        if(op.equals("start")||op.equals("receive")){
            if(writes.size()>3)throw new IOException("请稍候再试");
            String token=UUID.randomUUID().toString(),fmt=obj.getString("format");
            if(!fmt.matches("[a-zA-Z0-9]{2,8}")||dest==null&&!MUSIC.matcher("a."+fmt).matches())throw new IOException("不支持的扩展名");
            File f=File.createTempFile("timbre-","."+fmt+".part",context.getCacheDir());
            partial.put(token,f);writes.put(token,new FileOutputStream(f));if(dest!=null)destinations.put(token,dest);return token;
        }
        String token=obj.getString("token");
        if(!writes.containsKey(token))throw new IOException("文件已关闭");
        if(op.equals("push")){
            byte[] b=android.util.Base64.decode(obj.getString("bytes"),2);
            if(b.length>524288)throw new IOException("数据块过大");
            writes.get(token).write(b);return true;
        }
        File f=partial.remove(token);Uri uri=destinations.remove(token);
        try{
            writes.remove(token).close();
            if(!op.equals("finish"))return false;
            if(uri==null){
                File dir=new File(context.getFilesDir(),"Carry");dir.mkdirs();
                String[] parts=f.getName().split("\\.");
                File target=new File(dir,token+"."+parts[parts.length-2]);
                if(!f.renameTo(target))throw new IOException("存储空间不足");
                Entry t=item(Uri.fromFile(target));catalog.put(t.key,t);return t.json();
            }
            try(InputStream in=new FileInputStream(f);OutputStream out=resolver.openOutputStream(uri,"w")){
                byte[] b=new byte[131072];int n;while((n=in.read(b))!=-1)out.write(b,0,n);
            }
            return true;
        }finally{f.delete();}
    }
}
