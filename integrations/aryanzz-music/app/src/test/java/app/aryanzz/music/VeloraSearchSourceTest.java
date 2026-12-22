package app.aryanzz.music;

import org.junit.Test;
import static org.junit.Assert.*;

public class VeloraSearchSourceTest {
    @Test public void registrySeparatesNativeSearchAndMetadataReferences() {
        assertEquals(JamendoSource.isConfigured() ? 8 : 7, VeloraSearchSource.choices().size());
        assertTrue(VeloraSearchSource.accepts("ccmixter", "ccmixter", "CC BY"));
        assertTrue(VeloraSearchSource.accepts("dogmazic","dogmazic","CC BY"));
        assertTrue(VeloraSearchSource.accepts("funkwhale", "funkwhale", "CC BY"));
        assertFalse(VeloraSearchSource.accepts("funkwhale", "funkwhale", ""));
        assertTrue(VeloraSearchSource.accepts("audius", "audius", "CC BY"));
        assertTrue(ProviderPlaybackRegistry.find("openverse").supportsNativeAudio());
        assertTrue(ProviderPlaybackRegistry.find("openverse").supportsManualLicensedSearch());
        assertTrue(ProviderPlaybackRegistry.find("apple_catalog").isMetadataReference());
        assertTrue(ProviderPlaybackRegistry.find("youtube_music").isMetadataReference());
        assertFalse(ProviderPlaybackRegistry.find("apple_catalog").supportsNativeAudio());
        assertFalse(ProviderPlaybackRegistry.find("youtube_music").supportsManualLicensedSearch());
        assertNull(VeloraSearchSource.selection("https://example.test/plugin.mochypck"));
        assertNull(VeloraSearchSource.selection("local"));
    }

    @Test public void selectedSourceDispatchesOnlyOneProviderOrNone() {
        assertEquals(VeloraSearchSource.Request.DEVICE_ONLY, VeloraSearchSource.plan("local", VeloraOpenRecording.GAMELAN));
        assertEquals(VeloraSearchSource.Request.REGULAR, VeloraSearchSource.plan("all", VeloraOpenRecording.GAMELAN));
        assertEquals(VeloraSearchSource.Request.SINGLE_PROVIDER_EXACT, VeloraSearchSource.plan("wikimedia_commons", VeloraOpenRecording.GAMELAN));
        assertEquals(VeloraSearchSource.Request.SINGLE_PROVIDER_SEARCH, VeloraSearchSource.plan("openverse", null));
        assertEquals(VeloraSearchSource.Request.SINGLE_PROVIDER_EXACT, VeloraSearchSource.plan("openverse", VeloraOpenRecording.SAMBA));
        assertEquals(VeloraSearchSource.Request.NO_MATCH, VeloraSearchSource.plan("wikimedia_commons", VeloraOpenRecording.SAMBA));
        assertEquals(VeloraSearchSource.Request.NO_MATCH, VeloraSearchSource.plan("openverse", VeloraOpenRecording.GAMELAN));
        assertTrue(VeloraSearchSource.accepts("openverse", "openverse", "CC BY-SA 3.0"));
        assertFalse(VeloraSearchSource.accepts("openverse", "wikimedia_commons", "CC BY 4.0"));
        assertFalse(VeloraSearchSource.accepts("openverse", "openverse", ""));
    }
}
