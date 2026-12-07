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
        String clean = query == null ? "" : query.trim();
        if (clean.isEmpty()) return new ArrayList<>();

        int safeLimit = Math.max(1, Math.min(limit, 50));
        List<MusicTrack> indonesia = new ArrayList<>();
        try {
            indonesia = searchCountry(clean, safeLimit, "id");
        } catch (Exception ignored) {}
        return indonesia.isEmpty() ? searchCountry(clean, safeLimit, "us") : indonesia;
    }

    public static List<MusicTrack> topCharts(int limit) throws Exception {
        int safeLimit = Math.max(1, Math.min(limit, 50));
        String address = "https://rss.marketingtools.apple.com/api/v2/id/music/most-played/50/songs.json";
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
                throw new IllegalStateException("Apple Music chart returned HTTP " + status);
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
                        "Apple Music Top 50 Indonesia", "", "", ""));
            }
            return tracks;
        } finally {
            connection.disconnect();
        }
    }

    private static List<MusicTrack> searchCountry(String query, int limit, String country)
            throws Exception {
        String address = "https://itunes.apple.com/search?term="
                + URLEncoder.encode(query, StandardCharsets.UTF_8.name())
                + "&entity=song&country=" + country + "&limit=" + limit;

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
                // Apple exposes a short promotional preview, not a full-length stream.
                String preview = secureUrl(item.optString("previewUrl", ""));
                tracks.add(new MusicTrack(
                        id, title, artist,
                        item.optString("collectionName", ""),
                        artwork, preview, "apple_catalog", storeUrl,
                        item.optLong("trackTimeMillis", 0L), false,
                        "Apple Music catalogue", preview.isEmpty() ? "" : "30-second preview",
                        "", "Open the full track in Apple Music"));
            }
            return tracks;
        } finally {
            connection.disconnect();
        }
    }

    /**
     * Resolve real album artwork for tracks whose audio source does not provide a cover.
     * Matching is intentionally strict: title and artist must both match the catalogue.
     */
    public static String findArtwork(MusicTrack track) throws Exception {
        if (track == null || track.title.trim().isEmpty()) return "";
        String title = artworkSearchTitle(track.title);
        String artist = track.artist == null ? "" : track.artist.trim();
        if (title.isEmpty()) return "";

        String query = (title + " " + artist).trim();
        List<MusicTrack> candidates = new ArrayList<>();
        try { candidates.addAll(searchCountry(query, 20, "id")); } catch (Exception ignored) {}
        if (candidates.size() < 8) {
            try { candidates.addAll(searchCountry(query, 20, "us")); } catch (Exception ignored) {}
        }

        String wantedTitle = normalizeArtworkText(title);
        String wantedArtist = normalizeArtworkText(artist);
        MusicTrack best = null;
        int bestScore = -1;
        for (MusicTrack candidate : candidates) {
            if (candidate == null || candidate.artworkUrl.isEmpty()) continue;
            String candidateTitle = normalizeArtworkText(candidate.title);
            String candidateArtist = normalizeArtworkText(candidate.artist);
            if (!wantedTitle.equals(candidateTitle)) continue;
            boolean artistMatch = wantedArtist.isEmpty()
                    || wantedArtist.equals(candidateArtist)
                    || wantedArtist.contains(candidateArtist)
                    || candidateArtist.contains(wantedArtist);
            if (!artistMatch) continue;
            int score = 100;
            if (!wantedArtist.isEmpty() && wantedArtist.equals(candidateArtist)) score += 25;
            if (!track.album.isEmpty()
                    && normalizeArtworkText(track.album).equals(normalizeArtworkText(candidate.album))) score += 10;
            if (score > bestScore) {
                best = candidate;
                bestScore = score;
            }
        }
        return best == null ? "" : best.artworkUrl;
    }

    private static String artworkSearchTitle(String value) {
        String clean = value == null ? "" : value.trim();
        clean = clean.replaceAll("(?i)\\s*\\([^)]*(dj|remix|edit|mix|slowed|reverb|sped|funkot|koplo|breakbeat|mashup)[^)]*\\)", "");
        clean = clean.replaceAll("(?i)\\s*\\[[^]]*(dj|remix|edit|mix|slowed|reverb|sped|funkot|koplo|breakbeat|mashup)[^]]*\\]", "");
        clean = clean.replaceAll("(?i)\\s*[-–]\\s*(dj\\s*)?(remix|edit|mix|slowed|reverb|sped up|funkot|koplo|breakbeat|mashup).*?$", "");
        return clean.trim();
    }

    private static String normalizeArtworkText(String value) {
        if (value == null) return "";
        return value.toLowerCase(java.util.Locale.ROOT)
                .replaceAll("\\s*\\((feat\\.?|ft\\.?)[^)]*\\)", "")
                .replaceAll("\\s*\\[(feat\\.?|ft\\.?)[^]]*\\]", "")
                .replaceAll("[^\\p{L}\\p{N}]+", " ")
                .trim().replaceAll("\\s+", " ");
    }

    private static String secureUrl(String value) {
        if (value == null) return "";
        String clean = value.trim();
        if (clean.startsWith("http://")) clean = "https://" + clean.substring(7);
        return clean.startsWith("https://") ? clean : "";
    }
}
