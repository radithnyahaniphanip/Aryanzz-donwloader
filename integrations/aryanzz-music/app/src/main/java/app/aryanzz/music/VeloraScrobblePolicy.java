package app.aryanzz.music;

import java.util.Locale;

/** Last.fm-style eligibility: >30 seconds long, heard half or four minutes.
 * Counts elapsed listening, not playhead jumps. No network or account access. */
final class VeloraScrobblePolicy {
    static long threshold(long durationMs){
        return durationMs<=30000L?Long.MAX_VALUE:Math.min(durationMs/2L+durationMs%2L,240000L);
    }
    static long add(long total,long elapsed){
        if(elapsed<=0||elapsed>15000L)return total;
        return Math.min(240000L,total+elapsed);
    }
    static boolean metadata(String artist,String title){
        return known(artist)&&known(title);
    }
    private static boolean known(String value){
        if(value==null)return false;
        String normalized=value.trim().toLowerCase(Locale.ROOT);
        return !normalized.isEmpty()&&normalized.length()<=512&&!normalized.equals("unknown")
            &&!normalized.equals("unknown artist")&&!normalized.equals("unknown title")&&!normalized.equals("untitled");
    }
    static boolean allowedSource(String id){
        if(id==null||id.isEmpty())return false;
        return !id.startsWith("podcast:")&&!id.startsWith("radio:")&&!id.startsWith("lirava_radio:")&&!id.startsWith("lirava-radio:")
            &&!id.startsWith("apple_catalog:")&&!id.startsWith("youtube_music:");
    }
}
