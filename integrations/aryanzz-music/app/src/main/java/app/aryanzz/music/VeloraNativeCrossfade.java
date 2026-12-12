package app.aryanzz.music;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import androidx.media3.common.MediaItem;
import androidx.media3.common.Player;
import androidx.media3.common.C;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.DefaultRenderersFactory;
import androidx.media3.exoplayer.audio.AudioSink;
import androidx.media3.exoplayer.audio.DefaultAudioSink;
import androidx.media3.common.audio.AudioProcessor;
import java.util.function.BooleanSupplier;

/** Opt-in overlap of two actual local decoders; the primary MediaSession owns the queue.
 * The second decoder has no independent audio focus and never changes the queue.
 * A short muted seek hands ownership back to the primary at the incoming playhead.
 */
@UnstableApi
final class VeloraNativeCrossfade implements Player.Listener, AutoCloseable {
    private final Context context;
    private final ExoPlayer primary;
    private final SharedPreferences prefs;
    private final BooleanSupplier blocked;
    private final Handler handler=new Handler(Looper.getMainLooper());
    private ExoPlayer secondary;
    private VeloraDspProcessor secondaryDsp;
    private MediaItem from,to;
    private int nextIndex=-1, fromIndex=-1, seconds;
    private boolean mixing, handoff, ownSeek, closed;
    private float baseVolume=1f, lastVolume=1f;
    private long fadeStart, fadeLength, handoffAt, seekPosition, retryAfter;
    private final Runnable tick=new Runnable(){
        @Override public void run(){
            if(closed)return;
            try{step();}catch(RuntimeException unavailable){cancel(true);}
            if(!closed)handler.postDelayed(this,secondary!=null?50L:500L);
        }
    };
    VeloraNativeCrossfade(Context context,ExoPlayer primary,SharedPreferences prefs,BooleanSupplier blocked){
        this.context=context;this.primary=primary;this.prefs=prefs;this.blocked=blocked;
        primary.addListener(this);handler.post(tick);
    }
    private static boolean local(MediaItem item){
        if(item==null||item.localConfiguration==null||!item.mediaId.startsWith("local:"))return false;
        String scheme=item.localConfiguration.uri.getScheme();
        return "file".equals(scheme)||"content".equals(scheme);
    }
    private boolean allowed(){
        return !blocked.getAsBoolean()&&primary.getPlayWhenReady()
            &&primary.getPlaybackSuppressionReason()==Player.PLAYBACK_SUPPRESSION_REASON_NONE
            &&primary.getRepeatMode()!=Player.REPEAT_MODE_ONE
            &&!primary.getShuffleModeEnabled()
            &&!primary.getSkipSilenceEnabled()
            &&Math.abs(primary.getPlaybackParameters().speed-1f)<.001f
            &&Math.abs(primary.getPlaybackParameters().pitch-1f)<.001f;
    }
    private boolean preserveAlbum(MediaItem first,MediaItem second){
        return VeloraTransitionPolicy.preserveAlbum(prefs.getBoolean(VeloraTransitionPolicy.KEEP_ALBUM,true),
            first.mediaMetadata.albumTitle,second.mediaMetadata.albumTitle,
            first.mediaMetadata.artist,second.mediaMetadata.artist);
    }
    private boolean queueMatches(){
        return fromIndex>=0&&nextIndex>=0&&nextIndex<primary.getMediaItemCount()
            &&fromIndex<primary.getMediaItemCount()
            &&from.equals(primary.getMediaItemAt(fromIndex))&&to.equals(primary.getMediaItemAt(nextIndex));
    }
    private void step(){
        int configured=VeloraTransitionPolicy.seconds(prefs.getInt(VeloraTransitionPolicy.KEY,0));
        if(!allowed()||configured==0){cancel(true);return;}
        if(secondary!=null){
            if(configured!=seconds||!queueMatches()||preserveAlbum(from,to)||secondary.getPlayerError()!=null){cancel(true);return;}
            if((mixing||handoff)&&Math.abs(primary.getVolume()-lastVolume)>.005f){cancel(false);return;}
            if(handoff){
                if(primary.getCurrentMediaItemIndex()!=nextIndex){cancel(true);return;}
                if(primary.isPlaying()&&Math.abs(primary.getCurrentPosition()-secondary.getCurrentPosition())<350L){
                    cancel(true);return;
                }
                if(SystemClock.elapsedRealtime()-handoffAt>1800L||!secondary.isPlaying())cancel(true);
                return;
            }
            if(primary.getCurrentMediaItemIndex()!=fromIndex){
                if(mixing&&primary.getCurrentMediaItemIndex()==nextIndex&&secondary.isPlaying())beginHandoff();
                else cancel(true);
                return;
            }
            if(!primary.isPlaying()){cancel(true);return;}
            long duration=primary.getDuration(), position=primary.getCurrentPosition(), remaining=duration-position;
            if(!mixing){
                if(remaining>seconds*1000L+8000L||remaining<450L){cancel(true);return;}
                if(secondary.getPlaybackState()!=Player.STATE_READY)return;
                if(!VeloraTransitionPolicy.eligible(duration,secondary.getDuration(),seconds)){cancel(true);return;}
                if(remaining<=seconds*1000L){
                    baseVolume=primary.getVolume();lastVolume=baseVolume;
                    fadeStart=position;fadeLength=Math.max(1L,remaining);mixing=true;
                    secondary.setVolume(0f);secondary.play();
                }
                return;
            }
            if(!secondary.isPlaying()){
                if(secondary.getPlaybackState()!=Player.STATE_READY||position-fadeStart>500L)cancel(true);
                return;
            }
            float fraction=VeloraTransitionPolicy.fraction(position,fadeStart,fadeLength);
            setPrimary(VeloraTransitionPolicy.outgoing(baseVolume,fraction));
            secondary.setVolume(VeloraTransitionPolicy.incoming(baseVolume,fraction));
            if(remaining<=100L||fraction>=.99f)beginHandoff();
            return;
        }
        if(!primary.isPlaying()||SystemClock.elapsedRealtime()<retryAfter)return;
        int index=primary.getCurrentMediaItemIndex(), next=primary.getNextMediaItemIndex();
        if(next==C.INDEX_UNSET||next==index)return;
        MediaItem first=primary.getCurrentMediaItem(), second=primary.getMediaItemAt(next);
        if(!local(first)||!local(second)||first.equals(second)||preserveAlbum(first,second))return;
        long duration=primary.getDuration(),remaining=duration-primary.getCurrentPosition();
        if(duration<configured*2000L+1000L||remaining<450L||remaining>configured*1000L+8000L)return;
        from=first;to=second;fromIndex=index;nextIndex=next;seconds=configured;
        secondaryDsp=new VeloraDspProcessor(context);
        final VeloraDspProcessor decoderDsp=secondaryDsp;
        DefaultRenderersFactory renderers=new DefaultRenderersFactory(context){
            @Override protected AudioSink buildAudioSink(Context c,boolean floatOutput,boolean playbackParams){
                return new DefaultAudioSink.Builder(c).setEnableFloatOutput(floatOutput)
                    .setEnableAudioTrackPlaybackParams(playbackParams)
                    .setAudioProcessors(new AudioProcessor[]{decoderDsp}).build();
            }
        };
        secondary=new ExoPlayer.Builder(context,renderers)
            .setAudioAttributes(new AudioAttributes.Builder().setUsage(C.USAGE_MEDIA)
                .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC).build(),false)
            .setHandleAudioBecomingNoisy(true).build();
        secondary.setVolume(0f);secondary.setMediaItem(second);secondary.prepare();
    }
    private void setPrimary(float value){
        lastVolume=value;primary.setVolume(value);
    }
    private void beginHandoff(){
        handoff=true;handoffAt=SystemClock.elapsedRealtime();seekPosition=secondary.getCurrentPosition();
        setPrimary(0f);secondary.setVolume(baseVolume);
        ownSeek=true;
        try{primary.seekTo(nextIndex,seekPosition);}finally{ownSeek=false;}
    }
    @Override public void onPositionDiscontinuity(Player.PositionInfo oldPosition,Player.PositionInfo newPosition,int reason){
        if(secondary==null||ownSeek)return;
        if(reason==Player.DISCONTINUITY_REASON_AUTO_TRANSITION&&mixing&&!handoff
                &&newPosition.mediaItemIndex==nextIndex&&secondary.isPlaying()){
            beginHandoff();return;
        }
        if(reason==Player.DISCONTINUITY_REASON_SEEK&&handoff&&newPosition.mediaItemIndex==nextIndex
                &&Math.abs(newPosition.positionMs-seekPosition)<200L)return;
        cancel(true);
    }
    @Override public void onPlayWhenReadyChanged(boolean ready,int reason){if(!ready)cancel(true);}
    @Override public void onShuffleModeEnabledChanged(boolean enabled){if(enabled)cancel(true);}
    @Override public void onRepeatModeChanged(int mode){if(mode==Player.REPEAT_MODE_ONE)cancel(true);}
    @Override public void onTimelineChanged(androidx.media3.common.Timeline timeline,int reason){if(secondary!=null&&!queueMatches())cancel(true);}
    @Override public void onTimelineChanged(androidx.media3.common.Timeline timeline,int reason){
        if(secondary!=null&&!queueMatches())cancel(true);
    }
    @Override public void onShuffleModeEnabledChanged(boolean enabled){if(enabled)cancel(true);}
    @Override public void onRepeatModeChanged(int mode){if(mode==Player.REPEAT_MODE_ONE)cancel(true);}
    @Override public void onPlaybackSuppressionReasonChanged(int reason){if(reason!=Player.PLAYBACK_SUPPRESSION_REASON_NONE)cancel(true);}
    @Override public void onPlaybackParametersChanged(androidx.media3.common.PlaybackParameters p){if(!allowed())cancel(true);}
    @Override public void onPlayerError(androidx.media3.common.PlaybackException error){cancel(true);}
    void cancel(boolean restore){
        if(secondary==null&&secondaryDsp==null)return;
        retryAfter=SystemClock.elapsedRealtime()+2000L;
        boolean wasMixing=mixing||handoff;
        ExoPlayer old=secondary;secondary=null;mixing=false;handoff=false;from=null;to=null;fromIndex=-1;nextIndex=-1;
        // Mute the old decoder first, restore the primary before potentially blocking release.
        if(old!=null)old.setVolume(0f);
        if(wasMixing&&restore&&Math.abs(primary.getVolume()-lastVolume)<=.005f)primary.setVolume(baseVolume);
        if(old!=null)old.release();
        if(secondaryDsp!=null){secondaryDsp.close();secondaryDsp=null;}
    }
    @Override public void close(){closed=true;handler.removeCallbacks(tick);primary.removeListener(this);cancel(true);}
}
