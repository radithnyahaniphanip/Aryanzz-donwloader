package app.aryanzz.music;

import org.junit.Test;
import static org.junit.Assert.*;

public class VeloraScrobblePolicyTest {
    @Test public void thresholdRejectsShortUnknownAndBoundsLongTracks(){
        assertEquals(Long.MAX_VALUE,VeloraScrobblePolicy.threshold(-1));
        assertEquals(Long.MAX_VALUE,VeloraScrobblePolicy.threshold(30000));
        assertEquals(15001,VeloraScrobblePolicy.threshold(30001));
        assertEquals(90000,VeloraScrobblePolicy.threshold(180000));
        assertEquals(240000,VeloraScrobblePolicy.threshold(600000));
        assertEquals(240000,VeloraScrobblePolicy.threshold(Long.MAX_VALUE));
    }
    @Test public void countsOnlyBoundedListeningIntervals(){
        assertEquals(5000,VeloraScrobblePolicy.add(0,5000));
        assertEquals(5000,VeloraScrobblePolicy.add(5000,-1));
        assertEquals(5000,VeloraScrobblePolicy.add(5000,60000));
        assertEquals(240000,VeloraScrobblePolicy.add(238000,5000));
    }
    @Test public void requiresUsableMusicMetadataAndExcludesNonMusic(){
        assertTrue(VeloraScrobblePolicy.metadata("Artist","Title"));
        assertFalse(VeloraScrobblePolicy.metadata("Unknown artist","Song"));
        assertFalse(VeloraScrobblePolicy.metadata("Artist","Untitled"));
        assertFalse(VeloraScrobblePolicy.metadata(null,"Song"));
        assertTrue(VeloraScrobblePolicy.allowedSource("local:abc"));
        assertTrue(VeloraScrobblePolicy.allowedSource("audius:abc"));
        assertFalse(VeloraScrobblePolicy.allowedSource("podcast:abc"));
        assertFalse(VeloraScrobblePolicy.allowedSource("lirava_radio:abc"));
        assertFalse(VeloraScrobblePolicy.allowedSource("lirava-radio:rp-0"));
        assertFalse(VeloraScrobblePolicy.allowedSource("apple_catalog:abc"));
    }
}
