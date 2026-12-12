package app.aryanzz.music;

import org.junit.Test;
import static org.junit.Assert.*;

public class VeloraParametricEqTest {
    private static final int RATE=48000;
    private static VeloraDsp.Settings enabled(){return new VeloraDsp.Settings(true,new int[10],100);}
    @Test public void parsesOriginalAutoEqAndIgnoresDisabledFilters(){
        VeloraParametricEq p=VeloraParametricEq.parse("Preamp: -5.5 dB\nFilter 1: ON LS Fc 105 Hz Gain 4.5 dB Q 0.7\nFilter 2: OFF PK Fc 300 Hz Gain 1 dB Q 2\nFilter 3: ON HS Fc 8000 Hz Gain -2 dB Q 0.7");
        assertEquals(-5.5,p.preamp,0);
        assertEquals(2,p.bands.size());
        assertEquals("LS",p.bands.get(0).type);
        assertEquals(105,p.bands.get(0).hz,0);
        assertEquals(.7,p.bands.get(0).q,0);
        assertEquals("HS",p.bands.get(1).type);
    }
    @Test public void invalidProfilesFailClosed(){
        for(String raw:new String[]{"", "Filter 1: ON PK Fc 1000 Hz Gain NaN dB Q 1",
            "Filter 1: ON PK Fc 1000 Hz Gain 1 dB Q 0",
            "Filter 1: ON PK Fc 1000 Hz Gain 1 dB Q 1\nFilter 1: ON PK Fc 2000 Hz Gain 1 dB Q 1",
            "Filter 1: ON NOTCH Fc 1000 Hz Gain -1 dB Q 1",
            "Filter 1: OFF PK Fc 1000 Hz Gain 1 dB Q 1"}){
            assertNull(VeloraParametricEq.decode(raw));
        }
    }
    private static double rms(VeloraDsp dsp,double hz){
        double energy=0;double[] frame={0,0};
        for(int i=0;i<RATE;i++){
            frame[0]=.1*Math.sin(2*Math.PI*hz*i/RATE);frame[1]=0;
            dsp.process(frame);
            assertTrue(Double.isFinite(frame[0]));
            assertEquals(0,frame[1],1e-9);
            if(i>=RATE/2)energy+=frame[0]*frame[0];
        }
        return Math.sqrt(energy/(RATE/2));
    }
    @Test public void peakingFilterActuallyCutsItsCenter(){
        VeloraParametricEq p=VeloraParametricEq.parse("Filter 1: ON PK Fc 1000 Hz Gain -12 dB Q 4");
        double center=rms(new VeloraDsp(RATE,2,enabled(),p),1000);
        double off=rms(new VeloraDsp(RATE,2,enabled(),p),200);
        assertTrue(center<off*.35);
    }
    @Test public void shelvesActuallyChangeLowAndHighFrequencyResponse(){
        VeloraParametricEq low=VeloraParametricEq.parse("Filter 1: ON LS Fc 200 Hz Gain -12 dB Q 0.707");
        assertTrue(rms(new VeloraDsp(RATE,2,enabled(),low),50)<.4*rms(new VeloraDsp(RATE,2,enabled(),low),2000));
        VeloraParametricEq high=VeloraParametricEq.parse("Filter 1: ON HS Fc 4000 Hz Gain -12 dB Q 0.707");
        assertTrue(rms(new VeloraDsp(RATE,2,enabled(),high),12000)<.4*rms(new VeloraDsp(RATE,2,enabled(),high),200));
    }
    @Test public void disabledDspBypassesEvenWithStoredProfile(){
        VeloraParametricEq p=VeloraParametricEq.parse("Filter 1: ON PK Fc 1000 Hz Gain -12 dB Q 4");
        VeloraDsp dsp=new VeloraDsp(RATE,2,new VeloraDsp.Settings(false,new int[10],100),p);
        assertTrue(dsp.bypass());
        double[] frame={.23,-.19};dsp.process(frame);
        assertArrayEquals(new double[]{.23,-.19},frame,0);
    }
    @Test public void negativePreampIsAppliedAndUnsupportedHighBandIsSkipped(){
        VeloraParametricEq p=VeloraParametricEq.parse("Preamp: -6 dB\nFilter 1: ON PK Fc 30000 Hz Gain 0 dB Q 1");
        double baseline=rms(new VeloraDsp(RATE,2,enabled()),1000);
        double reduced=rms(new VeloraDsp(RATE,2,enabled(),p),1000);
        assertEquals(Math.pow(10,-6/20.0),reduced/baseline,.001);
    }
}
