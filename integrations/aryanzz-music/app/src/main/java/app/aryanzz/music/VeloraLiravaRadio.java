package app.aryanzz.music;

import java.util.ArrayList;
import java.util.List;

/** Radio Paradise URLs from Lirava HiResRadioCatalog.kt (MIT, copyright (c) 2026 vanxx).
 * Official public live streams, no downloadable track or fabricated lyrics metadata.
 */
final class VeloraLiravaRadio {
    static final String SOURCE = "lirava-radio";
    private static final String[] NAMES = {"Main Mix", "Mellow Mix", "Rock Mix", "Global Mix"};
    private static final String[] PATHS = {"flac", "mellow-flac", "rock-flac", "global-flac"};
    static List<MusicTrack> stations() {
        List<MusicTrack> result = new ArrayList<>();
        for(int i=0;i<NAMES.length;i++) result.add(new MusicTrack("rp-"+i,
            "Radio Paradise · "+NAMES[i]+" (FLAC)", "Radio Paradise", "Live radio", "",
            "https://stream.radioparadise.com/"+PATHS[i], SOURCE, "https://radioparadise.com/",
            0L, false, "Radio Paradise", "", "", "Official Radio Paradise live stream"));
        return result;
    }
    static boolean matches(MusicTrack track) {
        if(track==null||!SOURCE.equals(track.source)||track.downloadable||track.durationMs!=0)return false;
        for(MusicTrack s:stations())if(s.id.equals(track.id)&&s.streamUrl.equals(track.streamUrl)
            &&s.title.equals(track.title)&&s.artist.equals(track.artist))return true;
        return false;
    }
}
