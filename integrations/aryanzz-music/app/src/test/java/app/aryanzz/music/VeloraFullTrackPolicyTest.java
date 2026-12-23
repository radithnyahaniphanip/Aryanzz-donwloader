package app.aryanzz.music;

import org.junit.Test;
import static org.junit.Assert.*;

public final class VeloraFullTrackPolicyTest {
    @Test public void rejectsLabeledExcerptsEvenWhenLongerThan30Seconds() {
        assertTrue(VeloraFullTrackPolicy.isClip("DJ Saturn (Amapiano Remix)PREVIEW"));
        assertTrue(VeloraFullTrackPolicy.isClip("Rindu - Cuplikan"));
        assertTrue(VeloraFullTrackPolicy.isClip("Track [TEASER]"));
        assertFalse(VeloraFullTrackPolicy.isClip("Full Mix"));
        assertFalse(VeloraFullTrackPolicy.isClip("Sampled Memories"));
    }
    @Test public void knownArtistAndFileMetadataAreNotInterchangeable() {
        assertFalse(VeloraTitleDirectory.matchesKnownIntent("Teh Hijau","Teh Hijau","Arif Project"));
        assertTrue(VeloraTitleDirectory.matchesKnownIntent("Teh Hijau","Teh Hijau","Tulus"));
        assertFalse(VeloraTitleDirectory.matchesKnownIntent("Tulus","Tulus","Radja"));
        assertTrue(VeloraTitleDirectory.matchesKnownIntent("Tulus","Teh Hijau","Tulus"));
        assertTrue(VeloraFullTrackPolicy.isUnreliableUpload("Song (MP3_160K)","User"));
        assertTrue(VeloraFullTrackPolicy.isUnreliableUpload("Song","person@example.com"));
        assertFalse(VeloraFullTrackPolicy.isUnreliableUpload("Original Track","Artist"));
    }
    @Test public void worldGenresUseExplicitCountryOrGenreEvidence() {
        assertEquals("brazilian funk remix", MusicSearchRelevance.providerQuery("DJ funk brasileiro"));
        assertEquals("thai pop remix", MusicSearchRelevance.providerQuery("DJ เพลงไทย"));
        assertTrue(MusicSearchRelevance.isEvidencePreset("DJ arabic pop"));
        assertEquals(-1, MusicSearchRelevance.score("DJ brazilian funk", "Unrelated (Remix)", "Artist"));
    }
}
