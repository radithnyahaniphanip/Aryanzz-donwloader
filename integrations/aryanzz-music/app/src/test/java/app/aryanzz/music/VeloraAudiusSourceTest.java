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
    @Test public void publicStreamingDoesNotRequireReusableLicenseButNeverAllowsDownload() throws Exception {
        JSONObject item = recording().put("license","All rights reserved")
                .put("user",new JSONObject().put("name","Public artist").put("is_verified",false));
        assertNull(AudiusSource.parseVeloraTrack(item));
        MusicTrack stream = AudiusSource.parsePublicStream(item);
        assertNotNull(stream);
        assertTrue(AudiusSource.isPublicStream(stream));
        assertFalse(stream.downloadable);
        assertTrue(stream.licenseUrl.isEmpty());
        assertEquals("Public artist",stream.artist);
        assertTrue(stream.attribution.contains(AudiusSource.OPEN_MUSIC_LICENSE_URL));
        assertNull(AudiusSource.parsePublicStream(recording().put("access_authorities",new JSONArray().put("fixture"))));
        assertNull(AudiusSource.parsePublicStream(recording().put("is_api_accessible",false)));
        assertNull(AudiusSource.parsePublicStream(recording().put("is_stream_gated",true)));
        assertNull(AudiusSource.parsePublicStream(recording().put("is_streamable",false)));
        assertNull(AudiusSource.parsePublicStream(recording().put("is_private",true)));
        assertNull(AudiusSource.parsePublicStream(recording().put("is_unlisted",true)));
        assertNull(AudiusSource.parsePublicStream(recording().put("allowed_api_keys",new JSONArray().put("fixture"))));
        assertNull(AudiusSource.parsePublicStream(recording().put("stream_conditions",new JSONObject().put("gated",true))));
        JSONObject missingFlag = recording(); missingFlag.remove("is_streamable");
        assertNull(AudiusSource.parsePublicStream(missingFlag));
    }

    @Test public void officialStreamAddressesRetainExactImmutableIdentity(){
        assertTrue(MusicTrack.audiusStreamAddress("A1b234",false).startsWith("https://api.audius.co/v1/tracks/A1b234/stream"));
        assertTrue(MusicTrack.audiusStreamAddress("A1b234",true).startsWith("https://discoveryprovider.audius.co/v1/tracks/A1b234/stream"));
        assertEquals("",MusicTrack.audiusStreamAddress("../foreign",true));
    }

    @Test public void exactProviderArtworkAllowedWithoutRedirectOrForeignHost() throws Exception {
        String safe = "https://audius-content-1.figment.io/content/baeaaaiqseaivdcg5leyzkmsmxz5lw3tdjxjdcnkmjw4xqvukzf7yz2idhas6q/480x480.jpg";
        assertTrue(AudiusSource.isSafeArtwork(safe));
        assertFalse(AudiusSource.isSafeArtwork(safe.replace("figment.io", "example.org")));
        assertFalse(AudiusSource.isSafeArtwork(safe + "?redirect=1"));
        assertEquals(safe, AudiusSource.parsePublicStream(recording().put("artwork", new JSONObject().put("480x480", safe))).artworkUrl);
    }

    @Test public void nativeArtworkHostsAndExactCidMirror() throws Exception {
        String path="/content/baeaaaiqseacrjc65lblw3mjvc4wo6l6pft2cnqt25s4kqyrhzjsrhmeopyd4m/480x480.jpg";
        assertTrue(AudiusSource.isSafeArtwork("https://val010.open-audio-validator.com"+path));
        assertTrue(AudiusSource.isSafeArtwork("https://audius-creator-14.theblueprint.xyz"+path));
        assertTrue(AudiusSource.isSafeArtwork("https://v.monophonic.digital"+path));
        assertTrue(AudiusSource.isSafeArtwork("https://creatornode.audius.co"+path));
        assertFalse(AudiusSource.isSafeArtwork("https://val010.open-audio-validator.com.evil.example"+path));
        JSONObject art=new JSONObject().put("480x480","https://unlisted-node.example"+path)
                .put("mirrors",new JSONArray().put("https://evil.example").put("https://audius-content-3.figment.io"));
        assertEquals("https://audius-content-3.figment.io"+path,AudiusSource.chooseArtwork(art));
        assertEquals("",AudiusSource.chooseArtwork(art.put("480x480","https://unlisted-node.example"+path+"?bad=1")));
    }

    private static JSONObject reviewedCreatorRecording() throws Exception {
        return new JSONObject().put("id", "4gd4y").put("title", "Our Feet Will Have Wings")
                .put("permalink", "/pamelayuen/our-feet-will-have-wings")
                .put("duration", 224).put("is_streamable", true).put("is_stream_gated", false)
                .put("is_unlisted", false).put("license", "Attribution CC BY")
                .put("user", new JSONObject().put("id", "mvdzv").put("handle", "pamelayuen")
                        .put("name", "Pamela Yuen").put("is_verified", false));
    }

    @Test public void recognizesOnlyReviewedExactAudiusCreatorRecordingWithNamedLicense() throws Exception {
        MusicTrack track = AudiusSource.parseVeloraTrack(reviewedCreatorRecording());
        assertNotNull(track);
        assertEquals("audius:4gd4y", track.key());
        assertEquals(224000L, track.durationMs);
        assertEquals("https://creativecommons.org/licenses/by/4.0/", track.licenseUrl);
        assertFalse(track.downloadable);
        assertNull(AudiusSource.parseVeloraTrack(reviewedCreatorRecording().put("id", "Different")));
        assertNull(AudiusSource.parseVeloraTrack(reviewedCreatorRecording().put("duration", 30)));
        assertNull(AudiusSource.parseVeloraTrack(reviewedCreatorRecording().put("license", "All rights reserved")));
        assertNull(AudiusSource.parseVeloraTrack(reviewedCreatorRecording().put("is_stream_gated", true)));
        assertNull(AudiusSource.parseVeloraTrack(reviewedCreatorRecording().put("user",
                new JSONObject().put("id", "Other").put("handle", "pamelayuen").put("name", "Pamela Yuen"))));
    }
}
