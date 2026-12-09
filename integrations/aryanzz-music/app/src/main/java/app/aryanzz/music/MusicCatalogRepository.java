package app.aryanzz.music;

import android.util.Log;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * Coordinates provider-specific catalogue queries without owning Android UI state.
 * Every returned result is filtered by MainActivity's native playback gate.
 */
public final class MusicCatalogRepository {
    private static final String TAG = "ARYANZZMusic";

    private MusicCatalogRepository() {}

    private interface FallbackSearch {
        List<MusicTrack> search(String query) throws Exception;
    }

    private static final class FallbackProvider {
        final String id;
        final FallbackSearch search;

        FallbackProvider(String id, FallbackSearch search) {
            this.id = id;
            this.search = search;
        }
    }

    // Keep the fallback order aligned with the app's native playback priority.
    // Catalogue-only services are deliberately excluded from this registry.
    private static final List<FallbackProvider> FALLBACK_PROVIDERS = createFallbackProviders();

    private static List<FallbackProvider> createFallbackProviders() {
        List<FallbackProvider> providers = new ArrayList<>();
        providers.add(new FallbackProvider("audius", MusicCatalogRepository::searchAudius));
        providers.add(new FallbackProvider("funkwhale", MusicCatalogRepository::searchFunkwhale));
        providers.add(new FallbackProvider("ccmixter", MusicCatalogRepository::searchCcMixter));
        providers.add(new FallbackProvider("jamendo", MusicCatalogRepository::searchJamendo));
        providers.add(new FallbackProvider("openverse", query -> searchOpenverse(query, "")));
        providers.add(new FallbackProvider("internet_archive", MusicCatalogRepository::searchInternetArchive));
        providers.add(new FallbackProvider("wikimedia_commons", MusicCatalogRepository::searchWikimedia));
        return Collections.unmodifiableList(providers);
    }

    /**
     * Finds a different, currently playable source for the exact same recording.
     * Every provider is checked against its playback capability, exact title/artist
     * identity, duration when known, and a bounded live media-byte probe.
     */
    public static MusicTrack findExactPlayableAlternative(MusicTrack original) {
        if (original == null || original.title.trim().isEmpty()
                || original.artist.trim().isEmpty()) return null;
        String query = (original.title + " " + original.artist).trim();

        for (FallbackProvider provider : FALLBACK_PROVIDERS) {
            if (Thread.currentThread().isInterrupted()) return null;
            if (provider.id.equals(original.source)) continue;

            ProviderPlaybackRegistry.ProviderInfo capability =
                    ProviderPlaybackRegistry.find(provider.id);
            if (capability.mode != ProviderPlaybackRegistry.PlaybackMode.NATIVE_MEDIA3
                    || !capability.isReady()) continue;

            try {
                List<MusicTrack> candidates = provider.search.search(query);
                if (candidates == null) continue;
                for (MusicTrack candidate : candidates) {
                    if (Thread.currentThread().isInterrupted()) return null;
                    if (candidate == null || !provider.id.equals(candidate.source)) continue;
                    if (!MusicProviderFallbackMatcher.matches(original, candidate)) continue;
                    if (!MusicAudioUrlVerifier.isAccessible(candidate)) continue;
                    return candidate;
                }
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
                return null;
            } catch (Exception error) {
                Log.w(TAG, "Exact playback fallback provider " + provider.id + " failed.", error);
            }
        }
        return null;
    }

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

    /** Retained for charts/artwork discovery only; never mixed into playable search rows. */
    public static List<MusicTrack> searchAppleCatalog(String query) throws Exception {
        return AppleMusicSource.search(query.trim(), 40);
    }

    /**
     * Retry Indonesian DJ/remix searches with the core title as well as genre-specific
     * variants. Queries that already contain "DJ" or "remix" are deliberately not skipped.
     */
    public static List<MusicTrack> searchRelatedRemixes(String query) {
        List<MusicTrack> results = new ArrayList<>();
        String clean = query == null ? "" : query.trim();
        if (clean.length() < 2 || !MusicSearchRelevance.requestsRemix(clean)) return results;

        String core = coreQuery(clean);
        Set<String> queries = new LinkedHashSet<>();
        if (MusicSearchRelevance.isBroadRemixQuery(clean)) {
            queries.add(clean);
            if ("dj".equals(MusicSearchRelevance.normalize(clean))) {
                queries.add("DJ remix");
                queries.add("DJ set");
            }
        } else {
            if (core.isEmpty()) return results;
            queries.add(clean);
            queries.add(core);
            queries.add(core + " remix");
        }

        Set<String> seen = new HashSet<>();
        for (String variant : queries) {
            if (Thread.currentThread().isInterrupted()) break;
            if (variant.trim().isEmpty()) continue;
            try {
                String search = URLEncoder.encode(variant, StandardCharsets.UTF_8.name());
                List<MusicTrack> candidates = AudiusSource.fetch(
                        "/tracks/search?query=" + search + "&limit=24&sort_method=relevant");
                for (MusicTrack candidate : candidates) {
                    if (candidate == null || MusicSearchRelevance.score(clean, candidate.title, candidate.artist) < 0
                            || !seen.add(candidate.key())) continue;
                    results.add(candidate);
                    if (results.size() >= 120) return results;
                }
            } catch (Exception error) {
                Log.w(TAG, "Audius remix variant unavailable.", error);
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
