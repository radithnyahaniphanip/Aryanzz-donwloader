package app.aryanzz.music;

import android.util.Log;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Coordinates provider-specific catalogue queries without owning Android UI state.
 * Every returned result is filtered by MainActivity's native playback gate.
 */
public final class MusicCatalogRepository {
    private static final String TAG = "ARYANZZMusic";

    private MusicCatalogRepository() {}

    public static List<MusicTrack> searchAudius(String query) throws Exception {
        String encoded = URLEncoder.encode(query.trim(), StandardCharsets.UTF_8.name());
        return AudiusSource.fetch(
                "/tracks/search?query=" + encoded + "&limit=100&sort_method=relevant");
    }

    public static List<MusicTrack> searchOpenverse(String query, String sourceFilter)
            throws Exception {
        List<MusicTrack> results = new ArrayList<>();
        Exception lastError = null;
        for (String variant : queryVariants(query, 2)) {
            try {
                addUnique(results, OpenverseSource.search(variant, 20, sourceFilter), 40);
            } catch (Exception error) {
                lastError = error;
                Log.w(TAG, "Openverse query variant failed.", error);
            }
        }
        if (results.isEmpty() && lastError != null) throw lastError;
        return results;
    }

    public static List<MusicTrack> searchInternetArchive(String query) throws Exception {
        List<MusicTrack> results = new ArrayList<>();
        Exception lastError = null;
        for (String variant : queryVariants(query, 2)) {
            try {
                addUnique(results, ArchiveSource.search(variant, 10), 20);
            } catch (Exception error) {
                lastError = error;
                Log.w(TAG, "Internet Archive query variant failed.", error);
            }
        }
        if (results.isEmpty() && lastError != null) throw lastError;
        return results;
    }

    public static List<MusicTrack> searchWikimedia(String query) throws Exception {
        String core = coreQuery(query);
        return WikimediaSource.search(core.isEmpty() ? query.trim() : core, 20);
    }

    public static List<MusicTrack> searchFunkwhale(String query) throws Exception {
        List<MusicTrack> results = new ArrayList<>();
        Exception lastError = null;
        for (String variant : queryVariants(query, 2)) {
            try {
                addUnique(results, FunkwhaleSource.search(variant, 20), 40);
            } catch (Exception error) {
                lastError = error;
                Log.w(TAG, "Funkwhale query variant failed.", error);
            }
        }
        if (results.isEmpty() && lastError != null) throw lastError;
        return results;
    }

    public static List<MusicTrack> searchCcMixter(String query) throws Exception {
        List<MusicTrack> results = new ArrayList<>();
        Exception lastError = null;
        for (String variant : queryVariants(query, 2)) {
            try {
                addUnique(results, CcMixterSource.search(variant, 30), 50);
            } catch (Exception error) {
                lastError = error;
                Log.w(TAG, "ccMixter query variant failed.", error);
            }
        }
        if (results.isEmpty() && lastError != null) throw lastError;
        return results;
    }

    public static List<MusicTrack> searchJamendo(String query) throws Exception {
        List<MusicTrack> results = new ArrayList<>();
        if (!JamendoSource.isConfigured()) return results;
        Exception lastError = null;
        for (String variant : queryVariants(query, 2)) {
            try {
                addUnique(results, JamendoSource.search(variant, 20), 40);
            } catch (Exception error) {
                lastError = error;
                Log.w(TAG, "Jamendo query variant failed.", error);
            }
        }
        if (results.isEmpty() && lastError != null) throw lastError;
        return results;
    }

    /** Apple Music contributes catalogue metadata only; it never supplies a native stream. */
    public static List<MusicTrack> searchAppleCatalog(String query) throws Exception {
        return AppleMusicSource.search(query.trim(), 40);
    }

    /** YouTube Music contributes song and collection metadata only. */
    public static YouTubeMusicSource.CatalogResults searchYouTubeCatalog(String query)
            throws Exception {
        return YouTubeMusicSource.searchCatalog(query.trim(), 40);
    }

    /**
     * Retry Indonesian DJ/remix searches with the core title as well as genre-specific
     * variants. Queries that already contain "DJ" or "remix" are deliberately not skipped.
     */
    public static List<MusicTrack> searchRelatedRemixes(String query) {
        List<MusicTrack> results = new ArrayList<>();
        String clean = query == null ? "" : query.trim();
        if (clean.length() < 2) return results;

        String core = coreQuery(clean);
        if (core.isEmpty()) core = clean;
        Set<String> queries = new LinkedHashSet<>();
        queries.add(clean);
        queries.add(core);
        String[] suffixes = {
                "DJ remix", "DJ viral TikTok", "jedag jedug remix",
                "breakbeat remix", "funkot remix", "dangdut koplo remix"
        };
        for (String suffix : suffixes) queries.add(core + " " + suffix);

        Set<String> seen = new HashSet<>();
        for (String variant : queries) {
            if (variant.trim().isEmpty()) continue;
            try {
                String search = URLEncoder.encode(variant, StandardCharsets.UTF_8.name());
                List<MusicTrack> candidates = AudiusSource.fetch(
                        "/tracks/search?query=" + search + "&limit=24&sort_method=relevant");
                for (MusicTrack candidate : candidates) {
                    if (!matchesRemixSearch(core, candidate) || !seen.add(candidate.key())) continue;
                    results.add(candidate);
                    if (results.size() >= 120) return results;
                }
            } catch (Exception error) {
                Log.w(TAG, "Audius remix variant unavailable: " + variant, error);
            }
        }
        return results;
    }

    private static List<String> queryVariants(String query, int limit) {
        List<String> variants = new ArrayList<>();
        String clean = query == null ? "" : query.trim().replaceAll("\\s+", " ");
        if (clean.isEmpty()) return variants;
        variants.add(clean);
        String core = coreQuery(clean);
        if (!core.isEmpty() && !core.equalsIgnoreCase(clean) && variants.size() < limit) {
            variants.add(core);
        }
        return variants;
    }

    private static String coreQuery(String query) {
        if (query == null) return "";
        return query.toLowerCase(Locale.ROOT)
                .replaceAll("(?i)\\b(dj|remix|mashup|mix|set|funkot|koplo|breakbeat|slowed|reverb|sped|nightcore|phonk|viral|tiktok|jedag|jedug|bass|boosted|official|music|lagu|full|mp3|audio|song)\\b", " ")
                .replaceAll("[^\\p{L}\\p{N}]+", " ")
                .replaceAll("\\s+", " ").trim();
    }

    private static void addUnique(List<MusicTrack> destination,
                                  List<MusicTrack> incoming, int limit) {
        if (incoming == null) return;
        Set<String> seen = new HashSet<>();
        for (MusicTrack current : destination) if (current != null) seen.add(current.key());
        for (MusicTrack track : incoming) {
            if (track == null || destination.size() >= limit) continue;
            if (seen.add(track.key())) destination.add(track);
        }
    }

    private static boolean matchesRemixSearch(String query, MusicTrack candidate) {
        if (candidate == null) return false;
        String haystack = (candidate.title + " " + candidate.artist)
                .toLowerCase(Locale.ROOT).replaceAll("[^\\p{L}\\p{N}]+", " ");
        String normalized = query.toLowerCase(Locale.ROOT)
                .replaceAll("[^\\p{L}\\p{N}]+", " ").trim();
        String[] words = normalized.split("\\s+");
        int useful = 0;
        int matched = 0;
        for (String word : words) {
            if (word.length() < 3) continue;
            useful++;
            if (haystack.contains(word)) matched++;
        }
        return useful > 0 && matched >= Math.min(2, useful);
    }
}
