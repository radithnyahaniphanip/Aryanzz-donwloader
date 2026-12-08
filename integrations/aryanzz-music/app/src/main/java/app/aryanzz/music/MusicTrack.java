package app.aryanzz.music;

import android.net.Uri;
import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;
import org.json.JSONObject;

public final class MusicTrack {
    public final String id;
    public final String title;
    public final String artist;
    public final String album;
    public final String artworkUrl;
    public final String streamUrl;
    public final String source;
    public final String sourceUrl;
    public final long durationMs;
    public final boolean downloadable;
    public final String provider;
    public final String license;
    public final String licenseUrl;
    public final String attribution;

    public MusicTrack(String id, String title, String artist, String album,
                      String artworkUrl, String streamUrl, String source,
                      String sourceUrl, long durationMs, boolean downloadable) {
        this(id, title, artist, album, artworkUrl, streamUrl, source, sourceUrl,
                durationMs, downloadable, "", "", "", "");
    }

    public MusicTrack(String id, String title, String artist, String album,
                      String artworkUrl, String streamUrl, String source,
                      String sourceUrl, long durationMs, boolean downloadable,
                      String provider, String license, String licenseUrl,
                      String attribution) {
        this.id = clean(id, "unknown");
        this.title = clean(title, "Untitled");
        this.artist = clean(artist, "Unknown artist");
        this.album = clean(album, "");
        this.artworkUrl = clean(artworkUrl, "");
        this.streamUrl = clean(streamUrl, "");
        this.source = clean(source, "local");
        this.sourceUrl = clean(sourceUrl, "");
        this.durationMs = Math.max(0L, durationMs);
        this.downloadable = downloadable;
        this.provider = clean(provider, "");
        this.license = clean(license, "");
        this.licenseUrl = clean(licenseUrl, "");
        this.attribution = clean(attribution, "");
    }

    private static String clean(String value, String fallback) {
        String v = value == null ? "" : value.trim();
        return v.isEmpty() ? fallback : v;
    }

    public String key() { return source + ":" + id; }

    public String playableUrl() {
        // Commercial catalogues and chart metadata do not expose a licensed direct
        // stream. They must use an official in-app provider player or an exact
        // playable alternative; never pass a web page or a short preview to Media3.
        if ("apple_catalog".equals(source) || "youtube_music".equals(source)
                || "shazam_chart".equals(source) || "official_url".equals(source)) return "";

        if ("audius".equals(source)) {
            if (id.isEmpty() || "unknown".equals(id)) return "";
            return "https://api.audius.co/v1/tracks/" + Uri.encode(id)
                    + "/stream?app_name=ARYANZZMusic";
        }

        if ("local".equals(source)) {
            return hasAllowedLocalScheme(streamUrl) ? streamUrl : "";
        }

        // User-added stream URLs are explicitly entered as HTTPS audio endpoints.
        // Keep them inside Media3; failed web pages never open an external browser.
        if ("url".equals(source)) {
            return isHttpsUrl(streamUrl) ? streamUrl : "";
        }

        // These adapters only publish direct, HTTPS audio-file URLs from their
        // provider APIs. A landing page or arbitrary website URL is not playable.
        if ("openverse".equals(source) || "internet_archive".equals(source)
                || "wikimedia_commons".equals(source)) {
            return isHttpsUrl(streamUrl) ? streamUrl : "";
        }
        return "";
    }

    private static boolean isHttpsUrl(String value) {
        if (value == null || value.trim().isEmpty()) return false;
        try {
            Uri uri = Uri.parse(value.trim());
            return "https".equalsIgnoreCase(uri.getScheme()) && uri.getHost() != null;
        } catch (Exception ignored) {
            return false;
        }
    }

    private static boolean hasAllowedLocalScheme(String value) {
        if (value == null || value.trim().isEmpty()) return false;
        try {
            String scheme = Uri.parse(value.trim()).getScheme();
            return "content".equalsIgnoreCase(scheme)
                    || "file".equalsIgnoreCase(scheme)
                    || "https".equalsIgnoreCase(scheme);
        } catch (Exception ignored) {
            return false;
        }
    }

    private String inferredMimeType(String address) {
        if ("audius".equals(source)) return "audio/mpeg";
        if (address == null || address.isEmpty()) return "";
        try {
            String path = Uri.parse(address).getPath();
            if (path == null) return "";
            String lower = path.toLowerCase(java.util.Locale.ROOT);
            if (lower.endsWith(".mp3")) return "audio/mpeg";
            if (lower.endsWith(".m4a") || lower.endsWith(".mp4")) return "audio/mp4";
            if (lower.endsWith(".aac")) return "audio/aac";
            if (lower.endsWith(".ogg") || lower.endsWith(".oga")
                    || lower.endsWith(".opus")) return "audio/ogg";
            if (lower.endsWith(".flac")) return "audio/flac";
            if (lower.endsWith(".wav")) return "audio/wav";
            if (lower.endsWith(".webm")) return "audio/webm";
            if (lower.endsWith(".m3u8")) return "application/x-mpegURL";
            if (lower.endsWith(".mpd")) return "application/dash+xml";
        } catch (Exception ignored) {}
        return "";
    }

    public MediaItem toMediaItem() {
        String address = playableUrl();
        MediaMetadata.Builder metadata = new MediaMetadata.Builder()
                .setTitle(title)
                .setArtist(artist)
                .setAlbumTitle(album);
        if (!artworkUrl.isEmpty()) {
            try { metadata.setArtworkUri(Uri.parse(artworkUrl)); } catch (Exception ignored) {}
        }
        MediaItem.Builder builder = new MediaItem.Builder()
                .setMediaId(key())
                .setUri(Uri.parse(address))
                .setMediaMetadata(metadata.build());
        String mimeType = inferredMimeType(address);
        if (!mimeType.isEmpty()) builder.setMimeType(mimeType);
        return builder.build();
    }

    public JSONObject toJson() {
        JSONObject o = new JSONObject();
        try {
            o.put("id", id); o.put("title", title); o.put("artist", artist);
            o.put("album", album); o.put("artworkUrl", artworkUrl);
            o.put("streamUrl", streamUrl); o.put("source", source);
            o.put("sourceUrl", sourceUrl); o.put("durationMs", durationMs);
            o.put("downloadable", downloadable);
            o.put("provider", provider); o.put("license", license);
            o.put("licenseUrl", licenseUrl); o.put("attribution", attribution);
        } catch (Exception ignored) {}
        return o;
    }

    public static MusicTrack fromJson(JSONObject o) {
        if (o == null) return null;
        return new MusicTrack(o.optString("id"), o.optString("title"),
                o.optString("artist"), o.optString("album"), o.optString("artworkUrl"),
                o.optString("streamUrl"), o.optString("source", "local"),
                o.optString("sourceUrl"), o.optLong("durationMs", 0L),
                o.optBoolean("downloadable", false), o.optString("provider"),
                o.optString("license"), o.optString("licenseUrl"),
                o.optString("attribution"));
    }
}
