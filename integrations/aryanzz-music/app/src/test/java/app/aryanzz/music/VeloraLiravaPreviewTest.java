package app.aryanzz.music;

import androidx.media3.common.C;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import org.junit.Test;
import static org.junit.Assert.*;

public class VeloraLiravaPreviewTest {
    @Test public void radioCatalogIsFixedAndNotDownloadable() {
        assertEquals(4, VeloraLiravaRadio.stations().size());
        for (MusicTrack track : VeloraLiravaRadio.stations()) {
            assertTrue(VeloraLiravaRadio.matches(track));
            assertFalse(track.downloadable);
            assertTrue(track.streamUrl.startsWith("https://stream.radioparadise.com/"));
            MusicTrack modified = new MusicTrack(track.id,track.title,track.artist,track.album,"",
                "https://example.invalid/fake",track.source,track.sourceUrl,0,false);
            assertFalse(VeloraLiravaRadio.matches(modified));
        }
    }
    @Test public void pcmRoundTripAndClamping() {
        for(int encoding : new int[]{C.ENCODING_PCM_16BIT,C.ENCODING_PCM_24BIT,C.ENCODING_PCM_32BIT,C.ENCODING_PCM_FLOAT}) {
            for(double x : new double[]{-1,-.25,0,.25,.75,1}) {
                ByteBuffer b=ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN);
                VeloraDspProcessor.writeSample(b,encoding,x);b.flip();
                assertEquals(x,VeloraDspProcessor.readSample(b,encoding),.00004);
            }
        }
    }
    @Test public void rejectsWrongNestedMetadataAndRanksRealTiming() throws Exception {
        MusicTrack track=new MusicTrack("fixture","Example Song","Example Artist","","","url","","",180000,false);
        assertNull(LyricsSource.parseLiravaMirror(track,"{\"data\":{\"metadata\":{\"title\":\"Wrong Song\"},\"lyrics\":[{\"time\":1000,\"text\":\"sample\"}]}}"));
        assertNull(LyricsSource.parseLiravaMirror(track,"{\"metadata\":{\"duration\":240},\"plain\":\"sample\"}"));
        assertEquals(1,LyricsSource.liravaLyricsRank(LyricsSource.parseLiravaMirror(track,"{\"plain\":\"sample\"}")));
        assertEquals(2,LyricsSource.liravaLyricsRank(LyricsSource.parseLiravaMirror(track,"{\"lyrics\":[{\"time\":1000,\"text\":\"sample\"}]}")));
        assertEquals(3,LyricsSource.liravaLyricsRank(LyricsSource.parseLiravaMirror(track,"{\"lyrics\":[{\"time\":1000,\"text\":\"sample\",\"syllabus\":[{\"time\":1000,\"duration\":200,\"text\":\"sample\"}]}]}")));
    }
    @Test public void lyricsMatchAndTiming() throws Exception {
        MusicTrack track=new MusicTrack("fixture","Example Song","Example Artist","","","","url","",180000,false);
        String mismatch="{\"metadata\":{\"title\":\"Wrong Song\",\"artist\":\"Example Artist\"},\"plain\":\"sample\"}";
        assertNull(LyricsSource.parseLiravaMirror(track,mismatch));
        String invalid="{\"lyrics\":[{\"time\":99999999,\"text\":\"sample\"}]}";
        assertNull(LyricsSource.parseLiravaMirror(track,invalid));
        String valid="{\"metadata\":{\"title\":\"Example Song\",\"artist\":\"Example Artist\"},\"lyrics\":[{\"time\":1200,\"duration\":1500,\"text\":\"Sample text\"}]}";
        LyricsSource.LyricsResult result=LyricsSource.parseLiravaMirror(track,valid);
        assertNotNull(result);assertTrue(result.hasLyrics());assertFalse(result.syncedLyrics.isEmpty());
    }
}
