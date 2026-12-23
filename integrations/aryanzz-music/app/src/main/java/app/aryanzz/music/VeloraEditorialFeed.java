package app.aryanzz.music;

import java.util.LinkedHashMap;
import java.util.ArrayList;
import java.util.List;

/** Home-only editorial filtering. Never changes a playable recording's identity. */
final class VeloraEditorialFeed {
    private VeloraEditorialFeed() {}
    static boolean genericCollection(String title) {
        String key=MusicSearchRelevance.normalize(title);
        // Archive/collection packages are not individual recordings, even with Part 1 / JP2 suffixes.
        if(key.matches("^(?:the )?78 ?rpm(?: records?)? (?:collection|archive|compilation)(?: .*)?$"))return true;
        return key.matches("^(?:the )?78 ?rpm(?: records?)?(?: collection| archive| recordings| music)?(?: [0-9]{4}s?)*$")
                || key.matches("^(?:audio|music|song|recording|mp3|vinyl|gramophone) (?:collection|archive|compilation)(?: [0-9]{4}s?)*$")
                || key.equals("unknown") || key.equals("untitled");
    }
    static List<MusicTrack> distinct(List<MusicTrack> candidates) {
        LinkedHashMap<String,MusicTrack> result=new LinkedHashMap<>();
        for(MusicTrack track:candidates) {
            if(track==null || genericCollection(track.title)) continue;
            String title=MusicSearchRelevance.normalize(VeloraDisplayMetadata.title(track.title,track.artist));
            if(title.isEmpty()) continue;
            String artist=MusicSearchRelevance.normalize(VeloraDisplayMetadata.artist(track.artist,track.source,track.provider,track.title,track.license));
            // Keep distinct credited performances; eliminate repeat cards with identical title and byline.
            String key=title+"|"+artist;
            MusicTrack previous=result.get(key);
            if(previous==null || (previous.artworkUrl.isEmpty()&&!track.artworkUrl.isEmpty())) result.put(key,track);
        }
        return new ArrayList<>(result.values());
    }
}
