package app.aryanzz.music;

import org.junit.Test;
import static org.junit.Assert.*;
import org.json.*;

public class EleMusicSourceTest {
    private JSONObject credit() throws Exception {
        return new JSONObject().put("required_text",EleMusicSource.CREDIT)
                .put("required_url",EleMusicSource.BASE+"/")
                .put("notices_url",EleMusicSource.NOTICES).put("terms_url",EleMusicSource.TERMS);
    }
    private JSONObject record(String slug) throws Exception {
        return new JSONObject().put("slug",slug).put("title","Midnight on the Coastline").put("artist","eleMusic")
                .put("duration_s",160.04).put("lane","original").put("is_cover",false)
                .put("cover_art_url","/assets/albums/spectrum-vol-1.jpg")
                .put("content_advisory",new JSONObject().put("rating","not_explicit").put("status","assessed"));
    }
    @Test public void onlyRatedOriginalFullTracksAreAccepted() throws Exception {
        JSONArray rows=new JSONArray().put(record("01-midnight-on-the-coastline"))
                .put(record("cover-song").put("is_cover",true))
                .put(record("short-preview").put("duration_s",30))
                .put(record("unrated-song").put("content_advisory",new JSONObject().put("rating","unknown")))
                .put(record("other-lane").put("lane","cover"))
                .put(record("01-midnight-on-the-coastline"));
        JSONObject root=new JSONObject().put("attribution",credit()).put("tracks",rows);
        java.util.List<MusicTrack> list=EleMusicSource.parseCatalog(root);
        assertEquals(1,list.size());
        MusicTrack t=list.get(0);
        assertEquals("elemusic:01-midnight-on-the-coastline",t.key());
        assertEquals(160040L,t.durationMs);
        assertFalse(t.downloadable);
        assertTrue(EleMusicSource.safeTrack(t));
        assertEquals("https://elemusic.fm/assets/albums/spectrum-vol-1.jpg",t.artworkUrl);
        assertTrue(t.attribution.contains(EleMusicSource.NOTICES));
        assertEquals(EleMusicSource.stableUrl(t.id),t.streamUrl);
        assertEquals(1,EleMusicSource.parseCatalog(root).size());
        assertTrue(EleMusicSource.parseCatalog(root.put("attribution",new JSONObject())).isEmpty());
    }
    @Test public void resolverStrictlyMatchesProviderAndTrack() {
        String id="01-midnight-on-the-coastline";
        String good="https://7134e42ea023a686b49c0aafc9679e30.r2.cloudflarestorage.com/elemusic-fm-delivery/originals/spectrum-vol-1/"+id+".mp3?X-Amz-Expires=21600&X-Amz-Signature=example";
        assertTrue(EleMusicSource.safeMedia(id,good));
        assertFalse(EleMusicSource.safeMedia(id,good.replace(id,"wrong-track")));
        assertFalse(EleMusicSource.safeMedia(id,good.replace("r2.cloudflarestorage.com","example.com")));
        assertFalse(EleMusicSource.safeMedia(id,good.split("\\?")[0]));
        assertEquals(id,EleMusicSource.slugForStable(EleMusicSource.stableUrl(id)));
        assertEquals("",EleMusicSource.slugForStable(EleMusicSource.stableUrl(id)+"?allow_explicit=1"));
        assertFalse(EleMusicSource.safeArtwork("https://elemusic.fm.example.org/assets/albums/test.jpg"));
        assertTrue(ProviderPlaybackRegistry.find("elemusic").supportsNativeAudio());
        assertFalse(ProviderPlaybackRegistry.find("elemusic").supportsManualLicensedSearch());
    }
}