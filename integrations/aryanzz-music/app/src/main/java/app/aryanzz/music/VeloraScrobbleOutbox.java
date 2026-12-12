package app.aryanzz.music;

import android.content.Context;
import android.content.SharedPreferences;
import androidx.media3.common.MediaItem;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.UUID;

/** Local scrobble outbox; events are removed only after explicit export/delete or acknowledged upload. */
final class VeloraScrobbleOutbox {
    private static final String PREFS="velora_scrobble_private_v1";
    private static final String ENABLED="enabled",QUEUE="queue";
    private static final int MAX=500;
    private static final Object LOCK=new Object();
    private static SharedPreferences prefs(Context context){return context.getSharedPreferences(PREFS,Context.MODE_PRIVATE);}
    static boolean enabled(Context context){return prefs(context).getBoolean(ENABLED,false);}
    static void enable(Context context,boolean enabled){
        synchronized(LOCK){prefs(context).edit().putBoolean(ENABLED,enabled).apply();}
    }
    private static JSONArray read(SharedPreferences p){
        try{return new JSONArray(p.getString(QUEUE,"[]"));}catch(Exception bad){return new JSONArray();}
    }
    static int count(Context context){synchronized(LOCK){return read(prefs(context)).length();}}
    static void clear(Context context){synchronized(LOCK){prefs(context).edit().remove(QUEUE).apply();}}
    static String export(Context context){synchronized(LOCK){return read(prefs(context)).toString();}}
    static JSONObject first(Context context){
        synchronized(LOCK){return read(prefs(context)).optJSONObject(0);}
    }
    static boolean acknowledge(Context context,String id){
        synchronized(LOCK){
            SharedPreferences p=prefs(context);JSONArray previous=read(p),next=new JSONArray();boolean found=false;
            for(int i=0;i<previous.length();i++){
                JSONObject event=previous.optJSONObject(i);
                if(event==null)continue;
                if(id.equals(event.optString("id"))){found=true;continue;}
                next.put(event);
            }
            return found&&p.edit().putString(QUEUE,next.toString()).commit();
        }
    }
    static boolean enqueue(Context context,MediaItem item,long startedAt,long durationMs){
        synchronized(LOCK){
            SharedPreferences p=prefs(context);
            if(!p.getBoolean(ENABLED,false)||item==null||startedAt<=0||durationMs<=30000L||!VeloraScrobblePolicy.allowedSource(item.mediaId))return false;
            String artist=value(item.mediaMetadata.artist),title=value(item.mediaMetadata.title),album=value(item.mediaMetadata.albumTitle);
            if(!VeloraScrobblePolicy.metadata(artist,title))return false;
            JSONArray previous=read(p);
            if(previous.length()>=MAX)return false; // never silently delete an unsubmitted event
            try{
                JSONObject event=new JSONObject().put("id",UUID.randomUUID().toString())
                    .put("artist",artist).put("track",title).put("album",album.length()>512?"":album)
                    .put("timestamp",startedAt/1000L).put("duration",durationMs/1000L);
                previous.put(event);p.edit().putString(QUEUE,previous.toString()).apply();return true;
            }catch(Exception bad){return false;}
        }
    }
    private static String value(CharSequence value){return value==null?"":value.toString().trim();}
}
