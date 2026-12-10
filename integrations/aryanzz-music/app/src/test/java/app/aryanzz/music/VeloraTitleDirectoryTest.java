package app.aryanzz.music;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotEquals;
import static org.junit.Assert.assertTrue;
import org.junit.Test;

public final class VeloraTitleDirectoryTest {
    @Test public void exactOriginalAndDjAreNotInterchanged() {
        VeloraTitleDirectory.Reference original = VeloraTitleDirectory.search("  TABOLA–BALE ").get(0);
        VeloraTitleDirectory.Reference dj = VeloraTitleDirectory.search("DJ Tabola Bale").get(0);
        assertEquals("Tabola Bale", original.title);
        assertEquals("Versi asli", original.version);
        assertEquals("DJ Papa", dj.version);
        assertTrue(dj.artist.contains("DJ Papa"));
        assertEquals("https://www.youtube.com/watch?v=F0d8JJUNkqo", original.referenceUrl);
        assertEquals("https://www.youtube.com/watch?v=UN1xdpk7gH4", dj.referenceUrl);
        assertNotEquals(original.referenceUrl, dj.referenceUrl);
        assertTrue(VeloraTitleDirectory.search("Tabola Bale PAPA ADUNG").isEmpty());
        assertEquals(2, VeloraTitleDirectory.search("DJ Tabola Bale").size());
        VeloraTitleDirectory.Reference desa = VeloraTitleDirectory.search("Tabola Bale DJ Desa Mix").get(0);
        assertEquals("DJ Desa Mix", desa.version);
        assertEquals("https://www.youtube.com/watch?v=eHBuwc6IzDg", desa.referenceUrl);
    }

    @Test public void keepsTulusAndDoesNotMakeTeaOrRemixFalseMatches() {
        VeloraTitleDirectory.Reference ref = VeloraTitleDirectory.search("tulus teh hijau").get(0);
        assertEquals("Teh Hijau", ref.title);
        assertEquals("Tulus", ref.artist);
        assertEquals("https://www.youtube.com/watch?v=zyLmavBAY7k", ref.referenceUrl);
        assertTrue(VeloraTitleDirectory.search("teh hijau remix").isEmpty());
        assertTrue(VeloraTitleDirectory.search("manfaat teh hijau").isEmpty());
        assertTrue(VeloraTitleDirectory.search("https://youtube.com/watch?v=zyLmavBAY7k").isEmpty());
        assertTrue(VeloraTitleDirectory.search(null).isEmpty());
    }
}
