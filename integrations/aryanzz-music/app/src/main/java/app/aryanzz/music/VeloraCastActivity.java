package app.aryanzz.music;

import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.content.ComponentName;
import android.widget.*;
import androidx.fragment.app.FragmentActivity;
import androidx.mediarouter.app.MediaRouteButton;
import androidx.media3.common.MediaItem;
import androidx.media3.session.MediaController;
import androidx.media3.session.SessionToken;
import com.google.common.util.concurrent.ListenableFuture;
import com.google.android.gms.common.GoogleApiAvailability;
import com.google.android.gms.common.ConnectionResult;
import com.google.android.gms.cast.MediaInfo;
import com.google.android.gms.cast.MediaLoadRequestData;
import com.google.android.gms.cast.MediaMetadata;
import com.google.android.gms.cast.MediaSeekOptions;
import com.google.android.gms.cast.framework.CastButtonFactory;
import com.google.android.gms.cast.framework.CastContext;
import com.google.android.gms.cast.framework.CastSession;
import com.google.android.gms.cast.framework.media.RemoteMediaClient;

/** Dedicated real Cast sender. Receiver fetches a validated public audio URL directly. */
public final class VeloraCastActivity extends FragmentActivity {
    private CastContext cast;
    private MediaController local;
    private ListenableFuture<MediaController> future;
    private MusicTrack track;
    private String mime="";
    private TextView status,remoteTitle,time;
    private Button send,toggle,stop,disconnect;
    private SeekBar seek,volume;
    private boolean dragging,loading,visible;
    private String message="";
    private final Handler main=new Handler(Looper.getMainLooper());
    private final Runnable refresh=new Runnable(){
        @Override public void run(){if(!visible)return;update();main.postDelayed(this,1000L);}
    };
    @Override protected void onCreate(Bundle state){
        super.onCreate(state);
        if(VeloraMusicWidget.pinEnabled(this)){finish();return;}
        try{track=MusicTrack.fromJson(new org.json.JSONObject(getIntent().getStringExtra("track")));}catch(Exception ignored){}
        if(track!=null)mime=VeloraCastPolicy.mime(track.source,track.playableUrl());
        LinearLayout panel=new LinearLayout(this);panel.setOrientation(LinearLayout.VERTICAL);
        int padding=(int)(20*getResources().getDisplayMetrics().density);panel.setPadding(padding,padding,padding,padding);
        ScrollView scroll=new ScrollView(this);scroll.addView(panel);setContentView(scroll);
        TextView title=new TextView(this);title.setText("Chromecast");title.setTextSize(25);panel.addView(title);
        TextView info=new TextView(this);info.setText("Pilih perangkat di Wi-Fi yang sama. Audio diputar oleh receiver, bukan dikirim dari mikrofon. Efek DSP, lirik, crossfade dan antrean lokal tidak dipindahkan.");panel.addView(info);
        status=new TextView(this);panel.addView(status);
        remoteTitle=new TextView(this);remoteTitle.setTextSize(19);panel.addView(remoteTitle);
        time=new TextView(this);panel.addView(time);
        seek=new SeekBar(this);seek.setMax(1000);panel.addView(seek);
        seek.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener(){
            @Override public void onStartTrackingTouch(SeekBar bar){dragging=true;}
            @Override public void onProgressChanged(SeekBar bar,int progress,boolean user){}
            @Override public void onStopTrackingTouch(SeekBar bar){
                dragging=false;RemoteMediaClient r=remote();
                if(r!=null&&r.getStreamDuration()>0)r.seek(new MediaSeekOptions.Builder().setPosition(r.getStreamDuration()*bar.getProgress()/1000L).build());
            }
        });
        try{
            if(GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(this)==ConnectionResult.SUCCESS){
                cast=CastContext.getSharedInstance(this);
                MediaRouteButton route=new MediaRouteButton(this);route.setContentDescription("Pilih perangkat Chromecast");
                CastButtonFactory.setUpMediaRouteButton(this,route);panel.addView(route,new LinearLayout.LayoutParams(-2,-2));
            }else message="Google Play Services tidak tersedia atau perlu diperbarui.";
        }catch(RuntimeException failure){message="Google Cast tidak tersedia di perangkat ini.";cast=null;}
        TextView selected=new TextView(this);
        selected.setText(track==null?"Tidak ada lagu aktif":"Lagu HP: "+track.title+" — "+track.artist);panel.addView(selected);
        TextView volumeLabel=new TextView(this);volumeLabel.setText("Volume receiver");panel.addView(volumeLabel);
        volume=new SeekBar(this);volume.setMax(100);panel.addView(volume);
        volume.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener(){
            @Override public void onStartTrackingTouch(SeekBar bar){}
            @Override public void onProgressChanged(SeekBar bar,int progress,boolean user){
                CastSession connected=session();
                if(user&&connected!=null)try{connected.setVolume(progress/100.0);}catch(Exception error){message="Volume receiver tidak dapat diubah.";}
            }
            @Override public void onStopTrackingTouch(SeekBar bar){}
        });
        send=button(panel,"Putar lagu aktif di Chromecast",()->load());
        toggle=button(panel,"Putar / jeda",()->{RemoteMediaClient r=remote();if(r!=null){if(r.isPlaying())r.pause();else r.play();}});
        stop=button(panel,"Hentikan audio receiver",()->{RemoteMediaClient r=remote();if(r!=null)r.stop();});
        disconnect=button(panel,"Putuskan Chromecast",()->{if(cast!=null)cast.getSessionManager().endCurrentSession(true);});
        button(panel,"Putar kembali di HP",()->{
            MediaItem active=local==null?null:local.getCurrentMediaItem();
            if(local==null||track==null||active==null||!track.key().equals(active.mediaId)){message="Lagu HP berubah; buka kembali pemutar.";update();return;}
            RemoteMediaClient r=remote();
            if(r==null||r.getMediaInfo()==null){local.play();finish();return;}
            MediaInfo loaded=r.getMediaInfo();
            if(!track.playableUrl().equals(loaded.getContentId())){message="Receiver sedang memutar audio lain; hentikan secara eksplisit terlebih dahulu.";update();return;}
            long position=r.getApproximateStreamPosition();
            r.stop().setResultCallback(result->{
                if(!result.getStatus().isSuccess()){message="Receiver gagal dihentikan.";if(visible)update();return;}
                if(visible&&local!=null&&local.getCurrentMediaItem()!=null&&track.key().equals(local.getCurrentMediaItem().mediaId)){
                    if(!VeloraCastPolicy.live(track.source)&&position>=0)local.seekTo(position);
                    local.play();finish();
                }
            });
        });
        button(panel,"Kembali",this::finish);
        if(track==null||mime.isEmpty()){TextView unsupported=new TextView(this);unsupported.setText("Lagu aktif tidak didukung Cast. Pilih rekaman Audius publik, file audio Wikimedia yang kompatibel, atau radio FLAC resmi. File privat/lokal tidak dikirim.");panel.addView(unsupported);}
        update();
    }
    private Button button(LinearLayout panel,String title,Runnable action){Button b=new Button(this);b.setText(title);b.setAllCaps(false);b.setOnClickListener(v->action.run());panel.addView(b);return b;}
    private CastSession session(){
        if(cast==null)return null;
        CastSession s=cast.getSessionManager().getCurrentCastSession();
        return s!=null&&s.isConnected()?s:null;
    }
    private RemoteMediaClient remote(){CastSession s=session();return s==null?null:s.getRemoteMediaClient();}
    private void load(){
        if(loading||local==null||track==null||mime.isEmpty()||VeloraMusicWidget.pinEnabled(this))return;
        RemoteMediaClient r=remote();MediaItem item=local.getCurrentMediaItem();
        if(r==null||item==null||!track.key().equals(item.mediaId)){message="Lagu aktif berubah atau perangkat belum terhubung.";update();return;}
        boolean live=VeloraCastPolicy.live(track.source);
        long position=live?0L:Math.max(0L,local.getCurrentPosition());
        MediaMetadata metadata=new MediaMetadata(MediaMetadata.MEDIA_TYPE_MUSIC_TRACK);
        metadata.putString(MediaMetadata.KEY_TITLE,track.title);metadata.putString(MediaMetadata.KEY_ARTIST,track.artist);
        MediaInfo media=new MediaInfo.Builder(track.playableUrl()).setContentType(mime)
            .setStreamType(live?MediaInfo.STREAM_TYPE_LIVE:MediaInfo.STREAM_TYPE_BUFFERED)
            .setMetadata(metadata).build();
        loading=true;message="Menyiapkan audio di receiver…";update();
        r.load(new MediaLoadRequestData.Builder().setMediaInfo(media).setAutoplay(false).setCurrentTime(position).build())
            .setResultCallback(result->{
                loading=false;
                MediaItem current=local==null?null:local.getCurrentMediaItem();
                if(!result.getStatus().isSuccess()){
                    message="Receiver menolak audio ("+result.getStatus().getStatusCode()+"). Pemutar HP tidak diubah.";
                }else if(!visible||remote()!=r||current==null||!track.key().equals(current.mediaId)||VeloraMusicWidget.pinEnabled(this)){
                    MediaInfo loaded=r.getMediaInfo();
                    if(loaded!=null&&track.playableUrl().equals(loaded.getContentId()))r.stop();
                    message="Transfer dibatalkan karena lagu atau sesi berubah.";
                }else{
                    final boolean wasPlaying=local.getPlayWhenReady();
                    local.pause();
                    r.play().setResultCallback(playResult->{
                        if(!playResult.getStatus().isSuccess()){
                            message="Receiver gagal memulai audio.";
                            if(visible&&wasPlaying&&local!=null&&local.getCurrentMediaItem()!=null&&track.key().equals(local.getCurrentMediaItem().mediaId))local.play();
                        }else message="Audio dialihkan ke receiver.";
                        if(visible)update();
                    });
                }
                if(visible)update();
            });
    }
    private void update(){
        if(status==null)return;
        CastSession s=session();RemoteMediaClient r=remote();
        status.setText((s==null?"Belum terhubung":("Terhubung: "+(s.getCastDevice()==null?"Chromecast":s.getCastDevice().getFriendlyName())))+(message.isEmpty()?"":"\n"+message));
        MediaInfo media=r==null?null:r.getMediaInfo();
        MediaMetadata data=media==null?null:media.getMetadata();
        remoteTitle.setText(data==null?"Tidak ada audio receiver":String.valueOf(data.getString(MediaMetadata.KEY_TITLE)));
        long duration=r==null?0L:r.getStreamDuration(),position=r==null?0L:r.getApproximateStreamPosition();
        boolean canSeek=duration>0&&media!=null&&media.getStreamType()!=MediaInfo.STREAM_TYPE_LIVE;
        if(!dragging)seek.setProgress(canSeek?(int)Math.min(1000L,Math.max(0L,position*1000L/duration)):0);
        seek.setEnabled(canSeek);
        volume.setEnabled(s!=null);
        if(s!=null&&!volume.isPressed())volume.setProgress((int)Math.round(s.getVolume()*100));
        time.setText(canSeek?(position/1000)+" / "+(duration/1000)+" detik":media==null?"":"Live / durasi tidak tersedia");
        send.setEnabled(!loading&&r!=null&&local!=null&&!mime.isEmpty());
        toggle.setEnabled(media!=null&&!loading);stop.setEnabled(media!=null&&!loading);disconnect.setEnabled(s!=null&&!loading);
    }
    @Override protected void onStart(){
        super.onStart();visible=true;
        if(VeloraMusicWidget.pinEnabled(this)){finish();return;}
        future=new MediaController.Builder(this,new SessionToken(this,new ComponentName(this,MusicPlaybackService.class))).buildAsync();
        ListenableFuture<MediaController> connecting=future;
        connecting.addListener(()->{
            if(!visible||future!=connecting)return;
            try{local=connecting.get();}catch(Exception ignored){}
            update();
        },androidx.core.content.ContextCompat.getMainExecutor(this));
        main.post(refresh);
    }
    @Override protected void onStop(){
        visible=false;main.removeCallbacks(refresh);
        if(future!=null){MediaController.releaseFuture(future);future=null;}local=null;
        super.onStop();
    }
}
