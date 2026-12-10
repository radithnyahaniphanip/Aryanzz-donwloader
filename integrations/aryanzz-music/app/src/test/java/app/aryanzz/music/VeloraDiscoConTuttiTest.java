package app.aryanzz.music;

import org.junit.Test;

import static org.junit.Assert.*;

public final class VeloraDiscoConTuttiTest {
    @Test public void pinsExactOriginalAndCreditsWithoutAdvertisingDownloads() {
        VeloraIncompetech recording = VeloraIncompetech.exactTitle("Disco con Tutti");
        assertNotNull(recording);
        assertSame(recording, VeloraIncompetech.exactTitle("Disco con Tutti Kevin MacLeod"));
        assertNull(VeloraIncompetech.exactTitle("DJ Disco con Tutti"));
        assertNull(VeloraIncompetech.exactTitle("Disco con Tutti cover"));
        MusicTrack track = recording.load().get(0);
        assertSame(recording, VeloraIncompetech.match(track));
        assertEquals("incompetech:USUAN1200091", track.key());
        assertEquals("Kevin MacLeod", track.artist);
        assertEquals("Incompetech", track.provider);
        assertEquals("CC BY 4.0", track.license);
        assertEquals("https://creativecommons.org/licenses/by/4.0/", track.licenseUrl);
        assertEquals("https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1200091", track.sourceUrl);
        assertEquals("https://incompetech.com/music/royalty-free/mp3-royaltyfree/Disco%20con%20Tutti.mp3", track.playableUrl());
        assertEquals(236_352L, track.durationMs);
        assertEquals(9_456_279L, recording.byteCount);
        assertFalse(track.downloadable);
        assertTrue(track.artworkUrl.isEmpty());
        assertTrue(track.attribution.contains("Disco con Tutti"));
        assertTrue(track.attribution.contains("Kevin MacLeod"));
        assertTrue(track.attribution.contains(track.licenseUrl));
    }
}
