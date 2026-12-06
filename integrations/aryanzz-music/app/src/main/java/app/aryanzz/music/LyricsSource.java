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
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Exact-match lyrics lookup with synchronized LRC timestamps from LRCLIB.
 * Search candidates are checked against title, artist and (when known) duration.
 */
public final class LyricsSource {
    private static final String BASE_URL = "https://lrclib.net/api/";
    private static final int CONNECT_TIMEOUT_MS = 8000;
    private static final int READ_TIMEOUT_MS = 12000;
    private static final Pattern TIMESTAMP = Pattern.compile(
            "\\[(\\d{1,2}):(\\d{2})(?:\\.(\\d{1,3}))?\\]"
    );

    private LyricsSource() {}

    public static LyricsResult find(MusicTrack track) throws Exception {
        if (track == null || track.title.isEmpty()) return null;

        List<String> titleVariants = titleSearchVariants(track.title);
        LyricsResult best = null;
        int bestScore = Integer.MIN_VALUE;

        // Try the exact recording first. Then try a clean base-title alias for
        // DJ/remix edits, keeping the credited original artist as a hard match.
        for (int variantIndex = 0; variantIndex < titleVariants.size(); variantIndex++) {
            String title = titleVariants.get(variantIndex);
            boolean versionAlias = variantIndex > 0;
            StringBuilder exactUrl = new StringBuilder(BASE_URL).append("get?")
                    .append("track_name=").append(encode(title))
                    .append("&artist_name=").append(encode(track.artist));
            if (!versionAlias && !track.album.isEmpty()) {
                exactUrl.append("&album_name=").append(encode(track.album));
            }
            // DJ edits can have a different duration from the original recording.
            // Do not send the remix duration to LRCLIB for a base-title lookup.
            if (!versionAlias && track.durationMs > 0) {
                exactUrl.append("&duration=").append(Math.round(track.durationMs / 1000.0));
            }

            JSONObject exact = getObject(exactUrl.toString());
            if (exact != null) {
                int score = matchScore(track, exact, title, versionAlias);
                if (score >= 0) {
                    LyricsResult result = toResult(exact);
                    if (result.hasLyrics()) {
                        if (!result.syncedLyrics.trim().isEmpty()) score += 100;
                        if (score > bestScore) {
                            best = result;
                            bestScore = score;
                        }
                    }
                }
            }

            String query = (title + " " + track.artist).trim();
            JSONArray candidates = getArray(BASE_URL + "search?q=" + encode(query));
            if (candidates == null) continue;

            for (int i = 0; i < candidates.length(); i++) {
                JSONObject item = candidates.optJSONObject(i);
                if (item == null) continue;
                int score = matchScore(track, item, title, versionAlias);
                if (score < 0) continue;
                LyricsResult result = toResult(item);
                if (!result.hasLyrics()) continue;
                if (!result.syncedLyrics.trim().isEmpty()) score += 100;
                if (score > bestScore) {
                    best = result;
                    bestScore = score;
                }
            }
            // An exact-title synchronized result is the strongest match. Avoid
            // unnecessary provider calls once it is found.
            if (best != null && !versionAlias
                    && normalize(best.title).equals(normalize(track.title))
                    && !best.syncedLyrics.trim().isEmpty()) return best;
        }
        if (best != null) return best;

        // DJ uploads often credit the remixer/uploader instead of the original
        // singer. For version-tagged titles only, use the public Apple catalogue
        // as metadata to identify one unambiguous original artist, then query
        // LRCLIB again. This does not use Apple's preview URL for playback.
        if (titleVariants.size() > 1) {
            try {
                String baseTitle = titleVariants.get(1);
                List<MusicTrack> catalogueMatches = AppleMusicSource.search(baseTitle, 10);
                MusicTrack officialMatch = null;
                String uniqueArtist = "";
                boolean ambiguous = false;
                for (MusicTrack candidate : catalogueMatches) {
                    if (candidate == null
                            || !normalize(candidate.title).equals(normalize(baseTitle))
                            || candidate.artist.trim().isEmpty()) continue;
                    String artist = normalize(candidate.artist);
                    if (uniqueArtist.isEmpty()) {
                        uniqueArtist = artist;
                        officialMatch = candidate;
                    } else if (!uniqueArtist.equals(artist)) {
                        ambiguous = true;
                        break;
                    }
                }
                if (!ambiguous && officialMatch != null) {
                    MusicTrack originalRecording = new MusicTrack(
                            officialMatch.id, officialMatch.title, officialMatch.artist,
                            officialMatch.album, officialMatch.artworkUrl, "",
                            "lyrics_metadata", "", officialMatch.durationMs, false
                    );
                    return find(originalRecording);
                }
            } catch (Exception metadataError) {
                // Lyrics remain unavailable rather than guessing an original artist.
            }
        }
        return null;
    }

    /**
     * Produces safe base-title candidates for common DJ edits. Artist matching
     * remains mandatory, so a same-title song by another performer is rejected.
     */
    static List<String> titleSearchVariants(String value) {
        List<String> variants = new ArrayList<>();
        String original = value == null ? "" : value.trim();
        if (original.isEmpty()) return variants;
        variants.add(original);

        String cleaned = original;
        String versionWords = "(?:dj\\s+)?(?:remix|mix|nightcore|sped\\s*up|speed\\s*up|slowed|reverb|bass\\s*boosted|breakbeat|funkot|extended(?:\\s+mix)?|club\\s+mix|radio\\s+edit|edit|version)";
        cleaned = cleaned.replaceAll("(?i)\\s*\\((?=[^)]*\\b" + versionWords + "\\b)[^)]*\\)", "");
        cleaned = cleaned.replaceAll("(?i)\\s*\\[(?=[^]]*\\b" + versionWords + "\\b)[^]]*\\]", "");
        cleaned = cleaned.replaceAll("(?i)^" + versionWords + "\\s*[-–—:]\\s*", "");
        cleaned = cleaned.replaceAll("(?i)\\s*[-–—:]\\s*" + versionWords + "(?:\\s+by\\s+.+)?$", "");
        cleaned = cleaned.replaceAll("(?i)\\s+" + versionWords + "(?:\\s+by\\s+.+)?$", "");
        cleaned = cleaned.replaceAll("\\s+", " ").trim();

        if (!cleaned.isEmpty() && !normalize(cleaned).equals(normalize(original))) {
            boolean duplicate = false;
            for (String existing : variants) {
                if (normalize(existing).equals(normalize(cleaned))) { duplicate = true; break; }
            }
            if (!duplicate) variants.add(cleaned);
        }
        return variants;
    }

    public static List<TimedLine> parseSyncedLyrics(String source) {
        List<TimedLine> lines = new ArrayList<>();
        if (source == null || source.trim().isEmpty()) return lines;

        String[] rawLines = source.replace("\\r", "").split("\\n");
        for (String raw : rawLines) {
            Matcher matcher = TIMESTAMP.matcher(raw);
            List<Long> timestamps = new ArrayList<>();
            while (matcher.find()) {
                long minutes = parseLong(matcher.group(1));
                long seconds = parseLong(matcher.group(2));
                String fraction = matcher.group(3);
                long millis = 0L;
                if (fraction != null) {
                    if (fraction.length() == 1) millis = parseLong(fraction) * 100L;
                    else if (fraction.length() == 2) millis = parseLong(fraction) * 10L;
                    else millis = parseLong(fraction);
                }
                timestamps.add((minutes * 60L + seconds) * 1000L + millis);
            }
            String text = TIMESTAMP.matcher(raw).replaceAll("").trim();
            if (text.isEmpty()) continue;
            for (Long timestamp : timestamps) lines.add(new TimedLine(timestamp, text));
        }
        Collections.sort(lines, Comparator.comparingLong(line -> line.timeMs));
        return lines;
    }

    private static int matchScore(MusicTrack track, JSONObject item,
                                  String allowedTitle, boolean allowVersionDurationDifference) {
        String wantedTitle = normalize(allowedTitle);
        String candidateTitle = normalize(item.optString("trackName", ""));
        if (wantedTitle.isEmpty() || !wantedTitle.equals(candidateTitle)) return -1;

        String wantedArtist = normalize(track.artist);
        String candidateArtist = normalize(item.optString("artistName", ""));
        boolean artistUnknown = wantedArtist.isEmpty()
                || wantedArtist.equals("unknown artist")
                || wantedArtist.equals("unknown creator");
        if (!artistUnknown) {
            // A DJ uploader is not automatically the original singer. Keep the
            // credited performer as a hard requirement for base-title aliases.
            if (candidateArtist.isEmpty()) return -1;
            if (!candidateArtist.equals(wantedArtist)
                    && !candidateArtist.contains(wantedArtist)
                    && !wantedArtist.contains(candidateArtist)) return -1;
        }

        long expectedSeconds = Math.round(track.durationMs / 1000.0);
        long candidateSeconds = Math.round(item.optDouble("duration", 0.0));
        long difference = expectedSeconds > 0 && candidateSeconds > 0
                ? Math.abs(expectedSeconds - candidateSeconds) : 0L;
        if (expectedSeconds > 0 && candidateSeconds > 0 && difference > 6L
                && !allowVersionDurationDifference) return -1;
        // Unknown artist credits are accepted only with a duration-confirmed
        // exact-title match; a DJ edit must never inherit lyrics by title alone.
        if (artistUnknown && (allowVersionDurationDifference
                || expectedSeconds <= 0 || candidateSeconds <= 0 || difference > 3L)) {
            return -1;
        }
        int score = 1000;
        if (!artistUnknown && candidateArtist.equals(wantedArtist)) score += 300;
        if (!allowVersionDurationDifference && expectedSeconds > 0 && candidateSeconds > 0) {
            score += Math.max(0, 120 - (int) difference * 20);
        }
        return score;
    }

    private static LyricsResult toResult(JSONObject item) {
        return new LyricsResult(
                item.optString("trackName", "Lirik"),
                item.optString("artistName", ""),
                item.optString("syncedLyrics", ""),
                item.optString("plainLyrics", ""),
                Math.round(item.optDouble("duration", 0.0) * 1000.0)
        );
    }

    private static String normalize(String value) {
        if (value == null) return "";
        return value.toLowerCase(java.util.Locale.ROOT)
                .replaceAll("\\s*\\((feat\\.?|ft\\.?)[^)]*\\)", "")
                .replaceAll("\\s*\\[(feat\\.?|ft\\.?)[^]]*\\]", "")
                .replaceAll("[^\\p{L}\\p{N}]+", " ")
                .trim().replaceAll("\\s+", " ");
    }

    private static long parseLong(String value) {
        try { return Long.parseLong(value); }
        catch (Exception ignored) { return 0L; }
    }

    private static String encode(String value) throws Exception {
        return URLEncoder.encode(value == null ? "" : value, StandardCharsets.UTF_8.name());
    }

    private static JSONObject getObject(String address) throws Exception {
        String body = get(address);
        return body == null ? null : new JSONObject(body);
    }

    private static JSONArray getArray(String address) throws Exception {
        String body = get(address);
        return body == null ? null : new JSONArray(body);
    }

    private static String get(String address) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        connection.setRequestMethod("GET");
        connection.setConnectTimeout(CONNECT_TIMEOUT_MS);
        connection.setReadTimeout(READ_TIMEOUT_MS);
        connection.setInstanceFollowRedirects(true);
        connection.setRequestProperty("Accept", "application/json");
        connection.setRequestProperty("User-Agent", "ARYANZZMusic/1.0 (lyrics lookup)");
        try {
            int status = connection.getResponseCode();
            if (status == HttpURLConnection.HTTP_NOT_FOUND) return null;
            InputStream stream = status >= 200 && status < 300
                    ? connection.getInputStream() : connection.getErrorStream();
            if (stream == null) throw new IllegalStateException("LRCLIB returned HTTP " + status);
            StringBuilder body = new StringBuilder();
            try (InputStream input = stream;
                 BufferedReader reader = new BufferedReader(
                         new InputStreamReader(input, StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    body.append(line);
                    if (body.length() > 2_000_000) {
                        throw new IllegalStateException("LRCLIB response is too large");
                    }
                }
            }
            if (status < 200 || status >= 300) {
                throw new IllegalStateException("LRCLIB returned HTTP " + status);
            }
            return body.toString();
        } finally {
            connection.disconnect();
        }
    }

    public static final class LyricsResult {
        public final String title;
        public final String artist;
        public final String syncedLyrics;
        public final String plainLyrics;
        public final long durationMs;

        LyricsResult(String title, String artist, String syncedLyrics,
                     String plainLyrics, long durationMs) {
            this.title = title == null ? "" : title;
            this.artist = artist == null ? "" : artist;
            this.syncedLyrics = syncedLyrics == null ? "" : syncedLyrics;
            this.plainLyrics = plainLyrics == null ? "" : plainLyrics;
            this.durationMs = Math.max(0L, durationMs);
        }

        public boolean hasLyrics() {
            return !syncedLyrics.trim().isEmpty() || !plainLyrics.trim().isEmpty();
        }
    }

    public static final class TimedLine {
        public final long timeMs;
        public final String text;

        TimedLine(long timeMs, String text) {
            this.timeMs = Math.max(0L, timeMs);
            this.text = text == null ? "" : text;
        }
    }
}
