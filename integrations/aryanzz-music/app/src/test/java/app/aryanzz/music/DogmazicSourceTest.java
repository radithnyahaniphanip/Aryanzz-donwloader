package app.aryanzz.music;
import org.junit.Test;
import java.util.*;
import static org.junit.Assert.*;

public class DogmazicSourceTest {
    static final String PAGE="https://play.dogmazic.net/song.php?action=show_song&song_id=771";
    static final String LICENSE="http://creativecommons.org/licenses/by/2.0/fr/deed.fr";
    static final String AUDIO="https://play.dogmazic.net/play/type/song/oid/771/uid/-1/name/Hiphop%20domain%20-%20Freak%20hop%20-Pakupaku-.mp3";
    String row(String url,String license,String title) {
        return "<tr><td class='cel_song'><a href='"+url+"'>"+title+"</a></td>"+
            "<td class='cel_artist'>Hiphop domain</td><td class='cel_album'>LoFi shop</td>"+
            "<td class='cel_time'>3:56</td><td class='cel_license'><a href='"+license+"'>CC</a></td></tr>";
    }
    @Test public void exactPublicLicensedAudio() {
        List<DogmazicSource.Candidate> rows=DogmazicSource.parseSearch("<table>"+
                row(PAGE,LICENSE,"Freak hop (Pakupaku)")+
                row(PAGE.replace("771","781"),"https://creativecommons.org/licenses/by-nc-nd/2.0/","Freak hop (Remix)")+
                "</table>","Freak hop (Pakupaku)");
        assertEquals(1,rows.size());
        MusicTrack track=DogmazicSource.parseDetails(rows.get(0),"<a href='"+LICENSE+"'>License</a><a href='"+AUDIO+"'>Lien</a>");
        assertNotNull(track);assertEquals("dogmazic:771",track.key());assertEquals(236000,track.durationMs);
        assertEquals("Hiphop domain",track.artist);assertEquals(AUDIO,track.streamUrl);
        assertTrue(DogmazicSource.safeTrack(track));assertFalse(track.downloadable);
        assertEquals("Hiphop domain",VeloraByline.trustedArtist(track.artist,track.source,track.provider,track.title,track.license));
        assertNull(DogmazicSource.parseDetails(rows.get(0),"<a href='"+AUDIO+"'>Lien</a>"));
        assertNull(DogmazicSource.parseDetails(rows.get(0),"<a href='"+LICENSE+"'>License</a><a href='"+AUDIO.replace("oid/771","oid/781")+"'>Lien</a>"));
    }
    @Test public void rejectsPrivatePreviewOrForeignLinks() {
        assertFalse(DogmazicSource.guestAudio("771",AUDIO.replace("uid/-1","uid/12")));
        assertFalse(DogmazicSource.guestAudio("771",AUDIO.replace("play.dogmazic.net","evil.test")));
        assertFalse(DogmazicSource.guestAudio("771",AUDIO+"?auth=something"));
        assertFalse(DogmazicSource.guestAudio("771",AUDIO.replace(".mp3","/preview.mp3")));
        assertTrue(DogmazicSource.parseSearch("<table>"+row(PAGE,"https://creativecommons.org/licenses/by-nc/4.0/","Freak hop")+"</table>","Freak hop").isEmpty());
        assertEquals(0,DogmazicSource.durationMs("3:99"));
    }
}
