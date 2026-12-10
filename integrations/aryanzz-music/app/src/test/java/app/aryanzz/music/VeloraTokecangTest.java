package app.aryanzz.music;

import org.junit.Test;

import static org.junit.Assert.*;

public final class VeloraTokecangTest {
    private static final String ORIGINAL =
            "https://upload.wikimedia.org/wikipedia/commons/6/69/Jawa_Barat_-_Tokecang.wav";
    private static final String SOURCE = "https://commons.wikimedia.org/?curid=75436128";
    private static final String LICENSE = "https://creativecommons.org/licenses/by-sa/4.0/";

    @Test public void exactIndonesianOriginalKeepsCreditAndLicense() {
        VeloraOpenRecording recording = VeloraOpenRecording.optedInMatch(true, "Tokecang");
        assertSame(VeloraOpenRecording.TOKECANG, recording);
        assertSame(recording, VeloraOpenRecording.optedInMatch(true, "Jawa Barat - Tokecang"));
        assertNull(VeloraOpenRecording.optedInMatch(false, "Tokecang"));
        assertNull(VeloraOpenRecording.optedInMatch(true, "DJ Tokecang"));
        MusicTrack exact = recording.verifiedDisplayTrack(audio("commons-75436128", "Jawa Barat - Tokecang", "Duoviotheo", ORIGINAL));
        assertNotNull(exact);
        assertEquals("Tokecang", exact.title);
        assertEquals("Duoviotheo", exact.artist);
        assertEquals("wikimedia_commons:commons-75436128", exact.key());
        assertEquals(ORIGINAL, exact.streamUrl);
        assertEquals(SOURCE, exact.sourceUrl);
        assertEquals(LICENSE, exact.licenseUrl);
        assertTrue(exact.attribution.contains("Duoviotheo"));
        assertNull(recording.verifiedDisplayTrack(audio("commons-75436129", "Jawa Barat - Tokecang", "Duoviotheo", ORIGINAL)));
        assertNull(recording.verifiedDisplayTrack(audio("commons-75436128", "Jawa Barat - Tokecang", "Unrelated", ORIGINAL)));
        assertNull(recording.verifiedDisplayTrack(audio("commons-75436128", "Jawa Barat - Tokecang", "Duoviotheo", "https://example.org/Tokecang.wav")));
    }

    private MusicTrack audio(String id, String title, String artist, String stream) {
        return new MusicTrack(id, title, artist, "", "", stream, "wikimedia_commons", SOURCE,
                101454L, true, "Wikimedia Commons", "CC BY-SA 4.0", LICENSE,
                artist + ". Source: Wikimedia Commons. License: " + LICENSE);
    }
}
