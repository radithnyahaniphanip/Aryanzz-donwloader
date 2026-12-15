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
 * MusicBrainz recording metadata search.
 *
 * MusicBrainz does not host music streams. These entries are catalogue-only
 * and are never passed to Media3 as playable audio.
 */
public final class MusicBrainzSource {
    private static final Object RATE_LIMIT_LOCK = new Object();
    private static long lastRequestAtMs = 0L;
    private MusicBrainzSource() {}

    public static List<MusicTrack> search(String query, int limit) throws Exception {
        return search(query, limit, 0);
    }

    public static List<MusicTrack> search(String query, int limit, int offset) throws Exception {
        String clean = query == null ? "" : query.trim();
        if (clean.isEmpty()) return new ArrayList<>();
        int safeLimit = Math.max(1, Math.min(limit, 100));
        int safeOffset = Math.max(0, offset);
        waitForRateLimit();

        String address = "https://musicbrainz.org/ws/2/recording/?query="
                + encode(clean) + "&fmt=json&limit=" + safeLimit
                + "&offset=" + safeOffset;
        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        connection.setRequestMethod("GET");
        connection.setConnectTimeout(10000);
        connection.setReadTimeout(18000);
        connection.setInstanceFollowRedirects(true);
        connection.setRequestProperty("Accept", "application/json");
        connection.setRequestProperty("User-Agent",
                "ARYANZZMusic/2.1 (https://github.com/radithnyahaniphanip/Aryanzz-donwloader)");

        try {
            int status = connection.getResponseCode();
            InputStream input = status >= 200 && status < 300
                    ? connection.getInputStream() : connection.getErrorStream();
            if (input == null) throw new IllegalStateException("MusicBrainz returned HTTP " + status);
            StringBuilder body = new StringBuilder();
            try (InputStream stream = input;
                 BufferedReader reader = new BufferedReader(
                         new InputStreamReader(stream, StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    body.append(line);
                    if (body.length() > 3_000_000) {
                        throw new IllegalStateException("MusicBrainz response exceeded the size limit");
                    }
                }
            }
            if (status < 200 || status >= 300) {
                throw new IllegalStateException("MusicBrainz returned HTTP " + status);
            }
            return parseRecordings(new JSONObject(body.toString()), safeLimit);
        } finally {
            connection.disconnect();
        }
    }

    private static List<MusicTrack> parseRecordings(JSONObject payload, int limit) {
        List<MusicTrack> tracks = new ArrayList<>();
        JSONArray rows = payload == null ? null : payload.optJSONArray("recordings");
        if (rows == null) return tracks;

        for (int i = 0; i < rows.length() && tracks.size() < limit; i++) {
            JSONObject item = rows.optJSONObject(i);
            if (item == null) continue;
            String id = item.optString("id", "").trim();
            String title = item.optString("title", "").trim();
            String artist = artistCredit(item.optJSONArray("artist-credit"));
            if (id.isEmpty() || title.isEmpty() || artist.isEmpty()) continue;

            JSONArray releases = item.optJSONArray("releases");
            String album = "";
            String releaseYear = MusicTrack.yearFromDate(item.optString("first-release-date", ""));
            String artwork = "";
            if (releases != null && releases.length() > 0) {
                JSONObject release = releases.optJSONObject(0);
                if (release != null) {
                    album = release.optString("title", "").trim();
                    if (releaseYear.isEmpty()) {
                        releaseYear = MusicTrack.yearFromDate(release.optString("date", ""));
                    }
                    String releaseId = release.optString("id", "").trim();
                    if (!releaseId.isEmpty()) {
                        artwork = "https://coverartarchive.org/release/"
                                + releaseId + "/front-250";
                    }
                }
            }
            long durationMs = Math.max(0L, item.optLong("length", 0L));
            String page = "https://musicbrainz.org/recording/" + id;

            tracks.add(new MusicTrack(id, title, artist, album, artwork, "",
                    "musicbrainz_catalog", page, durationMs, false,
                    "MusicBrainz catalogue", "", "", "", releaseYear));
        }
        return tracks;
    }

    private static String artistCredit(JSONArray credits) {
        if (credits == null || credits.length() == 0) return "";
        StringBuilder result = new StringBuilder();
        for (int i = 0; i < credits.length(); i++) {
            Object value = credits.opt(i);
            String name = "";
            if (value instanceof JSONObject) {
                JSONObject credit = (JSONObject) value;
                name = credit.optString("name", "").trim();
                if (name.isEmpty()) {
                    JSONObject artist = credit.optJSONObject("artist");
                    if (artist != null) name = artist.optString("name", "").trim();
                }
            } else if (value != null) {
                name = String.valueOf(value).trim();
            }
            if (name.isEmpty()) continue;
            result.append(name);
            if (value instanceof JSONObject) {
                String joinPhrase = ((JSONObject) value).optString("joinphrase", "");
                if (!joinPhrase.isEmpty()) result.append(joinPhrase);
            }
        }
        return result.toString();
    }

    private static void waitForRateLimit() throws InterruptedException {
        synchronized (RATE_LIMIT_LOCK) {
            long now = System.currentTimeMillis();
            long wait = 1000L - (now - lastRequestAtMs);
            if (wait > 0L) Thread.sleep(wait);
            lastRequestAtMs = System.currentTimeMillis();
        }
    }

    private static String encode(String value) throws Exception {
        return URLEncoder.encode(value, StandardCharsets.UTF_8.name());
    }
}
