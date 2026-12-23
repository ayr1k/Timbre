package io.github.ayr1k.timbre;

import android.net.Uri;
import android.util.Base64;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.*;
import java.util.regex.*;
import javax.crypto.*;
import javax.crypto.spec.*;
import org.json.*;

// The app contacts only the LAN address in the scanned QR. The one-time key
// never appears in a request URL. Both directions authenticate every message.
final class Links {
    private String address,client;
    private SecretKeySpec key;
    private int seq;
    private final SecureRandom random=new SecureRandom();
    synchronized void connect(String code)throws Exception{
        Matcher m=Pattern.compile("timbre:1:([0-9]{1,3}(?:\\.[0-9]{1,3}){3}):([1-9][0-9]{3,4}):([a-zA-Z0-9_\\-]{43})").matcher(code);
        if(!m.matches()||!InetAddress.getByName(m.group(1)).isSiteLocalAddress()||Integer.parseInt(m.group(2))>65535)throw new IOException("请扫描电脑端的随身音乐二维码");
        address="http://"+m.group(1)+":"+m.group(2)+"/carry";
        key=new SecretKeySpec(Base64.decode(m.group(3),Base64.URL_SAFE|Base64.NO_PADDING|Base64.NO_WRAP),"AES");seq=0;client=UUID.randomUUID().toString();
    }
    synchronized Object exchange(JSONObject data)throws Exception{
        if(address==null)throw new IOException("请先扫码");
        try{
            Cipher g=Cipher.getInstance("AES/GCM/NoPadding");
            byte[] iv=new byte[12];random.nextBytes(iv);g.init(Cipher.ENCRYPT_MODE,key,new GCMParameterSpec(128,iv));
            byte[] bytes=g.doFinal(new JSONObject().put("client",client).put("seq",++seq).put("request",data.getJSONObject("request")).toString().getBytes(StandardCharsets.UTF_8));
            HttpURLConnection con=(HttpURLConnection)new URL(address).openConnection(Proxy.NO_PROXY);
            con.setInstanceFollowRedirects(false);con.setUseCaches(false);con.setConnectTimeout(6500);con.setReadTimeout(60000);
            con.setRequestMethod("POST");con.setDoOutput(true);con.setFixedLengthStreamingMode(12+bytes.length);con.setRequestProperty("Content-Type","application/octet-stream");
            try{
                try(OutputStream out=con.getOutputStream()){out.write(iv);out.write(bytes);}
                byte[] response=Library.read(con.getInputStream(),6500000);
                g.init(Cipher.DECRYPT_MODE,key,new GCMParameterSpec(128,response,0,12));
                JSONObject obj=new JSONObject(new String(g.doFinal(response,12,response.length-12),StandardCharsets.UTF_8));
                if(obj.getInt("seq")!=seq)throw new IOException();
                return obj.get("response");
            }finally{con.disconnect();}
        }catch(Exception e){throw new IOException("连接中断。请确认两台设备在同一局域网，重新扫码。");}
    }
    static Uri source(String kind,String id){
        String base;
        switch(kind){
            case "dz":base="https://www.deezer.com/artist/";break;
            case "mb":base="https://musicbrainz.org/artist/";break;
            case "wd":base="https://www.wikidata.org/wiki/";break;
            case "wiki":base="https://en.wikipedia.org/wiki/";break;
            case "zhwiki":base="https://zh.wikipedia.org/wiki/";break;
            case "licence":return Uri.parse("https://creativecommons.org/licenses/by-sa/4.0/");
            default:return null;
        }
        return Uri.parse(base+Uri.encode(id));
    }
    private static boolean permitted(String host){
        return host.equals("lrclib.net")||host.equals("api.deezer.com")||host.endsWith(".dzcdn.net")||
            host.equals("musicbrainz.org")||host.equals("coverartarchive.org")||host.endsWith(".archive.org")||host.equals("archive.org");
    }
    static String lookup(String kind,String address)throws Exception{
        for(int redirect=0;redirect<5;redirect++){
            URL url=new URL(address);
            if(!"https".equals(url.getProtocol())||url.getPort()!=-1||url.getUserInfo()!=null||!permitted(url.getHost()))throw new IOException("不支持的资料来源");
            HttpURLConnection c=(HttpURLConnection)url.openConnection();
            c.setInstanceFollowRedirects(false);c.setConnectTimeout(9000);c.setReadTimeout(15000);
            c.setRequestProperty("User-Agent","Timbre/1.3.1 (https://github.com/ayr1k/Timbre)");
            try{
                int status=c.getResponseCode();
                if(status>=300&&status<400){address=new URL(url,c.getHeaderField("Location")).toString();continue;}
                if(status!=200)throw new IOException("资料服务暂不可用 ("+status+")");
                byte[] bytes=Library.read(c.getInputStream(),kind.equals("image")?5400000:3000000);
                return kind.equals("image")?Base64.encodeToString(bytes,2):new String(bytes,StandardCharsets.UTF_8);
            }finally{c.disconnect();}
        }
        throw new IOException("未能获取资料");
    }
}
