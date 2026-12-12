package app.aryanzz.music;

/** Metadata evidence is not playback entitlement or proof of identical audio. */
final class VeloraCatalogueMatch {
    private VeloraCatalogueMatch() {}
    private static final String CREDIT_SEPARATOR = "(?i)\\s*(?:[,;&]|\\s+(?:feat\\.?|ft\\.?|featuring|with|dan)\\s+)\\s*";
    static java.util.Set<String> artistCredits(String artist) {
        java.util.Set<String> result = new java.util.LinkedHashSet<>();
        if (artist == null) return result;
        for (String part : artist.split(CREDIT_SEPARATOR)) {
            String credit = MusicSearchRelevance.normalize(part);
            if (!credit.isEmpty()) result.add(credit);
        }
        return result;
    }
    static boolean sameArtistCredits(String left, String right) {
        String l = MusicSearchRelevance.normalize(left), r = MusicSearchRelevance.normalize(right);
        if (l.isEmpty() || r.isEmpty() || "unknown artist".equals(l) || "unknown artist".equals(r)) return false;
        if (l.equals(r)) return true;
        java.util.Set<String> a = artistCredits(left), b = artistCredits(right);
        return a.size() > 1 && a.equals(b);
    }
    static java.util.List<String> queries(MusicTrack reference) {
        java.util.Set<String> queries = new java.util.LinkedHashSet<>();
        String[] parts = reference.artist.split(CREDIT_SEPARATOR);
        if (parts.length > 1) {
            queries.add(reference.title);
            queries.add((reference.title + " " + parts[0]).trim());
        }
        queries.add((reference.title + " " + reference.artist).trim());
        queries.add(reference.title);
        return new java.util.ArrayList<>(queries);
    }
    // Only collapse equivalent uploads from the same provider with close known duration.
    // Different artists, editions, albums and provider alternatives remain selectable.
    static boolean sameProviderDuplicate(MusicTrack a, MusicTrack b) {
        if (a == null || b == null || !a.source.equals(b.source)
                || a.durationMs <= 0 || b.durationMs <= 0
                || Math.abs(a.durationMs - b.durationMs) > 2000L) return false;
        String title = MusicSearchRelevance.normalize(a.title);
        return !title.isEmpty() && title.equals(MusicSearchRelevance.normalize(b.title))
                && sameArtistCredits(a.artist, b.artist)
                && MusicSearchRelevance.normalize(a.album).equals(MusicSearchRelevance.normalize(b.album));
    }
    // A title such as "Song - Artist" may explicitly credit the composition's artist,
    // while the provider's artist field identifies the uploader. This is not proof of
    // identical audio or timing, so reference lyrics may only be shown as plain text.
    static MusicTrack explicitLyricsReference(MusicTrack track) {
        if (track == null || !"audius".equals(track.source)) return null;
        String[] parts = track.title.split("\\s+[-–—]\\s+", -1);
        if (parts.length != 2) return null;
        String title = parts[0].trim(), artist = parts[1].trim();
        if (title.isEmpty() || artist.isEmpty() || sameArtistCredits(artist, track.artist)) return null;
        String edition = MusicSearchRelevance.normalize(artist);
        if (edition.matches(".*\\b(cover|remix|instrumental|karaoke|live|slowed|sped|version|official|audio|video|lyrics|edit|dj)\\b.*")) return null;
        return new MusicTrack(track.id, title, artist, "", "", "", track.source, "", 0L, false);
    }
    static boolean sameRecordingMetadata(MusicTrack reference, MusicTrack audio) {
        if (reference == null || audio == null || reference.durationMs <= 0 || audio.durationMs <= 0) return false;
        if (Math.abs(reference.durationMs - audio.durationMs) > 12000L) return false;
        String title = MusicSearchRelevance.normalize(reference.title);
        String artist = MusicSearchRelevance.normalize(reference.artist);
        return !title.isEmpty() && !artist.isEmpty() && !"unknown artist".equals(artist)
                && title.equals(MusicSearchRelevance.normalize(audio.title))
                && sameArtistCredits(reference.artist, audio.artist);
    }
}
