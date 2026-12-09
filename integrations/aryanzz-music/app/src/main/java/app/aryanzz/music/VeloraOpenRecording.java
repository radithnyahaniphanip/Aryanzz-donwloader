package app.aryanzz.music;

import java.util.Collections;
import java.util.List;

/** Stable identities for individually verified open recordings; no media URL is stored. */
final class VeloraOpenRecording {
    static final VeloraOpenRecording GAMELAN = commons(
            "Gamelan angka 1 Kraton Ngayogyakarta", "RTB45", 121870274L,
            "https://creativecommons.org/licenses/by/4.0");
    // Ardzun's self-published Gamelan Banjar recording at WikiNusantara 2023.
    static final VeloraOpenRecording BAKSA_KEMBANG = commons(
            "Musik Pengiring Tari Baksa Kembang", "Ardzun", 132304866L,
            "https://creativecommons.org/licenses/by-sa/4.0");
    static final VeloraOpenRecording SAMBA = new VeloraOpenRecording(
            "Samba par ici", "Rebonnat Mostha", "openverse",
            "87bcf176-a2d4-457e-aba6-a667a113bf29", "https://www.jamendo.com/track/1109748",
            "https://creativecommons.org/licenses/by-sa/3.0", 0L);
    final String title;
    private final long commonsPageId;
    private final String artist, source, id, sourceUrl, licenseUrl;

    private VeloraOpenRecording(String title, String artist, String source, String id,
                               String sourceUrl, String licenseUrl, long commonsPageId) {
        this.title = title;
        this.commonsPageId = commonsPageId;
        this.artist = artist;
        this.source = source;
        this.id = id;
        this.sourceUrl = sourceUrl;
        this.licenseUrl = licenseUrl;
    }

    private static VeloraOpenRecording commons(String title, String artist, long pageId, String licenseUrl) {
        return new VeloraOpenRecording(title, artist, "wikimedia_commons", "commons-" + pageId,
                "https://commons.wikimedia.org/?curid=" + pageId, licenseUrl, pageId);
    }

    static VeloraOpenRecording optedInMatch(boolean openScope, String query) {
        if (!openScope) return null;
        String q = MusicSearchRelevance.normalize(query);
        if (q.equals(MusicSearchRelevance.normalize(GAMELAN.title))
                || q.equals("gamelan yogyakarta") || q.equals("gamelan kraton yogyakarta")) return GAMELAN;
        if (q.equals(MusicSearchRelevance.normalize(SAMBA.title))) return SAMBA;
        if (q.equals(MusicSearchRelevance.normalize(BAKSA_KEMBANG.title))
                || q.equals("tari baksa kembang") || q.equals("baksa kembang")) return BAKSA_KEMBANG;
        return null;
    }

    List<MusicTrack> load() throws Exception {
        if (Thread.currentThread().isInterrupted()) throw new InterruptedException();
        List<MusicTrack> matched = commonsPageId > 0
                ? WikimediaSource.findByPageId(commonsPageId) : OpenverseSource.findById(id);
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
