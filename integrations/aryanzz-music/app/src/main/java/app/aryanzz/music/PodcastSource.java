package app.aryanzz.music;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/** HTTPS-only RSS/Atom retrieval. Audio is streamed by Media3; this class never downloads episodes. */
public final class PodcastSource {
    private static final int MAX_FEED_BYTES = 2 * 1024 * 1024;
    private static final int CONNECT_TIMEOUT_MS = 10000;
    private static final int READ_TIMEOUT_MS = 20000;
    private static final int MAX_REDIRECTS = 5;

    private PodcastSource() {}

    public static boolean isValidFeedUrl(String value) {
        try {
            requireHttps(value);
            return true;
        } catch (IOException ignored) {
            return false;
        }
    }

    public static PodcastFeedParser.Feed fetch(String feedUrl) throws IOException {
        URI current = requireHttps(feedUrl);
        for (int redirect = 0; redirect <= MAX_REDIRECTS; redirect++) {
            HttpURLConnection connection = null;
            try {
                connection = (HttpURLConnection) current.toURL().openConnection();
                connection.setInstanceFollowRedirects(false);
                connection.setConnectTimeout(CONNECT_TIMEOUT_MS);
                connection.setReadTimeout(READ_TIMEOUT_MS);
                connection.setRequestProperty("User-Agent", "ARYANZZMusic/2.0 (Podcast RSS reader)");
                connection.setRequestProperty("Accept",
                        "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9");
                int status = connection.getResponseCode();
                if (status >= 300 && status < 400) {
                    String location = connection.getHeaderField("Location");
                    if (location == null || location.trim().isEmpty()) {
                        throw new IOException("Feed podcast mengalihkan alamat tanpa tujuan.");
                    }
                    if (redirect == MAX_REDIRECTS) {
                        throw new IOException("Terlalu banyak pengalihan saat membuka feed podcast.");
                    }
                    current = requireHttps(current.resolve(location).toString());
                    continue;
                }
                if (status < 200 || status >= 300) {
                    throw new IOException("Feed podcast menolak permintaan (HTTP " + status + ").");
                }
                long declaredLength = connection.getContentLengthLong();
                if (declaredLength > MAX_FEED_BYTES) {
                    throw new IOException("Feed podcast terlalu besar (maksimum 2 MB).");
                }
                byte[] bytes;
                try (InputStream input = connection.getInputStream()) {
                    bytes = readBounded(input);
                }
                try {
                    return PodcastFeedParser.parse(
                            new String(bytes, StandardCharsets.UTF_8), current.toString());
                } catch (Exception error) {
                    throw new IOException("Format RSS/Atom podcast tidak valid.", error);
                }
            } finally {
                if (connection != null) connection.disconnect();
            }
        }
        throw new IOException("Feed podcast tidak dapat dibuka.");
    }

    public static MusicTrack toTrack(PodcastFeedParser.Feed feed,
                                     PodcastFeedParser.Episode episode) {
        if (feed == null || episode == null
                || !PodcastFeedParser.isAudioUrl(episode.audioUrl, episode.mimeType)) {
            throw new IllegalArgumentException("Episode podcast tidak memiliki stream audio HTTPS yang valid.");
        }
        String artist = episode.author.isEmpty() ? feed.title : episode.author;
        String sourceUrl = episode.link.isEmpty() ? feed.url : episode.link;
        return new MusicTrack(
                feed.url + "|" + episode.id,
                episode.title,
                artist,
                feed.title,
                feed.imageUrl,
                episode.audioUrl,
                "podcast",
                sourceUrl,
                episode.durationMs,
                false,
                "Podcast RSS",
                "",
                "",
                feed.title
        );
    }

    private static URI requireHttps(String value) throws IOException {
        if (value == null || value.trim().isEmpty()) {
            throw new IOException("Masukkan URL RSS/Atom podcast.");
        }
        try {
            URI uri = new URI(value.trim()).normalize();
            if (!"https".equalsIgnoreCase(uri.getScheme())
                    || uri.getHost() == null || uri.getUserInfo() != null) {
                throw new IOException("Feed dan stream podcast harus memakai URL HTTPS yang valid.");
            }
            return uri;
        } catch (IOException error) {
            throw error;
        } catch (Exception error) {
            throw new IOException("URL feed podcast tidak valid.", error);
        }
    }

    private static byte[] readBounded(InputStream input) throws IOException {
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        int total = 0;
        int count;
        while ((count = input.read(buffer)) != -1) {
            total += count;
            if (total > MAX_FEED_BYTES) {
                throw new IOException("Feed podcast terlalu besar (maksimum 2 MB).");
            }
            output.write(buffer, 0, count);
        }
        if (total == 0) throw new IOException("Feed podcast kosong.");
        return output.toByteArray();
    }
}
