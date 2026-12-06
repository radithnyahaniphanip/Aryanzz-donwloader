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

public final class AppleMusicSource {
    private AppleMusicSource() {}

    public static List<MusicTrack> search(String query, int limit) throws Exception {
        return search(query, limit, 0);
    }

    public static List<MusicTrack> search(String query, int limit, int offset) throws Exception {
        String clean = query == null ? "" : query.trim();
        if (clean.isEmpty()) return new ArrayList<>();

        int safeLimit = Math.max(1, Math.min(limit, 200));
        int safeOffset = Math.max(0, offset);
        List<MusicTrack> indonesia = new ArrayList<>();
        try {
            indonesia = searchCountry(clean, safeLimit, safeOffset, "id");
        } catch (Exception ignored) {}
        return indonesia.isEmpty()
                ? searchCountry(clean, safeLimit, safeOffset, "us") : indonesia;
    }

    public static List<MusicTrack> topCharts(int limit) throws Exception {
        int safeLimit = Math.max(1, Math.min(limit, 50));
        Exception lastError = null;
        // Prefer Indonesia; fall back to the US chart only when Apple's ID feed is unavailable.
        for (String country : new String[]{"id", "us"}) {
            try {
                List<MusicTrack> tracks = topChartsCountry(safeLimit, country);
                if (!tracks.isEmpty()) return tracks;
            } catch (Exception error) {
                lastError = error;
            }
        }
        if (lastError != null) throw lastError;
        return new ArrayList<>();
    }

    private static List<MusicTrack> topChartsCountry(int safeLimit, String country) throws Exception {
        String address = "https://rss.marketingtools.apple.com/api/v2/"
                + country + "/music/most-played/50/songs.json";
        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        connection.setRequestMethod("GET");
        connection.setConnectTimeout(10000);
        connection.setReadTimeout(15000);
        connection.setInstanceFollowRedirects(true);
        connection.setRequestProperty("Accept", "application/json");
        connection.setRequestProperty("User-Agent", "ARYANZZMusic/1.0");
        try {
            int status = connection.getResponseCode();
            if (status < 200 || status >= 300) {
                throw new IllegalStateException("Apple Music " + country + " chart returned HTTP " + status);
            }
            StringBuilder body = new StringBuilder();
            try (InputStream input = connection.getInputStream();
                 BufferedReader reader = new BufferedReader(
                         new InputStreamReader(input, StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) body.append(line);
            }
            JSONObject feed = new JSONObject(body.toString()).optJSONObject("feed");
            JSONArray results = feed == null ? null : feed.optJSONArray("results");
            List<MusicTrack> tracks = new ArrayList<>();
            if (results == null) return tracks;
            String chartName = "id".equals(country)
                    ? "Apple Music Top 50 Indonesia" : "Apple Music Top 50 US";
            for (int i = 0; i < results.length() && tracks.size() < safeLimit; i++) {
                JSONObject item = results.optJSONObject(i);
                if (item == null) continue;
                String id = item.optString("id", "");
                String title = item.optString("name", "").trim();
                String artist = item.optString("artistName", "").trim();
                String storeUrl = secureUrl(item.optString("url", ""));
                if (id.isEmpty() || title.isEmpty() || storeUrl.isEmpty()) continue;
                String artwork = secureUrl(item.optString("artworkUrl", ""));
                tracks.add(new MusicTrack(id, title, artist, "", artwork, "",
                        "apple_catalog", storeUrl, 0L, false,
                        chartName, "", "", ""));
            }
            return tracks;
        } finally {
            connection.disconnect();
        }
    }

    private static List<MusicTrack> searchCountry(String query, int limit, int offset, String country)
            throws Exception {
        String address = "https://itunes.apple.com/search?term="
                + URLEncoder.encode(query, StandardCharsets.UTF_8.name())
                + "&entity=song&country=" + country + "&limit=" + limit
                + "&offset=" + offset;

        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        connection.setRequestMethod("GET");
        connection.setConnectTimeout(10000);
        connection.setReadTimeout(15000);
        connection.setInstanceFollowRedirects(true);
        connection.setRequestProperty("Accept", "application/json");
        connection.setRequestProperty("User-Agent", "ARYANZZMusic/1.0");
        try {
            int status = connection.getResponseCode();
            if (status < 200 || status >= 300) {
                throw new IllegalStateException("Apple catalogue returned HTTP " + status);
            }
            StringBuilder body = new StringBuilder();
            try (InputStream input = connection.getInputStream();
                 BufferedReader reader = new BufferedReader(
                         new InputStreamReader(input, StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) body.append(line);
            }

            JSONObject payload = new JSONObject(body.toString());
            JSONArray results = payload.optJSONArray("results");
            List<MusicTrack> tracks = new ArrayList<>();
            if (results == null) return tracks;

            for (int i = 0; i < results.length(); i++) {
                JSONObject item = results.optJSONObject(i);
                if (item == null || !"song".equals(item.optString("kind", "song"))) continue;
                String id = item.optString("trackId", "");
                String title = item.optString("trackName", "").trim();
                String artist = item.optString("artistName", "").trim();
                String storeUrl = secureUrl(item.optString("trackViewUrl", ""));
                if (id.isEmpty() || title.isEmpty() || storeUrl.isEmpty()) continue;

                String artwork = secureUrl(item.optString("artworkUrl100", ""));
                if (!artwork.isEmpty()) {
                    artwork = artwork.replace("100x100bb", "600x600bb");
                }
                tracks.add(new MusicTrack(
                        id, title, artist,
                        item.optString("collectionName", ""),
                        artwork, "", "apple_catalog", storeUrl,
                        item.optLong("trackTimeMillis", 0L), false,
                        "Apple Music", "", "", "",
                        MusicTrack.yearFromDate(item.optString("releaseDate", ""))));
            }
            return tracks;
        } finally {
            connection.disconnect();
        }
    }

    private static String secureUrl(String value) {
        if (value == null) return "";
        String clean = value.trim();
        if (clean.startsWith("http://")) clean = "https://" + clean.substring(7);
        return clean.startsWith("https://") ? clean : "";
    }
}
