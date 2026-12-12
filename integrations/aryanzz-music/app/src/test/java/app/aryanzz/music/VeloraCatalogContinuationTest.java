package app.aryanzz.music;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class VeloraCatalogContinuationTest {
    @Test public void oneAdditionalPageAndOnlyForTheSubmittedQueryAndScope() {
        VeloraCatalogContinuation paging = new VeloraCatalogContinuation();
        paging.open(32, "dj tema", "tema remix", "all");
        assertTrue(paging.available(32, "dj tema", "dj tema", "all"));
        assertFalse(paging.available(33, "dj tema", "dj tema", "all"));
        assertFalse(paging.available(32, "dj tema", "new title", "all"));
        assertFalse(paging.available(32, "dj tema", "dj tema", "local"));
        assertEquals("", paging.take(31, "dj tema", "dj tema", "all"));
        assertEquals("tema remix", paging.take(32, "dj tema", "dj tema", "all"));
        assertEquals(2, paging.lastTakenPage());
        for (int page = 3; page <= VeloraCatalogContinuation.maxPage(); page++) {
            assertEquals("tema remix", paging.take(32, "dj tema", "dj tema", "all"));
            assertEquals(page, paging.lastTakenPage());
        }
        assertEquals("", paging.take(32, "dj tema", "dj tema", "all"));
        paging.open(33, "judul lain", "judul lain", "all");
        assertEquals("", paging.take(32, "dj tema", "dj tema", "all"));
        assertEquals("judul lain", paging.take(33, "judul lain", "judul lain", "all"));
        paging.clear();
        assertFalse(paging.available(33, "judul lain", "judul lain", "all"));
        assertFalse(VeloraCatalogContinuation.validPage(0));
        assertTrue(VeloraCatalogContinuation.validPage(1));
        assertTrue(VeloraCatalogContinuation.validPage(2));
        assertFalse(VeloraCatalogContinuation.validPage(VeloraCatalogContinuation.maxPage() + 1));
    }

    @Test public void urlDuplicatePrefersTheSameSourceAndTrackRegardlessOfArrivalOrder() {
        assertTrue(VeloraCatalogContinuation.preferDuplicate("audius:1", 1, "openverse:1", 4));
        assertFalse(VeloraCatalogContinuation.preferDuplicate("openverse:1", 4, "audius:1", 1));
        assertTrue(VeloraCatalogContinuation.preferDuplicate("ccmixter:a", 3, "ccmixter:b", 3));
        assertFalse(VeloraCatalogContinuation.preferDuplicate("ccmixter:b", 3, "ccmixter:a", 3));
        assertFalse(VeloraCatalogContinuation.preferDuplicate("ccmixter:a", 3, "ccmixter:a", 3));
    }

    @Test public void secondPageMustKeepEditionRules() {
        String originalQuery = "Tema Pesisir";
        String djQuery = "DJ Tema Pesisir";
        VeloraSearchEdition.Search original = VeloraSearchEdition.parse(originalQuery);
        VeloraSearchEdition.Search dj = VeloraSearchEdition.parse(djQuery);
        assertTrue(VeloraSearchEdition.permitsDisplay(original, originalQuery, "Tema Pesisir", "Kreator"));
        assertFalse(VeloraSearchEdition.permitsDisplay(original, originalQuery, "Tema Pesisir (DJ Mix)", "Kreator"));
        assertTrue(VeloraSearchEdition.permitsDisplay(dj, djQuery, "Tema Pesisir (DJ Mix)", "Kreator"));
        assertFalse(VeloraSearchEdition.permitsDisplay(dj, djQuery, "Tema Pesisir", "Kreator"));
        assertFalse(VeloraSearchEdition.permitsDisplay(dj, djQuery, "Tema Pegunungan (DJ Mix)", "Kreator"));
    }
    @Test public void djDiscoveryExpandsVariantsWithoutChangingExplicitOriginalIntent(){
        assertTrue(VeloraSearchEdition.discoveryVariants("DJ").contains("DJ jedag jedug"));
        assertTrue(VeloraSearchEdition.discoveryVariants("Tabola Bale").contains("Tabola Bale koplo"));
        assertTrue(VeloraSearchEdition.discoveryVariants("Tabola Bale original").isEmpty());
        assertTrue(VeloraSearchEdition.discoveryScore(VeloraSearchEdition.parse("DJ Tabola Bale"),"DJ Tabola Bale","DJ Tabola Bale Jedag Jedug","Fixture")>=0);
        assertEquals(-1,VeloraSearchEdition.discoveryScore(VeloraSearchEdition.parse("DJ Tabola Bale"),"DJ Tabola Bale","DJ Other Song Jedag Jedug","Fixture"));
    }

    @Test public void liravaAudiusPagesDoNotSkipUnprobedProviderEntries() throws Exception {
        assertTrue(MusicCatalogRepository.audiusLiravaPagePath("DJ contoh",1).contains("limit=50&offset=0"));
        assertTrue(MusicCatalogRepository.audiusLiravaPagePath("DJ contoh",2).contains("limit=50&offset=50"));
        assertTrue(MusicCatalogRepository.audiusLiravaPagePath("DJ contoh",20).contains("limit=50&offset=950"));
        assertEquals("",MusicCatalogRepository.audiusLiravaPagePath("DJ contoh",21));
    }
}
