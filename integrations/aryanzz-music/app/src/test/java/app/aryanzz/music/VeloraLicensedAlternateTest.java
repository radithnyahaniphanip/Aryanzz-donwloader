package app.aryanzz.music;
import org.junit.Test;
import static org.junit.Assert.*;
public class VeloraLicensedAlternateTest {
    private MusicTrack track(String title,String artist,String license){
        return new MusicTrack("variant",title,artist,"","","https://public.example/song.mp3","dogmazic","",180000L,false,
                "Dogmazic","CC",license,"credit");
    }
    @Test public void unqualifiedTitleCanMatchLicensedAlternativeAndKeepRealArtist(){
        String cc="https://creativecommons.org/licenses/by/4.0/";
        MusicTrack cover=track("Tabola Bale (Acoustic Cover)","Cover Artist",cc);
        assertTrue(VeloraTitleDirectory.matchesKnownTrack("Tabola Bale",cover));
        assertTrue(VeloraTitleDirectory.matchesKnownTrack("Teh Hijau",track("Teh Hijau","Another Creator",cc)));
        assertFalse(VeloraTitleDirectory.matchesKnownTrack("Tabola Bale asli",cover));
        assertFalse(VeloraTitleDirectory.matchesKnownTrack("Tabola Bale Silet Open Up",cover));
        assertFalse(VeloraTitleDirectory.matchesKnownTrack("Tabola Bale",track("TABOLA BALE - Silet Open Up","Reuploader","")));
        assertFalse(VeloraTitleDirectory.matchesKnownTrack("Tabola Bale",track("Other Song","Cover Artist",cc)));
        assertTrue(MusicCatalogRepository.canSearchAlternates("Tabola Bale"));
        assertTrue(MusicCatalogRepository.canSearchAlternates("Teh Hijau"));
        assertFalse(MusicCatalogRepository.canSearchAlternates("DJ Tabola Bale"));
        assertFalse(MusicCatalogRepository.canSearchAlternates("Tabola Bale asli"));
    }
}