package app.aryanzz.music;

/** A YouTube Music album, playlist, or artist entry that can be opened in the catalogue. */
public final class MusicCollection {
    public final String browseId;
    public final String title;
    public final String subtitle;
    public final String artworkUrl;
    public final String type;
    public final String sourceUrl;

    public MusicCollection(String browseId, String title, String subtitle,
                           String artworkUrl, String type, String sourceUrl) {
        this.browseId = clean(browseId, "");
        this.title = clean(title, "Untitled");
        this.subtitle = clean(subtitle, "");
        this.artworkUrl = clean(artworkUrl, "");
        this.type = clean(type, "playlist");
        this.sourceUrl = clean(sourceUrl, "");
    }

    public String key() {
        return "youtube_music_" + type + ":" + browseId;
    }

    private static String clean(String value, String fallback) {
        String result = value == null ? "" : value.trim();
        return result.isEmpty() ? fallback : result;
    }
}
