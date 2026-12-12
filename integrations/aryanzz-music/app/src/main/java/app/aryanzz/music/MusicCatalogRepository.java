package app.aryanzz.music;

import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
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

    /**
     * Reads the pre-indexed D1 catalogue. This is an additional discovery source;
     * native playback eligibility and the source-specific adapters remain authoritative.
     */
    public static List<MusicTrack> searchIndexedCatalog(String query, boolean djOnly, int limit)
            throws Exception {
        String clean = query == null ? "" : query.trim();
        List<MusicTrack> tracks = new ArrayList<>();
        if (clean.length() < 2) return tracks;
        int safeLimit = Math.max(1, Math.min(limit, 50));
        String address = BuildConfig.MUSIC_API_BASE_URL + "/api/velora/catalog/search?q="
                + URLEncoder.encode(clean, StandardCharsets.UTF_8.name())
                + "&limit=" + safeLimit + (djOnly ? "&dj=1" : "");
        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        connection.setRequestMethod("GET");
        connection.setConnectTimeout(BuildConfig.VELORA_STANDALONE ? 4500 : 8000);
        connection.setReadTimeout(BuildConfig.VELORA_STANDALONE ? 6000 : 12000);
        connection.setInstanceFollowRedirects(false);
        connection.setRequestProperty("Accept", "application/json");
        connection.setRequestProperty("User-Agent", BuildConfig.VELORA_STANDALONE
                ? "Velora/1.0" : "ARYANZZMusic/1.0");
        try {
            int status = connection.getResponseCode();
            InputStream stream = status >= 200 && status < 300
                    ? connection.getInputStream() : connection.getErrorStream();
            if (stream == null) throw new IllegalStateException("Velora catalogue returned HTTP " + status);
            StringBuilder body = new StringBuilder();
            try (InputStream input = stream;
                 BufferedReader reader = new BufferedReader(
                         new InputStreamReader(input, StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    body.append(line);
                    if (body.length() > 2_000_000) {
                        throw new IllegalStateException("Velora catalogue response is too large");
                    }
                }
            }
            if (status < 200 || status >= 300) {
                throw new IllegalStateException("Velora catalogue returned HTTP " + status);
            }
            JSONObject payload = new JSONObject(body.toString());
            if (!payload.optBoolean("ok", false)) {
                throw new IllegalStateException("Velora catalogue response is unavailable");
            }
            JSONArray items = payload.optJSONArray("items");
            if (items == null) return tracks;
            for (int i = 0; i < items.length() && tracks.size() < safeLimit; i++) {
                JSONObject item = items.optJSONObject(i);
                if (item == null) continue;
                String id = item.optString("id", "").trim();
                String title = item.optString("title", "").trim();
                String artist = item.optString("artist", "").trim();
                String source = item.optString("source", "").trim().toLowerCase(java.util.Locale.ROOT);
                if (id.isEmpty() || title.isEmpty() || artist.isEmpty()
                        || !("audius".equals(source) || "openverse".equals(source)
                        || "internet_archive".equals(source))) continue;
                long durationMs = item.optLong("durationMs", 0L);
                if (durationMs <= 0L || durationMs > 86400000L) continue;
                tracks.add(new MusicTrack(
                        id, title, artist, item.optString("album", ""),
                        item.optString("artworkUrl", ""), item.optString("streamUrl", ""),
                        source, item.optString("sourceUrl", ""), durationMs, false,
                        item.optString("provider", source), item.optString("license", ""),
                        item.optString("licenseUrl", ""), item.optString("attribution", "")
                ));
            }
            return tracks;
        } finally {
            connection.disconnect();
        }
    }

    public static List<MusicTrack> searchAudius(String query) throws Exception {
        String encoded = URLEncoder.encode(query.trim(), StandardCharsets.UTF_8.name());
        return filterPresetEvidence(query, AudiusSource.fetch(
                "/tracks/search?query=" + encoded + "&limit=" + (BuildConfig.VELORA_LIRAVA_PREVIEW ? 50 : 100) + "&sort_method=relevant"));
    }

    /**
     * One user-triggered continuation for the current search. Intentionally skip
     * the same 100 provider entries requested by searchAudius, not the number of
     * licensed tracks surviving its filters. Do not auto-fetch additional pages.
     */
    public static List<MusicTrack> searchAudiusNextPage(String query) throws Exception {
        String path = audiusNextPagePath(query);
        if (path.isEmpty()) return new ArrayList<>();
        return filterPresetEvidence(query, AudiusSource.fetch(path));
    }

    static List<MusicTrack> searchAudiusPage(String query, int page) throws Exception {
        if (!VeloraCatalogContinuation.validPage(page)) return new ArrayList<>();
        if (!BuildConfig.VELORA_LIRAVA_PREVIEW) return page == 1 ? searchAudius(query) : searchAudiusNextPage(query);
        String path = audiusLiravaPagePath(query, page);
        return path.isEmpty() ? new ArrayList<>() : filterPresetEvidence(query, AudiusSource.fetch(path));
    }

    static String audiusLiravaPagePath(String query, int page) throws Exception {
        String clean = query == null ? "" : query.trim();
        if (clean.length() < 2 || clean.length() > 256 || page < 1 || page > 20) return "";
        return "/tracks/search?query=" + URLEncoder.encode(clean, StandardCharsets.UTF_8.name())
                + "&limit=50&offset=" + ((page - 1) * 50) + "&sort_method=relevant";
    }

    static String audiusNextPagePath(String query) throws Exception {
        String clean = query == null ? "" : query.trim();
        if (clean.length() < 2 || clean.length() > 256) return "";
        String encoded = URLEncoder.encode(clean, StandardCharsets.UTF_8.name());
        return "/tracks/search?query=" + encoded + "&limit=20&offset=100&sort_method=relevant";
    }

    public static List<MusicTrack> searchOpenverse(String query, String sourceFilter)
            throws Exception {
        return searchOpenversePage(query,sourceFilter,1);
    }

    static List<MusicTrack> searchOpenversePage(String query,String sourceFilter,int page)throws Exception{
        if(!VeloraCatalogContinuation.validPage(page))return new ArrayList<>();
        List<MusicTrack> results = new ArrayList<>();
        Exception lastError = null;
        for (String variant : queryVariants(query, 2)) {
            try {
                addUnique(results, OpenverseSource.searchPage(variant, 20, sourceFilter,page), 40);
            } catch (Exception error) {
                lastError = error;
                Log.w(TAG, "Openverse query variant failed.", error);
            }
        }
        if (results.isEmpty() && lastError != null) throw lastError;
        return filterPresetEvidence(query, results);
    }

    public static List<MusicTrack> searchInternetArchive(String query) throws Exception {
        return searchInternetArchivePage(query,1);
    }

    static List<MusicTrack> searchInternetArchivePage(String query,int page)throws Exception{
        if(!VeloraCatalogContinuation.validPage(page))return new ArrayList<>();
        List<MusicTrack> results = new ArrayList<>();
        Exception lastError = null;
        for (String variant : queryVariants(query, 2)) {
            try {
                addUnique(results, ArchiveSource.searchPage(variant, 10,page), 20);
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

    static final class WikimediaPage {
        final List<MusicTrack> tracks;
        final WikimediaSource.NextPage next;

        WikimediaPage(List<MusicTrack> tracks, WikimediaSource.NextPage next) {
            this.tracks = tracks;
            this.next = next;
        }
    }

    static WikimediaPage searchWikimediaFirstPage(String query) throws Exception {
        String core = coreQuery(query);
        WikimediaSource.SearchPage page = WikimediaSource.searchFirstPage(core.isEmpty() ? query.trim() : core, 20);
        return new WikimediaPage(filterPresetEvidence(query, page.tracks), page.next);
    }

    static List<MusicTrack> searchWikimediaNextPage(String query, WikimediaSource.NextPage next) throws Exception {
        return filterPresetEvidence(query, WikimediaSource.searchNextPage(next, 20));
    }

    public static List<MusicTrack> searchFunkwhale(String query) throws Exception {
        return searchFunkwhalePage(query, 1);
    }

    static List<MusicTrack> searchFunkwhalePage(String query, int page) throws Exception {
        if (!VeloraCatalogContinuation.validPage(page)) return new ArrayList<>();
        List<MusicTrack> results = new ArrayList<>();
        Exception lastError = null;
        for (String variant : queryVariants(query, 2)) {
            try {
                addUnique(results, FunkwhaleSource.searchPage(variant, 20, page), 40);
            } catch (Exception error) {
                lastError = error;
                Log.w(TAG, "Funkwhale query variant failed.", error);
            }
        }
        if (results.isEmpty() && lastError != null) throw lastError;
        return filterPresetEvidence(query, results);
    }

    public static List<MusicTrack> searchCcMixter(String query) throws Exception {
        return searchCcMixterPage(query, 1);
    }

    static List<MusicTrack> searchCcMixterPage(String query, int page) throws Exception {
        if (!VeloraCatalogContinuation.validPage(page)) return new ArrayList<>();
        List<MusicTrack> results = new ArrayList<>();
        Exception lastError = null;
        for (String variant : queryVariants(query, 2)) {
            try {
                addUnique(results, CcMixterSource.searchPage(variant, 30, page), 50);
            } catch (Exception error) {
                lastError = error;
                Log.w(TAG, "ccMixter query variant failed.", error);
            }
        }
        if (results.isEmpty() && lastError != null) throw lastError;
        return filterPresetEvidence(query, results);
    }

    public static List<MusicTrack> searchJamendo(String query) throws Exception {
        return searchJamendoPage(query,1);
    }

    static List<MusicTrack> searchJamendoPage(String query,int page)throws Exception{
        if(!VeloraCatalogContinuation.validPage(page))return new ArrayList<>();
        List<MusicTrack> results = new ArrayList<>();
        if (!JamendoSource.isConfigured()) return results;
        Exception lastError = null;
        for (String variant : queryVariants(query, 2)) {
            try {
                addUnique(results, JamendoSource.searchPage(variant, 20,page), 40);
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
