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
 * Lyrics lookup for every playable track.
 *
 * LRCLIB is the automatic source. Exact recordings can use synchronized LRC;
 * version-title fallbacks are plain text only when the remix duration differs.
 * Long DJ sets and mashups are never assigned one unrelated song's lyrics.
 * Users can import their own LRC/TXT file when a provider has no matching lyrics.
 */
public final class LyricsSource {
    private static final String BASE_URL = "https://lrclib.net/api/";
    private static final int CONNECT_TIMEOUT_MS = 8000;
    private static final int READ_TIMEOUT_MS = 12000;
    private static final int MAX_RESPONSE_CHARS = 2_000_000;
    private static final Pattern TIMESTAMP = Pattern.compile(
            "\\[(\\d{1,2}):(\\d{2})(?:\\.(\\d{1,3}))?\\]"
    );
    private static final Pattern MULTI_TRACK_MIX = Pattern.compile(
            "(?i).*(?:\\bdj\\s*set\\b|\\bfull\\s*mix\\b|\\bcontinuous\\s*mix\\b|" +
            "\\bnonstop\\b|\\bmashup\\b|\\bmega\\s*remix\\b|\\bmegaremix\\b|" +
            "\\bcompilation\\b|\\b(?:1|2|3)\\s*(?:hour|hr)s?\\b).*"
    );
    private static final Pattern VERSION_SUFFIX = Pattern.compile(
            "(?i)\\s*[-–—|:]?\\s*(?:\\(|\\[)?\\s*(?:official\\s+)?(?:dj\\s+)?" +
            "(?:remix|rework|bootleg|edit|slowed(?:\\s*(?:\\+|and)\\s*reverb)?|" +
            "sped\\s*up|speed\\s*up|nightcore|bass\\s*boosted|funkot|breakbeat|" +
            "koplo|phonk|house\\s+mix|techno\\s+mix|trance\\s+mix)" +
            "(?:\\s+(?:version|edit|mix))?\\s*(?:\\)|\\])?\\s*$"
    );

    private LyricsSource() {}

    public static LyricsResult find(MusicTrack track) {
        if (track == null || track.title.isEmpty()) return null;

        LyricsResult exact = findInLrclib(track, track.title, false);
        if (exact != null && exact.hasLyrics()) return exact;

        // A multi-song set/mashup has no single correct lyric sheet.
        if (isMultiTrackMix(track.title)) return null;

        String baseTitle = baseTitleForVersion(track.title);
        if (baseTitle.isEmpty() || normalize(baseTitle).equals(normalize(track.title))) return null;

        LyricsResult baseVersion = findInLrclib(track, baseTitle, true);
        return baseVersion != null && baseVersion.hasLyrics() ? baseVersion : null;
    }

    private static LyricsResult findInLrclib(MusicTrack track, String lookupTitle,
                                              boolean versionFallback) {
        StringBuilder exactUrl = new StringBuilder(BASE_URL).append("get?")
                .append("track_name=").append(encode(lookupTitle))
                .append("&artist_name=").append(encode(track.artist));
        if (!track.album.isEmpty()) exactUrl.append("&album_name=").append(encode(track.album));
        if (track.durationMs > 0 && !versionFallback) {
            exactUrl.append("&duration=").append(Math.round(track.durationMs / 1000.0));
        }

        try {
            JSONObject exact = getObject(exactUrl.toString());
            if (exact != null) {
                int score = matchScore(track, exact, lookupTitle, versionFallback);
                if (score >= 0) {
                    LyricsResult result = toResult(exact, versionFallback);
                    if (result.hasLyrics()) return result;
                }
            }
        } catch (Exception ignored) {
            // Try the search endpoint; a missing exact record is normal.
        }

        JSONArray candidates;
        try {
            String query = (lookupTitle + " " + track.artist).trim();
            candidates = getArray(BASE_URL + "search?q=" + encode(query));
        } catch (Exception ignored) {
            return null;
        }
        if (candidates == null) return null;

        LyricsResult best = null;
        int bestScore = Integer.MIN_VALUE;
        for (int i = 0; i < candidates.length(); i++) {
            JSONObject item = candidates.optJSONObject(i);
            if (item == null) continue;
            int score = matchScore(track, item, lookupTitle, versionFallback);
            if (score < 0) continue;
            LyricsResult result = toResult(item, versionFallback);
            if (!result.hasLyrics()) continue;
            if (!result.syncedLyrics.trim().isEmpty()) score += 100;
            if (score > bestScore) {
                best = result;
                bestScore = score;
            }
        }
        return best;
    }

    private static int matchScore(MusicTrack track, JSONObject item, String lookupTitle,
                                  boolean versionFallback) {
        String wantedTitle = normalize(lookupTitle);
        String candidateTitle = normalize(item.optString("trackName", ""));
        if (wantedTitle.isEmpty() || !wantedTitle.equals(candidateTitle)) return -1;

        String wantedArtist = normalize(track.artist);
        String candidateArtist = normalize(item.optString("artistName", ""));
        boolean artistUnknown = wantedArtist.isEmpty()
                || wantedArtist.equals("unknown artist")
                || wantedArtist.equals("unknown creator");
        if (!artistUnknown) {
            if (candidateArtist.isEmpty()) return -1;
            if (!candidateArtist.equals(wantedArtist)
                    && !candidateArtist.contains(wantedArtist)
                    && !wantedArtist.contains(candidateArtist)) return -1;
        }

        long expectedSeconds = Math.round(track.durationMs / 1000.0);
        long candidateSeconds = Math.round(item.optDouble("duration", 0.0));
        long difference = expectedSeconds > 0 && candidateSeconds > 0
                ? Math.abs(expectedSeconds - candidateSeconds) : 0L;

        if (!versionFallback && expectedSeconds > 0 && candidateSeconds > 0
                && difference > 6L) return -1;
        // A remixed version may be longer, but a wildly different duration is not
        // reliable evidence that the original recording is the same song.
        if (versionFallback && expectedSeconds > 0 && candidateSeconds > 0
                && difference > 90L) return -1;
        if (artistUnknown && (expectedSeconds <= 0 || candidateSeconds <= 0
                || difference > 3L)) return -1;

        int score = 1000;
        if (!artistUnknown && candidateArtist.equals(wantedArtist)) score += 300;
        if (expectedSeconds > 0 && candidateSeconds > 0) {
            score += Math.max(0, 120 - (int) Math.min(120L, difference) * 2);
        }
        if (versionFallback) score -= 100;
        return score;
    }

    private static LyricsResult toResult(JSONObject item, boolean versionFallback) {
        String synced = item.optString("syncedLyrics", "");
        String plain = item.optString("plainLyrics", "");
        long resultDuration = Math.round(item.optDouble("duration", 0.0) * 1000.0);
        boolean durationConfirmed = resultDuration > 0L;
        boolean sameDuration = durationConfirmed;
        if (durationConfirmed) {
            // The caller has already checked the allowed difference. Exact version
            // matches are synchronized; base-version fallbacks are not.
            sameDuration = !versionFallback;
        }
        String note = "";
        if (versionFallback) {
            if (!plain.isEmpty()) {
                synced = "";
            } else if (!synced.isEmpty()) {
                plain = plainFromSynced(synced);
                synced = "";
            }
            note = "Lirik dari versi dasar; sinkronisasi dimatikan agar tidak meleset.";
        } else if (!sameDuration && !synced.isEmpty()) {
            plain = plain.isEmpty() ? plainFromSynced(synced) : plain;
            synced = "";
            note = "Durasi rekaman berbeda; lirik ditampilkan tanpa sinkronisasi.";
        }
        return new LyricsResult(
                item.optString("trackName", "Lirik"),
                item.optString("artistName", ""),
                synced,
                plain,
                resultDuration,
                "LRCLIB",
                note
        );
    }

    public static LyricsResult fromImported(MusicTrack track, String content) {
        if (track == null || content == null || content.trim().isEmpty()) return null;
        String normalized = content.replace("\r\n", "\n").replace('\r', '\n').trim();
        List<TimedLine> timed = parseSyncedLyrics(normalized);
        if (!timed.isEmpty()) {
            return new LyricsResult(track.title, track.artist, normalized, "",
                    track.durationMs, "File lokal", "Lirik diimpor dari perangkat.");
        }
        return new LyricsResult(track.title, track.artist, "", normalized,
                track.durationMs, "File lokal", "Teks lirik diimpor dari perangkat.");
    }

    public static boolean isMultiTrackMix(String title) {
        return title != null && MULTI_TRACK_MIX.matcher(title.trim()).matches();
    }

    public static String baseTitleForVersion(String title) {
        if (title == null) return "";
        String base = VERSION_SUFFIX.matcher(title.trim()).replaceFirst("").trim();
        return base.replaceAll("\\s+", " ");
    }

    public static List<TimedLine> parseSyncedLyrics(String source) {
        List<TimedLine> lines = new ArrayList<>();
        if (source == null || source.trim().isEmpty()) return lines;

        String[] rawLines = source.replace("\r", "").split("\n");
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

    private static String plainFromSynced(String synced) {
        List<TimedLine> lines = parseSyncedLyrics(synced);
        List<String> text = new ArrayList<>();
        for (TimedLine line : lines) if (!line.text.trim().isEmpty()) text.add(line.text.trim());
        return String.join("\n", text);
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

    private static String encode(String value) {
        try {
            return URLEncoder.encode(value == null ? "" : value, StandardCharsets.UTF_8.name());
        } catch (Exception ignored) {
            return "";
        }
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
        connection.setRequestProperty("User-Agent", "ARYANZZMusic/1.1 (lyrics lookup)");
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
                    if (body.length() > MAX_RESPONSE_CHARS) {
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
        public final String source;
        public final String note;

        LyricsResult(String title, String artist, String syncedLyrics,
                     String plainLyrics, long durationMs, String source, String note) {
            this.title = title == null ? "" : title;
            this.artist = artist == null ? "" : artist;
            this.syncedLyrics = syncedLyrics == null ? "" : syncedLyrics;
            this.plainLyrics = plainLyrics == null ? "" : plainLyrics;
            this.durationMs = Math.max(0L, durationMs);
            this.source = source == null ? "" : source;
            this.note = note == null ? "" : note;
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
