package app.aryanzz.music;

import android.content.Context;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Locale;
import java.util.UUID;

/**
 * Stores an explicitly downloadable, HTTPS audio stream in the app's private files directory.
 * The caller is responsible for checking provider download permission and license metadata.
 */
public final class MusicOfflineDownloadManager {
    private static final long MAX_DOWNLOAD_BYTES = 150L * 1024L * 1024L;
    private static final int CONNECT_TIMEOUT_MS = 15000;
    private static final int READ_TIMEOUT_MS = 30000;
    private static final int MAX_REDIRECTS = 5;

    private MusicOfflineDownloadManager() {}

    public static File download(Context context, String address) throws IOException {
        return downloadTo(context,address,"music-downloads");
    }

    static File downloadPodcast(Context context,String address) throws IOException {
        return downloadTo(context,address,"podcast-downloads");
    }

    private static File downloadTo(Context context,String address,String folder) throws IOException {
        if (context == null) throw new IOException("Application context is unavailable.");
        URL current = requireHttps(address);
        File directory = new File(context.getApplicationContext().getFilesDir(), folder);
        if (!directory.isDirectory() && !directory.mkdirs() && !directory.isDirectory()) {
            throw new IOException("Could not create the offline music directory.");
        }

        String id = UUID.randomUUID().toString();
        File temporary = new File(directory, id + ".part");
        File destination = null;
        HttpURLConnection connection = null;
        boolean completed = false;
        try {
            for (int redirect = 0; redirect <= MAX_REDIRECTS; redirect++) {
                connection = (HttpURLConnection) current.openConnection();
                connection.setRequestMethod("GET");
                connection.setConnectTimeout(CONNECT_TIMEOUT_MS);
                connection.setReadTimeout(READ_TIMEOUT_MS);
                connection.setInstanceFollowRedirects(false);
                connection.setRequestProperty("User-Agent", "ARYANZZMusic/1.0 (offline download)");
                connection.setRequestProperty("Accept", "audio/*, application/octet-stream;q=0.9, */*;q=0.5");

                int status = connection.getResponseCode();
                if (status >= 300 && status < 400) {
                    String location = connection.getHeaderField("Location");
                    connection.disconnect();
                    connection = null;
                    if (location == null || location.trim().isEmpty()) {
                        throw new IOException("The audio provider returned an invalid redirect.");
                    }
                    current = requireHttps(new URL(current, location).toString());
                    continue;
                }
                if (status != HttpURLConnection.HTTP_OK) {
                    throw new IOException("Audio provider returned HTTP " + status + ".");
                }
                requireHttps(current.toString());

                String contentType = connection.getContentType();
                if (!isAudioContent(contentType, current.getPath()) || ("podcast-downloads".equals(folder) && !isPodcastAudioContent(contentType,current.getPath()))) {
                    throw new IOException("The provider response is not an audio file.");
                }
                long expectedBytes = connection.getContentLengthLong();
                if (expectedBytes > MAX_DOWNLOAD_BYTES) {
                    throw new IOException("Audio file exceeds the 150 MB offline limit.");
                }

                destination = new File(directory, id + extensionFor(contentType, current.getPath()));
                long copied = 0L;
                try (InputStream input = connection.getInputStream();
                     FileOutputStream output = new FileOutputStream(temporary)) {
                    byte[] buffer = new byte[32 * 1024];
                    int read;
                    while ((read = input.read(buffer)) != -1) {
                        if(Thread.currentThread().isInterrupted())throw new java.io.InterruptedIOException("Download cancelled");
                        copied += read;
                        if (copied > MAX_DOWNLOAD_BYTES) {
                            throw new IOException("Audio file exceeds the 150 MB offline limit.");
                        }
                        output.write(buffer, 0, read);
                    }
                    output.flush();
                }
                if (copied <= 0L) throw new IOException("The audio provider returned an empty file.");
                if (expectedBytes > 0L && copied != expectedBytes) {
                    throw new IOException("The downloaded audio file is incomplete.");
                }
                if (!temporary.renameTo(destination)) {
                    throw new IOException("Could not finalize the offline audio file.");
                }
                completed = true;
                return destination;
            }
            throw new IOException("The audio provider exceeded the redirect limit.");
        } finally {
            if (connection != null) connection.disconnect();
            if (temporary.exists()) temporary.delete();
            if (!completed && destination != null && destination.exists()) destination.delete();
        }
    }

    public static boolean deleteIfOwned(Context context, String fileUri) {
        if (context == null || fileUri == null || !fileUri.startsWith("file://")) return false;
        try {
            File directory = new File(context.getApplicationContext().getFilesDir(), "music-downloads");
            String directoryPath = directory.getCanonicalPath() + File.separator;
            File file = new File(new URL(fileUri).getPath()).getCanonicalFile();
            if (!file.getPath().startsWith(directoryPath)) return false;
            return !file.exists() || file.delete();
        } catch (Exception ignored) {
            return false;
        }
    }

    private static URL requireHttps(String address) throws IOException {
        if (address == null || address.trim().isEmpty()) {
            throw new IOException("Audio URL is missing.");
        }
        URL url = new URL(address.trim());
        if (!"https".equalsIgnoreCase(url.getProtocol()) || url.getHost() == null
                || url.getHost().trim().isEmpty() || url.getUserInfo()!=null) {
            throw new IOException("Offline downloads require an HTTPS media URL.");
        }
        return url;
    }

    static boolean isPodcastAudioContent(String contentType,String path) {
        String mime=contentType==null?"":contentType.toLowerCase(Locale.ROOT).split(";",2)[0].trim();
        // Reject streaming manifests and HTML error documents even if the URL ends in .mp3.
        if(mime.contains("mpegurl")||mime.contains("m3u")||mime.contains("dash")||mime.contains("html")||mime.contains("xml")||mime.contains("json"))return false;
        if(mime.startsWith("audio/")||"application/ogg".equals(mime))return true;
        return ("application/octet-stream".equals(mime)||"binary/octet-stream".equals(mime)||mime.isEmpty())&&hasAudioExtension(path);
    }

    private static boolean isAudioContent(String contentType, String path) {
        String mime = contentType == null ? "" : contentType.toLowerCase(Locale.ROOT).split(";", 2)[0].trim();
        if (mime.startsWith("audio/") || "application/octet-stream".equals(mime)
                || "binary/octet-stream".equals(mime) || "application/ogg".equals(mime)) {
            return true;
        }
        return hasAudioExtension(path);
    }

    private static boolean hasAudioExtension(String path) {
        String value = path == null ? "" : path.toLowerCase(Locale.ROOT);
        return value.matches(".*\\.(mp3|m4a|ogg|oga|opus|flac|wav|aac)$");
    }

    private static String extensionFor(String contentType, String path) {
        String mime = contentType == null ? "" : contentType.toLowerCase(Locale.ROOT);
        if (mime.contains("mpeg") || mime.contains("mp3")) return ".mp3";
        if (mime.contains("flac")) return ".flac";
        if (mime.contains("ogg")) return ".ogg";
        if (mime.contains("wav") || mime.contains("wave")) return ".wav";
        if (mime.contains("aac")) return ".aac";
        if (mime.contains("mp4") || mime.contains("m4a")) return ".m4a";
        String value = path == null ? "" : path.toLowerCase(Locale.ROOT);
        for (String extension : new String[]{".mp3", ".m4a", ".ogg", ".oga", ".opus", ".flac", ".wav", ".aac"}) {
            if (value.endsWith(extension)) return extension;
        }
        return ".audio";
    }
}
