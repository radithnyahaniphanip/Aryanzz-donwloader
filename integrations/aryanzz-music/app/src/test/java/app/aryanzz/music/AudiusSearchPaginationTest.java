package app.aryanzz.music;

import org.junit.Test;

import static org.junit.Assert.assertEquals;

public class AudiusSearchPaginationTest {
    @Test public void sequentialPlayableSearchDoesNotSkipUnverifiedProviderPositions() throws Exception {
        assertEquals("/tracks/search?query=deadmau5&limit=12&offset=0&sort_method=relevant",
                MusicCatalogRepository.audiusPagePath("deadmau5", 1));
        assertEquals("/tracks/search?query=deadmau5&limit=12&offset=12&sort_method=relevant",
                MusicCatalogRepository.audiusPagePath("deadmau5", 2));
        assertEquals("/tracks/search?query=deadmau5&limit=12&offset=24&sort_method=relevant",
                MusicCatalogRepository.audiusPagePath("deadmau5", 3));
        assertEquals("", MusicCatalogRepository.audiusPagePath("deadmau5", 0));
        assertEquals("", MusicCatalogRepository.audiusPagePath("deadmau5", Integer.MAX_VALUE));
    }
    @Test public void nextPageUsesProviderOffsetNotVisibleResultCount() throws Exception {
        assertEquals("/tracks/search?query=DJ+Teh+Hijau&limit=20&offset=100&sort_method=relevant",
                MusicCatalogRepository.audiusNextPagePath("  DJ Teh Hijau  "));
    }

    @Test public void queryCannotOverridePageBoundsOrSelectAnotherHost() throws Exception {
        assertEquals("/tracks/search?query=house%26offset%3D0%26limit%3D1000%23%2B&limit=20&offset=100&sort_method=relevant",
                MusicCatalogRepository.audiusNextPagePath("house&offset=0&limit=1000#+"));
        assertEquals("/tracks/search?query=https%3A%2F%2Fexample.test%2F&limit=20&offset=100&sort_method=relevant",
                MusicCatalogRepository.audiusNextPagePath("https://example.test/"));
    }

    @Test public void emptyOrUnreasonablyLongQueriesDoNotFetch() throws Exception {
        assertEquals("", MusicCatalogRepository.audiusNextPagePath(null));
        assertEquals("", MusicCatalogRepository.audiusNextPagePath("    "));
        assertEquals("", MusicCatalogRepository.audiusNextPagePath("a"));
        StringBuilder longQuery = new StringBuilder();
        for (int i = 0; i < 257; i++) longQuery.append('a');
        assertEquals("", MusicCatalogRepository.audiusNextPagePath(longQuery.toString()));
        assertEquals(0, MusicCatalogRepository.searchAudiusNextPage("").size());
    }
}
