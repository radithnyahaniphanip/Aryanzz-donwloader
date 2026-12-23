package app.aryanzz.music;

import java.time.Instant;
import java.util.*;
import org.json.JSONObject;

/** Public Audius latest feed, deliberately distinct from upload dates and chart metadata. */
final class VeloraReleaseFeed {
    static final int PAGE_SIZE=12;
    static final long WINDOW_MS=30L*24*60*60*1000;
    private VeloraReleaseFeed(){}
    static long releaseTime(JSONObject item){
        if(item==null||item.optBoolean("is_scheduled_release",false)||item.optBoolean("isScheduledRelease",false))return 0;
        String date=item.optString("release_date","");
        if(date.isEmpty())return 0;
        try{return Instant.parse(date).toEpochMilli();}catch(Exception e){return 0;}
    }
    static boolean recent(MusicTrack t,long now){
        return t!=null&&"audius".equals(t.source)&&t.releasedAt>0&&t.releasedAt<=now
                &&t.releasedAt>=now-WINDOW_MS&&t.durationMs>=40000L
                &&!VeloraFullTrackPolicy.isClip(t.title)&&!VeloraEditorialFeed.genericCollection(t.title);
    }
    static boolean isLatestQuery(String query){
        String q=MusicSearchRelevance.normalize(query);
        return q.equals("rilisan baru")||q.equals("rilisan terbaru")||q.equals("lagu terbaru")
                ||q.equals("musik terbaru")||q.equals("new releases")||q.equals("latest songs")||q.equals("latest music");
    }
    static String path(int page){
        if(page<0||page>30)return "";
        return "/tracks/latest?limit="+PAGE_SIZE+"&offset="+(page*PAGE_SIZE);
    }
    static List<MusicTrack> merge(List<MusicTrack> old,List<MusicTrack> incoming,long now){
        Map<String,MusicTrack> distinct=new LinkedHashMap<>();
        for(List<MusicTrack> list:Arrays.asList(old,incoming))
            if(list!=null) for(MusicTrack t:list) if(recent(t,now))distinct.putIfAbsent(t.key(),t);
        List<MusicTrack> result=new ArrayList<>(distinct.values());
        result.sort((l,r)->{int dates=Long.compare(r.releasedAt,l.releasedAt);return dates!=0?dates:l.key().compareTo(r.key());});
        return result;
    }
}