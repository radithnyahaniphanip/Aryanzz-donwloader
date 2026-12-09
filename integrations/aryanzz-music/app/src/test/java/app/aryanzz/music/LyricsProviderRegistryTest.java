package app.aryanzz.music;

import org.junit.Test;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

public final class LyricsProviderRegistryTest {
    @Test public void exposesEightDistinctProvidersInStableDefaultOrder() {
        assertEquals(Arrays.asList("Zemer", "BetterLyrics", "LRCLIB", "LyricsPlus",
                "KuGou", "Paxsenix", "YouTubeMusic", "YouTubeSubtitle"),
                LyricsProviderRegistry.defaultOrder());
        assertEquals(8, LyricsProviderRegistry.all().size());
    }

    @Test public void canonicalizesAliasesAndDropsUnknownOrDuplicateEntries() {
        assertEquals(Arrays.asList("YouTubeMusic", "LRCLIB", "KuGou"),
                LyricsProviderRegistry.canonicalOrder(Arrays.asList(
                        "youtube_music", "lrc", "KUGOU", "youtube", "unknown")));
    }

    @Test public void nullOrderUsesDefaultsButExplicitEmptyOrderStaysEmpty() {
        assertEquals(LyricsProviderRegistry.defaultOrder(),
                LyricsProviderRegistry.canonicalOrder(null));
        assertTrue(LyricsProviderRegistry.canonicalOrder(java.util.Collections.emptyList()).isEmpty());
    }

    @Test public void savedPriorityIsKeptAndNewProvidersAppendWithoutDuplicates() {
        Map<String, Boolean> enabled = allEnabled();
        List<String> actual = LyricsProviderRegistry.enabledProviders(
                "LRCLIB,Zemer,LRCLIB,unknown", enabled);
        assertEquals(Arrays.asList("LRCLIB", "Zemer", "BetterLyrics", "LyricsPlus",
                "KuGou", "Paxsenix", "YouTubeMusic", "YouTubeSubtitle"), actual);
    }

    @Test public void disabledProvidersAreRemovedWithoutChangingRemainingPriority() {
        Map<String, Boolean> enabled = allEnabled();
        enabled.put("BetterLyrics", false);
        enabled.put("YouTubeSubtitle", false);
        assertEquals(Arrays.asList("Zemer", "LRCLIB", "LyricsPlus", "KuGou",
                        "Paxsenix", "YouTubeMusic"),
                LyricsProviderRegistry.enabledProviders("Zemer,BetterLyrics,LRCLIB,LyricsPlus,"
                        + "KuGou,Paxsenix,YouTubeMusic,YouTubeSubtitle", enabled));
    }

    @Test public void oldPreferenceStringsStillGainNewlyAddedProviders() {
        Map<String, Boolean> enabled = allEnabled();
        assertEquals(Arrays.asList("LRCLIB", "Zemer", "BetterLyrics", "LyricsPlus",
                        "KuGou", "Paxsenix", "YouTubeMusic", "YouTubeSubtitle"),
                LyricsProviderRegistry.enabledProviders("LRCLIB", enabled));
    }

    @Test public void providerDescriptionsDoNotPretendToReportLiveAvailability() {
        LyricsProviderRegistry.Provider provider = LyricsProviderRegistry.find("youtube_subtitle");
        assertEquals("YouTubeSubtitle", provider.id);
        assertTrue(provider.matching.contains("exact video"));
        assertNull(LyricsProviderRegistry.find("provider-that-does-not-exist"));
    }

    private static Map<String, Boolean> allEnabled() {
        Map<String, Boolean> enabled = new HashMap<>();
        for (String provider : LyricsProviderRegistry.defaultOrder()) enabled.put(provider, true);
        return enabled;
    }
}
