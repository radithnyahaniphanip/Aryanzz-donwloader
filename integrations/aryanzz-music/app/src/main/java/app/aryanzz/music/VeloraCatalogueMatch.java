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
