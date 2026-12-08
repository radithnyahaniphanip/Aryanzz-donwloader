package app.aryanzz.music;

import android.util.Log;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Coordinates provider-specific catalogue queries without owning Android UI state.
 *
 * Search results retain their original source metadata. The UI/player layer must
 * still validate native playback eligibility before placing a result in a queue.
 */
public final class MusicCatalogRepository {
    private static final String TAG = "ARYANZZMusic";

    private MusicCatalogRepository() {
    }

    public static List<MusicTrack> searchAudius(String query) throws Exception {
        String encoded = URLEncoder.encode(query.trim(), StandardCharsets.UTF_8.name());
        return AudiusSource.fetch(
                "/tracks/search?query=" + encoded + "&limit=100&sort_method=relevant");
    }

    public static List<MusicTrack> searchOpenverse(String query, String sourceFilter)
            throws Exception {
        return OpenverseSource.search(query.trim(), 25, sourceFilter);
    }

    public static List<MusicTrack> searchInternetArchive(String query) throws Exception {
        return ArchiveSource.search(query.trim(), 12);
    }

    public static List<MusicTrack> searchWikimedia(String query) throws Exception {
        return WikimediaSource.search(query.trim(), 20);
    }

    public static List<MusicTrack> searchAppleCatalog(String query) throws Exception {
        return AppleMusicSource.search(query.trim(), 40);
    }

    public static List<MusicTrack> searchRelatedRemixes(String query) {
        List<MusicTrack> results = new ArrayList<>();
        String clean = query == null ? "" : query.trim();
        if (clean.length() < 3) return results;

        String normalized = clean.toLowerCase(Locale.ROOT);
        if (normalized.matches(".*\\b(dj|remix|mashup|mix|set|funkot|koplo|breakbeat|slowed|reverb|sped|nightcore|phonk)\\b.*")) {
            return results;
        }

        String[] variants = {
                "DJ remix Indonesia",
                "DJ viral remix Indonesia",
                "DJ TikTok viral",
                "dangdut koplo remix",
                "funkot remix",
                "breakbeat jedag jedug",
                "sholawat remix",
                "campursari remix",
                "DJ tarling remix",
                "DJ Melayu remix"
        };
        Set<String> seen = new HashSet<>();
        for (String variant : variants) {
            try {
                String search = URLEncoder.encode(clean + " " + variant,
                        StandardCharsets.UTF_8.name());
                List<MusicTrack> candidates = AudiusSource.fetch(
                        "/tracks/search?query=" + search + "&limit=18&sort_method=relevant");
                for (MusicTrack candidate : candidates) {
                    if (!matchesRemixSearch(clean, candidate) || !seen.add(candidate.key())) continue;
                    results.add(candidate);
                    if (results.size() >= 90) return results;
                }
            } catch (Exception error) {
                Log.w(TAG, "Audius remix variant unavailable: " + variant, error);
            }
        }
        return results;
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
