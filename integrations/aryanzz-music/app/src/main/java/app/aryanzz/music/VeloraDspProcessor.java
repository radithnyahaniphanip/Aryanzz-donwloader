package app.aryanzz.music;

import android.content.Context;
import android.content.SharedPreferences;
import androidx.media3.common.C;
import androidx.media3.common.audio.AudioProcessor;
import androidx.media3.common.util.UnstableApi;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/** Software DSP in the native PCM sink, after the existing lyrics capture processor. */
@UnstableApi
final class VeloraDspProcessor implements AudioProcessor, SharedPreferences.OnSharedPreferenceChangeListener {
    static final String KEY = "velora_software_dsp_v1";
    private final SharedPreferences prefs;
    private volatile VeloraDsp.Settings settings;
    private VeloraDsp.Settings applied;
    private VeloraDsp dsp;
    private AudioFormat pending=AudioFormat.NOT_SET, format=AudioFormat.NOT_SET;
    private ByteBuffer output=EMPTY_BUFFER, storage=EMPTY_BUFFER;
    private boolean ended;
    private double[] frame=new double[0];
    VeloraDspProcessor(Context context) {
        prefs=context.getSharedPreferences("aryanzz_music_local_v1",Context.MODE_PRIVATE);
        settings=VeloraDsp.Settings.decode(prefs.getString(KEY,""));
        prefs.registerOnSharedPreferenceChangeListener(this);
    }
    @Override public void onSharedPreferenceChanged(SharedPreferences p,String key) {
        if(KEY.equals(key)) settings=VeloraDsp.Settings.decode(p.getString(KEY,""));
    }
    void close() { prefs.unregisterOnSharedPreferenceChangeListener(this); }
    @Override public AudioFormat configure(AudioFormat in) {
        pending=(in.channelCount>=1&&in.channelCount<=8&&in.sampleRate>=8000&&in.sampleRate<=384000
            &&(in.encoding==C.ENCODING_PCM_16BIT||in.encoding==C.ENCODING_PCM_FLOAT))?in:AudioFormat.NOT_SET;
        return pending;
    }
    @Override public boolean isActive(){return pending!=AudioFormat.NOT_SET;}
    @Override public void queueInput(ByteBuffer input){
        if(!input.hasRemaining())return;
        VeloraDsp.Settings current=settings;
        if(applied!=current||dsp==null){applied=current;dsp=new VeloraDsp(format.sampleRate,format.channelCount,current);}
        int bytes=format.encoding==C.ENCODING_PCM_FLOAT?4:2;
        int frameBytes=bytes*format.channelCount;
        if(dsp.bypass()||frameBytes<=0||input.remaining()%frameBytes!=0){
            output=input.slice().order(ByteOrder.nativeOrder());input.position(input.limit());return;
        }
        int size=input.remaining();
        if(storage.capacity()<size)storage=ByteBuffer.allocateDirect(size).order(ByteOrder.nativeOrder());
        else storage.clear();
        ByteBuffer src=input.duplicate().order(ByteOrder.nativeOrder());
        while(src.remaining()>=frameBytes){
            for(int c=0;c<frame.length;c++)frame[c]=bytes==4?VeloraDsp.clamp(src.getFloat()):src.getShort()/32768.0;
            dsp.process(frame);
            for(double x:frame)if(bytes==4)storage.putFloat((float)x);
                else storage.putShort((short)Math.max(-32768,Math.min(32767,Math.round(x*32768))));
        }
        input.position(input.limit());storage.flip();output=storage;
    }
    @Override public void queueEndOfStream(){ended=true;}
    @Override public ByteBuffer getOutput(){ByteBuffer out=output;output=EMPTY_BUFFER;return out;}
    @Override public boolean isEnded(){return ended&&!output.hasRemaining();}
    @Override public void flush(){output=EMPTY_BUFFER;ended=false;format=pending;applied=null;dsp=null;frame=new double[Math.max(0,format.channelCount)];}
    @Override public void reset(){pending=AudioFormat.NOT_SET;flush();storage=EMPTY_BUFFER;}
}
