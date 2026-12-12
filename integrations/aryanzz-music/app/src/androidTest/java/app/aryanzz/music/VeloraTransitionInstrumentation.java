package app.aryanzz.music;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
import androidx.media3.common.MediaItem;
import androidx.media3.common.Player;
import androidx.media3.exoplayer.ExoPlayer;
import java.io.DataOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.lang.reflect.Field;
import java.util.Arrays;
import java.util.concurrent.Callable;
import java.util.concurrent.atomic.AtomicReference;

/** Exercises actual local decoders, not physical audio output or sample-accurate gap measurement. */
public final class VeloraTransitionInstrumentation extends Instrumentation {
    private ExoPlayer primary;
    private VeloraNativeCrossfade transition;
    private SharedPreferences prefs;
    @Override public void onCreate(Bundle args){super.onCreate(args);start();}
    @Override public void onStart(){
        Bundle report=new Bundle();int result=Activity.RESULT_CANCELED;
        try{
            Context context=getTargetContext();
            MediaItem a=tone(context,"a",440),b=tone(context,"b",660);
            prefs=context.getSharedPreferences("velora_transition_qa",Context.MODE_PRIVATE);
            prefs.edit().putInt(VeloraTransitionPolicy.KEY,3).commit();
            Field field=VeloraNativeCrossfade.class.getDeclaredField("secondary");field.setAccessible(true);
            ui(()->{primary=new ExoPlayer.Builder(context).build();primary.setVolume(.8f);
                transition=new VeloraNativeCrossfade(context,primary,prefs,()->false);
                primary.setMediaItems(Arrays.asList(a,b));primary.prepare();primary.play();return null;});
            await(()->ui(()->{
                ExoPlayer secondary=(ExoPlayer)field.get(transition);
                return secondary!=null&&primary.isPlaying()&&secondary.isPlaying()
                    &&primary.getCurrentMediaItemIndex()==0&&primary.getVolume()<.7f&&primary.getVolume()>.1f
                    &&secondary.getVolume()>.1f&&secondary.getCurrentPosition()>200L;
            }),15000,"two local decoders overlapping");
            await(()->ui(()->primary.getCurrentMediaItemIndex()==1&&primary.isPlaying()
                &&primary.getCurrentPosition()>2000&&field.get(transition)==null&&Math.abs(primary.getVolume()-.8f)<.01f),
                12000,"primary queue handoff and restored volume");
            // Pause during real overlap: both decoders must stop and user volume must be restored.
            ui(()->{primary.setMediaItems(Arrays.asList(a,b),0,3000L);primary.prepare();primary.play();return null;});
            await(()->ui(()->{
                ExoPlayer second=(ExoPlayer)field.get(transition);
                return second!=null&&second.isPlaying()&&primary.getCurrentMediaItemIndex()==0&&second.getVolume()>.1f;
            }),12000,"overlap before pause");
            ui(()->{primary.pause();return null;});
            await(()->ui(()->!primary.isPlaying()&&field.get(transition)==null&&Math.abs(primary.getVolume()-.8f)<.01f),
                3000,"pause releases incoming decoder");
            // Manual next during overlap must discard the independent decoder and keep the selected item.
            ui(()->{primary.setMediaItems(Arrays.asList(a,b),0,3000L);primary.prepare();primary.play();return null;});
            await(()->ui(()->{
                ExoPlayer second=(ExoPlayer)field.get(transition);
                return second!=null&&second.isPlaying()&&primary.getCurrentMediaItemIndex()==0&&second.getVolume()>.1f;
            }),12000,"overlap before manual next");
            ui(()->{primary.seekTo(1,0);return null;});
            await(()->ui(()->primary.getCurrentMediaItemIndex()==1&&primary.isPlaying()&&field.get(transition)==null
                &&Math.abs(primary.getVolume()-.8f)<.01f),5000,"manual next releases incoming decoder");
            // Verify pause cancels both decoders and restores volume.
            ui(()->{primary.setMediaItems(Arrays.asList(a,b),0,4000L);primary.prepare();primary.play();return null;});
            await(()->ui(()->{
                ExoPlayer secondary=(ExoPlayer)field.get(transition);
                return secondary!=null&&secondary.isPlaying()&&primary.getVolume()<.7f;
            }),12000,"second overlap before pause");
            ui(()->{primary.pause();return null;});
            await(()->ui(()->field.get(transition)==null&&!primary.isPlaying()&&Math.abs(primary.getVolume()-.8f)<.01f),
                5000,"pause releases secondary and restores gain");
            // Preserve an album even with a configured crossfade.
            androidx.media3.common.MediaMetadata album=new androidx.media3.common.MediaMetadata.Builder()
                .setAlbumTitle("Synthetic live album").setArtist("Synthetic QA").build();
            MediaItem aa=a.buildUpon().setMediaMetadata(album).build(),bb=b.buildUpon().setMediaMetadata(album).build();
            ui(()->{prefs.edit().putBoolean(VeloraTransitionPolicy.KEEP_ALBUM,true).apply();
                primary.setMediaItems(Arrays.asList(aa,bb),0,3500L);primary.prepare();primary.play();return null;});
            long albumEnd=SystemClock.elapsedRealtime()+10000;
            boolean reachedNext=false;
            do{
                reachedNext=ui(()->{
                    if(field.get(transition)!=null)throw new AssertionError("Album overlap unexpectedly created");
                    return primary.getCurrentMediaItemIndex()==1&&primary.isPlaying()&&primary.getCurrentPosition()>300;
                });
                if(reachedNext)break;SystemClock.sleep(50);
            }while(SystemClock.elapsedRealtime()<albumEnd);
            if(!reachedNext)throw new AssertionError("Album queue did not advance");
            // Crossfade off: confirm automatic queue continuity independently; this is not PCM gap measurement.
            ui(()->{prefs.edit().putInt(VeloraTransitionPolicy.KEY,0).apply();
                primary.setMediaItems(Arrays.asList(a,b),0,6500L);primary.prepare();primary.play();return null;});
            await(()->ui(()->primary.getCurrentMediaItemIndex()==0&&primary.isPlaying()),8000,"normal queue starts");
            long start=SystemClock.elapsedRealtime();
            await(()->ui(()->primary.getCurrentMediaItemIndex()==1&&primary.isPlaying()
                &&primary.getCurrentPosition()>300&&field.get(transition)==null),8000,"normal next item");
            long elapsed=SystemClock.elapsedRealtime()-start;
            report.putString("stream","PASS native local crossfade: concurrent decoder playback, queue handoff, volume restoration, pause and manual-next cancellation; normal next track advanced in "+elapsed+" ms (playhead, not PCM gap measurement).\n");
            // Fresh player and an observational PCM processor: verify the two source WAVs
            // arrive at the audio sink in exact order, without inserted or discarded PCM.
            ui(()->{transition.close();transition=null;primary.release();primary=null;return null;});
            PcmBoundaryProbe probe=new PcmBoundaryProbe();
            ui(()->{
                androidx.media3.exoplayer.DefaultRenderersFactory renderers=new androidx.media3.exoplayer.DefaultRenderersFactory(context){
                    @Override protected androidx.media3.exoplayer.audio.AudioSink buildAudioSink(Context c,boolean floatOutput,boolean playbackParams){
                        return new androidx.media3.exoplayer.audio.DefaultAudioSink.Builder(c)
                            .setEnableFloatOutput(false)
                            .setAudioProcessors(new androidx.media3.common.audio.AudioProcessor[]{probe}).build();
                    }
                };
                primary=new ExoPlayer.Builder(context,renderers).build();
                primary.setMediaItems(Arrays.asList(a,b));primary.prepare();primary.play();return null;
            });
            await(()->ui(()->primary.getPlaybackState()==Player.STATE_ENDED),30000,"PCM boundary playback completes");
            if(probe.samples!=256000L||probe.mismatches!=0L||probe.badFormat)
                throw new AssertionError("PCM boundary mismatch: samples="+probe.samples+", differences="+probe.mismatches+", format="+probe.badFormat);
            report.putString("stream",report.getString("stream")+"PASS exact decoded PCM sequence: 256000 samples, zero inserted/dropped/changed samples at source boundary; hardware timing not measured.\n");
            result=Activity.RESULT_OK;
        }catch(Throwable error){report.putString("stream","FAIL native transition: "+android.util.Log.getStackTraceString(error));}
        finally{
            try{ui(()->{if(transition!=null)transition.close();if(primary!=null)primary.release();return null;});}catch(Throwable ignored){}
            if(prefs!=null)prefs.edit().clear().apply();
            finish(result,report);
        }
    }
    @androidx.media3.common.util.UnstableApi
    private static final class PcmBoundaryProbe implements androidx.media3.common.audio.AudioProcessor{
        private AudioFormat pending=AudioFormat.NOT_SET;
        private java.nio.ByteBuffer output=EMPTY_BUFFER;
        private boolean ended;
        volatile long samples,mismatches;
        volatile boolean badFormat;
        @Override public AudioFormat configure(AudioFormat in){
            if(in.sampleRate!=16000||in.channelCount!=1||in.encoding!=androidx.media3.common.C.ENCODING_PCM_16BIT){
                badFormat=true;pending=AudioFormat.NOT_SET;
            }else pending=in;
            return pending;
        }
        @Override public boolean isActive(){return pending!=AudioFormat.NOT_SET;}
        @Override public void queueInput(java.nio.ByteBuffer input){
            java.nio.ByteBuffer read=input.duplicate().order(java.nio.ByteOrder.nativeOrder());
            while(read.remaining()>=2){
                long n=samples;
                int hz=n<128000?440:660;
                long i=n<128000?n:n-128000;
                short expected=(short)(2600*Math.sin(2*Math.PI*i*hz/16000));
                short actual=read.getShort();
                if(n>=256000||actual!=expected)mismatches++;
                samples=n+1;
            }
            if(read.hasRemaining())badFormat=true;
            output=input.slice().order(java.nio.ByteOrder.nativeOrder());
            input.position(input.limit());
        }
        @Override public void queueEndOfStream(){ended=true;}
        @Override public java.nio.ByteBuffer getOutput(){java.nio.ByteBuffer result=output;output=EMPTY_BUFFER;return result;}
        @Override public boolean isEnded(){return ended&&!output.hasRemaining();}
        @Override public void flush(){ended=false;output=EMPTY_BUFFER;}
        @Override public void reset(){flush();pending=AudioFormat.NOT_SET;}
    }
    private MediaItem tone(Context context,String id,int hz)throws Exception{
        int rate=16000,samples=rate*8;
        File file=new File(context.getFilesDir(),"transition-"+id+".wav");
        try(DataOutputStream out=new DataOutputStream(new FileOutputStream(file))){
            out.writeBytes("RIFF");out.writeInt(Integer.reverseBytes(36+samples*2));
            out.writeBytes("WAVEfmt ");out.writeInt(Integer.reverseBytes(16));
            out.writeShort(Short.reverseBytes((short)1));out.writeShort(Short.reverseBytes((short)1));
            out.writeInt(Integer.reverseBytes(rate));out.writeInt(Integer.reverseBytes(rate*2));
            out.writeShort(Short.reverseBytes((short)2));out.writeShort(Short.reverseBytes((short)16));
            out.writeBytes("data");out.writeInt(Integer.reverseBytes(samples*2));
            for(int i=0;i<samples;i++)out.writeShort(Short.reverseBytes((short)(2600*Math.sin(2*Math.PI*i*hz/rate))));
        }
        return new MediaItem.Builder().setMediaId("local:transition-"+id).setUri(Uri.fromFile(file)).build();
    }
    private <T>T ui(Callable<T> call)throws Exception{
        AtomicReference<T> value=new AtomicReference<>();AtomicReference<Throwable> error=new AtomicReference<>();
        runOnMainSync(()->{try{value.set(call.call());}catch(Throwable e){error.set(e);}});
        if(error.get()!=null)throw new RuntimeException(error.get());return value.get();
    }
    private static void await(Callable<Boolean> check,long timeout,String label)throws Exception{
        long end=SystemClock.elapsedRealtime()+timeout;
        do{if(check.call())return;SystemClock.sleep(50);}while(SystemClock.elapsedRealtime()<end);
        throw new AssertionError("Timed out: "+label);
    }
}
