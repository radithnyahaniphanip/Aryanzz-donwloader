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
    /** Creator-supplied discovery metadata, never a displayed identity or proof of rights. */
    public final String discoveryEvidence;
    /** Original release time declared by the provider; zero means unknown. */
    public final long releasedAt;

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
        this(id,title,artist,album,artworkUrl,streamUrl,source,sourceUrl,durationMs,downloadable,provider,license,licenseUrl,attribution,"");
    }

    public MusicTrack(String id, String title, String artist, String album,
                      String artworkUrl, String streamUrl, String source,
                      String sourceUrl, long durationMs, boolean downloadable,
                      String provider, String license, String licenseUrl, String attribution, String evidence) {
        this(id,title,artist,album,artworkUrl,streamUrl,source,sourceUrl,durationMs,downloadable,provider,license,licenseUrl,attribution,evidence,0L);
    }

    public MusicTrack(String id, String title, String artist, String album,
                      String artworkUrl, String streamUrl, String source,
                      String sourceUrl, long durationMs, boolean downloadable,
                      String provider, String license, String licenseUrl, String attribution,
                      String evidence,long releasedAt) {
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
        String value=clean(evidence,"");
        this.discoveryEvidence=value.length()>512?value.substring(0,512):value;
        this.releasedAt=Math.max(0L,releasedAt);
    }

    private static String clean(String value, String fallback) {
        String v = value == null ? "" : value.trim();
        return v.isEmpty() ? fallback : v;
    }

    public String key() { return source + ":" + id; }

    public String playableUrl() {
        if ("audius".equals(source)) {
            String secondary = audiusStreamAddress(id,true);
            if (BuildConfig.VELORA_STANDALONE && !secondary.isEmpty() && secondary.equals(streamUrl)) return secondary;
            return audiusStreamAddress(id,false);
        }
        // Non-Audius tracks are playable only when their source supplies a direct media URL.
        // MainActivity validates the source type and URL scheme before passing it to Media3.
        return streamUrl;
    }

    static String audiusStreamAddress(String id,boolean secondary) {
        if(id==null || !id.matches("[A-Za-z0-9]{3,24}"))return "";
        return (secondary?"https://discoveryprovider.audius.co/v1/tracks/":"https://api.audius.co/v1/tracks/")+id
                +"/stream"+(BuildConfig.VELORA_LIRAVA_PREVIEW?"?app_name=Velora":BuildConfig.VELORA_STANDALONE?"":"?app_name=Auralys");
    }
    MusicTrack alternateAudiusHost(){
        if(!"audius".equals(source)||!id.matches("[A-Za-z0-9]{3,24}")||!BuildConfig.VELORA_STANDALONE)return null;
        String secondary=audiusStreamAddress(id,true);
        String other=secondary.equals(playableUrl())?audiusStreamAddress(id,false):secondary;
        return new MusicTrack(id,title,artist,album,artworkUrl,other,source,sourceUrl,durationMs,downloadable,
                provider,license,licenseUrl,attribution,discoveryEvidence,releasedAt);
    }

    public MediaItem toMediaItem() {
        MediaMetadata.Builder metadata = new MediaMetadata.Builder()
                .setTitle(BuildConfig.VELORA_STANDALONE ? VeloraDisplayMetadata.title(title,artist) : title)
                .setArtist(BuildConfig.VELORA_STANDALONE
                        ? VeloraDisplayMetadata.artist(artist,source,provider,title,license) : artist)
                .setAlbumTitle(BuildConfig.VELORA_STANDALONE ? "" : album);
        boolean local="local".equals(source)||"offline".equals(source);
        // The MediaSession loads the same original illustration as the Velora UI.
        // A local pseudo-URI keeps queues small; the custom BitmapLoader resolves it
        // on demand without network or album art from another recording.
        if (BuildConfig.VELORA_STANDALONE && (!local || artworkUrl.isEmpty())) {
            metadata.setArtworkUri(VeloraMediaCardArtwork.originalUri(this));
        } else if (!artworkUrl.isEmpty()) {
            try {
                Uri cover=Uri.parse(artworkUrl);
                if (!BuildConfig.VELORA_STANDALONE || VeloraDisplayMetadata.providerCover(source,id,artworkUrl)
                        || (("local".equals(source) || "offline".equals(source))
                        && ("file".equals(cover.getScheme()) || "content".equals(cover.getScheme())))) {
                    metadata.setArtworkUri(cover);
                }
            } catch (Exception ignored) {}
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
            o.put("discoveryEvidence", discoveryEvidence);
            o.put("releasedAt",releasedAt);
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
                o.optString("attribution"), o.optString("discoveryEvidence"),o.optLong("releasedAt",0L));
    }
}
