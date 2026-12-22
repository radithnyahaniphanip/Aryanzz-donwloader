package app.aryanzz.music;
import org.junit.Test;
import org.json.JSONArray;
import org.json.JSONObject;
import static org.junit.Assert.*;

public class VeloraLyricsMetadataTest {
    @Test public void verifiedMatchingCreditRemovesOnlyRepeatedArtistPrefix(){
        String[] match=VeloraLyricsMetadata.lookup("Dillon Francis - Real Love","dillonfrancis");
        assertEquals("Real Love",match[0]);assertEquals("Dillon Francis",match[1]);
        String[] wrong=VeloraLyricsMetadata.lookup("Tulus - Tujuh Belas","Different uploader");
        assertEquals("Tulus - Tujuh Belas",wrong[0]);assertEquals("Different uploader",wrong[1]);
    }
    @Test public void timedLyricsWithExactRecordingWinAndNullsNeverShow() throws Exception{
        MusicTrack song=new MusicTrack("a","Song","Artist","","","","audius","",180000,false);
        JSONObject plain=new JSONObject().put("trackName","Song").put("artistName","Artist").put("duration",180).put("plainLyrics","line").put("syncedLyrics",JSONObject.NULL);
        JSONObject synced=new JSONObject(plain.toString()).put("syncedLyrics","[00:03]line");
        JSONObject wrong=new JSONObject(synced.toString()).put("artistName","Other");
        JSONObject different=new JSONObject(synced.toString()).put("duration",192);
        assertSame(synced,LyricsSource.bestCatalogCandidate(song,plain,new JSONArray().put(wrong).put(different).put(synced)));
        assertSame(plain,LyricsSource.bestCatalogCandidate(song,plain,new JSONArray().put(different)));
        LyricsSource.LyricsResult result=new LyricsSource.LyricsResult("Song","Artist","null","null",180000,"test","",false,0,"plain",0);
        assertFalse(result.hasLyrics());
    }
}
