package app.aryanzz.music;

import org.junit.Test;
import static org.junit.Assert.*;

public final class VeloraSearchEditionTest {
    private static int score(String q, String t, String a) {
        return VeloraSearchEdition.score(VeloraSearchEdition.parse(q), q, t, a);
    }

    @Test public void djNeedsExactCoreAndAnEvidenceBackedVersion() {
        assertTrue(score("DJ Teh Hijau", "Teh Hijau", "Tulus") < 0);
        assertTrue(score("DJ\u00a0Teh Hijau", "Teh Hijau (DJ Remix)", "Artis") >= 0);
        assertTrue(score("DJ Teh Hijau", "Teh Hijau", "DJ Stage Name") < 0);
        assertTrue(score("DJ Teh Hijau", "Teh Hijau (DJ Remix)", "Tulus") >= 0);
        assertTrue(score("DJ Teh Hijau", "Teh Hijau", "Tulus (remixed by DJ Fixture)") >= 0);
        assertTrue(score("DJ Teh Hijau", "Teh Hijau Stories (Remix)", "DJ Stage Name") < 0);
        assertTrue(score("DJ Teh Hijau", "Teh Hijau (bukan remix)", "Original") < 0);
        assertTrue(score("DJ Teh Hijau koplo", "Teh Hijau (Breakbeat Remix)", "Original") < 0);
        assertTrue(score("DJ Teh Hijau koplo", "Teh Hijau (Koplo Remix)", "Original") >= 0);
        assertTrue(score("DJ Coba - Bunga Kaca", "Bunga Kaca (Breakbeat Remix)", "DJ Coba") >= 0);
        assertTrue(score("DJ Coba - Bunga Kaca", "Bunga Kaca (Breakbeat Remix)", "DJ Lain") < 0);
    }

    @Test public void exactOriginalsDontSilentlyFallbackToEdits() {
        assertTrue(score("Bunga Kaca", "Bunga Kaca", "Artis") >= 0);
        assertTrue(score("Bunga Kaca", "Bunga Kaca (DJ Remix)", "Artis") < 0);
        assertTrue(score("Bunga Kaca", "Bunga Kaca", "DJ Stage Name") >= 0);
        assertTrue(score("versi asli Bunga Kaca", "Bunga Kaca (Original Mix)", "Artis") >= 0);
        assertTrue(score("Bunga Kaca asli", "Bunga Kaca (Koplo Remix)", "Artis") < 0);
        assertTrue(score("Bunga Kaca asli", "Bunga Kaca (Live)", "Artis") < 0);
        assertFalse(VeloraSearchEdition.parse("DJ-1000").needsDj());
        assertTrue(score("DJ-1000", "DJ-1000", "Artis") >= 0);
        assertTrue(score("DJ Dandelion Lamp", "DJ Dandelion Lamp", "Artis") < 0);
    }

    @Test public void keepsKnownArtistTitleQueriesFromPassingAsOtherRecordings() {
        for (String query : new String[] {"alan walker on my way", "On My Way Alan Walker",
                "Alan Walker – On My Way", "On My Way - Alan Walker"}) {
            assertTrue(score(query, "On My Way", "Alan Walker, Sabrina Carpenter & Farruko") > 0);
            assertTrue(score(query, "On My Way", "Via Vallen") < 0);
            assertTrue(score(query, "On My Way Alan Walker", "Via Vallen") < 0);
            assertTrue(score(query, "Alan Walker On My Way", "Via Vallen") < 0);
            assertTrue(score(query, "On My Way", "Alan Walker Tribute") < 0);
            assertFalse(VeloraSearchEdition.permitsDisplay(VeloraSearchEdition.parse(query), query,
                    "On My Way Alan Walker", "Via Vallen"));
        }
        assertTrue(score("Bunga Kaca - Rima Baru", "Bunga Kaca", "Rima Baru feat. Sahabat") > 0);
        assertTrue(score("Rima Baru Bunga Kaca", "Bunga Kaca", "Rima Baru") > 0);
        assertTrue(score("Rima Baru Bunga Kaca", "Bunga Kaca Rima Baru", "Orang Lain") < 0);
        assertTrue(score("Rima Baru - Bunga Kaca", "Bunga Kaca", "Orang Lain") < 0);
        assertTrue(score("On My Way", "On My Way", "Unrelated Artist With Same Song Title") > 0);
        assertTrue(score("On My Way", "On My Way (DJ Remix)", "Alan Walker") < 0);
    }

    @Test public void exactTitleWithRealHyphenIsNotMistakenForAnArtistQuery(){
        String q="Producers World Cup 2022 - Indonesia";
        assertTrue(score(q,q,"Alva Gracia")>0);
        assertTrue(VeloraSearchEdition.permitsDisplay(VeloraSearchEdition.parse(q),q,q,"Alva Gracia"));
        assertTrue(score("Alva Gracia - Producers World Cup 2022", "Producers World Cup 2022","Other artist")<0);
        assertTrue(score("DJ Tabola Bale","Tabola Bale","Silet Open Up")<0);
    }

    @Test public void infoGateUsesExplicitVerifiedEditionData() {
        String dj = "DJ Tabola Bale";
        assertFalse(VeloraSearchEdition.acceptsReference(VeloraSearchEdition.parse(dj), dj,
                "Tabola Bale", "Silet Open Up", "Versi asli"));
        assertTrue(VeloraSearchEdition.acceptsReference(VeloraSearchEdition.parse(dj), dj,
                "Tabola Bale", "Silet Open Up & DJ Papa", "DJ Papa"));
        String named = "tabola bale dj desa";
        assertTrue(VeloraSearchEdition.acceptsReference(VeloraSearchEdition.parse(named), named,
                "Tabola Bale", "Silet Open Up & DJ Desa", "DJ Desa Mix"));
        assertFalse(VeloraSearchEdition.acceptsReference(VeloraSearchEdition.parse("Tabola Bale"), "Tabola Bale",
                "Tabola Bale", "Silet Open Up & DJ Desa", "DJ Desa Mix"));
        assertTrue(VeloraTitleDirectory.search("dj teh hijau").isEmpty());
    }
}
