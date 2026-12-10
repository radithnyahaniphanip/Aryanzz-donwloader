package app.aryanzz.music;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

import static org.junit.Assert.*;

public class VeloraIndonesianFolkRecordingTest {
    @Test public void exactTitlesAndStableCommonsLinksOnly() {
        assertSame(VeloraOpenRecording.GUNDHUL_PACUL,
                VeloraOpenRecording.optedInMatch(true, "Gundul-Gundul Pacul"));
        assertSame(VeloraOpenRecording.GUNDHUL_PACUL,
                VeloraOpenRecording.optedInMatch(true, "gundhul gundhul pacul"));
        assertSame(VeloraOpenRecording.CUBLAK_SUWENG,
                VeloraOpenRecording.optedInMatch(true, "cublak cublak suweng"));
        assertSame(VeloraOpenRecording.GUNDHUL_PACUL, VeloraOpenRecording.forServiceLink(
                VeloraServiceLink.parse("https://commons.wikimedia.org/?curid=181568036")));
        assertSame(VeloraOpenRecording.CUBLAK_SUWENG, VeloraOpenRecording.forServiceLink(
                VeloraServiceLink.parse("https://commons.wikimedia.org/?curid=185455337")));
        for (String query : new String[]{"Jawa", "Cublak", "Gundhul", "DJ Gundul-Gundul Pacul",
                "Cublak-Cublak Suweng Remix", "Tabola Bale", "Teh Hijau"}) {
            assertNull(query, VeloraOpenRecording.optedInMatch(true, query));
        }
        assertNull(VeloraOpenRecording.optedInMatch(false, "Gundhul-Gundhul Pacul"));
        assertNull(VeloraOpenRecording.optedInMatch(false, "Cublak-Cublak Suweng"));
    }

    @Test public void actualCommonsFieldsResolveWithBothCreatorsAndUnmodifiedAudio() throws Exception {
        verify(VeloraOpenRecording.GUNDHUL_PACUL, 181568036,
                "ꦒꦸꦤ꧀ꦝꦸꦭ꧀ꦒꦸꦤ꧀ꦝꦸꦭ꧀ꦥꦕꦸꦭ꧀", "Putri Sari Wahyuningsih", "Sekar Kinanthi Kidung Wening",
                "d6b1302407a8ae9dbca10a002d942e5b5945e932", "b/b4");
        verify(VeloraOpenRecording.CUBLAK_SUWENG, 185455337,
                "ꦕꦸꦧ꧀ꦭꦏ꧀ꦕꦸꦧ꧀ꦭꦏ꧀ꦱꦸꦮꦼꦁ", "Kinanthi Nugroho", "Fandy Aprianto Rohman",
                "8aba5a0b39f909da6e45e2e13f89a30f3720deb6", "7/72");
    }

    private static void verify(VeloraOpenRecording recording, int page, String nativeTitle,
                               String creator, String coCreator, String sha1, String path) throws Exception {
        String cc = "https://creativecommons.org/licenses/by-sa/4.0";
        String media = "https://upload.wikimedia.org/wikipedia/commons/" + path + "/"
                + java.net.URLEncoder.encode(nativeTitle, "UTF-8") + ".oga";
        String artist = "<ul><li><a href=\"/wiki/User:Artist\">" + creator + "</a></li>\n<li><a>"
                + coCreator + "</a></li></ul>";
        JSONObject metadata = new JSONObject().put("ObjectName", value(nativeTitle))
                .put("Artist", value(artist)).put("Credit", value("<span class=\"int-own-work\">Own work</span>"))
                .put("LicenseShortName", value("CC BY-SA 4.0")).put("LicenseUrl", value(cc));
        JSONObject info = new JSONObject().put("url", media).put("sha1", sha1).put("extmetadata", metadata);
        MusicTrack raw = WikimediaSource.parseTrackPages(wire(page, nativeTitle, info), sha1).get(0);
        assertEquals(nativeTitle, raw.title);
        assertEquals(creator + " " + coCreator, raw.artist);
        MusicTrack shown = recording.verifiedDisplayTrack(raw);
        assertNotNull(shown);
        assertEquals(recording.title, shown.title);
        assertEquals(raw.key(), shown.key());
        assertEquals(raw.streamUrl, shown.streamUrl);
        assertEquals(cc, shown.licenseUrl);
        assertTrue(shown.attribution.contains(creator));
        assertTrue(shown.attribution.contains(coCreator));
        assertTrue(shown.attribution.contains(cc));
        assertTrue(VeloraOpenRecording.isCuratedTrack(shown));

        assertTrue(WikimediaSource.parseTrackPages(wire(page, nativeTitle, info), "wrong-file-version").isEmpty());
        info.remove("sha1");
        assertTrue(WikimediaSource.parseTrackPages(wire(page, nativeTitle, info), sha1).isEmpty());
        info.put("sha1", sha1);
        metadata.put("ObjectName", value(recording.title));
        assertNull(recording.verifiedDisplayTrack(WikimediaSource.parseTrackPages(wire(page, nativeTitle, info), sha1).get(0)));
        metadata.put("ObjectName", value(nativeTitle)).put("Artist", value(creator));
        assertNull(recording.verifiedDisplayTrack(WikimediaSource.parseTrackPages(wire(page, nativeTitle, info), sha1).get(0)));
        metadata.put("Artist", value(artist)).put("LicenseUrl", value("https://creativecommons.org/licenses/by-nc/4.0"));
        assertTrue(WikimediaSource.parseTrackPages(wire(page, nativeTitle, info), sha1).isEmpty());
    }

    private static JSONObject value(String text) throws Exception { return new JSONObject().put("value", text); }

    private static String wire(int id, String nativeTitle, JSONObject info) throws Exception {
        JSONObject page = new JSONObject().put("pageid", id).put("title", "File:" + nativeTitle + ".oga")
                .put("imageinfo", new JSONArray().put(info));
        return new JSONObject().put("query", new JSONObject().put("pages",
                new JSONObject().put(String.valueOf(id), page))).toString();
    }
}
