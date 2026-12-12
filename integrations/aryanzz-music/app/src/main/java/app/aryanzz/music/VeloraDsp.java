package app.aryanzz.music;

/** Original ten-band PCM equalizer and stereo-width DSP, inspired by Lirava's feature set.
 * No external audio service or codec is involved. Gains are expressed in tenths of a dB.
 * The conservative headroom protects against boosted bands; final saturation is a safety net.
 */
final class VeloraDsp {
    static final int[] FREQUENCIES = {31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000};
    static final int MAX_GAIN = 120;
    static final class Settings {
        final boolean enabled;
        private final int[] gains;
        final int width;
        final boolean soundCheck;
        final int vocalFocus;
        Settings(boolean enabled, int[] gains, int width) { this(enabled,gains,width,false); }
        Settings(boolean enabled, int[] gains, int width, boolean soundCheck) { this(enabled,gains,width,soundCheck,0); }
        Settings(boolean enabled, int[] gains, int width, boolean soundCheck, int vocalFocus) {
            this.vocalFocus=Math.max(-100,Math.min(100,vocalFocus));
            this.soundCheck=soundCheck;
            this.enabled = enabled;
            this.gains = new int[10];
            if (gains != null) for (int i = 0; i < Math.min(10, gains.length); i++)
                this.gains[i] = Math.max(-MAX_GAIN, Math.min(MAX_GAIN, gains[i]));
            this.width = Math.max(0, Math.min(200, width));
        }
        int gain(int i) { return gains[i]; }
        int[] copyGains() { return gains.clone(); }
        static Settings decode(String raw) {
            int[] gains = new int[10];
            if (raw == null || raw.length() > 180) return new Settings(false, gains, 100);
            String[] p = raw.split(",", -1);
            if ((p.length != 12 && p.length != 13 && p.length != 14) || (!p[0].equals("0") && !p[0].equals("1")))
                return new Settings(false, gains, 100);
            try {
                for (int i = 0; i < 10; i++) gains[i] = Integer.parseInt(p[i + 2]);
                return new Settings(p[0].equals("1"), gains, Integer.parseInt(p[1]), p.length>=13 && "1".equals(p[12]),p.length==14?Integer.parseInt(p[13]):0);
            } catch (NumberFormatException e) { return new Settings(false, null, 100); }
        }
        String encode() {
            StringBuilder b = new StringBuilder(enabled ? "1" : "0").append(',').append(width);
            for (int g : gains) b.append(',').append(g);
            return b.append(',').append(soundCheck ? '1':'0').append(',').append(vocalFocus).toString();
        }
        boolean neutral() {
            if (!enabled) return true;
            if (width != 100 || soundCheck || vocalFocus != 0) return false;
            for (int g : gains) if (g != 0) return false;
            return true;
        }
    }
    private static final class Filter {
        final double b0,b1,b2,a1,a2;
        final double[] z1,z2;
        Filter(int rate, int channels, int frequency, int gain) {
            this(rate,channels,"PK",frequency,gain/10.0,1.4);
        }
        Filter(int rate,int channels,String type,double frequency,double gain,double q) {
            double a=Math.pow(10,gain/40.0), w=2*Math.PI*frequency/rate;
            double c=Math.cos(w), alpha=Math.sin(w)/(2*q), beta=2*Math.sqrt(a)*alpha;
            double n0,n1,n2,d0,d1,d2;
            if("LS".equals(type)){
                n0=a*((a+1)-(a-1)*c+beta); n1=2*a*((a-1)-(a+1)*c); n2=a*((a+1)-(a-1)*c-beta);
                d0=(a+1)+(a-1)*c+beta; d1=-2*((a-1)+(a+1)*c); d2=(a+1)+(a-1)*c-beta;
            } else if("HS".equals(type)){
                n0=a*((a+1)+(a-1)*c+beta); n1=-2*a*((a-1)+(a+1)*c); n2=a*((a+1)+(a-1)*c-beta);
                d0=(a+1)-(a-1)*c+beta; d1=2*((a-1)-(a+1)*c); d2=(a+1)-(a-1)*c-beta;
            } else {
                n0=1+alpha*a;n1=-2*c;n2=1-alpha*a;
                d0=1+alpha/a;d1=-2*c;d2=1-alpha/a;
            }
            b0=n0/d0;b1=n1/d0;b2=n2/d0;a1=d1/d0;a2=d2/d0;
            z1=new double[channels];z2=new double[channels];
        }
        double response(double w) {
            double c1=Math.cos(w),s1=Math.sin(w),c2=Math.cos(2*w),s2=Math.sin(2*w);
            double nr=b0+b1*c1+b2*c2,ni=-b1*s1-b2*s2;
            double dr=1+a1*c1+a2*c2,di=-a1*s1-a2*s2;
            return Math.sqrt((nr*nr+ni*ni)/Math.max(1e-20,dr*dr+di*di));
        }
        double sample(int c,double x) {
            double y=b0*x+z1[c]; z1[c]=b1*x-a1*y+z2[c]; z2[c]=b2*x-a2*y;
            return y;
        }
    }
    private final Filter[] filters;
    private final int channels;
    private final double headroom, width;
    private final boolean bypass;
    private int ramp=0;
    private final boolean soundCheck;
    private final double rise,fall,adjust;
    private final double vocalFocus,bassAlpha;
    private double bassMid1,bassMid2;
    private double rmsEnvelope=.16, normalizationGain=1;
    VeloraDsp(int rate,int channels,Settings settings) {
        this(rate,channels,settings,null);
    }
    VeloraDsp(int rate,int channels,Settings settings,VeloraParametricEq profile) {
        this.channels=channels;
        filters=new Filter[profile==null?10:profile.bands.size()];
        soundCheck=settings.enabled && settings.soundCheck;
        vocalFocus=channels==2?settings.vocalFocus/100.0:0;
        bassAlpha=1-Math.exp(-2*Math.PI*160/Math.max(1,rate));
        rise=1-Math.exp(-1.0/(Math.max(1,rate)*.1));
        fall=1-Math.exp(-1.0/(Math.max(1,rate)*.8));
        adjust=1-Math.exp(-1.0/(Math.max(1,rate)*.2));
        bypass=(!settings.enabled || (profile==null && settings.neutral())) || rate<8000 || rate>384000 || channels<1 || channels>8;
        width=channels==2 ? settings.width/100.0 : 1;
        double boost=0;
        if (!bypass && profile==null) for (int i=0;i<10;i++) {
            int g=settings.gain(i);
            if(g!=0 && FREQUENCIES[i]<rate*.45) {
                filters[i]=new Filter(rate,channels,FREQUENCIES[i],g);
                boost+=Math.max(0,g)/10.0;
            }
        }
        if(!bypass && profile!=null) for(int i=0;i<profile.bands.size();i++){
            VeloraParametricEq.Band band=profile.bands.get(i);
            if(band.gain!=0 && band.hz<rate*.45){
                filters[i]=new Filter(rate,channels,band.type,band.hz,band.gain,band.q);
                boost+=Math.abs(band.gain);
            }
        }
        double peak=1;
        if(boost>0) {
            // Estimate the combined cascade peak, including the exact band centres.
            for(int j=0;j<256;j++) {
                double hz=20*Math.pow(rate*.49/20,j/255.0);
                peak=Math.max(peak,responseAt(rate,hz));
            }
            for(int hz:FREQUENCIES) if(hz<rate*.45)peak=Math.max(peak,responseAt(rate,hz));
            if(profile!=null)for(VeloraParametricEq.Band band:profile.bands)if(band.hz<rate*.45)peak=Math.max(peak,responseAt(rate,band.hz));
            peak*=1.122; // about 1 dB additional safety margin
        }
        double safety=1/(peak*Math.max(1,width)*Math.max(1,1+Math.max(0,vocalFocus)*.75));
        headroom=profile==null?safety:Math.min(Math.pow(10,profile.preamp/20.0),safety);
    }
    private double responseAt(int rate,double hz) {
        double r=1,w=2*Math.PI*hz/rate;
        for(Filter f:filters)if(f!=null)r*=f.response(w);
        return r;
    }
    boolean bypass() { return bypass; }
    void process(double[] frame) {
        if(bypass)return;
        if(ramp<128)ramp++;
        double mix=ramp/128.0;
        double l=0,r=0;
        for(int c=0;c<channels;c++) {
            double dry=frame[c],x=dry*headroom;
            for(Filter f:filters) if(f!=null)x=f.sample(c,x);
            if(channels==2){if(c==0)l=x;else r=x;}
            else frame[c]=clamp(dry+(x-dry)*mix);
        }
        if(channels==2){
            double mid=(l+r)*.5,side=(l-r)*.5;
            if(vocalFocus!=0){
                // Stereo centre emphasis/suppression with a two-stage bass-preserving filter.
                bassMid1+=bassAlpha*(mid-bassMid1);bassMid2+=bassAlpha*(bassMid1-bassMid2);
                double high=mid-bassMid2;
                mid=bassMid2+high*(vocalFocus<0?1+.90*vocalFocus:1+.75*vocalFocus);
            }
            side*=width;
            frame[0]=clamp(frame[0]+(mid+side-frame[0])*mix);
            frame[1]=clamp(frame[1]+(mid-side-frame[1])*mix);
        }
        if(soundCheck) {
            // Lirava-inspired slow RMS levelling, not Apple's track-metadata Sound Check.
            double energy=0;
            for(int i=0;i<channels;i++)energy+=frame[i]*frame[i];
            double rms=Math.sqrt(energy/channels);
            rmsEnvelope+=(rms>rmsEnvelope?rise:fall)*(rms-rmsEnvelope);
            double target=rmsEnvelope>.006?Math.max(.5,Math.min(2,.18/rmsEnvelope)):1;
            normalizationGain+=adjust*(target-normalizationGain);
            // Limit a transient with one gain for all channels, preserving stereo balance.
            // Independent clipping after a quiet passage would distort the louder channel.
            double peak=0;
            for(int i=0;i<channels;i++)peak=Math.max(peak,Math.abs(frame[i]));
            double linkedGain=peak>0?Math.min(normalizationGain,1.0/peak):normalizationGain;
            for(int i=0;i<channels;i++)frame[i]=clamp(frame[i]*linkedGain);
        }
    }
    static double clamp(double x) { return Double.isFinite(x)?Math.max(-1,Math.min(1,x)):0; }
}
