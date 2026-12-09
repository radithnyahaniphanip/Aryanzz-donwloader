package app.aryanzz.music;

import android.util.Log;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * Coordinates provider-specific catalogue queries without owning Android UI state.
 * Direct-audio results are verified before native playback; Apple/YouTube catalogue
 * results remain metadata-only and are resolved separately before entering Media3.
 */
public final class MusicCatalogRepository {
    private static final String TAG = "ARYANZZMusic";

    private MusicCatalogRepository() {}

    public static List<MusicTrack> searchAudius(String query) throws Exception {
        String encoded = URLEncoder.encode(query.trim(), StandardCharsets.UTF_8.name());
        return filterPresetEvidence(query, AudiusSource.fetch(
                "/tracks/search?query=" + encoded + "&limit=100&sort_method=relevant"));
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
        return filterPresetEvidence(query, results);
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
        return filterPresetEvidence(query, results);
    }

    public static List<MusicTrack> searchWikimedia(String query) throws Exception {
        String core = coreQuery(query);
        return filterPresetEvidence(query, WikimediaSource.search(core.isEmpty() ? query.trim() : core, 20));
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
        return filterPresetEvidence(query, results);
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
        return filterPresetEvidence(query, results);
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
        return filterPresetEvidence(query, results);
    }

    /** Metadata-only Apple Music search; results are never treated as direct audio streams. */
    public static List<MusicTrack> searchAppleCatalog(String query) throws Exception {
        return AppleMusicSource.search(query.trim(), 40);
    }

    /** Metadata-only YouTube Music search, including album, artist and playlist collections. */
    public static YouTubeMusicSource.CatalogResults searchYouTubeMusicCatalog(String query)
            throws Exception {
        return YouTubeMusicSource.searchCatalog(query.trim(), 50);
    }

    /**
     * Retry Indonesian DJ/remix searches with the core title as well as genre-specific
     * variants. Queries that already contain "DJ" or "remix" are deliberately not skipped.
     */
    public static List<MusicTrack> searchRelatedRemixes(String query) {
        List<MusicTrack> results = new ArrayList<>();
        String clean = query == null ? "" : query.trim();
        if (clean.isEmpty() || !MusicSearchRelevance.requestsRemix(clean)) return results;

        boolean broad = MusicSearchRelevance.isBroadRemixQuery(clean);
        String core = coreQuery(clean);
        Set<String> queries = new LinkedHashSet<>();
        if (broad) {
            // A one-word "DJ" or "remix" query should discover actual mixes,
            // not stop because there is no title core to extract.
            queries.add("DJ remix");
            queries.add("DJ mix");
            queries.add("DJ set");
            queries.add("DJ mashup");
        } else {
            queries.add(clean);
            if (!core.isEmpty() && !core.equalsIgnoreCase(clean)) {
                queries.add(core);
                queries.add(core + " remix");
            }
        }

        Set<String> seen = new HashSet<>();
        for (String variant : queries) {
            if (Thread.currentThread().isInterrupted() || results.size() >= 120) break;
            try {
                String encoded = URLEncoder.encode(variant, StandardCharsets.UTF_8.name());
                appendRelatedCandidates(results, seen, clean, AudiusSource.fetch(
                        "/tracks/search?query=" + encoded + "&limit=40&sort_method=relevant"));
            } catch (Exception error) {
                Log.w(TAG, "Audius remix variant unavailable.", error);
            }
            if (results.size() >= 120) break;
            // Keep the supplemental fan-out bounded: every query already searches
            // all configured sources once; only the first broad variant needs the
            // extra cross-provider remix pass.
            if (!broad || "DJ remix".equals(variant)) {
                try {
                    appendRelatedCandidates(results, seen, clean, FunkwhaleSource.search(variant, 20));
                } catch (Exception error) {
                    Log.w(TAG, "Funkwhale remix variant unavailable.", error);
                }
                if (results.size() >= 120) break;
            }
            if (broad && "DJ remix".equals(variant)) {
                try {
                    appendRelatedCandidates(results, seen, clean, CcMixterSource.search(variant, 20));
                } catch (Exception error) {
                    Log.w(TAG, "ccMixter remix variant unavailable.", error);
                }
                if (results.size() >= 120) break;
                if (JamendoSource.isConfigured()) {
                    try {
                        appendRelatedCandidates(results, seen, clean, JamendoSource.search(variant, 20));
                    } catch (Exception error) {
                        Log.w(TAG, "Jamendo remix variant unavailable.", error);
                    }
                }
            }
        }
        return results;
    }

    private static void appendRelatedCandidates(List<MusicTrack> destination, Set<String> seen,
                                                String originalQuery, List<MusicTrack> incoming) {
        if (incoming == null) return;
        for (MusicTrack candidate : incoming) {
            if (candidate == null || destination.size() >= 120) continue;
            if (MusicSearchRelevance.score(originalQuery, candidate.title, candidate.artist) < 0
                    || !seen.add(candidate.key())) continue;
            destination.add(candidate);
        }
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
        // Keep the original script/diacritics in ordinary provider queries.
        return MusicSearchRelevance.requestsRemix(query)
                ? MusicSearchRelevance.remixCore(query) : query.trim();
    }

    private static List<MusicTrack> filterPresetEvidence(String query, List<MusicTrack> tracks) {
        if (!MusicSearchRelevance.requiresIndonesianTitleEvidence(query)) return tracks;
        // Discovery mode may skip strict title matching in the app. Use a narrower
        // contract here for these presets while the catalog lacks real genre metadata.
        List<MusicTrack> relevant = new ArrayList<>();
        for (MusicTrack track : tracks) if (track != null
                && MusicSearchRelevance.score(query, track.title, track.artist) >= 0) relevant.add(track);
        return relevant;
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

}
