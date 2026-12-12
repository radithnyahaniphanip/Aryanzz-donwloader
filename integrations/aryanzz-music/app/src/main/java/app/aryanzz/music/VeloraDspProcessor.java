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
    private volatile VeloraParametricEq profile;
    private VeloraParametricEq appliedProfile;
    private VeloraDsp dsp;
    private AudioFormat pending=AudioFormat.NOT_SET, format=AudioFormat.NOT_SET;
    private ByteBuffer output=EMPTY_BUFFER, storage=EMPTY_BUFFER;
    private boolean ended;
    private double[] frame=new double[0];
    VeloraDspProcessor(Context context) {
        prefs=context.getSharedPreferences("aryanzz_music_local_v1",Context.MODE_PRIVATE);
        settings=VeloraDsp.Settings.decode(prefs.getString(KEY,""));
        profile=VeloraParametricEq.decode(prefs.getString(VeloraParametricEq.KEY,""));
        prefs.registerOnSharedPreferenceChangeListener(this);
    }
    @Override public void onSharedPreferenceChanged(SharedPreferences p,String key) {
        if(KEY.equals(key)) settings=VeloraDsp.Settings.decode(p.getString(KEY,""));
        if(VeloraParametricEq.KEY.equals(key)) profile=VeloraParametricEq.decode(p.getString(VeloraParametricEq.KEY,""));
    }
    void close() { prefs.unregisterOnSharedPreferenceChangeListener(this); }
    @Override public AudioFormat configure(AudioFormat in) {
        pending=(in.channelCount>=1&&in.channelCount<=8&&in.sampleRate>=8000&&in.sampleRate<=384000
            &&(in.encoding==C.ENCODING_PCM_16BIT||in.encoding==C.ENCODING_PCM_FLOAT||in.encoding==C.ENCODING_PCM_24BIT||in.encoding==C.ENCODING_PCM_32BIT))?in:AudioFormat.NOT_SET;
        return pending;
    }
    @Override public boolean isActive(){return pending!=AudioFormat.NOT_SET;}
    @Override public void queueInput(ByteBuffer input){
        if(!input.hasRemaining())return;
        VeloraDsp.Settings current=settings;
        VeloraParametricEq currentProfile=profile;
        if(applied!=current||appliedProfile!=currentProfile||dsp==null){applied=current;appliedProfile=currentProfile;dsp=new VeloraDsp(format.sampleRate,format.channelCount,current,currentProfile);}
        int bytes=format.encoding==C.ENCODING_PCM_24BIT?3:format.encoding==C.ENCODING_PCM_16BIT?2:4;
        int frameBytes=bytes*format.channelCount;
        if(dsp.bypass()||frameBytes<=0||input.remaining()%frameBytes!=0){
            output=input.slice().order(ByteOrder.nativeOrder());input.position(input.limit());return;
        }
        int size=input.remaining();
        if(storage.capacity()<size)storage=ByteBuffer.allocateDirect(size).order(ByteOrder.nativeOrder());
        else storage.clear();
        ByteBuffer src=input.duplicate().order(ByteOrder.nativeOrder());
        while(src.remaining()>=frameBytes){
            for(int c=0;c<frame.length;c++)frame[c]=readSample(src,format.encoding);
            dsp.process(frame);
            for(double x:frame)writeSample(storage,format.encoding,x);
        }
        input.position(input.limit());storage.flip();output=storage;
    }
    static double readSample(ByteBuffer b,int encoding) {
        if(encoding==C.ENCODING_PCM_FLOAT)return VeloraDsp.clamp(b.getFloat());
        if(encoding==C.ENCODING_PCM_32BIT)return b.getInt()/2147483648.0;
        if(encoding==C.ENCODING_PCM_24BIT)return ((b.get()&255)|((b.get()&255)<<8)|(b.get()<<16))/8388608.0;
        return b.getShort()/32768.0;
    }
    static void writeSample(ByteBuffer b,int encoding,double x) {
        x=VeloraDsp.clamp(x);
        if(encoding==C.ENCODING_PCM_FLOAT)b.putFloat((float)x);
        else if(encoding==C.ENCODING_PCM_32BIT)b.putInt((int)Math.max(-2147483648L,Math.min(2147483647L,Math.round(x*2147483648.0))));
        else if(encoding==C.ENCODING_PCM_24BIT){
            int v=(int)Math.max(-8388608L,Math.min(8388607L,Math.round(x*8388608.0)));
            b.put((byte)v).put((byte)(v>>8)).put((byte)(v>>16));
        }else b.putShort((short)Math.max(-32768,Math.min(32767,Math.round(x*32768))));
    }
    @Override public void queueEndOfStream(){ended=true;}
    @Override public ByteBuffer getOutput(){ByteBuffer out=output;output=EMPTY_BUFFER;return out;}
    @Override public boolean isEnded(){return ended&&!output.hasRemaining();}
    @Override public void flush(){output=EMPTY_BUFFER;ended=false;format=pending;applied=null;appliedProfile=null;dsp=null;frame=new double[Math.max(0,format.channelCount)];}
    @Override public void reset(){pending=AudioFormat.NOT_SET;flush();storage=EMPTY_BUFFER;}
}
