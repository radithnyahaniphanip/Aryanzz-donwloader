package app.aryanzz.music;

/** Metadata evidence is not playback entitlement or proof of identical audio. */
final class VeloraCatalogueMatch {
    private VeloraCatalogueMatch() {}
    static boolean sameRecordingMetadata(MusicTrack reference, MusicTrack audio) {
        if (reference == null || audio == null || reference.durationMs <= 0 || audio.durationMs <= 0) return false;
        if (Math.abs(reference.durationMs - audio.durationMs) > 12000L) return false;
        String title = MusicSearchRelevance.normalize(reference.title);
        String artist = MusicSearchRelevance.normalize(reference.artist);
        return !title.isEmpty() && !artist.isEmpty() && !"unknown artist".equals(artist)
                && title.equals(MusicSearchRelevance.normalize(audio.title))
                && artist.equals(MusicSearchRelevance.normalize(audio.artist));
    }
}
