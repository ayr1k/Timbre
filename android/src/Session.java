package io.github.ayr1k.timbre;

import android.app.*;
import android.os.*;
import android.content.*;
import android.media.*;
import android.media.session.*;
import android.graphics.*;
import android.view.KeyEvent;
import java.lang.ref.WeakReference;

public final class Session extends Service {
    static WeakReference<Player> owner=new WeakReference<>(null);
    private MediaSession media;
    private boolean playing;
    private PowerManager.WakeLock wake;
    private String coverKey="";
    private Bitmap art;
    private void command(String s){Player p=owner.get();if(p!=null)p.event(s);}
    private final BroadcastReceiver noisy=new BroadcastReceiver(){
        public void onReceive(Context c,Intent i){command("pause");}
    };
    @Override public void onCreate(){
        super.onCreate();

        wake=getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK,"Timbre:Playback");
        wake.setReferenceCounted(false);
        media=new MediaSession(this,"Timbre");
        media.setFlags(MediaSession.FLAG_HANDLES_MEDIA_BUTTONS|MediaSession.FLAG_HANDLES_TRANSPORT_CONTROLS);
        media.setCallback(new MediaSession.Callback(){
            public void onPlay(){command("play");}
            public void onPause(){command("pause");}
            public void onStop(){command("pause");stopSelf();}
            public void onSkipToNext(){command("next");}
            public void onSkipToPrevious(){command("prev");}
            public void onSeekTo(long pos){command("seek:"+pos);}
        });
        // WebView owns audio focus for this stream. A second request from
        // the notification service interrupts playback on Android.
        registerReceiver(noisy,new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY));
        getSystemService(NotificationManager.class).createNotificationChannel(new NotificationChannel("music","音乐播放",NotificationManager.IMPORTANCE_LOW));
    }
    private Notification.Action action(int image,String name,String cmd){
        Intent i=new Intent(this,Session.class).setAction(cmd);
        return new Notification.Action.Builder(image,name,PendingIntent.getService(this,cmd.hashCode(),i,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT)).build();
    }
    @Override public int onStartCommand(Intent i,int flags,int id){
        if(i==null)return START_NOT_STICKY;
        if(i.getAction()!=null){command(i.getAction());return START_NOT_STICKY;}
        playing=i.getBooleanExtra("playing",false);
        boolean live=i.getBooleanExtra("live",false);
        String title=i.getStringExtra("title"),artist=i.getStringExtra("artist");
        long duration=i.getLongExtra("duration",0),position=i.getLongExtra("position",0);
        String key=i.getStringExtra("key");
        if(key!=null&&(!key.equals(coverKey)||i.hasExtra("art"))){
            art=null;coverKey=key;byte[] bytes=i.getByteArrayExtra("art");
            if(bytes!=null)art=BitmapFactory.decodeByteArray(bytes,0,bytes.length);
        }
        PendingIntent open=PendingIntent.getActivity(this,0,new Intent(this,Player.class),PendingIntent.FLAG_IMMUTABLE);
        media.setSessionActivity(open);
        media.setMetadata(new MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE,title)
            .putString(MediaMetadata.METADATA_KEY_ARTIST,artist).putLong(MediaMetadata.METADATA_KEY_DURATION,duration)
            .putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART,art).build());
        long actions=PlaybackState.ACTION_PLAY_PAUSE|PlaybackState.ACTION_PLAY|PlaybackState.ACTION_PAUSE|PlaybackState.ACTION_STOP;
        if(!live)actions|=PlaybackState.ACTION_SKIP_TO_PREVIOUS|PlaybackState.ACTION_SKIP_TO_NEXT|PlaybackState.ACTION_SEEK_TO;
        media.setPlaybackState(new PlaybackState.Builder().setActions(actions)
           .setState(playing?PlaybackState.STATE_PLAYING:PlaybackState.STATE_PAUSED,position,playing?i.getFloatExtra("speed",1):0).build());
        media.setActive(true);
        Notification.MediaStyle style=new Notification.MediaStyle().setMediaSession(media.getSessionToken());
        Notification.Builder b=new Notification.Builder(this,"music").setSmallIcon(R.drawable.status).setStyle(style)
           .setContentTitle(title).setContentText(artist).setOnlyAlertOnce(true).setOngoing(playing).setContentIntent(open)
           .setLargeIcon(art).setVisibility(Notification.VISIBILITY_PUBLIC);
        if(!live)b.addAction(action(android.R.drawable.ic_media_previous,"上一首","prev"));
        b.addAction(playing?action(android.R.drawable.ic_media_pause,"暂停","pause"):action(android.R.drawable.ic_media_play,"播放","play"));
        if(!live)b.addAction(action(android.R.drawable.ic_media_next,"下一首","next"));
        style.setShowActionsInCompactView(live?new int[]{0}:new int[]{0,1,2});
        startForeground(47,b.build());
        if(playing){
            if(!wake.isHeld())wake.acquire(6*60*60*1000L);
        }else{
            if(wake.isHeld())wake.release();

            stopForeground(STOP_FOREGROUND_DETACH);
        }
        return START_NOT_STICKY;
    }
    @Override public void onDestroy(){
        if(wake.isHeld())wake.release();
        media.release();unregisterReceiver(noisy);
        getSystemService(NotificationManager.class).cancel(47);super.onDestroy();
    }
    public IBinder onBind(Intent i){return null;}
}
