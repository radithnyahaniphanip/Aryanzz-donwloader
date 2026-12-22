package app.aryanzz.music;

import org.junit.Test;
import static org.junit.Assert.*;
import java.time.Instant;
import java.util.*;
import org.json.JSONObject;

public class VeloraReleaseFeedTest {
    private static final long NOW=Instant.parse("2026-12-22T18:05:00Z").toEpochMilli();
    private MusicTrack recording(String id,long released,long duration){
        return new MusicTrack(id,"Song "+id,"Creator","","","","audius","https://audius.co/creator/"+id,
                duration,false,"Audius","public","","","",released);
    }
    @Test public void releaseTimeNeverFallsBackToNewUploadDate()throws Exception{
        JSONObject old=new JSONObject().put("release_date","2009-01-01T00:00:00Z").put("created_at","2026-12-22T18:00:00Z");
        long time=VeloraReleaseFeed.releaseTime(old);
        assertEquals(Instant.parse("2009-01-01T00:00:00Z").toEpochMilli(),time);
        assertFalse(VeloraReleaseFeed.recent(recording("old",time,180000),NOW));
        assertEquals(0,VeloraReleaseFeed.releaseTime(new JSONObject().put("created_at","2026-12-22T18:00:00Z")));
        assertEquals(0,VeloraReleaseFeed.releaseTime(old.put("is_scheduled_release",true)));
    }
    @Test public void actualDatesFilterAndSortWithoutDuplicateOrPreview(){
        MusicTrack newest=recording("fresh",NOW-60000,120000);
        MusicTrack earlier=recording("earlier",NOW-86400000,180000);
        List<MusicTrack> result=VeloraReleaseFeed.merge(Arrays.asList(earlier,recording("future",NOW+60000,120000)),
                Arrays.asList(newest,earlier,recording("preview",NOW-1000,30000),recording("older",NOW-40L*86400000,180000)),NOW);
        assertEquals(Arrays.asList(newest,earlier),result);
        assertEquals(NOW-60000,MusicTrack.fromJson(newest.toJson()).releasedAt);
        assertEquals("/tracks/latest?limit=12&offset=12",VeloraReleaseFeed.path(1));
        assertTrue(VeloraReleaseFeed.isLatestQuery("Rilisan Terbaru"));
        assertFalse(VeloraReleaseFeed.isLatestQuery("New Release by Artist"));
    }
}