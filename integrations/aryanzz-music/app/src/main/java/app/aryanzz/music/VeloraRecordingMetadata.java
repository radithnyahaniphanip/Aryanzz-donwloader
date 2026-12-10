package app.aryanzz.music;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;

/** Recording discovery only. No audio URL, playback token, embed, or download is returned. */
final class VeloraRecordingMetadata {
    private static final String MUSICBRAINZ = "https://musicbrainz.org";
    private static final Pattern RECORDING_ID = Pattern.compile(
            "[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}");
    private static final int MAX_BODY = 512 * 1024;
    private static final int MAX_RESULTS = 12;
    private static long nextRequestMs;

    private VeloraRecordingMetadata() {}

    static synchronized List<VeloraTitleDirectory.Reference> search(String typed) throws Exception {
        String query = providerQuery(typed);
        if (query.isEmpty() || Thread.currentThread().isInterrupted()) return Collections.emptyList();
        long delay = nextRequestMs - System.nanoTime() / 1_000_000L;
        if (delay > 0) Thread.sleep(delay);
        nextRequestMs = System.nanoTime() / 1_000_000L + 1100L;
        URL url = new URL(MUSICBRAINZ + "/ws/2/recording/?fmt=json&limit=25&query="
                + URLEncoder.encode(query, StandardCharsets.UTF_8.name()));
        HttpURLConnection connection = (HttpURLConnection) url.openConnection();
        connection.setConnectTimeout(3500);
        connection.setReadTimeout(3500);
        connection.setInstanceFollowRedirects(false);
        connection.setRequestProperty("Accept", "application/json");
        connection.setRequestProperty("User-Agent", "VeloraAndroidPreview/1.0 (https://github.com/radithnyahaniphanip/Aryanzz-donwloader)");
        try {
            if (connection.getResponseCode() != 200) return Collections.emptyList();
            try (InputStream in = connection.getInputStream()) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] data = new byte[8192];
                int count;
                while ((count = in.read(data)) != -1) {
                    if (Thread.currentThread().isInterrupted()) return Collections.emptyList();
                    if (out.size() + count > MAX_BODY) throw new IOException("Recording metadata response exceeds limit");
                    out.write(data, 0, count);
                }
                return parse(typed, new JSONObject(new String(out.toByteArray(), StandardCharsets.UTF_8)));
            }
        } finally {
            connection.disconnect();
        }
    }

    static String providerQuery(String typed) {
        if (typed == null || typed.length() > 128) return "";
        VeloraSearchEdition.Search edition = VeloraSearchEdition.parse(typed);
        String normalized = MusicSearchRelevance.normalize(typed);
        if (edition.broad || normalized.length() < 2) return "";
        // Normalize punctuation before constructing a restricted Lucene query; no raw operators.
        String[] qualified = typed.trim().split("[\\s\\p{Z}]+[-–—][\\s\\p{Z}]+", 2);
        if (qualified.length == 2 && !edition.needsDj()) {
            String left = MusicSearchRelevance.normalize(qualified[0]);
            String right = MusicSearchRelevance.normalize(qualified[1]);
            if (left.isEmpty() || right.isEmpty()) return "";
            return "(recording:\"" + right + "\" AND artist:\"" + left + "\") OR (recording:\""
                    + left + "\" AND artist:\"" + right + "\")";
        }
        if (edition.needsDj()) return edition.core.isEmpty() ? "" : "recording:\"" + edition.core + "\"";
        if (edition.kind != 0) return "recording:\"" + edition.core + "\"";
        return "recording:\"" + normalized + "\" OR artist:\"" + normalized + "\" OR (" + normalized + ")";
    }

    static List<VeloraTitleDirectory.Reference> parse(String typed, JSONObject response) {
        if (providerQuery(typed).isEmpty()) return Collections.emptyList();
        JSONArray recordings = response.optJSONArray("recordings");
        if (recordings == null) return Collections.emptyList();
        VeloraSearchEdition.Search edition = VeloraSearchEdition.parse(typed);
        Set<String> seen = new HashSet<>();
        List<VeloraTitleDirectory.Reference> result = new ArrayList<>();
        for (int i = 0; i < recordings.length() && i < 25 && result.size() < MAX_RESULTS; i++) {
            JSONObject recording = recordings.optJSONObject(i);
            if (recording == null) continue;
            String id = recording.optString("id", "");
            String title = recording.optString("title", "").trim();
            String artist = artistCredit(recording.optJSONArray("artist-credit"));
            if (!RECORDING_ID.matcher(id).matches() || title.isEmpty() || title.length() > 160
                    || artist.isEmpty() || artist.length() > 240) continue;
            int score = VeloraSearchEdition.score(edition, typed, title, artist);
            if (score < 0 && (edition.needsDj()
                    || !VeloraSearchEdition.permitsDisplay(edition, typed, title, artist)
                    || !MusicSearchRelevance.normalize(artist).equals(edition.core))) continue;
            String key = MusicSearchRelevance.normalize(title) + "\n" + MusicSearchRelevance.normalize(artist);
            if (seen.add(key)) result.add(VeloraTitleDirectory.musicBrainzReference(title, artist, id));
        }
        return result;
    }

    private static String artistCredit(JSONArray credits) {
        if (credits == null) return "";
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < credits.length() && i < 12; i++) {
            JSONObject credit = credits.optJSONObject(i);
            if (credit == null) continue;
            JSONObject artist = credit.optJSONObject("artist");
            String name = credit.optString("name", artist == null ? "" : artist.optString("name", "")).trim();
            if (name.isEmpty()) continue;
            out.append(name);
            if (i + 1 < credits.length()) out.append(credit.optString("joinphrase", " & "));
        }
        return out.toString().trim();
    }
}
