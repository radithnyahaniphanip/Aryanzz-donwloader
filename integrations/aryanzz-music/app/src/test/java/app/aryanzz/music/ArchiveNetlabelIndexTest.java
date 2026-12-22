package app.aryanzz.music;
import org.junit.Test;
import java.util.List;
import static org.junit.Assert.*;
public class ArchiveNetlabelIndexTest{
 @Test public void realIndividualSongAndArtistLookup(){
   assertTrue(ArchiveNetlabelIndex.size()>=100);
   List<MusicTrack> matches=ArchiveNetlabelIndex.search("Kota Hujan Lepas Landas");
   assertEquals(1,matches.size());
   assertEquals(1,ArchiveNetlabelIndex.search("Lepas Landas - Kota Hujan").size());
   assertEquals(1,ArchiveNetlabelIndex.search("Kota Hujan (Feat.All_Musicians)").size());
   assertTrue(ArchiveNetlabelIndex.search("Kota Hujan Artis Yang Berbeda").isEmpty());
   MusicTrack song=matches.get(0);
   assertEquals("internet_archive:hujan027-04_-_Lepas_Landas_-_Kota_Hujan_Feat.All_Musicians.mp3",song.key());
   assertEquals("Lepas Landas",song.artist);assertTrue(song.durationMs>360000);
   assertTrue(song.licenseUrl.startsWith("https://creativecommons.org/licenses/by/"));
   assertTrue(ArchiveNetlabelIndex.search("zzqxmwpb nomatch").isEmpty());
   assertTrue(ArchiveNetlabelIndex.search("Tabola Bale").isEmpty());
 }
}
