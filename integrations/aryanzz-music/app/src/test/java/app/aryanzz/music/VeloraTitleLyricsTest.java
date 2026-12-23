package app.aryanzz.music;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import static org.junit.Assert.*;

public class VeloraTitleLyricsTest {
    private JSONObject track(String name,String artist,double seconds,boolean instrumental) throws Exception {
        return new JSONObject().put("trackName",name).put("artistName",artist)
                .put("duration",seconds).put("instrumental",instrumental)
                .put("plainLyrics","Synthetic fixture text").put("syncedLyrics","[00:01.00]Synthetic fixture text");
    }
    @Test public void uniqueTitleMustMatchDurationAndNotBeInstrumental() throws Exception {
        JSONObject exact=track("Song","Artist",180,false);
        assertSame(exact,LyricsSource.uniqueTitleCandidate("Song",180000,new JSONArray().put(exact)));
        assertNull(LyricsSource.uniqueTitleCandidate("Song",170000,new JSONArray().put(exact)));
        assertNull(LyricsSource.uniqueTitleCandidate("Song",180000,new JSONArray().put(track("Song","Artist",180,true))));
        assertNull(LyricsSource.uniqueTitleCandidate("Song",180000,new JSONArray().put(exact).put(track("Song","Different Artist",180,false))));
        assertTrue(VeloraDisplayMetadata.explicitInstrumental("Track (Instrumental)"));
        assertFalse(VeloraDisplayMetadata.explicitInstrumental("Track (Remix)"));
    }
}
