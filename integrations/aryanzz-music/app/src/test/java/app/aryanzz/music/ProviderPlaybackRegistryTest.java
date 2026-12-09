package app.aryanzz.music;

import org.junit.Test;

import static org.junit.Assert.*;

public class ProviderPlaybackRegistryTest {
    @Test public void appleCatalogCannotAdvertisePlaybackBeforeAndroidSdkIntegration() {
        ProviderPlaybackRegistry.ProviderInfo apple = ProviderPlaybackRegistry.find("apple_catalog");
        assertEquals(ProviderPlaybackRegistry.PlaybackMode.OFFICIAL_PROVIDER_SDK, apple.mode);
        assertEquals(ProviderPlaybackRegistry.Readiness.ANDROID_SDK_NOT_INTEGRATED, apple.readiness);
        assertFalse(apple.isReady());
        assertTrue(apple.readinessLabel().contains("Katalog saja"));
        String requirement = ProviderPlaybackRegistry.playbackRequirement("APPLE_CATALOG");
        assertTrue(requirement.contains("SDK resmi MusicKit untuk Android"));
        assertTrue(requirement.contains("token pengembang"));
        assertTrue(requirement.contains("akses akun Apple Music"));
        assertTrue(requirement.contains("langganan aktif"));
        assertTrue(requirement.contains("wilayah akun"));
    }

    @Test public void readinessDoesNotChangeOtherPlaybackRoutes() {
        assertTrue(ProviderPlaybackRegistry.find("wikimedia_commons").isReady());
        assertFalse(ProviderPlaybackRegistry.find("youtube_music").isReady());
        assertFalse(ProviderPlaybackRegistry.find(null).isReady());
    }
}
