package app.aryanzz.music;

import java.util.Locale;

/** Display-only download metrics. No simulated installer state. */
final class VeloraUpdateProgress {
    private VeloraUpdateProgress() {}
    static int perMille(long loaded,long total) {
        if(total<=0 || loaded<0)return -1;
        return (int)Math.min(1000d,Math.max(0d,1000d*loaded/total));
    }
    static String bytesLabel(long loaded,long total) {
        String value=String.format(Locale.ROOT,"%.2f MB",Math.max(0L,loaded)/1048576d);
        return total>0?value+String.format(Locale.ROOT," / %.2f MB",total/1048576d):value;
    }
    static String speedLabel(long loaded,long elapsedMs) {
        if(loaded<=0||elapsedMs<250)return "";
        double perSecond=loaded*1000d/elapsedMs;
        if(perSecond>=1048576d)return String.format(Locale.ROOT,"%.2f MB/s",perSecond/1048576d);
        return String.format(Locale.ROOT,"%.0f KB/s",perSecond/1024d);
    }
}
