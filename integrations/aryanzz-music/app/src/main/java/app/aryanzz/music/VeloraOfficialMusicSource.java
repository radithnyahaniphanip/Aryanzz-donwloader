package app.aryanzz.music;

import android.net.Uri;
import java.net.HttpURLConnection;
import java.net.URL;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** Separate official video results; never passed to the native audio queue. */
final class VeloraOfficialMusicSource {
    static final String SOURCE = "youtube_official_video";
    static final class Page {
        final List<MusicTrack> tracks;
        final String next;
        Page(List<MusicTrack> tracks, String next) { this.tracks=tracks; this.next=next; }
    }
    static Page search(String query, String token) throws Exception {
        String address=BuildConfig.MUSIC_API_BASE_URL+"/api/velora/official-music?q="+Uri.encode(query)
                +(token.isEmpty()?"":"&pageToken="+Uri.encode(token));
        HttpURLConnection c=(HttpURLConnection)new URL(address).openConnection();
        c.setConnectTimeout(6000); c.setReadTimeout(20000); c.setInstanceFollowRedirects(false);
        c.setRequestProperty("Accept","application/json");
        try {
            if(c.getResponseCode()!=200)return new Page(new ArrayList<>(),"");
            ByteArrayOutputStream b=new ByteArrayOutputStream();
            try(InputStream in=c.getInputStream()){
                byte[] buf=new byte[4096]; int n;
                while((n=in.read(buf))!=-1){
                    if(Thread.currentThread().isInterrupted())throw new InterruptedException();
                    if(b.size()+n>262144)throw new java.io.IOException("Official search response too large");
                    b.write(buf,0,n);
                }
            }
            JSONObject body=new JSONObject(new String(b.toByteArray(),StandardCharsets.UTF_8));
            List<MusicTrack> tracks=new ArrayList<>();
            JSONArray rows=body.optJSONArray("items");
            if(body.optBoolean("ok")&&rows!=null)for(int i=0;i<rows.length()&&i<25;i++){
                JSONObject row=rows.optJSONObject(i);
                if(row==null||!"official_visible_video".equals(row.optString("playbackMode")))continue;
                String id=row.optString("id"),title=row.optString("title"),channel=row.optString("channel");
                long duration=row.optLong("durationMs");
                if(!id.matches("[A-Za-z0-9_-]{11}")||title.isEmpty()||channel.isEmpty()||duration<30000||duration>86400000)continue;
                tracks.add(new MusicTrack(id,title,channel,"",row.optString("artwork"),"",SOURCE,"https://www.youtube.com/watch?v="+id,duration,false,"YouTube","","","Official YouTube video player"));
            }
            String next=body.optString("nextPageToken","");
            if(!next.matches("[A-Za-z0-9_-]{0,160}"))next="";
            return new Page(tracks,next);
        }finally{c.disconnect();}
    }
}
