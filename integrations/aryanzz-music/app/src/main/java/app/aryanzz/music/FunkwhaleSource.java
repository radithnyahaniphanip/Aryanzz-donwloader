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

/**
 * Public Funkwhale federation adapter.
 *
 * Uses the instance's documented track API and its listen_url. It never scrapes
 * web-player pages or constructs undocumented media URLs.
 */
public final class FunkwhaleSource {
    private static final String TAG = "ARYANZZMusic";
    private static final String PUBLIC_INSTANCE = "https://open.audio";
    private static final int CONNECT_TIMEOUT_MS = 8000;
    private static final int READ_TIMEOUT_MS = 12000;
    private static final int MAX_BODY_CHARS = 2_000_000;

    private FunkwhaleSource() {}

    public static List<MusicTrack> search(String query, int limit) throws Exception {
        return searchPage(query, limit, 1);
    }

    static List<MusicTrack> searchPage(String query, int limit, int page) throws Exception {
        if (!VeloraCatalogContinuation.validPage(page)) return new ArrayList<>();
        String clean = query == null ? "" : query.trim();
        List<MusicTrack> empty = new ArrayList<>();
        if (clean.length() < 2) return empty;
        int safeLimit = Math.max(1, Math.min(limit, 25));
        Exception lastError = null;

        // The configured host serves v2; keep v1 for older compatible deployments.
        for (String version : new String[]{"v2", "v1"}) {
            try {
                String address = PUBLIC_INSTANCE + "/api/" + version + "/tracks/?q="
                        + URLEncoder.encode(clean, StandardCharsets.UTF_8.name())
                        + "&playable=true&page_size=" + safeLimit
                        + (page == 1 ? "" : "&page=" + page)
                        + "&ordering=-creation_date";
                JSONObject payload = new JSONObject(get(address));
                JSONArray results = payload.optJSONArray("results");
                List<MusicTrack> tracks = new ArrayList<>();
                if (results != null) {
                    for (int i = 0; i < results.length() && tracks.size() < safeLimit; i++) {
                        MusicTrack track = parseTrack(results.optJSONObject(i));
                        if (track != null) tracks.add(track);
                    }
                }
                if (!tracks.isEmpty()) {
                    Log.i(TAG, "Funkwhale returned " + tracks.size() + " playable tracks from "
                            + PUBLIC_INSTANCE + " using API " + version + ".");
                    return tracks;
                }
            } catch (Exception error) {
                lastError = error;
                Log.w(TAG, "Funkwhale API " + version + " unavailable.", error);
            }
        }
        if (lastError != null) throw lastError;
        return empty;
    }

    private static MusicTrack parseTrack(JSONObject item) {
        if (item == null) return null;
        String id = firstNonEmpty(item.optString("id", ""), item.optString("guid", ""),
                item.optString("uuid", ""));
        String title = item.optString("title", "").trim();
        if (id.isEmpty() || title.isEmpty()) return null;

        JSONObject upload = null;
        JSONArray uploads = item.optJSONArray("uploads");
        if (uploads != null && uploads.length() > 0) upload = uploads.optJSONObject(0);
        String listenUrl = firstNonEmpty(item.optString("listen_url", ""),
                upload == null ? "" : upload.optString("listen_url", ""));
        String streamUrl = resolveHttps(PUBLIC_INSTANCE, listenUrl);
        if (streamUrl.isEmpty()) return null;
        if (item.has("is_playable") && !item.optBoolean("is_playable", false)) return null;

        String artist = artistName(item);
        if (BuildConfig.VELORA_STANDALONE) {
            // A pod may return credits as username@open.audio, not as an email address.
            // Keep the artist credit while not exposing the federation suffix in search.
            artist = artist.replaceFirst("(?i)^([a-z0-9_.-]+)@open[.]audio$", "$1");
        }
        JSONObject album = item.optJSONObject("album");
        String albumName = album == null ? "" : album.optString("title", "");
        String artwork = "";
        if (album != null) {
            JSONObject cover = album.optJSONObject("cover");
            JSONObject urls = cover == null ? null : cover.optJSONObject("urls");
            if (urls != null) {
                artwork = firstNonEmpty(urls.optString("medium_square_crop", ""),
                        urls.optString("large_square_crop", ""),
                        urls.optString("original", ""));
            }
        }
        if (artwork.isEmpty()) {
            JSONObject cover = item.optJSONObject("cover");
            artwork = cover == null ? "" : cover.optString("url", "");
        }
        artwork = resolveHttps(PUBLIC_INSTANCE, artwork);

        double durationSeconds = item.optDouble("duration",
                upload == null ? 0.0 : upload.optDouble("duration", 0.0));
        long durationMs = durationSeconds > 0.0
                ? Math.max(0L, (long) (durationSeconds * 1000.0)) : 0L;
        String license = item.optString("license", "");
        JSONObject trackLicense = item.optJSONObject("license");
        String explicitTrackLicense = OpenverseMusicContract.funkwhaleTrackLicenseUrl(trackLicense == null
                ? license : firstNonEmpty(trackLicense.optString("url", ""),
                        trackLicense.optString("reference", ""), trackLicense.optString("id", "")));
        if (BuildConfig.VELORA_STANDALONE && (explicitTrackLicense.isEmpty()
                || !"music".equalsIgnoreCase(item.optString("content_category", "")))) return null;
        if (license.isEmpty() && album != null) license = album.optString("license", "");
        String sourceUrl = PUBLIC_INSTANCE + "/library/tracks/" + id;

        return new MusicTrack(
                "open-audio-" + id, title, artist, albumName, artwork, streamUrl,
                "funkwhale", sourceUrl, durationMs, false,
                "Funkwhale · open.audio",
                explicitTrackLicense.isEmpty() ? license : "Creative Commons",
                explicitTrackLicense,
                explicitTrackLicense.isEmpty() ? "Funkwhale public instance: " + PUBLIC_INSTANCE
                        : title + " · " + artist + " · Funkwhale · " + explicitTrackLicense
        );
    }

    private static String artistName(JSONObject item) {
        JSONObject artist = item.optJSONObject("artist");
        if (artist != null) {
            String name = firstNonEmpty(artist.optString("name", ""),
                    artist.optString("display_name", ""));
            if (!name.isEmpty()) return name;
        }
        JSONArray credits = item.optJSONArray("artist_credit");
        if (credits != null) {
            List<String> names = new ArrayList<>();
            for (int i = 0; i < credits.length(); i++) {
                JSONObject credit = credits.optJSONObject(i);
                if (credit == null) continue;
                String name = firstNonEmpty(credit.optString("credit", ""),
                        credit.optString("name", ""));
                JSONObject creditedArtist = credit.optJSONObject("artist");
                if (name.isEmpty() && creditedArtist != null) {
                    name = creditedArtist.optString("name", "");
                }
                if (!name.trim().isEmpty()) names.add(name.trim());
            }
            if (!names.isEmpty()) return String.join(", ", names);
        }
        return "Unknown artist";
    }

    private static String resolveHttps(String base, String value) {
        if (value == null || value.trim().isEmpty()) return "";
        try {
            URL resolved = new URL(new URL(base + "/"), value.trim());
            if (!"https".equalsIgnoreCase(resolved.getProtocol())
                    || resolved.getHost() == null || resolved.getHost().isEmpty()) return "";
            return resolved.toString();
        } catch (Exception ignored) {
            return "";
        }
    }

    private static String firstNonEmpty(String... values) {
        for (String value : values) {
            if (value != null && !value.trim().isEmpty()) return value.trim();
        }
        return "";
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
            if (stream == null) throw new IllegalStateException("Funkwhale returned HTTP " + status);
            StringBuilder body = new StringBuilder();
            try (InputStream input = stream;
                 BufferedReader reader = new BufferedReader(
                         new InputStreamReader(input, StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    body.append(line);
                    if (body.length() > MAX_BODY_CHARS) {
                        throw new IllegalStateException("Funkwhale response is too large");
                    }
                }
            }
            if (status < 200 || status >= 300) {
                throw new IllegalStateException("Funkwhale returned HTTP " + status);
            }
            return body.toString();
        } finally {
            connection.disconnect();
        }
    }
}
