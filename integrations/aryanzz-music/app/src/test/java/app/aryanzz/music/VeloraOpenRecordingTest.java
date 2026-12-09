package app.aryanzz.music;

import org.junit.Test;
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

    private MusicTrack commons(String title, String artist, String pageId, String license) {
        return new MusicTrack("commons-" + pageId, title, artist, "", "",
                "https://upload.wikimedia.org/test.ogg", "wikimedia_commons",
                "https://commons.wikimedia.org/?curid=" + pageId, 0L, true, "Wikimedia Commons",
                "CC BY-SA 4.0", license, "Test only");
    }

    private MusicTrack samba(String id, String source, String license) {
        return new MusicTrack(id, "Samba par ici", "Rebonnat Mostha", "", "",
                "https://example.test/audio.mp3", "openverse", source, 102000,
                false, "jamendo", "CC BY-SA 3.0", license, "Test only");
    }
}
