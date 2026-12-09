package app.aryanzz.music;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Canonical registry for Velora's public lyrics adapters.
 *
 * The registry describes sources and resolves user priority/enabled preferences.
 * It deliberately does not claim a provider is online: availability is determined
 * only by an actual lookup attempt.
 */
public final class LyricsProviderRegistry {
    public static final class Provider {
        public final String id;
        public final String name;
        public final String type;
        public final String matching;
        public final String timing;

        private Provider(String id, String name, String type, String matching, String timing) {
            this.id = id;
            this.name = name;
            this.type = type;
            this.matching = matching;
            this.timing = timing;
        }
    }

    private static final List<Provider> PROVIDERS;
    private static final List<String> DEFAULT_ORDER = Collections.unmodifiableList(Arrays.asList(
            "Zemer", "BetterLyrics", "LRCLIB", "LyricsPlus",
            "KuGou", "Paxsenix", "YouTubeMusic", "YouTubeSubtitle"));

    static {
        List<Provider> providers = new ArrayList<>();
        providers.add(new Provider("Zemer", "Zemer", "Video-linked resolver",
                "Resolves lyrics only after an exact YouTube Music title, artist and duration match.",
                "Line, word or plain text only when supplied by the linked source."));
        providers.add(new Provider("BetterLyrics", "Better Lyrics", "TTML catalogue",
                "Uses the requested title, artist and optional album/duration.",
                "TTML line/word timestamps when present."));
        providers.add(new Provider("LRCLIB", "LRCLIB", "Open lyrics catalogue",
                "Exact normalized title and artist; duration tolerance is 12 seconds when known.",
                "Synced LRC or plain text."));
        providers.add(new Provider("LyricsPlus", "LyricsPlus", "Public API mirrors",
                "Checks returned title/artist metadata when the provider supplies it.",
                "Line/word timestamps or plain text."));
        providers.add(new Provider("KuGou", "KuGou", "LRC catalogue",
                "Requires exact returned song/artist metadata and duration tolerance when known.",
                "Synced LRC."));
        providers.add(new Provider("Paxsenix", "Paxsenix", "Apple Music lyrics adapter",
                "Matches Apple Music title, artist and duration before requesting lyrics.",
                "TTML, enhanced LRC or plain text."));
        providers.add(new Provider("YouTubeMusic", "YouTube Music", "YouTube Music lyrics tab",
                "Requires an exact video title/artist match and duration tolerance when known.",
                "Line-synced or plain text."));
        providers.add(new Provider("YouTubeSubtitle", "YouTube Subtitle", "Video captions",
                "Requires an exact video title/artist match and duration tolerance when known.",
                "Timestamped captions; may be automatic captions."));
        PROVIDERS = Collections.unmodifiableList(providers);
    }

    private LyricsProviderRegistry() {}

    public static List<Provider> all() {
        return PROVIDERS;
    }

    public static List<String> defaultOrder() {
        return DEFAULT_ORDER;
    }

    public static Provider find(String value) {
        String canonical = canonicalName(value);
        if (canonical.isEmpty()) return null;
        for (Provider provider : PROVIDERS) {
            if (provider.id.equals(canonical)) return provider;
        }
        return null;
    }

    public static String canonicalName(String value) {
        if (value == null) return "";
        String key = value.trim().toLowerCase(Locale.ROOT)
                .replaceAll("[\\s_\\-]+", "");
        switch (key) {
            case "zemer": return "Zemer";
            case "betterlyrics": case "betterlyric": return "BetterLyrics";
            case "lrclib": case "lrc": return "LRCLIB";
            case "lyricsplus": return "LyricsPlus";
            case "kugou": case "kuge": return "KuGou";
            case "paxsenix": return "Paxsenix";
            case "youtubemusic": case "youtube": return "YouTubeMusic";
            case "youtubesubtitle": case "youtubecaptions": case "subtitle": return "YouTubeSubtitle";
            default: return "";
        }
    }

    /**
     * Canonicalizes a saved/requested order without silently adding disabled sources.
     * null means the registry default; an explicitly empty list means no providers.
     */
    public static List<String> canonicalOrder(List<String> requested) {
        if (requested == null) return DEFAULT_ORDER;
        LinkedHashSet<String> ordered = new LinkedHashSet<>();
        for (String raw : requested) {
            String canonical = canonicalName(raw);
            if (!canonical.isEmpty()) ordered.add(canonical);
        }
        return Collections.unmodifiableList(new ArrayList<>(ordered));
    }

    /**
     * Applies the saved priority order and enabled flags. Newly introduced providers
     * are appended in stable default order, so an older preference string remains valid.
     */
    public static List<String> enabledProviders(String savedOrder, Map<String, Boolean> enabled) {
        List<String> configured = new ArrayList<>();
        if (savedOrder != null && !savedOrder.trim().isEmpty()) {
            configured.addAll(Arrays.asList(savedOrder.split(",")));
        }
        LinkedHashSet<String> order = new LinkedHashSet<>(canonicalOrder(configured));
        order.addAll(DEFAULT_ORDER);

        List<String> result = new ArrayList<>();
        for (String provider : order) {
            if (Boolean.TRUE.equals(enabled == null ? null : enabled.get(provider))) {
                result.add(provider);
            }
        }
        return Collections.unmodifiableList(result);
    }
}
