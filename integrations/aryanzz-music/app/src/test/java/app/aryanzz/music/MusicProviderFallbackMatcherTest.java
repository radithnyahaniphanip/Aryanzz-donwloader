package app.aryanzz.music;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public final class MusicProviderFallbackMatcherTest {
    @Test
    public void matchesExactTitleArtistAndCompatibleDuration() {
        assertTrue(MusicProviderFallbackMatcher.matchesIdentity(
                "Tabola Bale", "Silet Open Up", 186_000L,
                "TABOLA BALE", "Silet Open Up", 190_000L));
    }

    @Test
    public void normalizesUnicodeAndFeaturedCredits() {
        assertTrue(MusicProviderFallbackMatcher.matchesIdentity(
                "Café del Mar (feat. Guest)", "Beyoncé feat. Guest", 0L,
                "Cafe del Mar", "Beyonce", 0L));
    }

    @Test
    public void rejectsSubstringArtistMatches() {
        assertFalse(MusicProviderFallbackMatcher.matchesIdentity(
                "Home", "The Weeknd", 210_000L,
                "Home", "Week", 210_000L));
    }

    @Test
    public void rejectsDifferentArtistsEvenWhenTitleMatches() {
        assertFalse(MusicProviderFallbackMatcher.matchesIdentity(
                "Samba par ici", "Rebonnat Mostha", 180_000L,
                "Samba par ici", "Another Artist", 180_000L));
    }

    @Test
    public void rejectsDifferentRecordingEditOrRemix() {
        assertFalse(MusicProviderFallbackMatcher.matchesIdentity(
                "Tabola Bale", "Silet Open Up", 186_000L,
                "Tabola Bale Remix", "Silet Open Up", 186_000L));
    }

    @Test
    public void rejectsDurationMismatchBeyondTwelveSeconds() {
        assertFalse(MusicProviderFallbackMatcher.matchesIdentity(
                "Song", "Artist", 180_000L,
                "Song", "Artist", 193_000L));
    }

    @Test
    public void allowsUnknownDurationButNeverUnknownArtist() {
        assertTrue(MusicProviderFallbackMatcher.matchesIdentity(
                "Song", "Artist", 180_000L,
                "Song", "Artist", 0L));
        assertFalse(MusicProviderFallbackMatcher.matchesIdentity(
                "Song", "Unknown Artist", 180_000L,
                "Song", "Unknown Artist", 180_000L));
    }
}
