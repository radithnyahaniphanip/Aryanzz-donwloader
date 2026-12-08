package app.aryanzz.music;

import android.net.Uri;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.IOException;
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
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * AI-verified lyrics lookup for the track currently playing in Media3.
 *
 * The app sends only a short, in-memory WAV sample captured from the playback
 * pipeline. The Worker transcribes that sample, checks it against the matching
 * lyrics catalogue entry, and returns lyrics only when the audio match is strong.
 * There is no manual lyrics-file import path.
 */
public final class LyricsSource {
    private static final String AI_ENDPOINT =
            BuildConfig.MUSIC_API_BASE_URL + "/api/music/lyrics-ai";
    private static final String LRCLIB_ENDPOINT = "https://lrclib.net/api/";
    private static final int CONNECT_TIMEOUT_MS = 10000;
    private static final int READ_TIMEOUT_MS = 45000;
    private static final int MAX_RESPONSE_CHARS = 1_000_000;
    private static final Pattern TIMESTAMP = Pattern.compile(
            "\\[(\\d{1,2}):(\\d{2})(?:\\.(\\d{1,3}))?\\]"
    );

    private LyricsSource() {}

    public static final class LyricsException extends IOException {
        public final int statusCode;
        public final long retryAfterMs;

        LyricsException(int statusCode, String message, long retryAfterMs) {
            super(message);
            this.statusCode = statusCode;
            this.retryAfterMs = Math.max(1000L, Math.min(60000L, retryAfterMs));
        }

        public boolean shouldRetry() {
            return statusCode == 429 || statusCode >= 500;
        }
    }

    private static long retryAfterMillis(String value) {
        try {
            return Math.max(1000L, Math.min(60000L, Long.parseLong(value.trim()) * 1000L));
        } catch (Exception ignored) {
            return 10000L;
        }
    }

    private static String fetchCatalogBodyWithRetry(String address) throws Exception {
        for (int attempt = 0; attempt < 3; attempt++) {
            try {
                return fetchCatalogBody(address);
            } catch (LyricsException error) {
                if (!error.shouldRetry() || attempt == 2) throw error;
                long delayMs = Math.min(5000L, Math.max(1000L, error.retryAfterMs));
                try {
                    Thread.sleep(delayMs);
                } catch (InterruptedException interrupted) {
                    Thread.currentThread().interrupt();
                    throw interrupted;
                }
            }
        }
        return null;
    }

    /**
     * Fast, metadata-matched catalogue lookup used before the optional AI audio path.
     * It never guesses a remix match: title, artist and (when known) duration must agree.
     */
    public static LyricsResult findCatalogLyrics(MusicTrack track) throws Exception {
        if (track == null || track.title.trim().isEmpty() || track.artist.trim().isEmpty()) {
            return null;
        }

        Uri.Builder exact = Uri.parse(LRCLIB_ENDPOINT + "get").buildUpon()
                .appendQueryParameter("track_name", track.title)
                .appendQueryParameter("artist_name", track.artist);
        if (!track.album.trim().isEmpty()) {
            exact.appendQueryParameter("album_name", track.album);
        }
        if (track.durationMs > 0L) {
            exact.appendQueryParameter("duration", String.valueOf(Math.round(track.durationMs / 1000.0)));
        }

        JSONObject record = null;
        String exactBody = fetchCatalogBodyWithRetry(exact.build().toString());
        if (exactBody != null) {
            try { record = new JSONObject(exactBody); } catch (Exception ignored) {}
        }
        if (!isCatalogMatch(track, record)) {
            Uri search = Uri.parse(LRCLIB_ENDPOINT + "search").buildUpon()
                    .appendQueryParameter("q", track.title + " " + track.artist).build();
            String searchBody = fetchCatalogBodyWithRetry(search.toString());
            if (searchBody == null) return null;
            JSONArray candidates;
            try { candidates = new JSONArray(searchBody); }
            catch (Exception invalid) { return null; }
            record = null;
            for (int i = 0; i < candidates.length(); i++) {
                JSONObject candidate = candidates.optJSONObject(i);
                if (isCatalogMatch(track, candidate)) {
                    record = candidate;
                    break;
                }
            }
        }

        if (!isCatalogMatch(track, record)) return null;
        String synced = record.optString("syncedLyrics", "");
        String plain = record.optString("plainLyrics", "");
        if (synced.trim().isEmpty() && plain.trim().isEmpty()) return null;
        long durationMs = Math.round(record.optDouble("duration", 0.0) * 1000.0);
        String mode = synced.trim().isEmpty() ? "plain" : "provider";
        return new LyricsResult(
                record.optString("trackName", track.title),
                record.optString("artistName", track.artist),
                synced,
                plain,
                durationMs > 0L ? durationMs : track.durationMs,
                "LRCLIB",
                "Lirik cocok berdasarkan metadata katalog; audio belum diverifikasi oleh AI. Sinkronisasi mengikuti timestamp LRCLIB jika tersedia.",
                false,
                0,
                mode,
                0L
        );
    }

    private static boolean isCatalogMatch(MusicTrack track, JSONObject record) {
        if (track == null || record == null) return false;
        String wantedTitle = normalizeCatalogText(track.title);
        String foundTitle = normalizeCatalogText(record.optString("trackName", ""));
        String wantedArtist = normalizeCatalogText(track.artist);
        String foundArtist = normalizeCatalogText(record.optString("artistName", ""));
        if (wantedTitle.isEmpty() || !wantedTitle.equals(foundTitle)
                || wantedArtist.isEmpty() || foundArtist.isEmpty()) return false;
        if (!wantedArtist.equals(foundArtist)) return false;
        if (track.durationMs > 0L && record.optDouble("duration", 0.0) > 0.0) {
            long candidateMs = Math.round(record.optDouble("duration", 0.0) * 1000.0);
            if (Math.abs(track.durationMs - candidateMs) > 12000L) return false;
        }
        return true;
    }

    private static String normalizeCatalogText(String value) {
        if (value == null) return "";
        return value.toLowerCase(Locale.ROOT)
                .replaceAll("\\s*\\((feat\\.?|ft\\.?)[^)]*\\)", "")
                .replaceAll("\\s*\\[(feat\\.?|ft\\.?)[^]]*\\]", "")
                .replaceAll("\\s*\\((official\\s+(music\\s+)?video|official\\s+audio|lyrics?|audio|visualizer|mv|remaster(?:ed)?|radio\\s+edit)\\)", "")
                .replaceAll("\\s*\\[(official\\s+(music\\s+)?video|official\\s+audio|lyrics?|audio|visualizer|mv|remaster(?:ed)?|radio\\s+edit)\\]", "")
                .replaceAll("\\s+(feat\\.?|ft\\.?)\\s+.*$", "")
                .replaceAll("[^\\p{L}\\p{N}]+", " ")
                .trim().replaceAll("\\s+", " ");
    }

    private static String fetchCatalogBody(String address) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        connection.setRequestMethod("GET");
        connection.setConnectTimeout(8000);
        connection.setReadTimeout(12000);
        connection.setInstanceFollowRedirects(true);
        connection.setRequestProperty("Accept", "application/json");
        connection.setRequestProperty("Lrclib-Client", "ARYANZZ-Music/2.2");
        connection.setRequestProperty("User-Agent", "ARYANZZMusic/2.2 (catalog lyrics)");
        try {
            int status = connection.getResponseCode();
            if (status == 404) return null;
            if (status == 429 || status >= 500) {
                throw new LyricsException(status,
                        status == 429
                                ? "Katalog LRCLIB sedang membatasi permintaan. Coba lagi sebentar."
                                : "Layanan katalog lirik sedang tidak tersedia.",
                        retryAfterMillis(connection.getHeaderField("Retry-After")));
            }
            if (status < 200 || status >= 300) {
                throw new IOException("Katalog LRCLIB menolak permintaan (HTTP " + status + ").");
            }
            InputStream stream = connection.getInputStream();
            if (stream == null) throw new IOException("Katalog LRCLIB tidak memberikan respons.");
            StringBuilder body = new StringBuilder();
            try (InputStream input = stream;
                 BufferedReader reader = new BufferedReader(
                         new InputStreamReader(input, StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    body.append(line);
                    if (body.length() > MAX_RESPONSE_CHARS) {
                        throw new IOException("Respons LRCLIB terlalu besar.");
                    }
                }
            }
            return body.toString();
        } finally {
            connection.disconnect();
        }
    }

    public static LyricsResult findWithAi(MusicTrack track, byte[] audioWav,
                                          long sampleStartMs) throws Exception {
        return findWithAi(track, audioWav, sampleStartMs, false);
    }

    public static LyricsResult findWithAi(MusicTrack track, byte[] audioWav,
                                          long sampleStartMs,
                                          boolean fingerprintVerified) throws Exception {
        if (track == null || track.title.isEmpty()) {
            throw new IllegalArgumentException("Lagu yang sedang diputar tidak dikenali.");
        }
        if (audioWav == null || audioWav.length < 44 + 16000 * 2 * 6) {
            throw new IllegalArgumentException(
                    "AI membutuhkan sedikitnya 6 detik audio yang baru diputar."
            );
        }

        Uri.Builder address = Uri.parse(AI_ENDPOINT).buildUpon()
                .appendQueryParameter("title", track.title)
                .appendQueryParameter("artist", track.artist)
                .appendQueryParameter("album", track.album)
                .appendQueryParameter("durationMs", String.valueOf(track.durationMs))
                .appendQueryParameter("positionMs", String.valueOf(Math.max(0L, sampleStartMs)))
                .appendQueryParameter("source", track.source);
        if (fingerprintVerified) {
            address.appendQueryParameter("fingerprintVerified", "true");
        }
        Uri requestAddress = address.build();

        HttpURLConnection connection = (HttpURLConnection) new URL(requestAddress.toString()).openConnection();
        connection.setRequestMethod("POST");
        connection.setConnectTimeout(CONNECT_TIMEOUT_MS);
        connection.setReadTimeout(READ_TIMEOUT_MS);
        connection.setDoOutput(true);
        connection.setFixedLengthStreamingMode(audioWav.length);
        connection.setRequestProperty("Content-Type", "audio/wav");
        connection.setRequestProperty("Accept", "application/json");
        connection.setRequestProperty("User-Agent", "ARYANZZMusic/2.1 (AI Lyrics)");
        try {
            try (java.io.OutputStream output = connection.getOutputStream()) {
                output.write(audioWav);
                output.flush();
            }

            int status = connection.getResponseCode();
            String responseType = connection.getHeaderField("Content-Type");
            if (responseType == null
                    || !responseType.toLowerCase(Locale.ROOT).startsWith("application/json")) {
                if (status < 200 || status >= 300) {
                    throw new LyricsException(status,
                            "Layanan AI Lyrics belum dapat memproses audio (HTTP " + status + ").",
                            retryAfterMillis(connection.getHeaderField("Retry-After")));
                }
                throw new IOException("Layanan AI Lyrics mengirim respons yang bukan JSON.");
            }
            InputStream stream = status >= 200 && status < 300
                    ? connection.getInputStream() : connection.getErrorStream();
            if (stream == null) {
                throw new IOException("Layanan AI Lyrics tidak memberikan respons.");
            }
            StringBuilder body = new StringBuilder();
            try (InputStream input = stream;
                 BufferedReader reader = new BufferedReader(
                         new InputStreamReader(input, StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    body.append(line);
                    if (body.length() > MAX_RESPONSE_CHARS) {
                        throw new IOException("Respons AI Lyrics terlalu besar.");
                    }
                }
            }

            JSONObject json = new JSONObject(body.toString());
            if (status < 200 || status >= 300 || !json.optBoolean("ok", false)) {
                String message = json.optString("error", "AI belum dapat mencocokkan audio ini.");
                throw new LyricsException(status, message,
                        retryAfterMillis(connection.getHeaderField("Retry-After")));
            }
            if (!json.optBoolean("verified", false)) {
                throw new IOException("Audio belum cocok dengan lirik katalog. Lirik tidak ditampilkan.");
            }

            String synced = json.optString("syncedLyrics", "");
            String plain = json.optString("plainLyrics", "");
            if (synced.trim().isEmpty() && plain.trim().isEmpty()) {
                throw new IOException("Lirik terverifikasi belum tersedia untuk versi rekaman ini.");
            }
            return new LyricsResult(
                    json.optString("title", track.title),
                    json.optString("artist", track.artist),
                    synced,
                    plain,
                    json.optLong("durationMs", track.durationMs),
                    json.optString("provider", "LRCLIB") + " · AI Whisper",
                    json.optString("note", ""),
                    true,
                    json.optInt("matchScore", 0),
                    json.optString("syncMode", "plain"),
                    json.optLong("sampleEndMs", sampleStartMs)
            );
        } finally {
            connection.disconnect();
        }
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

    private static long parseLong(String value) {
        try { return Long.parseLong(value); }
        catch (Exception ignored) { return 0L; }
    }

    public static final class LyricsResult {
        public final String title;
        public final String artist;
        public final String syncedLyrics;
        public final String plainLyrics;
        public final long durationMs;
        public final String source;
        public final String note;
        public final boolean verified;
        public final int matchScore;
        public final String syncMode;
        public final long sampleEndMs;

        LyricsResult(String title, String artist, String syncedLyrics,
                     String plainLyrics, long durationMs, String source, String note,
                     boolean verified, int matchScore, String syncMode, long sampleEndMs) {
            this.title = title == null ? "" : title;
            this.artist = artist == null ? "" : artist;
            this.syncedLyrics = syncedLyrics == null ? "" : syncedLyrics;
            this.plainLyrics = plainLyrics == null ? "" : plainLyrics;
            this.durationMs = Math.max(0L, durationMs);
            this.source = source == null ? "" : source;
            this.note = note == null ? "" : note;
            this.verified = verified;
            this.matchScore = Math.max(0, Math.min(100, matchScore));
            this.syncMode = syncMode == null ? "plain" : syncMode;
            this.sampleEndMs = Math.max(0L, sampleEndMs);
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
