package app.aryanzz.music;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

import java.util.List;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

/** Exercises the same Openverse JSON-to-MusicTrack adapter used by search. */
public final class OpenverseSourceTest {
    private JSONObject entry(String id) throws Exception {
        return new JSONObject().put("id", id).put("title", "Samba fixture")
                .put("creator", "Catalog fixture creator").put("provider", "Fixture archive")
                .put("category", "music").put("url", "https://audio.example.org/full.mp3")
                .put("foreign_landing_url", "https://audio.example.org/fixture")
                .put("license", "by-sa").put("license_version", "3.0")
                .put("license_url", "https://creativecommons.org/licenses/by-sa/3.0/")
                .put("attribution", "Fixture creator (CC BY-SA 3.0)");
    }

    @Test public void scopeIncludesOnlyAppAuthorizedOpenCatalogAdapters() {
        assertEquals("by,by-sa,cc0,pdm", OpenverseMusicContract.LICENSE_FILTER);
        assertTrue(OpenverseMusicContract.isOpenCatalogSource("openverse"));
        assertTrue(OpenverseMusicContract.isOpenCatalogSource("wikimedia_commons"));
        assertTrue(OpenverseMusicContract.isOpenCatalogSource("internet_archive"));
        assertTrue(OpenverseMusicContract.isOpenCatalogSource("ccmixter"));
        assertTrue(OpenverseMusicContract.isOpenCatalogSource("funkwhale"));
        assertTrue(OpenverseMusicContract.isOpenCatalogSource("jamendo"));
        assertTrue(OpenverseMusicContract.isOpenCatalogSource("audius"));
        assertFalse(OpenverseMusicContract.isOpenCatalogSource("apple_catalog"));
        assertFalse(OpenverseMusicContract.isOpenCatalogSource(null));
        assertEquals(0L, OpenverseMusicContract.durationMs(Double.POSITIVE_INFINITY));
    }

    @Test public void preservesMillisecondsAndAttributionAndFiltersUnsupportedLicense() throws Exception {
        JSONArray items = new JSONArray()
                .put(entry("milliseconds").put("duration", 102000))
                .put(entry("absent"))
                .put(entry("nonNumber").put("duration", "unknown"))
                .put(entry("negative").put("duration", -1000))
                .put(entry("nc").put("license", "by-nc-sa")
                        .put("license_url", "https://creativecommons.org/licenses/by-nc-sa/3.0/"))
                .put(entry("mismatch").put("license", "by-sa")
                        .put("license_url", "https://creativecommons.org/licenses/by-nd/3.0/"))
                .put(entry("notMusic").put("category", "podcast"))
                .put(entry("pdm").put("license", "pdm").put("license_version", "1.0")
                        .put("license_url", "https://creativecommons.org/publicdomain/mark/1.0/"));
        List<MusicTrack> result = OpenverseSource.parseResults(new JSONObject().put("results", items).toString(), 20);
        assertEquals(5, result.size());
        MusicTrack first = result.get(0);
        assertEquals(102000L, first.durationMs);
        assertEquals("Catalog fixture creator", first.artist);
        assertEquals("CC BY-SA 3.0", first.license);
        assertEquals("Fixture archive", first.provider);
        assertEquals("Fixture creator (CC BY-SA 3.0)", first.attribution);
        assertEquals(0L, result.get(1).durationMs);
        assertEquals(0L, result.get(2).durationMs);
        assertEquals(0L, result.get(3).durationMs);
        assertEquals("pdm", result.get(4).id);
        assertEquals("Public Domain 1.0", result.get(4).license);
    }
    @Test public void indexedJamendoRequiresExactTrackIdentityAndFullMediaRoute() throws Exception {
        JSONObject verified = entry("jamendo-fixture")
                .put("title", "Night Dancing Remix")
                .put("provider", "jamendo")
                .put("duration", 255000)
                .put("url", "https://prod-1.storage.jamendo.com/?trackid=1463201&format=mp32")
                .put("foreign_landing_url", "https://www.jamendo.com/track/1463201");
        MusicTrack track = OpenverseSource.parseResults(new JSONObject().put("results",
                new JSONArray().put(verified)).toString(), 1).get(0);
        assertTrue(MusicCatalogRepository.isIndexedJamendo(track));
        JSONObject wrong = new JSONObject(verified.toString()).put("url",
                "https://prod-1.storage.jamendo.com/?trackid=123&format=mp32");
        assertFalse(MusicCatalogRepository.isIndexedJamendo(OpenverseSource.parseResults(
                new JSONObject().put("results", new JSONArray().put(wrong)).toString(), 1).get(0)));
        JSONObject preview = new JSONObject(verified.toString()).put("title", "Night Dancing [Preview]");
        assertFalse(MusicCatalogRepository.isIndexedJamendo(OpenverseSource.parseResults(
                new JSONObject().put("results", new JSONArray().put(preview)).toString(), 1).get(0)));
    }
    @org.junit.Test
    public void recognizesOnlyFunkwhaleTrackLicenseIdentifiersThatPermitReuse() {
        assertEquals("https://creativecommons.org/publicdomain/zero/1.0/",
                OpenverseMusicContract.funkwhaleTrackLicenseUrl("cc0-1.0"));
        assertEquals("https://creativecommons.org/licenses/by-sa/4.0/",
                OpenverseMusicContract.funkwhaleTrackLicenseUrl("cc-by-sa-4.0"));
        for (String unsupported : new String[]{null, "", "cc-by-nc-4.0", "cc-by-nd-4.0",
                "unknown", "all-rights-reserved"}) {
            assertEquals("", OpenverseMusicContract.funkwhaleTrackLicenseUrl(unsupported));
        }
    }

    @org.junit.Test
    public void requiresExplicitReusableTrackLicense() {
        assertEquals("https://creativecommons.org/licenses/by-sa/4.0/",
                OpenverseMusicContract.reusableLicenseUrl("http://creativecommons.org/licenses/by-sa/4.0/"));
        assertEquals("https://creativecommons.org/publicdomain/zero/1.0/",
                OpenverseMusicContract.reusableLicenseUrl("https://www.creativecommons.org/publicdomain/zero/1.0/"));
        assertEquals("https://creativecommons.org/licenses/by/2.5/",
                OpenverseMusicContract.reusableLicenseUrl("http://creativecommons.org/licenses/by/2.5/"));
        for (String invalid : new String[]{"", "CC BY", "https://creativecommons.org/licenses/by-nc/4.0/",
                "https://creativecommons.org/licenses/by-nd/4.0/",
                "https://creativecommons.org.example/licenses/by/4.0/"}) {
            assertEquals("", OpenverseMusicContract.reusableLicenseUrl(invalid));
        }
    }
}
