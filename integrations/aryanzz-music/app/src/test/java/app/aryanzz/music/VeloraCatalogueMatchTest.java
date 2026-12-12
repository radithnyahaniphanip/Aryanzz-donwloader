package app.aryanzz.music;
import org.junit.Test;
import static org.junit.Assert.*;
public class VeloraCatalogueMatchTest {
    private static MusicTrack track(String title,String artist,long duration) {
        return new MusicTrack("fixture",title,artist,"","","","audius","",duration,false);
    }
    @Test public void matchesTitleArtistAndDuration() {
        assertTrue(VeloraCatalogueMatch.sameRecordingMetadata(track("Tabola Bale","Example Artist",180000),track("TABOLA BALE","Example Artist",181000)));
    }
    @Test public void rejectsWrongArtistRemixPreviewOrUnknownDuration() {
        MusicTrack reference=track("Tabola Bale","Example Artist",180000);
        assertFalse(VeloraCatalogueMatch.sameRecordingMetadata(reference,track("Tabola Bale","Other Artist",180000)));
        assertFalse(VeloraCatalogueMatch.sameRecordingMetadata(reference,track("Tabola Bale Remix","Example Artist",180000)));
        assertFalse(VeloraCatalogueMatch.sameRecordingMetadata(reference,track("Tabola Bale","Example Artist",30000)));
        assertFalse(VeloraCatalogueMatch.sameRecordingMetadata(reference,track("Tabola Bale","Example Artist",0)));
    }
}
