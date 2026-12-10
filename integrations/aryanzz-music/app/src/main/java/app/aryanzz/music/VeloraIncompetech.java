package app.aryanzz.music;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;

/** Exact first-party recordings verified against Kevin MacLeod's official CC BY catalog. */
final class VeloraIncompetech {
    static final String SOURCE = "incompetech";
    static final String ARTIST = "Kevin MacLeod";
    static final String PROVIDER = "Incompetech";
    private static final String LICENSE = "CC BY 4.0";
    private static final String LICENSE_URL = "https://creativecommons.org/licenses/by/4.0/";
    private static final String PAGE = "https://incompetech.com/music/royalty-free/index.html?isrc=";
    private static final String AUDIO = "https://incompetech.com/music/royalty-free/mp3-royaltyfree/";
    private static final List<VeloraIncompetech> RECORDINGS = Collections.unmodifiableList(Arrays.asList(
            new VeloraIncompetech("EDM Detection Mode", "USUAN1500026", 365_688L, 11_704_283L),
            new VeloraIncompetech("Cut and Run", "USUAN1100851", 214_831L, 8_595_361L),
            new VeloraIncompetech("Club Diver", "USUAN1200020", 145_685L, 5_829_600L),
            // Verified official catalog filename and full MP3; no user upload, preview, or cover.
            new VeloraIncompetech("Disco con Tutti", "USUAN1200091", 236_352L, 9_456_279L)
    ));

    private final String title, id, audio, page, credit;
    private final long durationMs;
    final long byteCount;

    private VeloraIncompetech(String title, String id, long durationMs, long byteCount) {
        this.title = title;
        this.id = id;
        this.durationMs = durationMs;
        this.byteCount = byteCount;
        this.audio = AUDIO + title.replace(" ", "%20") + ".mp3";
        this.page = PAGE + id;
        this.credit = title + " — Kevin MacLeod (incompetech.com). Licensed under Creative Commons: "
                + "By Attribution 4.0. " + LICENSE_URL;
    }

    static List<VeloraIncompetech> recordings() { return RECORDINGS; }

    static VeloraIncompetech exactTitle(String query) {
        String normalized = MusicSearchRelevance.normalize(query);
        for (VeloraIncompetech recording : RECORDINGS) {
            if (normalized.equals(MusicSearchRelevance.normalize(recording.title))
                    || normalized.equals(MusicSearchRelevance.normalize(recording.title + " " + ARTIST))) return recording;
        }
        return null;
    }

    static VeloraIncompetech match(MusicTrack track) {
        if (track == null || !SOURCE.equals(track.source)) return null;
        for (VeloraIncompetech recording : RECORDINGS) {
            if (recording.id.equals(track.id) && recording.title.equals(track.title) && ARTIST.equals(track.artist)
                    && recording.audio.equals(track.streamUrl) && recording.audio.equals(track.playableUrl())
                    && recording.page.equals(track.sourceUrl) && PROVIDER.equals(track.provider)
                    && LICENSE.equals(track.license) && LICENSE_URL.equals(track.licenseUrl)
                    && recording.credit.equals(track.attribution) && !track.downloadable
                    && track.artworkUrl.isEmpty()) return recording;
        }
        return null;
    }

    List<MusicTrack> load() {
        return Collections.singletonList(new MusicTrack(id, title, ARTIST, "", "", audio, SOURCE, page,
                durationMs, false, PROVIDER, LICENSE, LICENSE_URL, credit));
    }
}
