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
    @Test public void duplicateUploadsKeepOtherArtistsAndProviders() {
        MusicTrack a = new MusicTrack("a","Example Song - Artist","Uploader","","","url","audius","",180000,false);
        MusicTrack b = new MusicTrack("b","Example Song - Artist","Uploader","","","url","audius","",181000,false);
        MusicTrack cover = new MusicTrack("c","Example Song - Artist","Other singer","","","url","audius","",181000,false);
        MusicTrack longer = new MusicTrack("d","Example Song - Artist","Uploader","","","url","audius","",184000,false);
        MusicTrack otherProvider = new MusicTrack("e","Example Song - Artist","Uploader","","","url","funkwhale","",180000,false);
        assertTrue(VeloraCatalogueMatch.sameProviderDuplicate(a,b));
        assertFalse(VeloraCatalogueMatch.sameProviderDuplicate(a,cover));
        assertFalse(VeloraCatalogueMatch.sameProviderDuplicate(a,longer));
        assertFalse(VeloraCatalogueMatch.sameProviderDuplicate(a,otherProvider));
    }

    @Test public void referenceLyricsNeverBorrowRecordingTimestamps() {
        MusicTrack upload = new MusicTrack("a","Teh Hijau - Tulus","Arif Project","","","url","audius","",180000,false);
        MusicTrack ref = VeloraCatalogueMatch.explicitLyricsReference(upload);
        assertNotNull(ref);
        assertEquals("Teh Hijau",ref.title);
        assertEquals("Tulus",ref.artist);
        assertEquals("Arif Project",upload.artist);
        assertEquals(0L,ref.durationMs);
        LyricsSource.LyricsResult fixture = new LyricsSource.LyricsResult("Teh Hijau","Tulus",
                "[00:01.00]Synthetic fixture text","",180000,"LRCLIB","",false,0,"provider",0L);
        LyricsSource.LyricsResult plain = LyricsSource.asReferencePlainLyrics(ref,fixture);
        assertNotNull(plain);
        assertTrue(LyricsSource.isReferencePlainLyrics(plain));
        assertEquals("Synthetic fixture text",plain.plainLyrics);
        assertEquals("",plain.syncedLyrics);
        assertTrue(plain.timedLines.isEmpty());
        LyricsSource.LyricsResult wrong = new LyricsSource.LyricsResult("Teh Hijau","Other Artist",
                "","Synthetic fixture text",180000,"LRCLIB","",false,0,"plain",0L);
        assertNull(LyricsSource.asReferencePlainLyrics(ref,wrong));
        MusicTrack remix = new MusicTrack("r","Teh Hijau - Tulus Remix","Uploader","","","url","audius","",180000,false);
        assertNull(VeloraCatalogueMatch.explicitLyricsReference(remix));
    }
    @Test public void discoverySupportsSongsDjsAndRemixesWithoutHardcodedTitles() {
        assertTrue(VeloraSearchEdition.discoveryScore(VeloraSearchEdition.parse("Contoh Lagu"),"Contoh Lagu","Contoh Lagu (Koplo Remix)","Example DJ") >= 0);
        assertTrue(VeloraSearchEdition.discoveryScore(VeloraSearchEdition.parse("DJ Contoh Lagu"),"DJ Contoh Lagu","DJ Contoh Lagu Viral 2026","Example Uploader") >= 0);
        assertTrue(VeloraSearchEdition.discoveryScore(VeloraSearchEdition.parse("DJ Example"),"DJ Example","Different Track","DJ Example") >= 0);
        assertTrue(VeloraSearchEdition.discoveryScore(VeloraSearchEdition.parse("DJ Contoh Lagu"),"DJ Contoh Lagu","DJ Another Song","Example Uploader") < 0);
        assertTrue(VeloraSearchEdition.discoveryScore(VeloraSearchEdition.parse("Contoh Lagu versi asli"),"Contoh Lagu versi asli","Contoh Lagu (Koplo Remix)","Example DJ") < 0);
        assertTrue(VeloraSearchEdition.discoveryScore(VeloraSearchEdition.parse("Contoh Lagu koplo"),"Contoh Lagu koplo","DJ Contoh Lagu Nightcore","Example DJ") < 0);
        assertTrue(VeloraSearchEdition.discoveryVariants("Contoh Lagu").contains("DJ Contoh Lagu"));
        assertTrue(VeloraSearchEdition.discoveryVariants("DJ Contoh Lagu").contains("contoh lagu"));
        assertTrue(VeloraSearchEdition.discoveryVariants("Contoh Lagu versi asli").isEmpty());
        assertTrue(VeloraSearchEdition.discoveryVariants("DJ").contains("DJ set"));
    }
    @Test public void graphicEqImportsBoundedCurveWithoutChangingOtherDspSettings() {
        int[] gains = VeloraGraphicEqImport.parse("GraphicEQ: 31 -2; 62 2; 1000 0; 16000 30");
        assertEquals(10,gains.length);
        assertEquals(-20,gains[0]);
        assertEquals(20,gains[1]);
        assertEquals(0,gains[5]);
        assertEquals(120,gains[9]);
        for (int gain : gains) assertTrue(gain >= -120 && gain <= 120);
        for (String invalid : new String[]{"Filter 1: ON PK Fc 1000 Hz", "GraphicEQ: 31 NaN; 62 0", "GraphicEQ: 31 0; 31 1", "GraphicEQ: 31 0"}) {
            try { VeloraGraphicEqImport.parse(invalid); fail("Invalid profile accepted"); }
            catch (IllegalArgumentException expected) {}
        }
    }
    @Test public void libraryGroupingSeparatesSameNamedAlbumsAndNormalizesArtist() {
        MusicTrack a=new MusicTrack("a","Song A","Example Artist","Greatest Hits","","","local","",1000,false);
        MusicTrack b=new MusicTrack("b","Song B"," example  artist ","greatest hits","","","local","",1000,false);
        MusicTrack c=new MusicTrack("c","Song C","Other Artist","Greatest Hits","","","local","",1000,false);
        assertEquals(VeloraLibraryGroups.albumKey(a),VeloraLibraryGroups.albumKey(b));
        assertFalse(VeloraLibraryGroups.albumKey(a).equals(VeloraLibraryGroups.albumKey(c)));
        assertEquals("Greatest Hits",VeloraLibraryGroups.albumLabel(a));
    }

    @Test public void weeklySleepRespectsSelectedDaysAndOnlyFiresOnce() {
        java.util.Calendar now=java.util.Calendar.getInstance(java.util.TimeZone.getTimeZone("UTC"));
        now.clear();now.set(2026,11,14,23,0,0);
        int monday=1<<(java.util.Calendar.MONDAY-1);
        assertTrue(VeloraWeeklySleep.due(now,1380,monday,""));
        assertFalse(VeloraWeeklySleep.due(now,1380,monday,VeloraWeeklySleep.dayKey(now)));
        assertFalse(VeloraWeeklySleep.due(now,1381,monday,""));
        assertFalse(VeloraWeeklySleep.due(now,1380,1<<(java.util.Calendar.SUNDAY-1),""));
        assertFalse(VeloraWeeklySleep.due(now,-1,monday,""));
        assertFalse(VeloraWeeklySleep.due(now,1380,0,""));
    }
    @Test public void podcastResumeRejectsCompletedOrInvalidPositions() {
        assertEquals(0L,PodcastStore.resumablePosition(-1,100000));
        assertEquals(0L,PodcastStore.resumablePosition(3000,100000));
        assertEquals(45000L,PodcastStore.resumablePosition(45000,100000));
        assertEquals(0L,PodcastStore.resumablePosition(95000,100000));
        assertEquals(45000L,PodcastStore.resumablePosition(45000,0));
        assertEquals(0L,PodcastStore.resumablePosition(Long.MAX_VALUE,0));
    }
    @Test public void musicAlarmSelectsNextDayAndDoesNotRepeatCurrentMinute() {
        java.util.Calendar now=java.util.Calendar.getInstance(java.util.TimeZone.getTimeZone("UTC"));
        now.clear();now.set(2026,11,14,6,59,0);
        int monday=1<<(java.util.Calendar.MONDAY-1);
        java.util.Calendar expected=(java.util.Calendar)now.clone();expected.set(java.util.Calendar.MINUTE,0);expected.set(java.util.Calendar.HOUR_OF_DAY,7);
        assertEquals(expected.getTimeInMillis(),VeloraMusicAlarm.next(now,420,monday));
        now.setTimeInMillis(expected.getTimeInMillis());
        expected.add(java.util.Calendar.DAY_OF_YEAR,7);
        assertEquals(expected.getTimeInMillis(),VeloraMusicAlarm.next(now,420,monday));
        assertEquals(0L,VeloraMusicAlarm.next(now,1440,monday));
        assertEquals(0L,VeloraMusicAlarm.next(now,420,0));
        assertEquals(0L,VeloraMusicAlarm.next(now,420,128));
    }

    @Test public void autoEqCatalogOnlyAcceptsRepositoryResultPaths() {
        assertTrue(VeloraAutoEqCatalog.validPath("results/measurement/Headphone X GraphicEQ.txt"));
        assertFalse(VeloraAutoEqCatalog.validPath("README.md"));
        assertFalse(VeloraAutoEqCatalog.validPath("results/../private"));
        assertFalse(VeloraAutoEqCatalog.validPath("results//file"));
        assertFalse(VeloraAutoEqCatalog.validPath("results/./file"));
        assertEquals("headphone x",VeloraAutoEqCatalog.normalize(" Headphone  X "));
    }
    @Test public void podcastDownloadsAcceptAudioNotWebPagesOrStreamingManifests() {
        assertTrue(MusicOfflineDownloadManager.isPodcastAudioContent("audio/mpeg","/episode"));
        assertTrue(MusicOfflineDownloadManager.isPodcastAudioContent("application/octet-stream","/episode.mp3"));
        assertTrue(MusicOfflineDownloadManager.isPodcastAudioContent("audio/mp4; charset=utf-8","/episode.m4a"));
        assertFalse(MusicOfflineDownloadManager.isPodcastAudioContent("text/html","/episode.mp3"));
        assertFalse(MusicOfflineDownloadManager.isPodcastAudioContent("application/vnd.apple.mpegurl","/episode.mp3"));
        assertFalse(MusicOfflineDownloadManager.isPodcastAudioContent("audio/x-mpegurl","/episode.m3u8"));
        assertFalse(MusicOfflineDownloadManager.isPodcastAudioContent("application/octet-stream","/unknown"));
    }
    @Test public void sharedListeningDriftIsBoundedAndPausedStateDoesNotAdvance() {
        assertTrue(VeloraListenClient.validRoom("0123456789abcdef0123456789abcdef"));
        assertFalse(VeloraListenClient.validRoom("1234"));
        assertFalse(VeloraListenClient.validHost("0123456789abcdef0123456789abcdef"));
        assertEquals(14000L,VeloraListenClient.targetPosition(10000L,2000L,2f,true,60000L));
        assertEquals(10000L,VeloraListenClient.targetPosition(10000L,2000L,2f,false,60000L));
        assertEquals(59900L,VeloraListenClient.targetPosition(59000L,2000L,1f,true,60000L));
        assertEquals(30000L,VeloraListenClient.targetPosition(10000L,100000L,1f,true,0L));
    }
}
