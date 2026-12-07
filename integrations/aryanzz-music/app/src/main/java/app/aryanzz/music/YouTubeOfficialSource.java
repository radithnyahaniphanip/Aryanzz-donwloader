package app.aryanzz.music;

import android.net.Uri;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Discovers YouTube videos for playback through YouTube's visible official embed.
 * This adapter never requests, extracts, or stores an audio stream URL.
 */
public final class YouTubeOfficialSource {
    private static final String SEARCH_ENDPOINT =
            "https://aryanzz-donwloader.aryanz.workers.dev/api/search";
    private static final int CONNECT_TIMEOUT_MS = 12000;
    private static final int READ_TIMEOUT_MS = 18000;
    private static final int MAX_BODY_CHARS = 2_000_000;
    private static final Pattern VIDEO_ID = Pattern.compile("^[A-Za-z0-9_-]{11}$");

    private YouTubeOfficialSource() {}

    public static List<MusicTrack> search(String query, int limit) throws Exception {
        String clean = query == null ? "" : query.trim().replaceAll("\\s+", " ");
        List<MusicTrack> tracks = new ArrayList<>();
        if (clean.length() < 2) return tracks;

        int safeLimit = Math.max(1, Math.min(limit, 20));
        JSONObject payload = new JSONObject();
        payload.put("query", clean);

        HttpURLConnection connection =
                (HttpURLConnection) new URL(SEARCH_ENDPOINT).openConnection();
        connection.setRequestMethod("POST");
        connection.setDoOutput(true);
        connection.setConnectTimeout(CONNECT_TIMEOUT_MS);
        connection.setReadTimeout(READ_TIMEOUT_MS);
        connection.setInstanceFollowRedirects(true);
        connection.setRequestProperty("Content-Type", "application/json; charset=utf-8");
        connection.setRequestProperty("Accept", "application/json");
        connection.setRequestProperty("User-Agent", "ARYANZZMusic/2.1");

        try {
            byte[] request = payload.toString().getBytes(StandardCharsets.UTF_8);
            connection.setFixedLengthStreamingMode(request.length);
            try (OutputStream output = connection.getOutputStream()) {
                output.write(request);
            }

            int status = connection.getResponseCode();
            InputStream stream = status >= 200 && status < 300
                    ? connection.getInputStream() : connection.getErrorStream();
            if (stream == null) {
                throw new IllegalStateException("YouTube search returned HTTP " + status);
            }

            StringBuilder body = new StringBuilder();
            try (InputStream input = stream;
                 BufferedReader reader = new BufferedReader(
                         new InputStreamReader(input, StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    body.append(line);
                    if (body.length() > MAX_BODY_CHARS) {
                        throw new IllegalStateException("YouTube search response is too large");
                    }
                }
            }
            if (status < 200 || status >= 300) {
                throw new IllegalStateException("YouTube search returned HTTP " + status);
            }

            JSONArray results = new JSONObject(body.toString()).optJSONArray("results");
            if (results == null) return tracks;

            for (int i = 0; i < results.length() && tracks.size() < safeLimit; i++) {
                JSONObject item = results.optJSONObject(i);
                if (item == null || item.optBoolean("isShort", false)) continue;

                String sourceUrl = item.optString("url", "");
                String videoId = parseVideoId(sourceUrl);
                String title = item.optString("title", "").trim();
                if (!VIDEO_ID.matcher(videoId).matches() || title.isEmpty()) continue;

                long durationSeconds = parseDurationSeconds(item);
                if (durationSeconds > 0 && durationSeconds <= 30) continue;

                String thumbnail = item.optString("thumbnail",
                        item.optString("thumbnailUrl", ""));
                if (!thumbnail.startsWith("https://")) thumbnail = "";

                String artist = item.optString("channel",
                        item.optString("uploader", item.optString("author", "YouTube")));
                if (artist.trim().isEmpty()) artist = "YouTube";

                tracks.add(new MusicTrack(
                        videoId,
                        title,
                        artist,
                        "",
                        thumbnail,
                        "",
                        "youtube_official",
                        "https://www.youtube.com/watch?v=" + videoId,
                        durationSeconds * 1000L,
                        false,
                        "YouTube",
                        "Pemutar resmi YouTube · hak konten tetap milik pemiliknya",
                        "https://www.youtube.com/t/terms",
                        "Diputar melalui pemutar resmi YouTube di dalam ARYANZZ. Ketersediaan, iklan, wilayah, akun, dan hak konten mengikuti YouTube serta pemilik konten."
                ));
            }
            return tracks;
        } finally {
            connection.disconnect();
        }
    }

    private static String parseVideoId(String address) {
        if (address == null || address.trim().isEmpty()) return "";
        try {
            Uri uri = Uri.parse(address.trim());
            if (!"https".equalsIgnoreCase(uri.getScheme())) return "";
            String host = uri.getHost();
            if (host == null) return "";
            host = host.toLowerCase(Locale.ROOT);

            String id = "";
            if ("youtu.be".equals(host) || "www.youtu.be".equals(host)) {
                List<String> segments = uri.getPathSegments();
                if (!segments.isEmpty()) id = segments.get(0);
            } else if ("youtube.com".equals(host) || "www.youtube.com".equals(host)
                    || "m.youtube.com".equals(host) || "music.youtube.com".equals(host)) {
                id = uri.getQueryParameter("v");
                if (id == null || id.isEmpty()) {
                    List<String> segments = uri.getPathSegments();
                    if (segments.size() >= 2
                            && ("shorts".equals(segments.get(0))
                            || "live".equals(segments.get(0))
                            || "embed".equals(segments.get(0)))) {
                        id = segments.get(1);
                    }
                }
            }
            return id != null && VIDEO_ID.matcher(id).matches() ? id : "";
        } catch (Exception ignored) {
            return "";
        }
    }

    private static long parseDurationSeconds(JSONObject item) {
        long seconds = item.optLong("duration", item.optLong("durationSeconds", 0L));
        if (seconds > 0) return Math.min(seconds, 24L * 60L * 60L);

        String raw = item.optString("duration", item.optString("durationText", "")).trim();
        if (!raw.matches("\\d{1,3}(:\\d{2}){1,2}")) return 0L;
        try {
            long parsed = 0L;
            for (String part : raw.split(":")) {
                parsed = parsed * 60L + Long.parseLong(part);
            }
            return Math.min(parsed, 24L * 60L * 60L);
        } catch (Exception ignored) {
            return 0L;
        }
    }
}
