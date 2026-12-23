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
        assertEquals("", paging.take(32, "dj tema", "dj tema", "all"));
        paging.open(33, "judul lain", "judul lain", "all");
        assertEquals("", paging.take(32, "dj tema", "dj tema", "all"));
        assertEquals("judul lain", paging.take(33, "judul lain", "judul lain", "all"));
        paging.clear();
        assertFalse(paging.available(33, "judul lain", "judul lain", "all"));
        assertFalse(VeloraCatalogContinuation.validPage(0));
        assertTrue(VeloraCatalogContinuation.validPage(1));
        assertTrue(VeloraCatalogContinuation.validPage(2));
        assertFalse(VeloraCatalogContinuation.validPage(3));
    }

    @Test public void audiusMultiplePagesContinueUntilProviderExhaustion() {
        VeloraCatalogContinuation p = new VeloraCatalogContinuation();
        p.open(7, "deadmau5", "deadmau5", "all");
        p.reportAudiusPage(7, "deadmau5", "all", 1, true);
        VeloraCatalogContinuation.Batch first = p.takeBatch(7, "deadmau5", "deadmau5", "all");
        assertTrue(first.otherSources);
        assertEquals(2, first.audiusPage);
        assertFalse(p.available(7, "deadmau5", "deadmau5", "all"));
        p.reportAudiusPage(6, "deadmau5", "all", 2, true);
        p.reportAudiusPage(7, "deadmau5", "all", 1, true);
        assertFalse(p.available(7, "deadmau5", "deadmau5", "all"));
        p.reportAudiusPage(7, "deadmau5", "all", 2, true);
        VeloraCatalogContinuation.Batch second = p.takeBatch(7, "deadmau5", "deadmau5", "all");
        assertFalse(second.otherSources);
        assertEquals(3, second.audiusPage);
        p.reportAudiusPage(7, "deadmau5", "all", 3, false);
        assertFalse(p.available(7, "deadmau5", "deadmau5", "all"));
        p.open(8, "another", "another", "all");
        p.reportAudiusPage(7, "deadmau5", "all", 3, true);
        assertEquals(0, p.takeBatch(8, "another", "another", "all").audiusPage);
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
}
