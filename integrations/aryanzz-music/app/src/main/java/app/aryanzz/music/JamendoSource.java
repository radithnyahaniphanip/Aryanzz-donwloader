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
import java.util.List;
import java.util.Locale;

/**
 * Jamendo API adapter.
 *
 * Jamendo requires an application client_id. Only tracks whose API response
 * explicitly permits full audio downloads and whose license is CC0, CC-BY or
 * CC-BY-SA are exposed as playable. The short preview field is never used.
 */
public final class JamendoSource {
    private static final String TAG = "ARYANZZMusic";
    private static final String ENDPOINT = "https://api.jamendo.com/v3.0/tracks/";
    private static final int CONNECT_TIMEOUT_MS = 8000;
    private static final int READ_TIMEOUT_MS = 12000;
    private static final int MAX_BODY_CHARS = 2_000_000;

    private JamendoSource() {}

    public static boolean isConfigured() {
        return BuildConfig.JAMENDO_CLIENT_ID != null
                && !BuildConfig.JAMENDO_CLIENT_ID.trim().isEmpty();
    }

    public static List<MusicTrack> search(String query, int limit) throws Exception {
        return searchPage(query,limit,1);
    }

    static List<MusicTrack> searchPage(String query,int limit,int page)throws Exception{
        List<MusicTrack> tracks = new ArrayList<>();
        if(page<1||page>20)return tracks;
        String clean = query == null ? "" : query.trim();
        String clientId = BuildConfig.JAMENDO_CLIENT_ID == null
                ? "" : BuildConfig.JAMENDO_CLIENT_ID.trim();
        if (clientId.isEmpty() || clean.length() < 2) return tracks;

        int safeLimit = Math.max(1, Math.min(limit, 25));
        String address = ENDPOINT
                + "?client_id=" + URLEncoder.encode(clientId, StandardCharsets.UTF_8.name())
                + "&format=json"
                + "&limit=" + safeLimit
                + "&offset=" + ((page-1)*safeLimit)
                + "&search=" + URLEncoder.encode(clean, StandardCharsets.UTF_8.name())
                + "&audioformat=mp32"
                + "&include=licenses";

        JSONObject payload = new JSONObject(get(address));
        JSONObject headers = payload.optJSONObject("headers");
        if (headers != null && headers.optInt("code", 0) != 0) {
            throw new IllegalStateException("Jamendo API: "
                    + headers.optString("error_message", "request rejected"));
        }
        JSONArray results = payload.optJSONArray("results");
        if (results == null) return tracks;

        for (int i = 0; i < results.length() && tracks.size() < safeLimit; i++) {
            JSONObject item = results.optJSONObject(i);
            if (item == null) continue;
            if (!item.optBoolean("audiodownload_allowed", false)) continue;

            String id = item.optString("id", "").trim();
            String title = item.optString("name", "").trim();
            String artist = item.optString("artist_name", "Jamendo artist").trim();
            String streamUrl = httpsUrl(item.optString("audiodownload", ""));
            String licenseUrl = secureLicenseUrl(item.optString("license_ccurl", ""));
            if (id.isEmpty() || title.isEmpty() || streamUrl.isEmpty()
                    || !isSupportedLicense(licenseUrl)) continue;

            String sourceUrl = httpsUrl(item.optString("shareurl", ""));
            if (sourceUrl.isEmpty()) sourceUrl = "https://www.jamendo.com/track/" + id;
            String artwork = httpsUrl(item.optString("album_image",
                    item.optString("image", "")));
            long durationMs = Math.max(0L, item.optLong("duration", 0L) * 1000L);
            String license = formatLicense(licenseUrl);
            String attribution = "“" + title + "” by " + artist
                    + " · Jamendo · " + license + " · " + licenseUrl;

            tracks.add(new MusicTrack(
                    id, title, artist, item.optString("album_name", ""),
                    artwork, streamUrl, "jamendo", sourceUrl, durationMs, false,
                    "Jamendo", license, licenseUrl, attribution
            ));
        }
        Log.i(TAG, "Jamendo returned " + tracks.size() + " full-length, permitted tracks.");
        return tracks;
    }

    private static String secureLicenseUrl(String value) {
        if (value == null) return "";
        String clean = value.trim();
        if (clean.startsWith("http://creativecommons.org/")) {
            clean = "https://creativecommons.org/" + clean.substring("http://creativecommons.org/".length());
        }
        return httpsUrl(clean);
    }

    private static boolean isSupportedLicense(String value) {
        String normalized = value == null ? "" : value.toLowerCase(Locale.ROOT);
        if (!normalized.startsWith("https://creativecommons.org/")) return false;
        if (normalized.contains("/by-nc") || normalized.contains("/by-nd")) return false;
        return normalized.contains("/publicdomain/zero/")
                || normalized.contains("/licenses/by/")
                || normalized.contains("/licenses/by-sa/");
    }

    private static String formatLicense(String value) {
        String normalized = value.toLowerCase(Locale.ROOT);
        if (normalized.contains("/publicdomain/zero/")) return "CC0";
        if (normalized.contains("/licenses/by-sa/")) return "CC BY-SA";
        return "CC BY";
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
            if (stream == null) throw new IllegalStateException("Jamendo returned HTTP " + status);
            StringBuilder body = new StringBuilder();
            try (InputStream input = stream;
                 BufferedReader reader = new BufferedReader(
                         new InputStreamReader(input, StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    body.append(line);
                    if (body.length() > MAX_BODY_CHARS) {
                        throw new IllegalStateException("Jamendo response is too large");
                    }
                }
            }
            if (status < 200 || status >= 300) {
                throw new IllegalStateException("Jamendo returned HTTP " + status);
            }
            return body.toString();
        } finally {
            connection.disconnect();
        }
    }
}
