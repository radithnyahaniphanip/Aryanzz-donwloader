package app.aryanzz.music;

import org.junit.Test;
import org.json.JSONObject;
import java.util.HashMap;
import java.util.Map;
import static org.junit.Assert.*;

public class VeloraOpenRecordingTest {
    @Test public void onlyOpenOptInAndExactTitles() {
        assertNull(VeloraOpenRecording.optedInMatch(false, "Samba par ici"));
        assertNull(VeloraOpenRecording.optedInMatch(true, "samba"));
        assertNull(VeloraOpenRecording.optedInMatch(true, "DJ Tabola Bale"));
        assertNull(VeloraOpenRecording.optedInMatch(true, "Teh Hijau"));
        assertSame(VeloraOpenRecording.GAMELAN,
                VeloraOpenRecording.optedInMatch(true, "Gamelan Yogyakarta"));
        assertSame(VeloraOpenRecording.SAMBA,
                VeloraOpenRecording.optedInMatch(true, "Samba par ici"));
    }

    @Test public void exactIdentityAndCurrentOpenLicenseMustBothMatch() {
        String id = "87bcf176-a2d4-457e-aba6-a667a113bf29";
        String source = "https://www.jamendo.com/track/1109748";
        String license = "https://creativecommons.org/licenses/by-sa/3.0/";
        assertTrue(VeloraOpenRecording.SAMBA.matches(samba(id, source, license)));
        assertFalse(VeloraOpenRecording.SAMBA.matches(samba("ce6233a8-e122-44ed-90a8-85ad298d9da7", source, license)));
        assertFalse(VeloraOpenRecording.SAMBA.matches(samba(id, "https://www.jamendo.com/track/1099177", license)));
        assertFalse(VeloraOpenRecording.SAMBA.matches(samba(id, source, "https://creativecommons.org/licenses/by-nc/3.0/")));
        assertFalse(VeloraOpenRecording.SAMBA.matches(samba(id, source, "")));
    }

    @Test public void baksaKembangMatchesExactIndonesianTitleAndNotAnotherRecording() {
        assertSame(VeloraOpenRecording.BAKSA_KEMBANG,
                VeloraOpenRecording.optedInMatch(true, "Musik Pengiring Tari Baksa Kembang"));
        assertSame(VeloraOpenRecording.BAKSA_KEMBANG,
                VeloraOpenRecording.optedInMatch(true, "Tari Baksa Kembang"));
        assertNull(VeloraOpenRecording.optedInMatch(false, "Tari Baksa Kembang"));
        assertNull(VeloraOpenRecording.optedInMatch(true, "Gamelan Banjar"));
        assertNull(VeloraOpenRecording.optedInMatch(true, "DJ Baksa Kembang"));
        assertNull(VeloraOpenRecording.optedInMatch(true, "Tabola Bale"));
        assertNull(VeloraOpenRecording.optedInMatch(true, "Teh Hijau"));
    }

    @Test public void baksaKembangMatchesOnlyItsAuthorSourceAndCurrentLicense() {
        String title = "Musik Pengiring Tari Baksa Kembang";
        String artist = "Ardzun";
        String page = "132304866";
        String license = "https://creativecommons.org/licenses/by-sa/4.0/";
        assertTrue(VeloraOpenRecording.BAKSA_KEMBANG.matches(commons(title, artist, page, license)));
        assertFalse(VeloraOpenRecording.BAKSA_KEMBANG.matches(commons(title, "Another artist", page, license)));
        assertFalse(VeloraOpenRecording.BAKSA_KEMBANG.matches(commons(title + " Remix", artist, page, license)));
        assertFalse(VeloraOpenRecording.BAKSA_KEMBANG.matches(commons(title, artist, "121870274", license)));
        assertFalse(VeloraOpenRecording.BAKSA_KEMBANG.matches(commons(title, artist, page,
                "https://creativecommons.org/licenses/by-nc/4.0/")));
    }

    @Test public void indexedTitlesAlsoAcceptExactArtistNotBroadGenreOrAnUnrelatedRemix() {
        assertSame(VeloraOpenRecording.GENDING_LIR_ILIR, VeloraOpenRecording.optedInMatch(
                true, "Gending Lir Ilir Dewinta Sanggar Seni Laras Siwi"));
        assertSame(VeloraOpenRecording.ACOUSTIC_SHUFFLE, VeloraOpenRecording.optedInMatch(
                true, "Acoustic Shuffle RiverCO"));
        assertNull(VeloraOpenRecording.optedInMatch(false, "Acoustic Shuffle RiverCO"));
        assertNull(VeloraOpenRecording.optedInMatch(true, "Gending Lir Ilir another artist"));
        assertNull(VeloraOpenRecording.optedInMatch(true, "Acoustic Shuffle DJ remix"));
        assertNull(VeloraOpenRecording.optedInMatch(true, "Blues"));
        assertNull(VeloraOpenRecording.optedInMatch(true, "Tabola Bale"));
        assertNull(VeloraOpenRecording.optedInMatch(true, "Teh Hijau"));
    }

    @Test public void verifiedIndonesianRecordingsHaveExactTitleAndCredit() {
        assertSame(VeloraOpenRecording.JAPIN_SIGAM,
                VeloraOpenRecording.optedInMatch(true, "Tari Japin Sigam"));
        assertSame(VeloraOpenRecording.REBAB_BOROBUDUR,
                VeloraOpenRecording.optedInMatch(true, "Rebab ing Borobudur RTB45"));
        assertSame(VeloraOpenRecording.TOKECANG_DUOVIOTHEO,
                VeloraOpenRecording.optedInMatch(true, "Tokecang Duoviotheo"));
        assertNull(VeloraOpenRecording.optedInMatch(true, "DJ Tokecang"));
        assertNull(VeloraOpenRecording.optedInMatch(true, "Tokecang"));
        assertTrue(VeloraOpenRecording.TOKECANG_DUOVIOTHEO.matches(commons(
                "Jawa Barat - Tokecang", "Duoviotheo", "75436128",
                "https://creativecommons.org/licenses/by-sa/4.0")));
        assertFalse(VeloraOpenRecording.TOKECANG_DUOVIOTHEO.matches(commons(
                "Jawa Barat - Tokecang", "Other artist", "75436128",
                "https://creativecommons.org/licenses/by-sa/4.0")));
    }

    @Test public void jamendoRecordingPinRequiresArtistForAmbiguousTitle() {
        assertNull(VeloraOpenRecording.optedInMatch(true, "Hujan"));
        assertSame(VeloraOpenRecording.HUJAN_KURNIA,
                VeloraOpenRecording.optedInMatch(true, "Hujan Kurnia Destrianto"));
        assertSame(VeloraOpenRecording.MY_INDONESIA,
                VeloraOpenRecording.optedInMatch(true, "My Indonesia PJN"));
        assertSame(VeloraOpenRecording.HUJAN_KURNIA,
                VeloraOpenRecording.forServiceLink(VeloraServiceLink.parse("https://www.jamendo.com/track/1437280")));
        assertNull(VeloraOpenRecording.forServiceLink(VeloraServiceLink.parse("https://www.jamendo.com/track/99999")));
    }

    @Test public void overlappingAliasNeverSelectsAnArbitraryRecording() {
        Map<String, VeloraOpenRecording> entries = new HashMap<>();
        VeloraOpenRecording.index(entries, VeloraOpenRecording.ACOUSTIC_SHUFFLE, "ambiguous test");
        VeloraOpenRecording.index(entries, VeloraOpenRecording.GENDING_LIR_ILIR, "ambiguous test");
        VeloraOpenRecording.index(entries, VeloraOpenRecording.ACOUSTIC_SHUFFLE, "ambiguous test");
        assertNull(entries.get("ambiguous test"));
        assertSame(VeloraOpenRecording.ACOUSTIC_SHUFFLE, entries.get("ambiguous test riverco"));
    }

    @Test public void alteredWikimediaVersionLicenseAttributionOrMediaDoesNotPass() throws Exception {
        String digest = "1fe6a481fbd7835b9bd824352ca7ffe1b612d38f";
        String license = "https://creativecommons.org/licenses/by-sa/3.0/";
        JSONObject metadata = new JSONObject().put("ObjectName", entry("AcousticShuffle"))
                .put("Artist", entry("RiverCO")).put("Credit", entry("Own work"))
                .put("LicenseShortName", entry("CC BY-SA 3.0")).put("LicenseUrl", entry(license));
        String validStream = "https://upload.wikimedia.org/wikipedia/commons/a/aa/AcousticShuffle.ogg";
        JSONObject info = new JSONObject().put("url", validStream).put("sha1", digest)
                .put("extmetadata", metadata);
        assertTrue(VeloraOpenRecording.ACOUSTIC_SHUFFLE.matches(
                WikimediaSource.parseTrackPages(wire(info), digest).get(0)));
        assertTrue(WikimediaSource.parseTrackPages(wire(info), "wrong version").isEmpty());
        info.remove("sha1");
        assertTrue(WikimediaSource.parseTrackPages(wire(info), digest).isEmpty());
        assertFalse(VeloraOpenRecording.ACOUSTIC_SHUFFLE.matches(new MusicTrack(
                "commons-7733334", "AcousticShuffle", "RiverCO", "", "", validStream,
                "wikimedia_commons", "https://commons.wikimedia.org/?curid=7733334", 0L, false,
                "Wikimedia Commons", "CC BY-SA 3.0", license, "")));
        info.put("sha1", digest).put("url", "https://spoof.test/wikipedia/commons/a/aa/AcousticShuffle.ogg");
        assertFalse(VeloraOpenRecording.ACOUSTIC_SHUFFLE.matches(
                WikimediaSource.parseTrackPages(wire(info), digest).get(0)));
        info.put("url", validStream);
        metadata.put("LicenseUrl", entry("https://creativecommons.org/licenses/by-nc/3.0/"));
        assertTrue(WikimediaSource.parseTrackPages(wire(info), digest).isEmpty());
    }

    private static JSONObject entry(String value) throws Exception {
        return new JSONObject().put("value", value);
    }

    private static String wire(JSONObject info) throws Exception {
        JSONObject page = new JSONObject().put("pageid", 7733334)
                .put("title", "File:AcousticShuffle.ogg")
                .put("imageinfo", new org.json.JSONArray().put(info));
        return new JSONObject().put("query", new JSONObject().put("pages",
                new JSONObject().put("7733334", page))).toString();
    }

    private MusicTrack commons(String title, String artist, String pageId, String license) {
        return new MusicTrack("commons-" + pageId, title, artist, "", "",
                "https://upload.wikimedia.org/wikipedia/commons/a/aa/test.ogg", "wikimedia_commons",
                "https://commons.wikimedia.org/?curid=" + pageId, 0L, true, "Wikimedia Commons",
                "CC BY-SA 4.0", license, "Test only");
    }

    private MusicTrack samba(String id, String source, String license) {
        return new MusicTrack(id, "Samba par ici", "Rebonnat Mostha", "", "",
                "https://example.test/audio.mp3", "openverse", source, 102000,
                false, "jamendo", "CC BY-SA 3.0", license, "Test only");
    }
}
