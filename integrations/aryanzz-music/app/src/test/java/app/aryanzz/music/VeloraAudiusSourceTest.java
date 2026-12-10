package app.aryanzz.music;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import static org.junit.Assert.*;

public final class VeloraAudiusSourceTest {
    private static JSONObject recording() throws Exception {
        return new JSONObject().put("id", "A1b234").put("title", "Owned test recording")
                .put("permalink", "/rights-holder/owned-test-recording")
                .put("duration", 123).put("is_streamable", true)
                .put("license", "https://creativecommons.org/licenses/by/4.0/")
                .put("user", new JSONObject().put("name", "Rights Holder").put("is_verified", true));
    }

    @Test public void publicLicensedTrackUsesOfficialFullStreamAndKeepsAttribution() throws Exception {
        MusicTrack track = AudiusSource.parseVeloraTrack(recording());
        assertNotNull(track);
        assertEquals("audius:A1b234", track.key());
        assertEquals(123000L, track.durationMs);
        assertEquals("Rights Holder", track.artist);
        assertEquals("https://audius.co/rights-holder/owned-test-recording", track.sourceUrl);
        assertTrue(track.attribution.contains(track.sourceUrl));
        assertFalse(track.downloadable);
    }

    @Test public void rejectsRestrictedUploadsAndMissingRightsEvidence() throws Exception {
        assertNull(AudiusSource.parseVeloraTrack(recording().put("is_stream_gated", true)));
        assertNull(AudiusSource.parseVeloraTrack(recording().put("is_unlisted", true)));
        assertNull(AudiusSource.parseVeloraTrack(recording().put("is_streamable", false)));
        assertNull(AudiusSource.parseVeloraTrack(recording().put("is_cover", true)));
        assertNull(AudiusSource.parseVeloraTrack(recording().put("allowed_api_keys", new JSONArray().put("fixture"))));
        assertNull(AudiusSource.parseVeloraTrack(recording().put("license", "")));
        assertNull(AudiusSource.parseVeloraTrack(recording().put("license",
                "https://creativecommons.org/licenses/by-nc/4.0/")));
        assertNull(AudiusSource.parseVeloraTrack(recording().put("user",
                new JSONObject().put("name", "Unverified uploader"))));
    }
}
