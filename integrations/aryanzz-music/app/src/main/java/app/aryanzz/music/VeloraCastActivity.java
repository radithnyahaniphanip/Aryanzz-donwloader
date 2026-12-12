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
import com.google.android.gms.cast.MediaQueueItem;
import com.google.android.gms.cast.MediaStatus;
import java.util.ArrayList;
import java.util.List;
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
    private final List<MusicTrack> queue=new ArrayList<>();
    private String mime="";
    private TextView status,remoteTitle,time;
    private Button send,toggle,stop,disconnect,sendQueue,previous,next,returnPhone;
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
        try{
            org.json.JSONArray items=new org.json.JSONArray(getIntent().getStringExtra("castQueue"));
            for(int i=0;i<Math.min(20,items.length());i++){
                MusicTrack entry=MusicTrack.fromJson(items.optJSONObject(i));
                if(entry==null||VeloraCastPolicy.live(entry.source)||VeloraCastPolicy.mime(entry.source,entry.playableUrl()).isEmpty())break;
                queue.add(entry);
            }
            if(track==null||queue.isEmpty()||!track.key().equals(queue.get(0).key()))queue.clear();
        }catch(Exception ignored){queue.clear();}
        LinearLayout panel=new LinearLayout(this);panel.setOrientation(LinearLayout.VERTICAL);
        int padding=(int)(20*getResources().getDisplayMetrics().density);panel.setPadding(padding,padding,padding,padding);
        ScrollView scroll=new ScrollView(this);scroll.addView(panel);setContentView(scroll);
        TextView title=new TextView(this);title.setText("Chromecast");title.setTextSize(25);panel.addView(title);
        TextView info=new TextView(this);info.setText("Pilih perangkat di Wi-Fi yang sama. Audio diputar oleh receiver, bukan dikirim dari mikrofon. Efek DSP, lirik dan crossfade tidak dipindahkan. Antrean Cast berisi maksimal 20 lagu publik berurutan yang kompatibel.");panel.addView(info);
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
        sendQueue=button(panel,"Putar antrean Cast ("+queue.size()+" lagu)",this::loadQueue);
        previous=button(panel,"Lagu sebelumnya",()->{RemoteMediaClient r=remote();if(r!=null)r.queuePrev(null);});
        next=button(panel,"Lagu berikutnya",()->{RemoteMediaClient r=remote();if(r!=null)r.queueNext(null);});
        toggle=button(panel,"Putar / jeda",()->{RemoteMediaClient r=remote();if(r!=null){if(r.isPlaying())r.pause();else r.play();}});
        stop=button(panel,"Hentikan audio receiver",()->{RemoteMediaClient r=remote();if(r!=null)r.stop();});
        disconnect=button(panel,"Putuskan Chromecast",()->{if(cast!=null)cast.getSessionManager().endCurrentSession(true);});
        returnPhone=button(panel,"Putar kembali di HP",this::returnToPhone);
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
    private MediaInfo media(MusicTrack item){
        MediaMetadata metadata=new MediaMetadata(MediaMetadata.MEDIA_TYPE_MUSIC_TRACK);
        metadata.putString(MediaMetadata.KEY_TITLE,item.title);metadata.putString(MediaMetadata.KEY_ARTIST,item.artist);
        org.json.JSONObject tag=new org.json.JSONObject();
        try{tag.put("veloraMediaId",item.key());}catch(Exception ignored){}
        return new MediaInfo.Builder(item.playableUrl()).setContentType(VeloraCastPolicy.mime(item.source,item.playableUrl()))
            .setStreamType(VeloraCastPolicy.live(item.source)?MediaInfo.STREAM_TYPE_LIVE:MediaInfo.STREAM_TYPE_BUFFERED)
            .setMetadata(metadata).setCustomData(tag).build();
    }
    private boolean queueMatchesLocal(){
        if(local==null||queue.size()<2||local.getShuffleModeEnabled()||local.getRepeatMode()==androidx.media3.common.Player.REPEAT_MODE_ONE)return false;
        int start=local.getCurrentMediaItemIndex();
        if(start<0||start+queue.size()>local.getMediaItemCount())return false;
        for(int i=0;i<queue.size();i++)if(!queue.get(i).key().equals(local.getMediaItemAt(start+i).mediaId))return false;
        return true;
    }
    private void loadQueue(){
        if(loading||!queueMatchesLocal()||VeloraMusicWidget.pinEnabled(this))return;
        RemoteMediaClient r=remote();if(r==null)return;
        MediaQueueItem[] items=new MediaQueueItem[queue.size()];
        for(int i=0;i<items.length;i++)items[i]=new MediaQueueItem.Builder(media(queue.get(i))).setAutoplay(i!=0).build();
        loading=true;message="Menyiapkan antrean receiver…";update();
        final long position=Math.max(0L,local.getCurrentPosition());
        r.queueLoad(items,0,MediaStatus.REPEAT_MODE_REPEAT_OFF,position,null).setResultCallback(result->{
            loading=false;
            if(!result.getStatus().isSuccess())message="Receiver menolak antrean; audio HP tidak diubah.";
            else if(!visible||remote()!=r||!queueMatchesLocal()||VeloraMusicWidget.pinEnabled(this)){
                MediaInfo active=r.getMediaInfo();if(active!=null&&queue.get(0).playableUrl().equals(active.getContentId()))r.stop();
                message="Antrean HP berubah; transfer dibatalkan.";
            }else{
                final boolean wasPlaying=local.getPlayWhenReady();local.pause();
                r.play().setResultCallback(playResult->{
                    if(!playResult.getStatus().isSuccess()){
                        message="Receiver gagal memulai antrean.";
                        if(visible&&wasPlaying&&queueMatchesLocal())local.play();
                    }else message="Antrean dialihkan ke receiver.";
                    if(visible)update();
                });
            }
            if(visible)update();
        });
    }
    private void returnToPhone(){
        if(loading||local==null||VeloraMusicWidget.pinEnabled(this))return;
        RemoteMediaClient r=remote();MediaInfo loaded=r==null?null:r.getMediaInfo();
        if(loaded==null){local.play();finish();return;}
        org.json.JSONObject tag=loaded.getCustomData();String id=tag==null?"":tag.optString("veloraMediaId");
        MusicTrack matching=null;
        for(MusicTrack entry:queue)if(entry.key().equals(id)&&entry.playableUrl().equals(loaded.getContentId())){matching=entry;break;}
        if(matching==null&&track!=null&&track.key().equals(id)&&track.playableUrl().equals(loaded.getContentId()))matching=track;
        if(matching==null){message="Audio receiver bukan antrean Velora ini. Hentikan receiver secara eksplisit.";update();return;}
        final MusicTrack item=matching;
        int index=-1;for(int i=0;i<local.getMediaItemCount();i++)if(item.key().equals(local.getMediaItemAt(i).mediaId)){index=i;break;}
        if(index<0){message="Lagu receiver tidak ada di antrean HP.";update();return;}
        final int target=index;final long position=r.getApproximateStreamPosition();
        loading=true;update();
        r.stop().setResultCallback(result->{
            loading=false;
            if(!result.getStatus().isSuccess()){message="Receiver gagal dihentikan.";if(visible)update();return;}
            if(visible&&local!=null&&target<local.getMediaItemCount()&&item.key().equals(local.getMediaItemAt(target).mediaId)){
                local.seekTo(target,VeloraCastPolicy.live(item.source)?0L:Math.max(0L,position));local.play();finish();
            }
        });
    }
    private void load(){
        if(loading||local==null||track==null||mime.isEmpty()||VeloraMusicWidget.pinEnabled(this))return;
        RemoteMediaClient r=remote();MediaItem item=local.getCurrentMediaItem();
        if(r==null||item==null||!track.key().equals(item.mediaId)){message="Lagu aktif berubah atau perangkat belum terhubung.";update();return;}
        boolean live=VeloraCastPolicy.live(track.source);
        long position=live?0L:Math.max(0L,local.getCurrentPosition());
        MediaInfo media=media(track);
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
        sendQueue.setEnabled(!loading&&r!=null&&queueMatchesLocal());
        boolean remoteQueue=media!=null&&r.getMediaStatus()!=null&&r.getMediaStatus().getQueueItemCount()>1;
        previous.setEnabled(!loading&&remoteQueue);next.setEnabled(!loading&&remoteQueue);
        returnPhone.setEnabled(!loading&&local!=null);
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
