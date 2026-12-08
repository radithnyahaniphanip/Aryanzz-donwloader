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
import java.util.List;
import java.util.Locale;

/**
 * ccMixter public API adapter for full-length community remixes and music.
 * Only CC-BY, CC-BY-SA, CC0 and Public Domain uploads are included.
 * The player adds the provider's documented Referer requirement per request.
 */
public final class CcMixterSource {
    private static final String ENDPOINT = "https://ccmixter.org/api/query";
    private static final int CONNECT_TIMEOUT_MS = 8000;
    private static final int READ_TIMEOUT_MS = 12000;
    private static final int MAX_BODY_CHARS = 2_000_000;

    private CcMixterSource() {}

    public static List<MusicTrack> search(String query, int limit) throws Exception {
        List<MusicTrack> tracks = new ArrayList<>();
        String clean = query == null ? "" : query.trim();
        if (clean.length() < 2) return tracks;
        int safeLimit = Math.max(1, Math.min(limit, 40));
        String address = ENDPOINT
                + "?f=json"
                + "&req=search"
                + "&search_type=all"
                + "&search=" + URLEncoder.encode(clean, StandardCharsets.UTF_8.name())
                + "&limit=" + safeLimit
                + "&sort=rank";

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

        String licenseName = item.optString("license_name", "").trim();
        if (!isSupportedLicense(licenseName)) return null;

        JSONArray files = item.optJSONArray("files");
        JSONObject file = chooseAudioFile(files);
        if (file == null) return null;
        String streamUrl = httpsUrl(file.optString("download_url", ""));
        if (streamUrl.isEmpty()) return null;

        String artist = item.optString("user_real_name", "").trim();
        if (artist.isEmpty()) artist = item.optString("user_name", "ccMixter artist").trim();
        String sourceUrl = httpsUrl(item.optString("file_page_url", ""));
        if (sourceUrl.isEmpty()) sourceUrl = "https://ccmixter.org/";
        JSONObject formatInfo = file.optJSONObject("file_format_info");
        long durationMs = parseDurationMs(formatInfo == null ? "" : formatInfo.optString("ps", ""));
        String licenseUrl = httpsUrl(item.optString("license_url", ""));
        String attribution = title + " by " + artist + " · ccMixter · " + licenseName;
        if (!licenseUrl.isEmpty()) attribution += " · " + licenseUrl;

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
                if (file == null) continue;
                JSONObject info = file.optJSONObject("file_format_info");
                if (info == null) continue;
                String mediaType = info.optString("media-type", "").toLowerCase(Locale.ROOT);
                String ext = info.optString("default-ext", "").toLowerCase(Locale.ROOT);
                if ("audio".equals(mediaType) && extension.equals(ext)) return file;
            }
        }
        return null;
    }

    private static boolean isSupportedLicense(String value) {
        String normalized = value == null ? "" : value.toLowerCase(Locale.ROOT)
                .replace('-', ' ').replace('_', ' ');
        if (normalized.contains("noncommercial") || normalized.contains("non commercial")
                || normalized.contains("no derivative") || normalized.contains("no derivatives")
                || normalized.contains("all rights reserved")) return false;
        return normalized.contains("attribution") || normalized.contains("public domain")
                || normalized.contains("cc0");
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

    private static String httpsUrl(String value) {
        if (value == null || value.trim().isEmpty()) return "";
        try {
            URL parsed = new URL(value.trim());
            if (!"https".equalsIgnoreCase(parsed.getProtocol())
                    || parsed.getHost() == null || parsed.getHost().isEmpty()) return "";
            return parsed.toString();
        } catch (Exception ignored) {
            return "";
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
