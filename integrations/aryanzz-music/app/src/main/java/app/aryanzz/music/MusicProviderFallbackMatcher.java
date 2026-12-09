package app.aryanzz.music;

import java.text.Normalizer;
import java.util.Locale;

/**
 * Conservative identity gate for cross-provider playback fallback.
 * This is an original Velora adapter contract: it does not copy provider code.
 */
public final class MusicProviderFallbackMatcher {
    private static final long MAX_DURATION_DELTA_MS = 12_000L;

    private MusicProviderFallbackMatcher() {}

    public static boolean matches(MusicTrack original, MusicTrack candidate) {
        if (original == null || candidate == null) return false;
        if (original.source == null || candidate.source == null
                || original.source.equals(candidate.source)) return false;
        return matchesIdentity(original.title, original.artist, original.durationMs,
                candidate.title, candidate.artist, candidate.durationMs);
    }

    static boolean matchesIdentity(String expectedTitle, String expectedArtist,
                                    long expectedDurationMs, String candidateTitle,
                                    String candidateArtist, long candidateDurationMs) {
        String wantedTitle = normalize(expectedTitle);
        String foundTitle = normalize(candidateTitle);
        String wantedArtist = normalize(expectedArtist);
        String foundArtist = normalize(candidateArtist);
        if (wantedTitle.isEmpty() || !wantedTitle.equals(foundTitle)
                || isUnknownArtist(wantedArtist) || isUnknownArtist(foundArtist)
                || !wantedArtist.equals(foundArtist)) return false;

        if (expectedDurationMs > 0L && candidateDurationMs > 0L) {
            long delta = expectedDurationMs >= candidateDurationMs
                    ? expectedDurationMs - candidateDurationMs
                    : candidateDurationMs - expectedDurationMs;
            if (delta > MAX_DURATION_DELTA_MS) return false;
        }
        return true;
    }

    private static boolean isUnknownArtist(String artist) {
        return artist == null || artist.isEmpty()
                || "unknown".equals(artist)
                || "unknown artist".equals(artist)
                || "artist unknown".equals(artist)
                || "artis tidak diketahui".equals(artist)
                || "various artists".equals(artist)
                || "n a".equals(artist)
                || "na".equals(artist);
    }

    private static String normalize(String value) {
        if (value == null) return "";
        String normalized = Normalizer.normalize(value, Normalizer.Form.NFKD)
                .replaceAll("\\p{M}+", "")
                .toLowerCase(Locale.ROOT)
                .replaceAll("\\s*\\((feat\\.?|ft\\.?)[^)]*\\)", " ")
                .replaceAll("\\s*\\[(feat\\.?|ft\\.?)[^]]*\\]", " ")
                .replaceAll("\\s+(feat\\.?|ft\\.?)\\s+.*$", " ");
        return normalized.replaceAll("[^\\p{L}\\p{N}]+", " ")
                .trim().replaceAll("\\s+", " ");
    }
}
