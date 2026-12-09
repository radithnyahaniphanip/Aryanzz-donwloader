package app.aryanzz.music;

import org.junit.Test;

import static org.junit.Assert.assertEquals;

public class VeloraBylineTest {
    @Test public void unverifiedUploadersAreNeverDisplayNames() {
        assertEquals("", VeloraByline.trustedArtist("fixture@example.invalid", "audius", "Audius", "Noise", ""));
        assertEquals("", VeloraByline.trustedArtist("OpaqueUploader721", "funkwhale", "Funkwhale", "Noise", ""));
        assertEquals("", VeloraByline.trustedArtist("OpaqueUploader721", "audius", "Audius", "Noise", "CC BY 4.0"));
        assertEquals("", VeloraByline.trustedArtist("fixture@example.invalid", "local", "", "Noise", ""));
    }

    @Test public void keepsOfficialLocalAndCreditedOpenArtists() {
        assertEquals("Tulus", VeloraByline.trustedArtist("Tulus", "apple_catalog", "Apple Music", "Teh Hijau", ""));
        assertEquals("Nama Artis", VeloraByline.trustedArtist(" Nama Artis ", "local", "", "Lagu", ""));
        assertEquals("RTB45", VeloraByline.trustedArtist("RTB45", "wikimedia_commons", "Wikimedia Commons",
                "Gamelan angka 1 Kraton Ngayogyakarta", "CC BY 4.0"));
    }

    @Test public void sourceNamesAndPlaceholdersDoNotBecomeArtistCredits() {
        assertEquals("", VeloraByline.trustedArtist("Apple Music", "apple_catalog", "Apple Music", "Teh Hijau", ""));
        assertEquals("", VeloraByline.trustedArtist("Unknown Artist", "local", "", "Test Track", ""));
        assertEquals("", VeloraByline.trustedArtist("Test Track", "local", "", "Test Track", ""));
    }
}
