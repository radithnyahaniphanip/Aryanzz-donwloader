package app.aryanzz.music;
import org.junit.Test;
import static org.junit.Assert.*;
import java.util.Arrays;
import java.util.List;
public class VeloraEditorialFeedTest {
    private MusicTrack track(String id,String title,String artist,String art) {
        return new MusicTrack(id,title,artist,"",art,"https://example.test/"+id+".mp3","local","",200000,false);
    }
    @Test public void neverPromotesCollectionTitlesOrDuplicateCards() {
        MusicTrack first=track("one","Hujan (128kbps)","Kurnia","");
        MusicTrack cover=track("two","Hujan","Kurnia","content://media/123");
        MusicTrack otherArtist=track("three","Hujan","Other","");
        List<MusicTrack> result=VeloraEditorialFeed.distinct(Arrays.asList(
                track("a","78rpm Collection (1920s 1930s)","Unknown",""), first,cover,otherArtist));
        assertEquals(2,result.size());
        assertSame(cover,result.get(0));
        assertSame(otherArtist,result.get(1));
    }
    @Test public void retainsNamedOlderTracksAndDistinctDjEdits() {
        assertTrue(VeloraEditorialFeed.genericCollection("78rpm Collection (1920s 1930s Popular Music) Part 6"));
        assertTrue(VeloraEditorialFeed.genericCollection("78rpm Collection (1920s 1930s Popular Music) Part JP2"));
        assertFalse(VeloraEditorialFeed.genericCollection("Old Town Music"));
        assertFalse(VeloraEditorialFeed.genericCollection("Collection of Dreams"));
        assertEquals(2,VeloraEditorialFeed.distinct(Arrays.asList(
                track("x","Night Dancing","DJ Meros",""),
                track("y","Night Dancing (Remix)","DJ Meros",""))).size());
    }
}
