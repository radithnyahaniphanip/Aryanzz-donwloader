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
    public final String releaseYear;

    public MusicTrack(String id, String title, String artist, String album,
                      String artworkUrl, String streamUrl, String source,
                      String sourceUrl, long durationMs, boolean downloadable) {
        this(id, title, artist, album, artworkUrl, streamUrl, source, sourceUrl,
                durationMs, downloadable, "", "", "", "", "");
    }

    public MusicTrack(String id, String title, String artist, String album,
                      String artworkUrl, String streamUrl, String source,
                      String sourceUrl, long durationMs, boolean downloadable,
                      String provider, String license, String licenseUrl,
                      String attribution) {
        this(id, title, artist, album, artworkUrl, streamUrl, source, sourceUrl,
                durationMs, downloadable, provider, license, licenseUrl, attribution, "");
    }

    public MusicTrack(String id, String title, String artist, String album,
                      String artworkUrl, String streamUrl, String source,
                      String sourceUrl, long durationMs, boolean downloadable,
                      String provider, String license, String licenseUrl,
                      String attribution, String releaseYear) {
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
        this.releaseYear = yearFromDate(releaseYear);
    }

    public static String yearFromDate(String value) {
        String clean = value == null ? "" : value.trim();
        if (clean.length() < 4) return "";
        String year = clean.substring(0, 4);
        if (!year.matches("\\d{4}")) return "";
        try {
            int number = Integer.parseInt(year);
            return number >= 1000 && number <= 2999 ? year : "";
        } catch (NumberFormatException ignored) {
            return "";
        }
    }

    private static String clean(String value, String fallback) {
        String v = value == null ? "" : value.trim();
        return v.isEmpty() ? fallback : v;
    }

    public String key() { return source + ":" + id; }

    public String playableUrl() {
        if ("audius".equals(source)) {
            // Keep the discovery host that returned this track. If the primary
            // Audius API is unavailable, fetchAudius may have used a healthy
            // discovery provider; forcing the primary host here breaks playback.
            if (streamUrl.startsWith("https://")) return streamUrl;
            return "https://api.audius.co/v1/tracks/" + Uri.encode(id)
                    + "/stream?app_name=ARYANZZMusic";
        }
        // Catalogue metadata is not a playable media URL. Commercial catalogue
        // entries stay metadata-only until an authorized stream URL is supplied.
        return streamUrl;
    }

    public MediaItem toMediaItem() {
        MediaMetadata.Builder metadata = new MediaMetadata.Builder()
                .setTitle(title)
                .setArtist(artist)
                .setAlbumTitle(album);
        if (!artworkUrl.isEmpty()) {
            try { metadata.setArtworkUri(Uri.parse(artworkUrl)); } catch (Exception ignored) {}
        }
        return new MediaItem.Builder().setMediaId(key()).setUri(Uri.parse(playableUrl()))
                .setMediaMetadata(metadata.build()).build();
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
            o.put("releaseYear", releaseYear);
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
                o.optString("attribution"), o.optString("releaseYear"));
    }
}
