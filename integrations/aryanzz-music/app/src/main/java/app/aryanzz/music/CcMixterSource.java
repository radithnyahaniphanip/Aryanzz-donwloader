package app.aryanzz.music;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * ccMixter public API adapter for full-length Creative Commons audio.
 * Only explicit CC-BY, CC-BY-SA, CC0 and Public Domain uploads are included.
 * The API's f=js response avoids duplicating large JSON payloads in X-JSON headers.
 * The media host requires a ccMixter Referer, added by MusicPlaybackService.
 */
public final class CcMixterSource {
    private static final String ENDPOINT = "https://ccmixter.org/api/query";
    private static final int CONNECT_TIMEOUT_MS = 8000;
    private static final int READ_TIMEOUT_MS = 12000;
    private static final int MAX_BODY_CHARS = 2_000_000;

    private CcMixterSource() {}

    public static List<MusicTrack> search(String query, int limit) throws Exception {
        return searchPage(query, limit, 1);
    }

    static List<MusicTrack> searchPage(String query, int limit, int page) throws Exception {
        if (!VeloraCatalogContinuation.validPage(page)) return new ArrayList<>();
        List<MusicTrack> tracks = new ArrayList<>();
        String clean = query == null ? "" : query.trim();
        if (clean.length() < 2) return tracks;
        int safeLimit = Math.max(1, Math.min(limit, 40));
        if (BuildConfig.VELORA_STANDALONE && clean.indexOf(' ') >= 0) {
            try {
                List<MusicTrack> exact = searchQuery(clean, safeLimit, page, "match");
                if (!exact.isEmpty()) return exact;
            } catch (InterruptedException cancelled) {
                Thread.currentThread().interrupt();
                throw cancelled;
            } catch (Exception exactUnavailable) {
                if (Thread.currentThread().isInterrupted()) throw exactUnavailable;
                // Fall back to the documented all-terms search.
            }
        }
        return searchQuery(clean, safeLimit, page, "all");
    }

    private static List<MusicTrack> searchQuery(String clean, int safeLimit, int page, String searchType) throws Exception {
        List<MusicTrack> tracks = new ArrayList<>();
        String address = ENDPOINT
                + "?f=js"
                + "&search_type=" + searchType
                + "&search=" + java.net.URLEncoder.encode(clean, StandardCharsets.UTF_8.name())
                + "&lic=open"
                + "&limit=" + safeLimit
                + (page == 1 ? "" : "&offset=" + safeLimit * (page - 1))
                + "&sort=rank"
                + "&ord=desc";

        JSONArray results = new JSONArray(get(address));
        for (int i = 0; i < results.length() && tracks.size() < safeLimit; i++) {
            MusicTrack track = parseTrack(results.optJSONObject(i));
            if (track != null) tracks.add(track);
        }
        return tracks;
    }

    private static MusicTrack parseTrack(JSONObject item) {
        if (item == null) return null;
        String id = item.optString("upload_id", "").trim();
        String title = item.optString("upload_name", "").trim();
        if (id.isEmpty() || title.isEmpty()) return null;

        String licenseUrl = secureCreativeCommonsUrl(item.optString("license_url", ""));
        if (!isSupportedLicenseUrl(licenseUrl)) return null;
        String licenseName = item.optString("license_name", "").trim();
        if (licenseName.isEmpty()) licenseName = licenseLabelFromUrl(licenseUrl);

        JSONObject file = chooseAudioFile(item.optJSONArray("files"));
        if (file == null) return null;
        String streamUrl = secureCcMixterUrl(file.optString("download_url", ""));
        if (streamUrl.isEmpty()) return null;

        String artist = item.optString("user_real_name", "").trim();
        if (artist.isEmpty()) artist = item.optString("user_name", "ccMixter artist").trim();
        String sourceUrl = secureCcMixterUrl(item.optString("file_page_url", ""));
        if (sourceUrl.isEmpty()) sourceUrl = "https://ccmixter.org/";
        JSONObject formatInfo = file.optJSONObject("file_format_info");
        long durationMs = parseDurationMs(formatInfo == null ? "" : formatInfo.optString("ps", ""));
        String attribution = title + " by " + artist + " · ccMixter · " + licenseName
                + " · " + licenseUrl;

        return new MusicTrack(
                id, title, artist, "", "", streamUrl, "ccmixter", sourceUrl,
                durationMs, false, "ccMixter", licenseName, licenseUrl, attribution
        );
    }

    private static JSONObject chooseAudioFile(JSONArray files) {
        if (files == null) return null;
        String[] preferred = {"mp3", "ogg", "flac", "wav"};
        for (String extension : preferred) {
            for (int i = 0; i < files.length(); i++) {
                JSONObject file = files.optJSONObject(i);
                if (file == null || secureCcMixterUrl(file.optString("download_url", "")).isEmpty()) {
                    continue;
                }
                JSONObject info = file.optJSONObject("file_format_info");
                if (info == null) continue;
                String mediaType = info.optString("media-type", "").trim().toLowerCase(Locale.ROOT);
                String mime = info.optString("mime_type", "").trim().toLowerCase(Locale.ROOT);
                String ext = info.optString("default-ext", "").trim().toLowerCase(Locale.ROOT);
                if (ext.isEmpty()) ext = fileExtension(file.optString("file_name", ""));
                if (ext.isEmpty()) ext = fileExtension(file.optString("download_url", ""));
                if (!mediaType.isEmpty() && !"audio".equals(mediaType)) continue;
                if (!mime.isEmpty() && !mime.startsWith("audio/")) continue;
                boolean confirmedAudio = "audio".equals(mediaType) || mime.startsWith("audio/");
                if ((confirmedAudio || mediaType.isEmpty() && mime.isEmpty())
                        && extension.equals(ext)) return file;
            }
        }
        return null;
    }

    private static String fileExtension(String value) {
        if (value == null) return "";
        String clean = value.trim().toLowerCase(Locale.ROOT);
        int query = clean.indexOf('?');
        if (query >= 0) clean = clean.substring(0, query);
        int slash = clean.lastIndexOf('/');
        int dot = clean.lastIndexOf('.');
        return dot > slash ? clean.substring(dot + 1) : "";
    }

    private static boolean isSupportedLicenseUrl(String value) {
        if (value == null || value.isEmpty()) return false;
        try {
            String path = new URL(value).getPath().toLowerCase(Locale.ROOT);
            return path.startsWith("/licenses/by/")
                    || path.startsWith("/licenses/by-sa/")
                    || path.startsWith("/publicdomain/zero/")
                    || path.startsWith("/publicdomain/mark/");
        } catch (Exception ignored) {
            return false;
        }
    }

    private static String licenseLabelFromUrl(String value) {
        String lower = value.toLowerCase(Locale.ROOT);
        if (lower.contains("/publicdomain/zero/")) return "CC0";
        if (lower.contains("/publicdomain/mark/")) return "Public Domain Mark";
        if (lower.contains("/licenses/by-sa/")) return "CC BY-SA";
        return "CC BY";
    }

    private static String secureCcMixterUrl(String value) {
        return secureHostUrl(value, "ccmixter.org", "www.ccmixter.org");
    }

    private static String secureCreativeCommonsUrl(String value) {
        return secureHostUrl(value, "creativecommons.org", "www.creativecommons.org");
    }

    private static String secureHostUrl(String value, String host, String wwwHost) {
        if (value == null || value.trim().isEmpty()) return "";
        try {
            URL parsed = new URL(value.trim());
            String actualHost = parsed.getHost() == null
                    ? "" : parsed.getHost().toLowerCase(Locale.ROOT);
            if (!("http".equalsIgnoreCase(parsed.getProtocol())
                    || "https".equalsIgnoreCase(parsed.getProtocol()))) return "";
            if (!(host.equals(actualHost) || wwwHost.equals(actualHost))) return "";
            if (parsed.getUserInfo() != null) return "";
            return new URL("https", actualHost, -1, parsed.getFile()).toString();
        } catch (Exception ignored) {
            return "";
        }
    }

    private static long parseDurationMs(String value) {
        if (value == null || value.trim().isEmpty()) return 0L;
        try {
            String[] parts = value.trim().split(":");
            long seconds = 0L;
            for (String part : parts) seconds = seconds * 60L + Long.parseLong(part);
            return Math.max(0L, seconds * 1000L);
        } catch (Exception ignored) {
            return 0L;
        }
    }

    private static String get(String address) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        connection.setRequestMethod("GET");
        connection.setConnectTimeout(CONNECT_TIMEOUT_MS);
        connection.setReadTimeout(READ_TIMEOUT_MS);
        connection.setInstanceFollowRedirects(true);
        connection.setRequestProperty("Accept", "application/json");
        connection.setRequestProperty("User-Agent", "ARYANZZMusic/1.0");
        try {
            int status = connection.getResponseCode();
            InputStream stream = status >= 200 && status < 300
                    ? connection.getInputStream() : connection.getErrorStream();
            if (stream == null) throw new IllegalStateException("ccMixter returned HTTP " + status);
            StringBuilder body = new StringBuilder();
            try (InputStream input = stream;
                 BufferedReader reader = new BufferedReader(
                         new InputStreamReader(input, StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    body.append(line);
                    if (body.length() > MAX_BODY_CHARS) {
                        throw new IllegalStateException("ccMixter response is too large");
                    }
                }
            }
            if (status < 200 || status >= 300) {
                throw new IllegalStateException("ccMixter returned HTTP " + status);
            }
            return body.toString();
        } finally {
            connection.disconnect();
        }
    }
}
