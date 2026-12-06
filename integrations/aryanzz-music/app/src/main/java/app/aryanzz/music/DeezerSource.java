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

/**
 * Deezer's public catalogue API adapter.
 *
 * The API's preview field is intentionally ignored: it is a short preview,
 * not a full-track stream. Results are metadata-only until an authorized
 * native playback entitlement is configured.
 */
public final class DeezerSource {
    private static final String BASE = "https://api.deezer.com/";
    private DeezerSource() {}

    public static List<MusicTrack> search(String query, int limit) throws Exception {
        return search(query, limit, 0);
    }

    public static List<MusicTrack> search(String query, int limit, int offset) throws Exception {
        String clean = query == null ? "" : query.trim();
        if (clean.isEmpty()) return new ArrayList<>();
        int safeLimit = Math.max(1, Math.min(limit, 50));
        int safeOffset = Math.max(0, offset);
        JSONObject payload = getJson(BASE + "search?q=" + encode(clean)
                + "&limit=" + safeLimit + "&index=" + safeOffset);
        return parseTracks(payload, safeLimit);
    }

    public static List<MusicTrack> topCharts(int limit) throws Exception {
        int safeLimit = Math.max(1, Math.min(limit, 50));
        JSONObject payload = getJson(BASE + "chart/0/tracks?limit=" + safeLimit);
        return parseTracks(payload, safeLimit);
    }

    private static List<MusicTrack> parseTracks(JSONObject payload, int limit) throws Exception {
        List<MusicTrack> tracks = new ArrayList<>();
        if (payload == null) return tracks;
        JSONObject error = payload.optJSONObject("error");
        if (error != null) return tracks;
        JSONArray rows = payload.optJSONArray("data");
        if (rows == null) {
            JSONObject nested = payload.optJSONObject("tracks");
            rows = nested == null ? null : nested.optJSONArray("data");
        }
        if (rows == null) return tracks;

        for (int i = 0; i < rows.length() && tracks.size() < limit; i++) {
            JSONObject item = rows.optJSONObject(i);
            if (item == null) continue;
            String id = item.optString("id", "").trim();
            String title = item.optString("title", "").trim();
            JSONObject artistObject = item.optJSONObject("artist");
            JSONObject albumObject = item.optJSONObject("album");
            String artist = artistObject == null ? "" : artistObject.optString("name", "").trim();
            String album = albumObject == null ? "" : albumObject.optString("title", "").trim();
            if (id.isEmpty() || title.isEmpty() || artist.isEmpty()) continue;

            long durationMs = Math.max(0L, item.optLong("duration", 0L) * 1000L);
            String link = secureUrl(item.optString("link", ""));
            if (link.isEmpty()) link = "https://www.deezer.com/track/" + encode(id);
            String artwork = "";
            if (albumObject != null) {
                artwork = secureUrl(albumObject.optString("cover_xl",
                        albumObject.optString("cover_medium", "")));
            }

            // Never copy item.preview into streamUrl. Deezer exposes a short
            // sample there; the full recording needs an authorized player.
            tracks.add(new MusicTrack(id, title, artist, album, artwork, "",
                    "deezer_catalog", link, durationMs, false,
                    "Deezer catalogue", "", "", "",
                    MusicTrack.yearFromDate(item.optString("release_date", ""))));
        }
        return tracks;
    }

    private static JSONObject getJson(String address) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        connection.setRequestMethod("GET");
        connection.setConnectTimeout(10000);
        connection.setReadTimeout(15000);
        connection.setInstanceFollowRedirects(true);
        connection.setRequestProperty("Accept", "application/json");
        connection.setRequestProperty("User-Agent", "ARYANZZMusic/2.1");
        try {
            int status = connection.getResponseCode();
            InputStream input = status >= 200 && status < 300
                    ? connection.getInputStream() : connection.getErrorStream();
            if (input == null) throw new IllegalStateException("Deezer returned HTTP " + status);
            StringBuilder body = new StringBuilder();
            try (InputStream stream = input;
                 BufferedReader reader = new BufferedReader(
                         new InputStreamReader(stream, StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    body.append(line);
                    if (body.length() > 2_000_000) {
                        throw new IllegalStateException("Deezer response exceeded the size limit");
                    }
                }
            }
            if (status < 200 || status >= 300) {
                throw new IllegalStateException("Deezer returned HTTP " + status);
            }
            return new JSONObject(body.toString());
        } finally {
            connection.disconnect();
        }
    }

    private static String secureUrl(String value) {
        String url = value == null ? "" : value.trim();
        return url.startsWith("https://") ? url : "";
    }

    private static String encode(String value) throws Exception {
        return URLEncoder.encode(value, StandardCharsets.UTF_8.name());
    }
}
