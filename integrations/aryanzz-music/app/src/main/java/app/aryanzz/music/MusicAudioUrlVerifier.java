package app.aryanzz.music;

import android.util.Log;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.CompletionService;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorCompletionService;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

/**
 * Checks that a provider's HTTPS URL actually returns media bytes before the
 * app labels the result playable. It requests only the first 64 bytes and
 * never downloads a full track during search.
 */
public final class MusicAudioUrlVerifier {
    private static final String TAG = "ARYANZZMusic";
    private static final int CONNECT_TIMEOUT_MS = 3000;
    private static final int READ_TIMEOUT_MS = 3000;
    private static final int PREFIX_BYTES = 64;
    private static final int MAX_CANDIDATES_PER_SOURCE = 12;
    private static final long BATCH_TIMEOUT_MS = 10000L;
    private static final ExecutorService PROBE_EXECUTOR = Executors.newFixedThreadPool(24);

    private static final class ProbeResult {
        final int index;
        final MusicTrack playable;

        ProbeResult(int index, MusicTrack playable) {
            this.index = index;
            this.playable = playable;
        }
    }

    private MusicAudioUrlVerifier() {}

    /**
     * Keep only the first verified tracks from a provider response. A bounded
     * probe batch prevents slow or broken hosts from holding search forever.
     */
    public static List<MusicTrack> filterVerified(List<MusicTrack> candidates) {
        return filterVerified(candidates, MAX_CANDIDATES_PER_SOURCE);
    }

    public static List<MusicTrack> filterVerified(List<MusicTrack> candidates, int maxCandidates) {
        return filterVerified(candidates, maxCandidates, true);
    }

    static List<MusicTrack> filterVerifiedLink(List<MusicTrack> candidates) {
        return filterVerified(candidates, 1, false);
    }

    private static List<MusicTrack> filterVerified(List<MusicTrack> candidates, int maxCandidates,
                                                    boolean followRedirects) {
        List<MusicTrack> verified = new ArrayList<>();
        if (candidates == null || candidates.isEmpty() || Thread.currentThread().isInterrupted()) {
            return verified;
        }

        int count = Math.min(candidates.size(),
                Math.max(1, Math.min(maxCandidates, MAX_CANDIDATES_PER_SOURCE)));
        MusicTrack[] playable = new MusicTrack[count];
        CompletionService<ProbeResult> completion =
                new ExecutorCompletionService<>(PROBE_EXECUTOR);
        List<Future<ProbeResult>> futures = new ArrayList<>();

        for (int i = 0; i < count; i++) {
            final int index = i;
            final MusicTrack track = candidates.get(i);
            if (track == null) continue;
            try {
                futures.add(completion.submit(() -> new ProbeResult(index, verifiedTrack(track, followRedirects))));
            } catch (RuntimeException rejected) {
                Log.w(TAG, "Audio URL verification queue is unavailable.", rejected);
                break;
            }
        }

        boolean fmBatch=false;
        for(int i=0;i<count;i++) if(candidates.get(i)!=null&&EleMusicSource.SOURCE.equals(candidates.get(i).source)){fmBatch=true;break;}
        long deadline = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(fmBatch?28000L:BATCH_TIMEOUT_MS);
        int completed = 0;
        while (completed < futures.size() && !Thread.currentThread().isInterrupted()) {
            long remaining = deadline - System.nanoTime();
            if (remaining <= 0L) break;
            try {
                Future<ProbeResult> future = completion.poll(remaining, TimeUnit.NANOSECONDS);
                if (future == null) break;
                completed++;
                ProbeResult result = future.get();
                if (result.index >= 0 && result.index < playable.length) {
                    playable[result.index] = result.playable;
                }
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
                break;
            } catch (ExecutionException error) {
                Log.d(TAG, "Audio URL probe failed.", error.getCause());
            } catch (Exception error) {
                Log.d(TAG, "Audio URL probe did not complete.", error);
            }
        }

        for (Future<ProbeResult> future : futures) {
            if (!future.isDone()) future.cancel(true);
        }
        for (int i = 0; i < count; i++) {
            if (playable[i]!=null) verified.add(playable[i]);
        }
        return verified;
    }

    // If one official Audius host is unreachable, try the other with the same track ID.
    // Return the actually verified URL, never a different recording or a new provider.
    private static MusicTrack verifiedTrack(MusicTrack track,boolean followRedirects) {
        if(isAccessible(track,followRedirects))return track;
        MusicTrack alternate=track==null?null:track.alternateAudiusHost();
        return alternate!=null && isAccessible(alternate,followRedirects)?alternate:null;
    }

    /** Verify one candidate, used when resolving a chart entry before playback. */
    public static boolean isAccessible(MusicTrack track) {
        return isAccessible(track, true);
    }

    private static boolean isAccessible(MusicTrack track, boolean followRedirects) {
        if (track == null || Thread.currentThread().isInterrupted()) return false;
        String address = track.playableUrl();
        if (address == null || address.trim().isEmpty()) return false;

        VeloraIncompetech pinned = VeloraIncompetech.match(track);
        if (VeloraIncompetech.SOURCE.equals(track.source) && pinned == null) return false;
        boolean dogmazic=DogmazicSource.SOURCE.equals(track.source);
        boolean fm=EleMusicSource.SOURCE.equals(track.source);
        if(dogmazic && !DogmazicSource.safeTrack(track))return false;
        if(fm && !EleMusicSource.safeTrack(track))return false;
        HttpURLConnection connection = null;
        try {
            URL requested = new URL(fm?EleMusicSource.resolve(address):address.trim());
            if (!"https".equalsIgnoreCase(requested.getProtocol())) return false;
            connection = (HttpURLConnection) requested.openConnection();
            connection.setRequestMethod("GET");
            connection.setConnectTimeout(fm?8000:dogmazic?6000:CONNECT_TIMEOUT_MS);
            connection.setReadTimeout(fm?12000:dogmazic?8000:READ_TIMEOUT_MS);
            connection.setInstanceFollowRedirects(followRedirects && pinned == null && !dogmazic && !fm);
            connection.setUseCaches(false);
            connection.setRequestProperty("User-Agent", "ARYANZZMusic/1.0");
            connection.setRequestProperty("Accept",
                    "audio/*, application/octet-stream, application/vnd.apple.mpegurl, */*;q=0.2");
            connection.setRequestProperty("Accept-Encoding", "identity");
            connection.setRequestProperty("Range", "bytes=0-" + (PREFIX_BYTES - 1));
            if ("ccmixter".equals(track.source)) {
                connection.setRequestProperty("Referer", "https://ccmixter.org/");
            }

            int status = connection.getResponseCode();
            if (status != HttpURLConnection.HTTP_OK && status != HttpURLConnection.HTTP_PARTIAL) {
                return false;
            }
            URL finalUrl = connection.getURL();
            if (finalUrl == null || !"https".equalsIgnoreCase(finalUrl.getProtocol())) return false;

            String contentType = connection.getContentType();
            String finalPath = finalUrl.getPath() == null
                    ? "" : finalUrl.getPath().toLowerCase(Locale.ROOT);
            if (contentType != null && contentType.toLowerCase(Locale.ROOT).contains("mpegurl")
                    && !finalPath.endsWith(".m3u8")) return false;
            byte[] prefix = new byte[PREFIX_BYTES];
            int length;
            try (InputStream input = connection.getInputStream()) {
                length = readPrefix(input, prefix);
            }
            if (length <= 0) return false;
            if (pinned != null) {
                String mime = contentType == null ? "" : contentType.split(";", 2)[0].trim().toLowerCase(Locale.ROOT);
                boolean sizeMatches = status == HttpURLConnection.HTTP_OK
                        ? Long.toString(pinned.byteCount).equals(connection.getHeaderField("Content-Length"))
                        : ("bytes 0-" + (PREFIX_BYTES - 1) + "/" + pinned.byteCount)
                                  .equals(connection.getHeaderField("Content-Range"));
                boolean mp3Prefix = startsWith(prefix, length, "ID3")
                        || length >= 2 && (prefix[0] & 0xFF) == 0xFF && (prefix[1] & 0xE0) == 0xE0;
                return address.equals(finalUrl.toExternalForm()) && length == PREFIX_BYTES && sizeMatches && mp3Prefix
                        && ("audio/mpeg".equals(mime) || "audio/mp3".equals(mime) || "application/octet-stream".equals(mime));
            }
            return isAudioResponse(contentType, prefix, length);
        } catch (Exception error) {
            Log.d(TAG, "Provider audio URL is not currently reachable.", error);
            return false;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private static int readPrefix(InputStream input, byte[] buffer) throws Exception {
        int total = 0;
        while (total < buffer.length) {
            int read = input.read(buffer, total, buffer.length - total);
            if (read < 0) break;
            if (read == 0) continue;
            total += read;
        }
        return total;
    }

    private static boolean isAudioResponse(String contentType, byte[] bytes, int length) {
        String mime = contentType == null ? "" : contentType.split(";", 2)[0]
                .trim().toLowerCase(Locale.ROOT);
        if (looksLikeTextError(bytes, length)) return false;
        if (mime.startsWith("audio/")) {
            if (mime.contains("mpegurl")) return startsWith(bytes, length, "#EXTM3U");
            if (isSupportedAudioMime(mime)) return true;
            return looksLikeAudioBytes(bytes, length);
        }
        if ("application/vnd.apple.mpegurl".equals(mime)
                || "application/x-mpegurl".equals(mime)) {
            return startsWith(bytes, length, "#EXTM3U");
        }
        if ("application/ogg".equals(mime)) return startsWith(bytes, length, "OggS");
        if ("application/x-flac".equals(mime)) return startsWith(bytes, length, "fLaC");
        if ("application/mp4".equals(mime) || "application/x-m4a".equals(mime)) {
            return hasFtyp(bytes, length);
        }
        return looksLikeAudioBytes(bytes, length);
    }

    private static boolean isSupportedAudioMime(String mime) {
        return "audio/mpeg".equals(mime) || "audio/mp3".equals(mime)
                || "audio/mp4".equals(mime) || "audio/x-m4a".equals(mime)
                || "audio/aac".equals(mime) || "audio/aacp".equals(mime)
                || "audio/ogg".equals(mime) || "audio/opus".equals(mime)
                || "audio/flac".equals(mime) || "audio/x-flac".equals(mime)
                || "audio/wav".equals(mime) || "audio/x-wav".equals(mime)
                || "audio/wave".equals(mime) || "audio/webm".equals(mime)
                || "audio/amr".equals(mime) || "audio/amr-wb".equals(mime)
                || "audio/3gpp".equals(mime);
    }

    private static boolean looksLikeTextError(byte[] bytes, int length) {
        String prefix = new String(bytes, 0, length, StandardCharsets.ISO_8859_1)
                .trim().toLowerCase(Locale.ROOT);
        return prefix.startsWith("<!doctype html")
                || prefix.startsWith("<html")
                || prefix.startsWith("<?xml")
                || prefix.startsWith("{")
                || prefix.startsWith("[")
                || prefix.startsWith("access denied")
                || prefix.startsWith("forbidden")
                || prefix.startsWith("not found");
    }

    private static boolean looksLikeAudioBytes(byte[] bytes, int length) {
        if (startsWith(bytes, length, "ID3")
                || startsWith(bytes, length, "OggS")
                || startsWith(bytes, length, "fLaC")
                || startsWith(bytes, length, "#EXTM3U")
                || startsWith(bytes, length, "ADIF")
                || startsWith(bytes, length, "#!AMR")) return true;
        if (length >= 12 && startsWith(bytes, length, "RIFF")
                && new String(bytes, 8, 4, StandardCharsets.ISO_8859_1).equals("WAVE")) return true;
        if (length >= 12 && startsWith(bytes, length, "FORM")) {
            String kind = new String(bytes, 8, 4, StandardCharsets.ISO_8859_1);
            if ("AIFF".equals(kind) || "AIFC".equals(kind)) return true;
        }
        if (hasFtyp(bytes, length)) return true;
        if (length >= 2 && (bytes[0] & 0xFF) == 0xFF
                && ((bytes[1] & 0xE0) == 0xE0 || (bytes[1] & 0xF6) == 0xF0)) return true;
        return false;
    }

    private static boolean hasFtyp(byte[] bytes, int length) {
        return length >= 8 && bytes[4] == 'f' && bytes[5] == 't'
                && bytes[6] == 'y' && bytes[7] == 'p';
    }

    private static boolean startsWith(byte[] bytes, int length, String marker) {
        byte[] expected = marker.getBytes(StandardCharsets.ISO_8859_1);
        if (length < expected.length) return false;
        for (int i = 0; i < expected.length; i++) {
            if (bytes[i] != expected[i]) return false;
        }
        return true;
    }
}
