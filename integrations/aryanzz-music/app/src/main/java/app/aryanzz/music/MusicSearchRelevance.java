package app.aryanzz.music;

import java.text.Normalizer;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/** Provider order is not proof of relevance to a typed title or artist. */
final class MusicSearchRelevance {
    private static final Set<String> REMIX_CUES = new HashSet<>(Arrays.asList(
            "dj", "remix", "mix", "mashup", "koplo", "funkot", "breakbeat", "nightcore", "bootleg"));
    private MusicSearchRelevance() {}

    static String normalize(String input) {
        if (input == null) return "";
        return Normalizer.normalize(input, Normalizer.Form.NFKD)
                .replaceAll("\\p{M}+", "")
                .toLowerCase(Locale.ROOT)
                .replaceAll("[^\\p{L}\\p{N}]+", " ").trim();
    }

    static int score(String query, String title, String artist) {
        String q = normalize(query);
        String t = normalize(title);
        String a = normalize(artist);
        if (q.isEmpty() || t.isEmpty()) return -1;
        if (q.equals(t)) return 100;
        if (q.equals(a)) return 94;
        if ((" " + t + " ").contains(" " + q + " ")) return 90;
        if ((" " + a + " ").contains(" " + q + " ")) return 84;
        Set<String> titleWords = new HashSet<>(Arrays.asList(t.split(" ")));
        Set<String> words = new HashSet<>(titleWords);
        words.addAll(Arrays.asList(a.split(" ")));
        String[] terms = q.split(" ");
        boolean allLiteral = words.containsAll(Arrays.asList(terms));
        if (allLiteral) return titleWords.containsAll(Arrays.asList(terms)) ? 80 : 70;
        // A DJ/remix cue may use a different label (e.g. "bootleg"), but a
        // remix query still needs every core title/artist term and a real cue.
        if (terms.length > 1 && REMIX_CUES.contains(terms[0])) {
            boolean titleHasCue = titleWords.stream().anyMatch(REMIX_CUES::contains);
            if (titleHasCue && words.containsAll(Arrays.asList(terms).subList(1, terms.length)))
                return 60;
        }
        return -1;
    }
}
