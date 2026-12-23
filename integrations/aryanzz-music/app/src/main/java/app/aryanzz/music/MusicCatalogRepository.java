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
 * Every returned result is filtered by MainActivity's native playback gate.
 */
public final class MusicCatalogRepository {
    private static final String TAG = "ARYANZZMusic";

    private MusicCatalogRepository() {}

    public static List<MusicTrack> searchAudius(String query) throws Exception {
        String encoded = URLEncoder.encode(query.trim(), StandardCharsets.UTF_8.name());
        return filterPresetEvidence(query, AudiusSource.fetch(
                "/tracks/search?query=" + encoded + "&limit=100&sort_method=relevant"));
    }

    // The Android verifier checks at most twelve candidates per source batch.
    // Request that same number so raw records 13–100 are no longer skipped.
    static final int AUDIUS_PAGE_SIZE = 12;
    static final class AudiusPage {
        final List<MusicTrack> tracks;
        final boolean hasNext;
        final AudiusSource.Creator creator;
        AudiusPage(List<MusicTrack> tracks, boolean hasNext) { this(tracks, hasNext, null); }
        AudiusPage(List<MusicTrack> tracks, boolean hasNext, AudiusSource.Creator creator) {
            this.tracks = tracks; this.hasNext = hasNext; this.creator = creator;
        }
    }

    static String audiusPagePath(String query, int page) throws Exception {
        String clean = query == null ? "" : query.trim();
        if (clean.length() < 2 || clean.length() > 256 || page < 1
                || page > (Integer.MAX_VALUE / AUDIUS_PAGE_SIZE)) return "";
        String encoded = URLEncoder.encode(clean, StandardCharsets.UTF_8.name());
        return "/tracks/search?query=" + encoded + "&limit=" + AUDIUS_PAGE_SIZE
                + "&offset=" + ((page - 1) * AUDIUS_PAGE_SIZE) + "&sort_method=relevant";
    }

    static boolean canSearchCreator(String query) {
        if (query == null || query.length() > 128 || query.length() < 2
                || query.matches(".*[/:\\x22].*") || query.contains(" - ") || query.contains(" — ")
                || !VeloraTitleDirectory.search(query).isEmpty()
                || MusicSearchRelevance.isEvidencePreset(query)
                || MusicSearchRelevance.isBroadRemixQuery(query)
                || MusicSearchRelevance.requestsRemix(query)) return false;
        String normalized = MusicSearchRelevance.normalize(query);
        return !normalized.isEmpty() && normalized.split(" ").length <= 4;
    }

    static String creatorPagePath(AudiusSource.Creator creator, int page) {
        if (creator == null || !creator.id.matches("[A-Za-z0-9]{3,24}")
                || page < 1 || page > Integer.MAX_VALUE / AUDIUS_PAGE_SIZE) return "";
        return "/users/" + creator.id + "/tracks?limit=" + AUDIUS_PAGE_SIZE
                + "&offset=" + ((page - 1) * AUDIUS_PAGE_SIZE);
    }

    // Search exact titles/creators without blocking on a separate profile lookup.
    static List<MusicTrack> searchAudiusDirectFirstPage(String query) throws Exception {
        String path = audiusPagePath(query, 1);
        if(path.isEmpty())return new ArrayList<>();
        return filterPresetEvidence(query, AudiusSource.fetchPage(path).tracks);
    }

    static AudiusPage searchAudiusPage(String query, int page) throws Exception {
        return searchAudiusPage(query, page, null);
    }

    static AudiusPage searchAudiusPage(String query, int page, AudiusSource.Creator previous) throws Exception {
        String path = audiusPagePath(query, page);
        if (path.isEmpty()) return new AudiusPage(new ArrayList<>(), false);
        AudiusSource.Creator creator = previous;
        if (creator == null && page == 1 && canSearchCreator(query)) creator = AudiusSource.findCreator(query);
        if (creator != null) {
            String profilePath = creatorPagePath(creator, page);
            AudiusSource.Page profile = AudiusSource.fetchPage(profilePath);
            if (profile.success && (profile.rawCount > 0 || page > 1)) {
                final String prefix = "https://audius.co/" + creator.handle + "/";
                profile.tracks.removeIf(t -> !t.sourceUrl.regionMatches(true, 0, prefix, 0, prefix.length()));
                return new AudiusPage(profile.tracks, profile.rawCount >= AUDIUS_PAGE_SIZE, creator);
            }
            if (page > 1 && !profile.success) throw new java.io.IOException("Audius creator catalogue unavailable");
        }
        AudiusSource.Page incoming = AudiusSource.fetchPage(path);
        if (!incoming.success) throw new java.io.IOException("Audius catalogue unavailable");
        return new AudiusPage(filterPresetEvidence(query, incoming.tracks), incoming.rawCount >= AUDIUS_PAGE_SIZE);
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

    static String audiusNextPagePath(String query) throws Exception {
        String clean = query == null ? "" : query.trim();
        if (clean.length() < 2 || clean.length() > 256) return "";
        String encoded = URLEncoder.encode(clean, StandardCharsets.UTF_8.name());
        return "/tracks/search?query=" + encoded + "&limit=20&offset=100&sort_method=relevant";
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

    /** Independent search of Jamendo recordings indexed by the official Openverse API.
     * The media is streamed directly from Jamendo, not from an arbitrary proxy. */
    static List<MusicTrack> searchIndexedJamendo(String query) throws Exception {
        List<MusicTrack> tracks = new ArrayList<>();
        Exception lastError = null;
        for (String variant : queryVariants(query, 2)) {
            try {
                List<MusicTrack> candidate = OpenverseSource.search(variant, 20, "jamendo");
                candidate.removeIf(t -> !isIndexedJamendo(t));
                addUnique(tracks, candidate, 40);
                if (!tracks.isEmpty()) break;
            } catch (Exception error) { lastError = error; }
        }
        if (tracks.isEmpty() && lastError != null) throw lastError;
        return filterPresetEvidence(query, tracks);
    }

    static boolean isIndexedJamendo(MusicTrack track) {
        if (track == null || !"openverse".equals(track.source)
                || !"jamendo".equalsIgnoreCase(track.provider) || track.durationMs <= 0
                || VeloraFullTrackPolicy.isClip(track.title)
                || OpenverseMusicContract.reusableLicenseUrl(track.licenseUrl).isEmpty()
                || track.attribution.isEmpty()) return false;
        try {
            java.net.URI source = new java.net.URI(track.sourceUrl);
            java.net.URI audio = new java.net.URI(track.streamUrl);
            String path = source.getPath();
            if (!"https".equals(source.getScheme()) || !"www.jamendo.com".equalsIgnoreCase(source.getHost())
                    || source.getPort() != -1 || source.getRawUserInfo() != null
                    || !path.matches("/track/[0-9]+") || source.getRawQuery() != null) return false;
            String id = path.substring("/track/".length());
            return "https".equals(audio.getScheme()) && audio.getHost() != null
                    && audio.getHost().matches("prod-[0-9]+\\.storage\\.jamendo\\.com")
                    && audio.getPort() == -1 && audio.getRawUserInfo() == null
                    && audio.getRawFragment() == null && "/".equals(audio.getPath())
                    && ("trackid=" + id + "&format=mp32").equals(audio.getRawQuery());
        } catch (Exception error) { return false; }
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
            if(BuildConfig.VELORA_STANDALONE) queries.add(core + " DJ");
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
                    if (candidate == null) continue;
                    int score = BuildConfig.VELORA_STANDALONE
                            ? VeloraSearchEdition.scoreTrack(VeloraSearchEdition.parse(clean),clean,candidate)
                            : MusicSearchRelevance.score(clean,candidate.title,candidate.artist);
                    if(score < 0 || !seen.add(candidate.key())) continue;
                    results.add(candidate);
                    if (results.size() >= 120) return results;
                }
            } catch (Exception error) {
                Log.w(TAG, "Audius remix variant unavailable.", error);
            }
        }
        return results;
    }

    static boolean canSearchAlternates(String query){
        String q=MusicSearchRelevance.normalize(query);
        if(q.isEmpty()||query.length()>128||query.contains(" - ")||query.contains(" — ")
                ||MusicSearchRelevance.requestsRemix(query)||MusicSearchRelevance.isEvidencePreset(query)
                ||VeloraReleaseFeed.isLatestQuery(query)||q.matches(".*(?:^| )(?:asli|original|cover|akustik|acoustic)(?: |$).*"))return false;
        int words=q.split(" ").length;
        return words>=2&&words<=6;
    }

    /** Broaden plain-title search to explicitly credited alternate performances, without
     * treating another uploader's copy as the original artist. */
    static List<MusicTrack> searchLicensedAlternates(String query)throws Exception{
        if(!canSearchAlternates(query))return new ArrayList<>();
        List<MusicTrack> result=new ArrayList<>();
        for(String suffix:new String[]{" cover"," acoustic"}){
            if(Thread.currentThread().isInterrupted())break;
            String q=URLEncoder.encode(query.trim()+suffix,StandardCharsets.UTF_8.name());
            addUnique(result,AudiusSource.fetch("/tracks/search?query="+q+"&limit=12&sort_method=relevant"),24);
        }
        if(!Thread.currentThread().isInterrupted()){
            try{addUnique(result,OpenverseSource.search(query.trim()+" cover",12),36);}
            catch(Exception unavailable){Log.w(TAG,"Open alternate recording index unavailable",unavailable);}
        }
        VeloraSearchEdition.Search intention=VeloraSearchEdition.parse(query);
        result.removeIf(t->VeloraSearchEdition.scoreTrack(intention,query,t)<0
                ||!VeloraTitleDirectory.matchesKnownTrack(query,t));
        return result;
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
                && (BuildConfig.VELORA_STANDALONE
                ? VeloraSearchEdition.scoreTrack(VeloraSearchEdition.parse(query),query,track)>=0
                : MusicSearchRelevance.score(query,track.title,track.artist)>=0)) relevant.add(track);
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
