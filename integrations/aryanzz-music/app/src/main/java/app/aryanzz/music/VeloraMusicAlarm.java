package app.aryanzz.music;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import java.util.*;
import org.json.*;

/** A single opt-in repeating alarm using saved on-device audio only. */
final class VeloraMusicAlarm {
    static final String PREFS="aryanzz_music_local_v1", ENABLED="velora_alarm_enabled", MINUTE="velora_alarm_minute",
        DAYS="velora_alarm_days", PLAYLIST="velora_alarm_playlist", RANDOM="velora_alarm_random", NEXT="velora_alarm_next";
    static final String ACTION="app.aryanzz.music.ALARM";
    static SharedPreferences prefs(Context c){return c.getSharedPreferences(PREFS,Context.MODE_PRIVATE);}
    static long next(Calendar now,int minute,int days) {
        if(minute<0||minute>=1440||days<=0||(days&~127)!=0)return 0;
        for(int i=0;i<=7;i++){
            Calendar target=(Calendar)now.clone();target.add(Calendar.DAY_OF_YEAR,i);
            target.set(Calendar.HOUR_OF_DAY,minute/60);target.set(Calendar.MINUTE,minute%60);
            target.set(Calendar.SECOND,0);target.set(Calendar.MILLISECOND,0);
            if((days&(1<<(target.get(Calendar.DAY_OF_WEEK)-1)))!=0&&target.after(now))return target.getTimeInMillis();
        }
        return 0;
    }
    static boolean permitted(Context c){
        AlarmManager manager=(AlarmManager)c.getSystemService(Context.ALARM_SERVICE);
        return manager!=null&&(Build.VERSION.SDK_INT<31||manager.canScheduleExactAlarms());
    }
    private static PendingIntent trigger(Context c){
        return PendingIntent.getBroadcast(c,810,new Intent(c,VeloraMusicAlarmReceiver.class).setAction(ACTION),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
    }
    static void cancel(Context c){
        AlarmManager manager=(AlarmManager)c.getSystemService(Context.ALARM_SERVICE);
        if(manager!=null)manager.cancel(trigger(c));
        prefs(c).edit().remove(NEXT).apply();
    }
    static boolean schedule(Context c){
        cancel(c);
        SharedPreferences p=prefs(c);
        if(!BuildConfig.VELORA_LIRAVA_PREVIEW||!p.getBoolean(ENABLED,false)||!permitted(c))return false;
        long when=next(Calendar.getInstance(),p.getInt(MINUTE,420),p.getInt(DAYS,127));
        if(when<=0)return false;
        PendingIntent open=PendingIntent.getActivity(c,811,new Intent(c,MainActivity.class),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        try{
            ((AlarmManager)c.getSystemService(Context.ALARM_SERVICE)).setAlarmClock(new AlarmManager.AlarmClockInfo(when,open),trigger(c));
            p.edit().putLong(NEXT,when).apply();return true;
        }catch(SecurityException denied){return false;}
    }
    static List<MusicTrack> tracks(Context c,String playlist){
        ArrayList<MusicTrack> result=new ArrayList<>();
        try{
            JSONObject store=new JSONObject(prefs(c).getString("store","{}"));
            JSONArray library=store.optJSONArray("library");
            JSONObject lists=store.optJSONObject("playlists");
            JSONArray selected=playlist.isEmpty()||lists==null?null:lists.optJSONArray(playlist);
            if(library==null||(!playlist.isEmpty()&&selected==null))return result;
            LinkedHashMap<String,MusicTrack> eligible=new LinkedHashMap<>();
            for(int i=0;i<library.length()&&i<10000;i++){
                MusicTrack t=MusicTrack.fromJson(library.optJSONObject(i));
                if(t==null||!("local".equals(t.source)||"offline".equals(t.source)))continue;
                Uri u=Uri.parse(t.playableUrl());
                if("content".equals(u.getScheme())&&u.getAuthority()!=null)eligible.put(t.key(),t);
                else if("file".equals(u.getScheme())&&"offline".equals(t.source)){
                    java.io.File file=new java.io.File(u.getPath()).getCanonicalFile();
                    java.io.File directory=new java.io.File(c.getFilesDir(),"music-downloads").getCanonicalFile();
                    if(file.isFile()&&file.getPath().startsWith(directory.getPath()+java.io.File.separator))eligible.put(t.key(),t);
                }
            }
            if(selected==null)result.addAll(eligible.values());
            else for(int i=0;i<selected.length()&&result.size()<500;i++){MusicTrack t=eligible.get(selected.optString(i));if(t!=null&&!result.contains(t))result.add(t);}
        }catch(Exception ignored){}
        if(result.size()>500)return new ArrayList<>(result.subList(0,500));
        return result;
    }
}
