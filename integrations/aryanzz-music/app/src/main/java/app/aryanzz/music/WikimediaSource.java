package app.aryanzz.music;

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
import java.util.Collections;
import java.util.Comparator;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Searches Wikimedia Commons for audio files with reusable open-license metadata.
 * The original file page, creator, license and attribution are retained.
 */
public final class WikimediaSource {
    private static final String API_ENDPOINT = "https://commons.wikimedia.org/w/api.php";
    private static final int CONNECT_TIMEOUT_MS = 10000;
    private static final int READ_TIMEOUT_MS = 15000;
    private static final int MAX_BODY_CHARS = 2_000_000;
    private static final int MAX_CACHED_TRACKS = 20;
    private static final int GENERATOR_BATCH_SIZE = 40;
    private static final String SEARCH_CONTINUATION = "gsroffset||";
    private static final long CACHE_TTL_MS = 10L * 60L * 1000L;
    private static final long REQUEST_INTERVAL_MS = 2500L;
    private static final long DEFAULT_RATE_LIMIT_BACKOFF_MS = 60L * 1000L;
    private static final Map<String, CacheEntry> CACHE = new ConcurrentHashMap<>();
    private static final Object REQUEST_LOCK = new Object();
    private static long nextRequestAtMs;
    private static long backoffUntilMs;

    private static final class CacheEntry {
        final long expiresAtMs;
        final List<MusicTrack> tracks;
        final boolean hasNext;
        final String safeQuery;
        CacheEntry(long expiresAtMs, List<MusicTrack> tracks, boolean hasNext, String safeQuery) {
            this.expiresAtMs = expiresAtMs;
            this.tracks = new ArrayList<>(tracks);
            this.hasNext = hasNext;
            this.safeQuery = safeQuery;
        }
        SearchPage copyPage(int limit) {
            return new SearchPage(limitedCopy(tracks, limit),
                    hasNext ? new NextPage(safeQuery, expiresAtMs) : null);
        }
    }

    /** One-use capability tied to the original normalized query, never a provider URL. */
    static final class NextPage {
        private final String safeQuery;
        private final long expiresAtMs;
        private final AtomicBoolean requested = new AtomicBoolean();
        private NextPage(String safeQuery, long expiresAtMs) {
            this.safeQuery = safeQuery;
            this.expiresAtMs = expiresAtMs;
        }
    }

    static final class SearchPage {
        final List<MusicTrack> tracks;
        final NextPage next;
        private SearchPage(List<MusicTrack> tracks, NextPage next) {
            this.tracks = Collections.unmodifiableList(tracks);
            this.next = next;
        }
    }

    private WikimediaSource() {}

    public static List<MusicTrack> search(String query, int limit) throws Exception {
        return new ArrayList<>(searchFirstPage(query, limit).tracks);
    }

    static SearchPage searchFirstPage(String query, int limit) throws Exception {
        String safeQuery = (query == null ? "" : query.trim()).replaceAll("[^\\p{L}\\p{N} _-]", " ")
                .replaceAll("\\s+", " ").trim();
        if (safeQuery.isEmpty()) return new SearchPage(Collections.emptyList(), null);
        int safeLimit = Math.max(1, Math.min(limit, MAX_CACHED_TRACKS));
        String cacheKey = safeQuery.toLowerCase(Locale.ROOT);
        CacheEntry cached = CACHE.get(cacheKey);
        long now = System.currentTimeMillis();
        if (cached != null && cached.expiresAtMs > now) return cached.copyPage(safeLimit);
        if (cached != null) CACHE.remove(cacheKey, cached);
        if (!awaitRequestSlot()) return new SearchPage(Collections.emptyList(), null);

        String response = get(searchAddress(safeQuery), false);
        CacheEntry result = new CacheEntry(System.currentTimeMillis() + CACHE_TTL_MS,
                parseTrackPages(response), supportsNextBatch(response), safeQuery);
        if (CACHE.size() > 64) CACHE.clear();
        CACHE.put(cacheKey, result);
        return result.copyPage(safeLimit);
    }

    /** No further cursor is produced: only one continuation per first page. */
    static List<MusicTrack> searchNextPage(NextPage next, int limit) throws Exception {
        if (next == null || next.expiresAtMs <= System.currentTimeMillis()
                || !next.requested.compareAndSet(false, true)) return new ArrayList<>();
        if (!awaitRequestSlot()) throw new java.io.IOException("Wikimedia Commons open-catalog request is rate-limited.");
        if (next.expiresAtMs <= System.currentTimeMillis()) return new ArrayList<>();
        String response = get(searchAddress(next.safeQuery) + "&continue=" + encode(SEARCH_CONTINUATION)
                + "&gsroffset=" + GENERATOR_BATCH_SIZE, false);
        return limitedCopy(parseNextTrackPages(response), Math.max(1, Math.min(limit, MAX_CACHED_TRACKS)));
    }

    static List<MusicTrack> parseNextTrackPages(String body) throws Exception {
        List<MusicTrack> tracks = parseTrackPages(body);
        tracks.removeIf(track -> !isCommonsUpload(track.playableUrl()));
        return tracks;
    }

    private static boolean isCommonsUpload(String value) {
        try {
            URL url = new URL(value);
            return "https".equalsIgnoreCase(url.getProtocol())
                    && "upload.wikimedia.org".equalsIgnoreCase(url.getHost())
                    && url.getUserInfo() == null && (url.getPort() == -1 || url.getPort() == 443)
                    && url.getPath().startsWith("/wikipedia/commons/");
        } catch (java.net.MalformedURLException ignored) {
            return false;
        }
    }

    private static String searchAddress(String safeQuery) throws Exception {
        return API_ENDPOINT + "?action=query&format=json&origin=*&generator=search"
                + "&gsrsearch=" + encode("filetype:audio " + safeQuery)
                + "&gsrnamespace=6&gsrlimit=" + GENERATOR_BATCH_SIZE
                + "&prop=imageinfo&iiprop=url%7Cextmetadata";
    }

    // No imageinfo continuation or arbitrary keys: they can repeat IDs from the initial batch.
    static boolean supportsNextBatch(String body) throws Exception {
        JSONObject payload = new JSONObject(body);
        JSONObject query = payload.optJSONObject("query");
        JSONObject pages = query == null ? null : query.optJSONObject("pages");
        JSONObject cursor = payload.optJSONObject("continue");
        return !payload.has("error") && payload.has("batchcomplete")
                && pages != null && pages.length() > 0 && cursor != null && cursor.length() == 2
                && SEARCH_CONTINUATION.equals(cursor.optString("continue", ""))
                && String.valueOf(GENERATOR_BATCH_SIZE).equals(cursor.optString("gsroffset", ""));
    }

    static List<MusicTrack> findByPageId(long pageId) throws Exception {
        return findByPageId(pageId, "");
    }

    static List<MusicTrack> findByPageId(long pageId, String expectedSha1) throws Exception {
        return findByPageId(pageId, expectedSha1, true);
    }

    static List<MusicTrack> findByPageId(long pageId, String expectedSha1, boolean followRedirects) throws Exception {
        if (pageId <= 0) return new ArrayList<>();
        if (!awaitRequestSlot()) throw new java.io.IOException("Wikimedia Commons open-catalog request is rate-limited.");
        return parseTrackPages(get(API_ENDPOINT + "?action=query&format=json&origin=*"
                + "&pageids=" + pageId + "&prop=imageinfo&iiprop=url%7Cextmetadata"
                + (expectedSha1.isEmpty() ? "" : "%7Csha1"), followRedirects), expectedSha1);
    }

    private static List<MusicTrack> parseTrackPages(String body) throws Exception {
        return parseTrackPages(body, "");
    }

    static List<MusicTrack> parseTrackPages(String body, String expectedSha1) throws Exception {
        List<MusicTrack> tracks = new ArrayList<>();
        JSONObject payload = new JSONObject(body);
        JSONObject queryObject = payload.optJSONObject("query");
        JSONObject pages = queryObject == null ? null : queryObject.optJSONObject("pages");
        if (pages == null) return tracks;

        List<JSONObject> rankedPages = new ArrayList<>();
        Iterator<String> pageIds = pages.keys();
        while (pageIds.hasNext()) {
            JSONObject page = pages.optJSONObject(pageIds.next());
            if (page != null) rankedPages.add(page);
        }
        // MediaWiki serializes pages as an object, not in the generator's search order.
        // Honour its one-based rank before any result cap; direct ID lookups omit this field.
        Collections.sort(rankedPages, Comparator.comparingInt(WikimediaSource::searchRank));
        for (JSONObject page : rankedPages) {
            if (tracks.size() >= MAX_CACHED_TRACKS) break;
            JSONArray imageInfo = page.optJSONArray("imageinfo");
            JSONObject info = imageInfo == null ? null : imageInfo.optJSONObject(0);
            if (info == null || (!expectedSha1.isEmpty()
                    && !expectedSha1.equals(info.optString("sha1", "")))) continue;

            String mediaUrl = cleanMediaUrl(info.optString("url", ""));
            if (!isAudioFile(mediaUrl)) continue;

            JSONObject metadata = info.optJSONObject("extmetadata");
            if (metadata == null) continue;
            String licenseName = metadataValue(metadata, "LicenseShortName");
            String licenseUrl = secureUrl(metadataValue(metadata, "LicenseUrl"));
            // Commons' template gives this exact public-domain recording no LicenseUrl in imageinfo.
            // Require its original file identity and explicit published CC-PD-Mark metadata instead.
            boolean pinnedPublicDomain = page.optLong("pageid") == VeloraLicensedLyrics.PAGE_ID
                    && VeloraLicensedLyrics.SHA1.equals(expectedSha1)
                    && VeloraLicensedLyrics.AUDIO.equals(mediaUrl)
                    && "pd".equals(metadataValue(metadata, "License"))
                    && "Public domain".equals(licenseName)
                    && metadataValue(metadata, "Categories").matches("(^|.*\\|)CC-PD-Mark(\\|.*|$)");
            if (pinnedPublicDomain) licenseUrl = VeloraLicensedLyrics.LICENSE;
            if (!isOpenLicense(licenseUrl, licenseName)) continue;

            String pageTitle = cleanText(page.optString("title", ""));
            String title = metadataValue(metadata, "ObjectName");
            if (title.isEmpty()) title = pageTitle.replaceFirst("(?i)^File:", "").trim();
            if (title.isEmpty()) continue;

            String artist = pinnedPublicDomain ? VeloraLicensedLyrics.ARTIST : metadataValue(metadata, "Artist");
            if (artist.isEmpty()) artist = metadataValue(metadata, "Credit");
            if (artist.isEmpty()) artist = "Kontributor Wikimedia Commons";

            String pageId = page.optString("pageid", "");
            if (pageId.isEmpty()) continue;
            String sourceUrl = "https://commons.wikimedia.org/?curid=" + pageId;
            String attribution = metadataValue(metadata, "Credit");
            if (attribution.isEmpty()) attribution = artist + ".";
            attribution = attribution + " Source: Wikimedia Commons. License: " + licenseUrl;

            tracks.add(new MusicTrack(
                    "commons-" + pageId,
                    title,
                    artist,
                    "",
                    "",
                    mediaUrl,
                    "wikimedia_commons",
                    sourceUrl,
                    pinnedPublicDomain ? VeloraLicensedLyrics.DURATION_MS : 0L,
                    true,
                    "Wikimedia Commons",
                    licenseName.isEmpty() ? "Creative Commons / Public Domain" : licenseName,
                    licenseUrl,
                    attribution
            ));
        }
        return tracks;
    }

    private static int searchRank(JSONObject page) {
        int rank = page.optInt("index", 0);
        return rank > 0 ? rank : Integer.MAX_VALUE;
    }

    private static List<MusicTrack> limitedCopy(List<MusicTrack> tracks, int limit) {
        int count = Math.min(limit, tracks.size());
        return new ArrayList<>(tracks.subList(0, count));
    }

    private static boolean awaitRequestSlot() throws InterruptedException {
        synchronized (REQUEST_LOCK) {
            long now = System.currentTimeMillis();
            if (now < backoffUntilMs) return false;
            long waitMs = nextRequestAtMs - now;
            if (waitMs > 0L) Thread.sleep(waitMs);
            now = System.currentTimeMillis();
            if (now < backoffUntilMs) return false;
            nextRequestAtMs = now + REQUEST_INTERVAL_MS;
            return true;
        }
    }

    private static String metadataValue(JSONObject metadata, String key) {
        JSONObject entry = metadata.optJSONObject(key);
        return entry == null ? "" : cleanText(entry.optString("value", ""));
    }

    private static String cleanText(String value) {
        if (value == null) return "";
        return value.replaceAll("<[^>]*>", " ")
                .replace("&amp;", "&")
                .replace("&#39;", "'")
                .replace("&quot;", String.valueOf('"'))
                .replace("&lt;", "<")
                .replace("&gt;", ">")
                .replaceAll("\\s+", " ").trim();
    }

    private static boolean isAudioFile(String url) {
        if (url == null || url.isEmpty()) return false;
        String path = url.toLowerCase(Locale.ROOT).split("\\?", 2)[0];
        return path.matches(".*\\.(mp3|ogg|oga|opus|flac|wav|m4a|aac)$");
    }

    private static boolean isOpenLicense(String url, String shortName) {
        String normalizedUrl = url == null ? "" : url.toLowerCase(Locale.ROOT);
        String normalizedName = shortName == null ? "" : shortName.toLowerCase(Locale.ROOT);
        String combined = normalizedUrl + " " + normalizedName;
        if (combined.contains("by-nc") || combined.contains("by-nd")
                || combined.contains("non-commercial") || combined.contains("noncommercial")
                || combined.contains("no derivatives") || combined.contains("all rights reserved")) {
            return false;
        }
        return normalizedUrl.startsWith("https://creativecommons.org/licenses/by/")
                || normalizedUrl.startsWith("https://creativecommons.org/licenses/by-sa/")
                || normalizedUrl.startsWith("https://creativecommons.org/publicdomain/")
                || normalizedUrl.startsWith("http://creativecommons.org/licenses/by/")
                || normalizedUrl.startsWith("http://creativecommons.org/licenses/by-sa/")
                || normalizedUrl.startsWith("http://creativecommons.org/publicdomain/");
    }

    private static String secureUrl(String value) {
        if (value == null) return "";
        String clean = value.trim();
        if (clean.startsWith("http://")) clean = "https://" + clean.substring(7);
        return clean.startsWith("https://") ? clean : "";
    }

    private static String cleanMediaUrl(String value) {
        String clean = secureUrl(value);
        int queryStart = clean.indexOf('?');
        if (queryStart < 0) return clean;
        String base = clean.substring(0, queryStart);
        String query = clean.substring(queryStart + 1);
        List<String> kept = new ArrayList<>();
        for (String part : query.split("&")) {
            if (part.isEmpty()) continue;
            String name = part.split("=", 2)[0].toLowerCase(Locale.ROOT);
            if (!name.startsWith("utm_")) kept.add(part);
        }
        return kept.isEmpty() ? base : base + "?" + String.join("&", kept);
    }

    private static String encode(String value) throws Exception {
        return URLEncoder.encode(value, StandardCharsets.UTF_8.name());
    }

    private static long parseRetryAfterMs(String value) {
        if (value == null || value.trim().isEmpty()) return DEFAULT_RATE_LIMIT_BACKOFF_MS;
        try {
            long seconds = Long.parseLong(value.trim());
            return Math.max(15000L, Math.min(seconds * 1000L, 10L * 60L * 1000L));
        } catch (NumberFormatException ignored) {
            return DEFAULT_RATE_LIMIT_BACKOFF_MS;
        }
    }

    private static String get(String address) throws Exception {
        return get(address, true);
    }

    private static String get(String address, boolean followRedirects) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        connection.setRequestMethod("GET");
        connection.setConnectTimeout(CONNECT_TIMEOUT_MS);
        connection.setReadTimeout(READ_TIMEOUT_MS);
        connection.setInstanceFollowRedirects(followRedirects);
        connection.setRequestProperty("Accept", "application/json");
        connection.setRequestProperty("User-Agent", "Auralys/1.0 (Android; https://aryanzz-donwloader.aryanz.workers.dev)");
        try {
            int status = connection.getResponseCode();
            if (status == 429) {
                long retryAfterMs = parseRetryAfterMs(connection.getHeaderField("Retry-After"));
                synchronized (REQUEST_LOCK) {
                    backoffUntilMs = Math.max(backoffUntilMs, System.currentTimeMillis() + retryAfterMs);
                }
            }
            InputStream stream = status >= 200 && status < 300
                    ? connection.getInputStream() : connection.getErrorStream();
            if (stream == null) throw new IllegalStateException("Wikimedia Commons returned HTTP " + status);
            StringBuilder body = new StringBuilder();
            try (InputStream input = stream;
                 BufferedReader reader = new BufferedReader(
                         new InputStreamReader(input, StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    body.append(line);
                    if (body.length() > MAX_BODY_CHARS) {
                        throw new IllegalStateException("Wikimedia Commons response is too large");
                    }
                }
            }
            if (status < 200 || status >= 300) {
                throw new IllegalStateException("Wikimedia Commons returned HTTP " + status);
            }
            return body.toString();
        } finally {
            connection.disconnect();
        }
    }
}
