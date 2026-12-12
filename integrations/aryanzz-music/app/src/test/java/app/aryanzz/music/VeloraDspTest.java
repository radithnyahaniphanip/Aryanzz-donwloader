package app.aryanzz.music;
import org.junit.Test;
import static org.junit.Assert.*;
public class VeloraDspTest {
    @Test public void defaultsAndLimits() {
        assertFalse(VeloraDsp.Settings.decode("invalid").enabled);
        int[] g=new int[10];g[0]=999;g[9]=-999;
        VeloraDsp.Settings s=new VeloraDsp.Settings(true,g,999);
        assertEquals(120,s.gain(0));assertEquals(-120,s.gain(9));assertEquals(200,s.width);
        assertEquals(s.encode(),VeloraDsp.Settings.decode(s.encode()).encode());
        g[0]=0;assertEquals(120,s.gain(0));
    }
    @Test public void bypassIsExact() {
        VeloraDsp d=new VeloraDsp(48000,2,new VeloraDsp.Settings(true,null,100));
        double[] f={.37,-.29};d.process(f);
        assertTrue(d.bypass());assertArrayEquals(new double[]{.37,-.29},f,0);
    }
    @Test public void stereoWidthMono() {
        VeloraDsp d=new VeloraDsp(48000,2,new VeloraDsp.Settings(true,null,0));
        double[] f={1,-1};
        for(int i=0;i<300;i++){f[0]=1;f[1]=-1;d.process(f);}
        assertEquals(0,f[0],1e-9);assertEquals(0,f[1],1e-9);
    }
    @Test public void boostedSignalFiniteAndChannelIsolation() {
        int[] g=new int[10];java.util.Arrays.fill(g,120);
        VeloraDsp d=new VeloraDsp(48000,2,new VeloraDsp.Settings(true,g,100));
        double[] f=new double[2];
        for(int i=0;i<48000;i++){f[0]=Math.sin(i*2*Math.PI*1000/48000);f[1]=0;d.process(f);
            assertTrue(Double.isFinite(f[0]));assertTrue(Math.abs(f[0])<=1);assertEquals(0,f[1],1e-9);}
    }
    @Test public void normalizationChangesLoudAudioGradually() {
        VeloraDsp d=new VeloraDsp(48000,1,new VeloraDsp.Settings(true,null,100,true));
        double[] f={.8};
        for(int i=0;i<96000;i++){f[0]=.8;d.process(f);}
        assertTrue(f[0]>.35 && f[0]<.6);
        assertTrue(VeloraDsp.Settings.decode(new VeloraDsp.Settings(true,null,100,true).encode()).soundCheck);
    }
    @Test public void normalizationLimitsTransientWithoutChangingStereoBalance() {
        VeloraDsp d=new VeloraDsp(48000,2,new VeloraDsp.Settings(true,null,100,true));
        double[] f=new double[2];
        for(int i=0;i<96000;i++){f[0]=.02;f[1]=.01;d.process(f);}
        assertTrue(f[0]>.035);
        f[0]=.9;f[1]=.45;d.process(f);
        assertEquals(1.0,f[0],1e-9);
        assertEquals(.5,f[1],1e-9);
    }
    @Test public void vocalFocusReducesStereoCentreAndKeepsNeutralSettings() {
        VeloraDsp d=new VeloraDsp(48000,2,new VeloraDsp.Settings(true,null,100,false,-100));
        double[] f=new double[2];double energy=0;
        for(int i=0;i<48000;i++){f[0]=f[1]=.5*Math.sin(i*2*Math.PI*2000/48000);d.process(f);if(i>=24000)energy+=f[0]*f[0];}
        assertTrue(energy/24000<.01);
        assertEquals(-100,VeloraDsp.Settings.decode(new VeloraDsp.Settings(true,null,100,false,-100).encode()).vocalFocus);
        assertEquals(0,VeloraDsp.Settings.decode("1,100,0,0,0,0,0,0,0,0,0,0,0").vocalFocus);
    }
    @Test public void cutChangesAudioAndLowRateStable() {
        int[] g=new int[10];g[5]=-120;
        VeloraDsp d=new VeloraDsp(48000,1,new VeloraDsp.Settings(true,g,100));
        double[] f=new double[1];double sum=0;
        for(int i=0;i<48000;i++){f[0]=Math.sin(i*2*Math.PI*1000/48000);d.process(f);if(i>24000)sum+=f[0]*f[0];}
        assertTrue(sum/24000<.05);
        g[9]=120;
        VeloraDsp low=new VeloraDsp(8000,1,new VeloraDsp.Settings(true,g,100));
        for(int i=0;i<1000;i++){f[0]=.4;low.process(f);assertTrue(Double.isFinite(f[0]));}
    }
}
