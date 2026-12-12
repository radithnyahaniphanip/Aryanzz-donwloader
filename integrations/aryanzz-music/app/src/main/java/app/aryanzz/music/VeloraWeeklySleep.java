package app.aryanzz.music;
import java.util.Calendar;
import java.util.Locale;

/** Weekly wall-clock sleep schedule for the active native playback service. */
final class VeloraWeeklySleep {
    static final String MINUTE="velora_weekly_sleep_minute", DAYS="velora_weekly_sleep_days",
            LAST="velora_weekly_sleep_last_day";
    static boolean due(Calendar now,int minute,int days,String last) {
        if(minute<0||minute>=1440||days<=0||(days&~127)!=0)return false;
        int day=now.get(Calendar.DAY_OF_WEEK)-1;
        return (days&(1<<day))!=0
            && now.get(Calendar.HOUR_OF_DAY)*60+now.get(Calendar.MINUTE)==minute
            && !dayKey(now).equals(last);
    }
    static String dayKey(Calendar now) {
        return String.format(Locale.ROOT,"%04d-%03d",now.get(Calendar.YEAR),now.get(Calendar.DAY_OF_YEAR));
    }
}
