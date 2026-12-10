package app.aryanzz.music;

import static org.junit.Assert.*;

import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

public class VeloraRecordingMetadataTest {
    private static JSONObject recording(String suffix, String title, String artist) throws org.json.JSONException {
        return new JSONObject().put("id", "00000000-0000-0000-0000-00000000000" + suffix)
                .put("title", title)
                .put("artist-credit", new JSONArray().put(new JSONObject().put("name", artist)))
                .put("audio_url", "https://ignored.example/never.mp3");
    }

    private static JSONObject response(JSONObject... records) throws org.json.JSONException {
        JSONArray list = new JSONArray();
        for (JSONObject record : records) list.put(record);
        return new JSONObject().put("recordings", list);
    }

    @Test public void discoversNewTitleWithoutAddingAnAudioSource() throws org.json.JSONException {
        List<VeloraTitleDirectory.Reference> r = VeloraRecordingMetadata.parse("Senja Kota",
                response(recording("1", "Senja Kota", "Bintang"),
                        recording("2", "Senja Kota", "Bintang"),
                        recording("3", "Pagi Desa", "Bintang")));
        assertEquals(1, r.size());
        assertEquals("Senja Kota", r.get(0).title);
        assertEquals("Bintang", r.get(0).artist);
        assertEquals("https://musicbrainz.org/recording/00000000-0000-0000-0000-000000000001",
                r.get(0).referenceUrl);
    }

    @Test public void strictDjSearchNeverTurnsOriginalIntoRemix() throws org.json.JSONException {
        JSONObject data = response(recording("1", "Senja Kota", "Bintang"),
                recording("2", "Senja Kota (DJ Mix)", "Malam"));
        List<VeloraTitleDirectory.Reference> remixes = VeloraRecordingMetadata.parse("DJ Senja Kota", data);
        assertEquals(1, remixes.size());
        assertEquals("Senja Kota (DJ Mix)", remixes.get(0).title);
        assertEquals("Senja Kota", VeloraRecordingMetadata.parse("Senja Kota", data).get(0).title);
        assertEquals(1, VeloraRecordingMetadata.parse("Senja Kota", data).size());
    }

    @Test public void artistQualifierRejectsSameTitleBySomeoneElse() throws org.json.JSONException {
        JSONObject data = response(recording("1", "Senja Kota", "Bintang"),
                recording("2", "Senja Kota", "Malam"));
        List<VeloraTitleDirectory.Reference> hits = VeloraRecordingMetadata.parse("Bintang - Senja Kota", data);
        assertEquals(1, hits.size());
        assertEquals("Bintang", hits.get(0).artist);
    }

    @Test public void rejectsInvalidLinksAndSanitizesProviderQuery() throws org.json.JSONException {
        JSONObject forged = recording("1", "Senja Kota", "Bintang").put("id", "https://ignored.example");
        assertTrue(VeloraRecordingMetadata.parse("Senja Kota", response(forged)).isEmpty());
        assertFalse(VeloraRecordingMetadata.providerQuery("foo:bar*").contains("foo:bar"));
        assertEquals("", VeloraRecordingMetadata.providerQuery("DJ"));
    }
}
