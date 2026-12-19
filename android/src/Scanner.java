package io.github.ayr1k.timbre;
import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Bitmap;
import android.graphics.ImageDecoder;
import java.io.IOException;
import android.hardware.Camera;
import android.os.Bundle;
import android.view.*;
import android.widget.*;
import com.google.zxing.*;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.qrcode.QRCodeReader;
import java.util.concurrent.*;

@SuppressWarnings("deprecation")
public final class Scanner extends Activity implements SurfaceHolder.Callback {
    static String fromImage(Activity a,android.net.Uri uri)throws IOException{
        try{
            Bitmap image=ImageDecoder.decodeBitmap(ImageDecoder.createSource(a.getContentResolver(),uri),(decoder,info,source)->{
                int m=Math.max(info.getSize().getWidth(),info.getSize().getHeight());
                if(m>2200)decoder.setTargetSampleSize((int)Math.ceil(m/2200.0));
                decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
            });
            int w=image.getWidth(),h=image.getHeight();int[] data=new int[w*h];
            image.getPixels(data,0,w,0,0,w,h);image.recycle();
            BinaryBitmap input=new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(w,h,data)));
            return new QRCodeReader().decode(input).getText();
        }catch(Exception e){throw new IOException("图片中没有可识别的二维码。请保留完整的白边。");}
    }
    private Camera camera;
    private SurfaceView preview;
    private boolean live;
    private TextView caption;
    private final ExecutorService decoder=Executors.newSingleThreadExecutor();
    @Override protected void onCreate(Bundle b){
        super.onCreate(b);FrameLayout root=new FrameLayout(this);
        preview=new SurfaceView(this);root.addView(preview);
        caption=new TextView(this);caption.setText("扫描电脑端「随身音乐」二维码");caption.setTextSize(17);caption.setTextColor(Color.WHITE);caption.setGravity(Gravity.CENTER);caption.setBackgroundColor(0xce151619);
        int h=(int)(74*getResources().getDisplayMetrics().density);root.addView(caption,new FrameLayout.LayoutParams(-1,h,Gravity.BOTTOM));
        Button close=new Button(this);close.setText("取消");close.setOnClickListener(v->finish());root.addView(close,new FrameLayout.LayoutParams(-2,-2,Gravity.TOP|Gravity.LEFT));
        setContentView(root);preview.getHolder().addCallback(this);
    }
    @Override public void surfaceCreated(SurfaceHolder h){start();}
    public void surfaceChanged(SurfaceHolder h,int fmt,int w,int y){}
    public void surfaceDestroyed(SurfaceHolder h){release();}
    @Override protected void onResume(){super.onResume();if(preview.getHolder().getSurface().isValid())start();}
    @Override protected void onPause(){release();super.onPause();}
    @Override protected void onDestroy(){decoder.shutdownNow();super.onDestroy();}
    private void release(){live=false;if(camera!=null){try{camera.stopPreview();}catch(RuntimeException ignored){}camera.release();camera=null;}}
    private void start(){
        if(camera!=null)return;
        try{
            camera=Camera.open();
            Camera.Parameters p=camera.getParameters();
            if(p.getSupportedFocusModes().contains("continuous-picture"))p.setFocusMode("continuous-picture");
            Camera.Size best=p.getPreviewSize();
            for(Camera.Size s:p.getSupportedPreviewSizes())if(Math.abs(1280-s.width)<Math.abs(1280-best.width))best=s;
            p.setPreviewSize(best.width,best.height);
            if(p.getSupportedFocusModes().contains(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE))
                p.setFocusMode(Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE);
            camera.setParameters(p);
            camera.setDisplayOrientation(90);camera.setPreviewDisplay(preview.getHolder());
            float factor=Math.max((float)preview.getWidth()/best.height,(float)preview.getHeight()/best.width);
            preview.setLayoutParams(new FrameLayout.LayoutParams((int)(best.height*factor),(int)(best.width*factor),Gravity.CENTER));
            camera.startPreview();live=true;read();
        }catch(Exception e){release();caption.setText("无法打开相机，请返回并选择二维码图片。");}
    }
    private void read(){
        if(!live||camera==null)return;
        camera.setOneShotPreviewCallback((raw,cam)->{
            if(!live||raw==null)return;
            Camera.Size s=cam.getParameters().getPreviewSize();
            decoder.execute(()->{
                try{
                    PlanarYUVLuminanceSource y=new PlanarYUVLuminanceSource(raw,s.width,s.height,0,0,s.width,s.height,false);
                    String code=new QRCodeReader().decode(new BinaryBitmap(new HybridBinarizer(y))).getText();
                    if(code.startsWith("timbre:1:")){
                        runOnUiThread(()->{if(live){setResult(RESULT_OK,new Intent().putExtra("code",code));finish();}});return;
                    }
                }catch(Exception ignored){}
                preview.postDelayed(this::read,120);
            });
        });
    }
}
