package app.aryanzz.music;

import java.text.Normalizer;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/** Provider order is not proof of relevance to a typed title or artist. */
final class MusicSearchRelevance {
    private static final Set<String> REMIX_CUES = new HashSet<>(Arrays.asList(
            "dj", "remix", "mix", "mashup", "set", "edit", "koplo", "funkot", "breakbeat", "nightcore", "bootleg",
            "slowed", "sped", "rework"));
    private static final Set<String> SPECIFIC_CUES = new HashSet<>(Arrays.asList(
            "mashup", "set", "edit", "koplo", "funkot", "breakbeat", "nightcore", "bootleg", "slowed", "sped"));
    private static final Set<String> GENRE_DISCOVERY_QUERIES = new HashSet<>(Arrays.asList(
            "english hits", "english pop", "english pop hits", "us uk pop", "us uk pop hits",
            "english rock", "english rock songs", "k pop", "kpop", "j pop", "jpop", "c pop", "cpop",
            "mandopop", "cantopop", "bollywood", "bollywood hindi", "bollywood hindi songs",
            "hindi pop", "tamil", "tamil pop", "tamil pop songs", "afrobeats", "amapiano",
            "latin pop", "reggaeton", "brazilian funk", "arabic pop", "turkish pop", "turkce pop",
            "thai pop", "t pop", "vietnamese pop", "v pop", "french pop", "german pop",
            "spanish pop", "italian pop", "global edm", "global house", "global techno",
            "english dj remix", "k pop dj", "k pop dj remix", "j pop dj", "j pop dj remix",
            "c pop dj", "c pop dj remix", "bollywood dj", "bollywood dj remix",
            "afrobeats dj", "afrobeats dj remix", "amapiano dj", "amapiano dj mix",
            "latin dj", "latin dj remix", "reggaeton dj", "reggaeton dj remix",
            "arabic dj", "arabic dj remix", "brazilian funk dj", "brazilian funk dj remix",
            "global dj set", "global mashup", "global dj mashup", "house techno dj",
            "house techno dj set", "english", "english music", "english songs", "indonesia",
            "indonesian music", "lagu indonesia", "korea", "south korea", "korean music",
            "korean music k pop", "japan", "japanese music", "japanese music j pop", "china",
            "chinese music", "chinese music c pop mandopop", "india", "indian music",
            "indian music bollywood hindi tamil", "nigeria", "nigerian music",
            "nigerian music afrobeats", "south africa", "south african music",
            "south african music amapiano", "brazil", "brazilian music",
            "brazilian music brazilian funk", "mexico", "mexican music", "mexican music latin pop",
            "arab", "arabic music", "arabic music arabic pop", "turkey", "turkish music",
            "turkish music turkce pop", "thailand", "thai music", "thai music t pop",
            "vietnam", "vietnamese music", "vietnamese music v pop", "france", "french music",
            "french music french pop", "germany", "german music", "german music german pop",
            "spain", "spanish music", "spanish music spanish pop", "italy", "italian music",
            "italian music italian pop", "world music", "world music global pop", "global pop"));
    private MusicSearchRelevance() {}

    static String normalize(String input) {
        if (input == null) return "";
        // Latin accents can be optional for search, but script marks such as
        // Indic vowel signs and Japanese dakuten change the words themselves.
        String latinFolded = Normalizer.normalize(input, Normalizer.Form.NFKD)
                .replaceAll("(\\p{IsLatin})\\p{M}+", "$1");
        return Normalizer.normalize(latinFolded, Normalizer.Form.NFKC)
                .toLowerCase(Locale.ROOT).replaceAll("[^\\p{L}\\p{M}\\p{N}]+", " ").trim();
    }

    private static Set<String> words(String normalized) {
        return new HashSet<>(Arrays.asList(normalized.split(" ")));
    }

    private static boolean phrase(String haystack, String needle) {
        return !needle.isEmpty() && (" " + haystack + " ").contains(" " + needle + " ");
    }

    static boolean isBroadRemixQuery(String query) {
        String q = normalize(query);
        return q.equals("dj") || q.equals("remix") || q.equals("mix") || q.equals("mashup")
                || q.equals("dj remix") || q.equals("dj mix") || q.equals("dj set")
                || q.equals("dj mashup");
    }

    static boolean isGenreDiscoveryQuery(String query) {
        return GENRE_DISCOVERY_QUERIES.contains(normalize(query));
    }

    static boolean requestsRemix(String query) {
        String normalized = normalize(query);
        String[] terms = normalized.split(" ");
        return isBroadRemixQuery(normalized) || terms.length > 1 && (REMIX_CUES.contains(terms[0])
                || REMIX_CUES.contains(terms[terms.length - 1])
                || terms[terms.length - 1].equals("up") && terms[terms.length - 2].equals("sped")
                || terms[terms.length - 1].equals("down") && terms[terms.length - 2].equals("slowed"));
    }

    static String remixCore(String query) {
        String q = normalize(query);
        if (!requestsRemix(q)) return q;
        String[] terms = q.split(" ");
        int start = 0, end = terms.length;
        while (start < end && REMIX_CUES.contains(terms[start])) start++;
        if (end - start > 1 && ((terms[end - 1].equals("up") && terms[end - 2].equals("sped"))
                || (terms[end - 1].equals("down") && terms[end - 2].equals("slowed")))) end--;
        while (end > start && REMIX_CUES.contains(terms[end - 1])) end--;
        StringBuilder core = new StringBuilder();
        for (int i = start; i < end; i++) {
            if (core.length() > 0) core.append(' ');
            core.append(terms[i]);
        }
        return core.toString();
    }

    static boolean requiresIndonesianTitleEvidence(String query) {
        String q = normalize(query);
        return q.equals("pop indonesia") || q.equals("lagu indonesia")
                || q.equals("lagu viral indonesia") || q.equals("lagu indonesia viral");
    }

    static int score(String query, String title, String artist) {
        String q = normalize(query);
        String t = normalize(title);
        String a = normalize(artist);
        if (q.isEmpty() || t.isEmpty()) return -1;
        if (q.equals(t)) return 100;
        // MusicTrack has no verified locale/genre field; these discovery presets
        // can use explicit title evidence only, not a split artist/title guess.
        if (requiresIndonesianTitleEvidence(q)) {
            if (q.equals("pop indonesia"))
                return phrase(t, q) || phrase(t, "indonesian pop") ? 90 : -1;
            if (q.equals("lagu indonesia"))
                return phrase(t, q) || phrase(t, "indonesian song") || phrase(t, "indonesian songs") ? 90 : -1;
            return (phrase(t, "lagu viral indonesia") || phrase(t, "lagu indonesia viral")) ? 90 : -1;
        }
        if (q.equals(a)) return 94;
        if (isBroadRemixQuery(q)) {
            Set<String> titleWords = words(t);
            boolean titleHasRemixCue = titleWords.stream().anyMatch(REMIX_CUES::contains);
            boolean artistIsDj = words(a).contains("dj");
            if (q.equals("dj")) return titleHasRemixCue || titleWords.contains("dj") || artistIsDj ? 72 : -1;
            if (q.equals("dj mashup")) return titleWords.contains("mashup") ? 72 : -1;
            if (q.equals("dj set")) return titleWords.contains("set") || titleHasRemixCue ? 72 : -1;
            return titleHasRemixCue ? 72 : -1;
        }
        if (requestsRemix(q)) {
            // An explicitly named DJ is an artist, not a version. Only
            // infer that interpretation when the user separates artist/title.
            String[] pair = query.split("\\s+[-–—]\\s+", 2);
            if (pair.length == 2
                    && ((normalize(pair[0]).equals(a) && normalize(pair[1]).equals(t))
                    || (normalize(pair[1]).equals(a) && normalize(pair[0]).equals(t)))) return 92;
            String core = remixCore(q);
            Set<String> titleWords = words(t);
            if (core.isEmpty() || !titleWords.stream().anyMatch(REMIX_CUES::contains)) return -1;
            Set<String> styles = words(q);
            styles.removeAll(words(core));
            styles.retainAll(SPECIFIC_CUES);
            if (!titleWords.containsAll(styles)) return -1;
            // Require the recording's identifying phrase in the title. An artist tag
            // or a DJ prefix in the artist name must not substitute another song.
            if (phrase(t, core)) return 90;
            if (phrase(t + " " + a, core) || phrase(a + " " + t, core)) return 76;
            return -1;
        }
        if (phrase(t, q)) return 90;
        if (phrase(a, q)) return 84;
        Set<String> titleWords = words(t);
        Set<String> combined = words(t);
        combined.addAll(words(a));
        Set<String> terms = words(q);
        if (combined.containsAll(terms)) return titleWords.containsAll(terms) ? 80 : 70;
        return -1;
    }
}
