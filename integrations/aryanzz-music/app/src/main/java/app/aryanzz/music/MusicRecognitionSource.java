package app.aryanzz.music;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.UUID;

/**
 * Fingerprint-based song identification through ARYANZZ's server-side AudD route.
 * The provider token stays on the Worker; this class sends a short WAV sample only.
 */
public final class MusicRecognitionSource {
    private static final int SAMPLE_SECONDS = 12;
    private static final int PCM_BYTES_PER_SECOND = 32000;
    private static final int MIN_SAMPLE_SECONDS = 6;
    private static final int MAX_RESPONSE_BYTES = 256 * 1024;
    private static final int CONNECT_TIMEOUT_MS = 10000;
    // The Worker allows AudD up to 30 seconds; leave room for response transit.
    private static final int READ_TIMEOUT_MS = 35000;

    private MusicRecognitionSource() {}

    public static final class RecognitionResult {
        public final boolean matched;
        public final String title;
        public final String artist;
        public final String album;
        public final String artworkUrl;
        public final String provider;
        public final String message;

        RecognitionResult(boolean matched, String title, String artist, String album,
                          String artworkUrl, String provider, String message) {
            this.matched = matched;
            this.title = clean(title);
            this.artist = clean(artist);
            this.album = clean(album);
            this.artworkUrl = clean(artworkUrl);
            this.provider = clean(provider);
            this.message = clean(message);
        }
    }

    public static RecognitionResult recognize(byte[] playbackWav) throws IOException {
        byte[] sample = lastSecondsWav(playbackWav, SAMPLE_SECONDS);
        if (sample == null) {
            throw new IOException("Cuplikan audio belum cukup untuk pengenalan lagu.");
        }

        String apiBase = BuildConfig.MUSIC_API_BASE_URL == null
                ? "" : BuildConfig.MUSIC_API_BASE_URL.trim();
        if (!apiBase.startsWith("https://")) {
            throw new IOException("Server pengenal lagu belum dikonfigurasi dengan HTTPS.");
        }

        String boundary = "ARYANZZ-" + UUID.randomUUID().toString().replace("-", "");
        byte[] body = multipartBody(boundary, sample);
        HttpURLConnection connection = (HttpURLConnection) new URL(
                apiBase.replaceAll("/+$", "") + "/api/music/recognize"
        ).openConnection();
        connection.setRequestMethod("POST");
        connection.setConnectTimeout(CONNECT_TIMEOUT_MS);
        connection.setReadTimeout(READ_TIMEOUT_MS);
        connection.setDoOutput(true);
        connection.setUseCaches(false);
        connection.setFixedLengthStreamingMode(body.length);
        connection.setRequestProperty("Content-Type", "multipart/form-data; boundary=" + boundary);
        connection.setRequestProperty("Accept", "application/json");
        connection.setRequestProperty("Cache-Control", "no-store");
        connection.setRequestProperty("User-Agent", "ARYANZZMusic/2.1 (Song Recognition)");

        try {
            try (java.io.OutputStream output = connection.getOutputStream()) {
                output.write(body);
                output.flush();
            }

            int status = connection.getResponseCode();
            InputStream stream = status >= 200 && status < 300
                    ? connection.getInputStream() : connection.getErrorStream();
            if (stream == null) {
                throw new IOException("Layanan pengenal lagu tidak memberikan respons (HTTP "
                        + status + ").");
            }

            String responseBody;
            try (InputStream input = stream) {
                responseBody = readBounded(input);
            }
            JSONObject response;
            try {
                response = new JSONObject(responseBody);
            } catch (Exception invalid) {
                throw new IOException("Respons pengenal lagu tidak valid.", invalid);
            }

            if (status < 200 || status >= 300 || !response.optBoolean("ok", false)) {
                String message = response.optString("error", "").trim();
                if (message.isEmpty()) message = "Pengenal lagu belum tersedia (HTTP " + status + ").";
                throw new IOException(message);
            }

            if (!response.optBoolean("match", false)) {
                return new RecognitionResult(false, "", "", "", "",
                        response.optString("provider", ""), response.optString("message", ""));
            }

            JSONObject result = response.optJSONObject("result");
            if (result == null) {
                return new RecognitionResult(false, "", "", "", "",
                        response.optString("provider", ""), "Metadata lagu tidak ditemukan.");
            }

            String title = result.optString("title", "").trim();
            String artist = result.optString("artist", "").trim();
            if (title.isEmpty() || artist.isEmpty()) {
                return new RecognitionResult(false, "", "", "", "",
                        response.optString("provider", ""), "Judul atau artis tidak tersedia.");
            }

            String artworkUrl = "";
            JSONObject appleMusic = result.optJSONObject("apple_music");
            if (appleMusic != null) {
                JSONObject artwork = appleMusic.optJSONObject("artwork");
                if (artwork != null) artworkUrl = artwork.optString("url", "");
            }

            return new RecognitionResult(true, title, artist,
                    result.optString("album", ""), artworkUrl,
                    response.optString("provider", "AudD"), "");
        } finally {
            connection.disconnect();
        }
    }

    private static byte[] lastSecondsWav(byte[] wav, int seconds) throws IOException {
        if (wav == null || wav.length < 44) return null;
        if (wav[0] != 'R' || wav[1] != 'I' || wav[2] != 'F' || wav[3] != 'F'
                || wav[8] != 'W' || wav[9] != 'A' || wav[10] != 'V' || wav[11] != 'E') {
            throw new IOException("Format cuplikan audio tidak valid.");
        }

        ByteBuffer header = ByteBuffer.wrap(wav).order(ByteOrder.LITTLE_ENDIAN);
        int dataBytes = header.getInt(40);
        if (dataBytes < 0 || dataBytes > wav.length - 44) {
            throw new IOException("Panjang data WAV tidak valid.");
        }

        int requestedBytes = seconds * PCM_BYTES_PER_SECOND;
        int count = Math.min(dataBytes, requestedBytes);
        count -= count % 2;
        if (count < MIN_SAMPLE_SECONDS * PCM_BYTES_PER_SECOND) return null;

        int sourceStart = 44 + dataBytes - count;
        byte[] trimmed = new byte[44 + count];
        System.arraycopy(wav, 0, trimmed, 0, 44);
        System.arraycopy(wav, sourceStart, trimmed, 44, count);

        ByteBuffer output = ByteBuffer.wrap(trimmed).order(ByteOrder.LITTLE_ENDIAN);
        output.putInt(4, 36 + count);
        output.putInt(40, count);
        return trimmed;
    }

    private static byte[] multipartBody(String boundary, byte[] sample) throws IOException {
        ByteArrayOutputStream output = new ByteArrayOutputStream(sample.length + 256);
        output.write(("--" + boundary + "\r\n"
                + "Content-Disposition: form-data; name=\"file\"; filename=\"aryanzz-audio-sample.wav\"\r\n"
                + "Content-Type: audio/wav\r\n\r\n").getBytes(StandardCharsets.UTF_8));
        output.write(sample);
        output.write(("\r\n--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));
        return output.toByteArray();
    }

    private static String readBounded(InputStream input) throws IOException {
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        byte[] buffer = new byte[4096];
        int total = 0;
        int count;
        while ((count = input.read(buffer)) != -1) {
            total += count;
            if (total > MAX_RESPONSE_BYTES) {
                throw new IOException("Respons pengenal lagu terlalu besar.");
            }
            output.write(buffer, 0, count);
        }
        return output.toString(StandardCharsets.UTF_8.name());
    }

    private static String clean(String value) {
        return value == null ? "" : value.trim();
    }
}
