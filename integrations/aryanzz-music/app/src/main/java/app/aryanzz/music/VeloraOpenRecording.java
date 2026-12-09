package app.aryanzz.music;

import java.util.Collections;
import java.util.List;

/** Stable identities for two previously verified examples; no media URL is stored. */
final class VeloraOpenRecording {
    static final VeloraOpenRecording GAMELAN = new VeloraOpenRecording(
            "Gamelan angka 1 Kraton Ngayogyakarta", "RTB45", "wikimedia_commons",
            "commons-121870274", "https://commons.wikimedia.org/?curid=121870274",
            "https://creativecommons.org/licenses/by/4.0");
    static final VeloraOpenRecording SAMBA = new VeloraOpenRecording(
            "Samba par ici", "Rebonnat Mostha", "openverse",
            "87bcf176-a2d4-457e-aba6-a667a113bf29", "https://www.jamendo.com/track/1109748",
            "https://creativecommons.org/licenses/by-sa/3.0");
    final String title;
    private final String artist, source, id, sourceUrl, licenseUrl;

    private VeloraOpenRecording(String title, String artist, String source, String id,
                               String sourceUrl, String licenseUrl) {
        this.title = title;
        this.artist = artist;
        this.source = source;
        this.id = id;
        this.sourceUrl = sourceUrl;
        this.licenseUrl = licenseUrl;
    }

    static VeloraOpenRecording optedInMatch(boolean openScope, String query) {
        if (!openScope) return null;
        String q = MusicSearchRelevance.normalize(query);
        if (q.equals(MusicSearchRelevance.normalize(GAMELAN.title))
                || q.equals("gamelan yogyakarta") || q.equals("gamelan kraton yogyakarta")) return GAMELAN;
        if (q.equals(MusicSearchRelevance.normalize(SAMBA.title))) return SAMBA;
        return null;
    }

    List<MusicTrack> load() throws Exception {
        if (Thread.currentThread().isInterrupted()) throw new InterruptedException();
        List<MusicTrack> matched = this == GAMELAN
                ? WikimediaSource.findByPageId(121870274L) : OpenverseSource.findById(id);
        for (MusicTrack t : matched) {
            if (matches(t)) return Collections.singletonList(t);
        }
        return Collections.emptyList();
    }

    boolean matches(MusicTrack t) {
        if (t == null || t.license.isEmpty() || !source.equals(t.source) || !id.equals(t.id)
                || !sourceUrl.equals(t.sourceUrl)) return false;
        String currentLicense = t.licenseUrl.endsWith("/")
                ? t.licenseUrl.substring(0, t.licenseUrl.length() - 1) : t.licenseUrl;
        return licenseUrl.equals(currentLicense)
                && MusicSearchRelevance.normalize(title).equals(MusicSearchRelevance.normalize(t.title))
                && MusicSearchRelevance.normalize(artist).equals(MusicSearchRelevance.normalize(t.artist));
    }
}
