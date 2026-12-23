package app.aryanzz.music;

/** Presentation only: title cleanup never changes a recording's identity or playback URL. */
final class VeloraDisplayMetadata {
    private VeloraDisplayMetadata() {}
    static String title(String value) {
        if(value==null)return "Lagu";
        String result=value.trim()
                .replaceAll("(?i)\\s*[\\[(]\\s*(?:mp3[_ -]*)?[0-9]+\\s*(?:kbps|k)[\\])]\\s*$","")
                .replaceAll("(?i)\\s*[\\[(]\\s*(?:mp3|m4a|wav|flac)\\s*[\\])]\\s*$","")
                .replaceAll("(?i)\\.(?:mp3|m4a|wav|flac|ogg)$","")
                .replaceAll("(?i)\\s*[-_]\\s*[0-9]+\\s*kbps$","").trim();
        return result.isEmpty()?"Lagu":result;
    }
    static String title(String value,String artist) {
        String clean=title(value);
        if(artist==null||artist.trim().isEmpty())return clean;
        // Many providers include "Artist - Title" twice. Remove only an exact
        // credited-artist prefix, never a name inferred from unrelated text.
        java.util.regex.Matcher prefix=java.util.regex.Pattern.compile("^(.+?)\\s+[-–—]\\s+(.+)$").matcher(clean);
        if(prefix.matches() && MusicSearchRelevance.normalize(prefix.group(1)).equals(MusicSearchRelevance.normalize(artist))
                && !prefix.group(2).trim().isEmpty())return prefix.group(2).trim();
        return clean;
    }
    static String artist(String artist,String source,String provider,String title,String license) {
        if ("audius".equals(source) && VeloraFullTrackPolicy.isUnreliableUpload(title,artist)) return "";
        return VeloraByline.trustedArtist(artist,"audius".equals(source)?"local":source,provider,title,license);
    }
    static boolean explicitInstrumental(String title) {
        return title!=null && title.matches("(?iu).*(?:[\\[(]\\s*(?:instrumental|karaoke|backing track|backsound)\\s*[\\])]|[-–]\\s*(?:instrumental|karaoke|backing track|backsound)|(?:instrumental|karaoke) version)\\s*$");
    }
    static boolean providerCover(String source,String id,String address) {
        if(address==null||id==null)return false;
        if("audius".equals(source))return AudiusSource.isSafeArtwork(address);
        if(EleMusicSource.SOURCE.equals(source))return EleMusicSource.safeArtwork(address);
        return "openverse".equals(source)&&id.matches("[0-9a-f-]{36}")
                && address.equals("https://api.openverse.org/v1/audio/"+id+"/thumb/");
    }
}
