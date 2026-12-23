package app.aryanzz.music;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import static org.junit.Assert.*;

public class AudiusCreatorSearchTest {
    private JSONObject artist(String id, String name, String handle, boolean verified) throws Exception {
        return new JSONObject().put("id", id).put("name", name).put("handle", handle).put("is_verified", verified);
    }
    @Test public void picksExactVerifiedProfileAndRejectsAmbiguity() throws Exception {
        JSONObject official = artist("Mw4aj", "Reikko", "rrreikko", true);
        JSONObject other = artist("XYZ12", "Reikko", "reikko2", false);
        assertEquals("Mw4aj", AudiusSource.selectCreator(new JSONArray().put(other).put(official), "Reikko").id);
        assertNull(AudiusSource.selectCreator(new JSONArray().put(other).put(artist("XYZ13","Reikko","other",false)), "Reikko"));
        assertEquals("XYZ12", AudiusSource.selectCreator(new JSONArray().put(other), "Reikko").id);
        assertNull(AudiusSource.selectCreator(new JSONArray().put(official), "Reikko remix"));
        assertNull(AudiusSource.selectCreator(new JSONArray().put(official).put(artist("XYZ15","Reikko","another",true)), "Reikko"));
    }
    @Test public void artistPagingStaysBoundToProfile() {
        AudiusSource.Creator creator = new AudiusSource.Creator("Mw4aj","Reikko","rrreikko");
        assertEquals("/users/Mw4aj/tracks?limit=12&offset=12", MusicCatalogRepository.creatorPagePath(creator,2));
        VeloraCatalogContinuation c = new VeloraCatalogContinuation();
        c.open(9,"Reikko","Reikko","all");
        c.reportAudiusPage(9,"Reikko","all",1,true,creator);
        assertEquals("Mw4aj",c.takeBatch(9,"Reikko","Reikko","all").creator.id);
        c.open(10,"Tabola Bale","Tabola Bale","all");
        c.reportAudiusPage(9,"Reikko","all",2,true,creator);
        assertNull(c.takeBatch(10,"Tabola Bale","Tabola Bale","all").creator);
    }
    @Test public void keepsTitleAndDjIntentStrict() {
        assertTrue(MusicCatalogRepository.canSearchCreator("Reikko"));
        assertFalse(MusicCatalogRepository.canSearchCreator("DJ Tabola Bale"));
        assertFalse(MusicCatalogRepository.canSearchCreator("Teh Hijau"));
        assertTrue(VeloraSearchEdition.score(VeloraSearchEdition.parse("Dillon Francis"),"Dillon Francis","Real Love (Remix)","dillonfrancis")>=0);
        assertTrue(VeloraSearchEdition.score(VeloraSearchEdition.parse("Reikko"),"Reikko","notice me","Reikko")>=0);
        assertTrue(VeloraSearchEdition.score(VeloraSearchEdition.parse("DJ Tabola Bale"),"DJ Tabola Bale","Tabola Bale","Silet Open Up")<0);
        assertFalse(VeloraSearchEdition.permitsDisplay(VeloraSearchEdition.parse("Tabola Bale"),"Tabola Bale","Tabola Bale (Remix)","DJ Test"));
    }
}
