package app.aryanzz.music;

import java.text.Normalizer;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/** Provider order is not proof of relevance to a typed title or artist. */
final class MusicSearchRelevance {
    private static final Set<String> REMIX_CUES = new HashSet<>(Arrays.asList(
            "dj", "remix", "mix", "mashup", "koplo", "funkot", "breakbeat", "nightcore", "bootleg",
            "slowed", "sped", "rework"));
    private static final Set<String> SPECIFIC_CUES = new HashSet<>(Arrays.asList(
            "mashup", "koplo", "funkot", "breakbeat", "nightcore", "bootleg", "slowed", "sped"));
    private MusicSearchRelevance() {}

    private static final String[][] WORLD_GENRES = {
            {"English Pop", "english pop", "english hits", "english pop hits", "us uk pop", "musik inggris", "lagu inggris"},
            {"K-Pop", "k pop", "kpop", "korean pop", "korean music", "musik korea", "lagu korea", "케이팝", "한국 음악"},
            {"J-Pop", "j pop", "jpop", "japanese pop", "japanese music", "musik jepang", "lagu jepang", "日本の音楽"},
            {"Mandopop", "mandopop", "c pop", "cpop", "mandarin pop", "chinese pop", "musik mandarin", "華語流行音樂", "华语流行音乐"},
            {"Bollywood / Hindi", "bollywood", "bollywood hindi", "hindi music", "hindi songs", "musik hindi", "lagu india", "बॉलीवुड", "हिंदी गीत"},
            {"Afrobeats", "afrobeats", "afro beats", "nigerian afrobeats"},
            {"Amapiano", "amapiano"},
            {"Latin Pop", "latin pop", "pop latino", "música pop latina"},
            {"Reggaeton", "reggaeton"},
            {"Samba", "samba"},
            {"Arabic Pop", "arabic pop", "arab pop", "musik arab", "بوب عربي"},
            {"Brazilian Funk", "brazilian funk", "funk brasileiro", "baile funk", "funk carioca", "musik brasil"},
            {"Thai Pop", "thai pop", "t pop", "thai music", "เพลงไทย", "musik thailand"},
            {"Vietnamese Pop", "vietnamese pop", "v pop", "vpop", "nhạc việt"},
            {"Filipino Pop", "filipino pop", "opm", "pinoy pop", "p pop"},
            {"Malay Pop", "malay pop", "pop melayu", "musik malaysia"},
            {"French House", "french house", "french touch", "house français"},
            {"French Pop", "french pop", "musique française", "musik prancis"},
            {"German Pop", "german pop", "deutscher pop", "musik jerman"},
            {"Spanish Pop", "spanish pop", "pop español", "musik spanyol"},
            {"Turkish Pop", "turkish pop", "türkçe pop", "musik turki"},
            {"Persian Pop", "persian pop", "iranian pop", "موسیقی پاپ فارسی"},
            {"Russian Pop", "russian pop", "русская поп музыка", "musik rusia"},
            {"Caribbean Dancehall", "dancehall", "jamaican dancehall"},
            {"African Highlife", "highlife", "ghanaian highlife"},
            {"Australian Pop", "australian pop", "aussie pop"},
            {"Italian Pop", "italian pop", "pop italiano", "musik italia"},
            {"Portuguese Pop", "portuguese pop", "pop português"},
            {"Bhangra", "bhangra", "punjabi pop", "ਪੰਜਾਬੀ ਸੰਗੀਤ"},
            {"Indonesian Pop", "indonesian pop", "lagu pop indonesia", "pop indonesia", "musik indonesia"},
            {"Dangdut", "dangdut", "dangdut koplo"},
            {"Keroncong", "keroncong", "kroncong"},
            {"Campursari", "campursari", "campur sari"},
            {"Pop Sunda", "pop sunda", "lagu sunda", "sundanese pop"},
            {"Tarling", "tarling", "tarling cirebon"},
            {"Pop Minang", "pop minang", "lagu minang"},
            {"Pop Batak", "pop batak", "lagu batak"},
            {"Pop Jawa", "pop jawa", "lagu jawa", "javanese pop"},
            {"Pop Bali", "pop bali", "lagu bali"},
            {"Pop Papua", "pop papua", "lagu papua"},
            {"Pop Ambon", "pop ambon", "lagu ambon", "maluku pop"}
    };
    static String[][] worldPresets(boolean remix) {
        String[][] result = new String[WORLD_GENRES.length][2];
        for (int i = 0; i < result.length; i++) {
            result[i][0] = WORLD_GENRES[i][0] + (remix ? " DJ" : "");
            result[i][1] = WORLD_GENRES[i][1] + (remix ? " remix" : "");
        }
        return result;
    }

    static boolean isBroadRemixQuery(String query) {
        String q = normalizeEdition(query);
        return q.equals("dj") || q.equals("mix") || q.equals("remix") || q.equals("mashup")
                || q.equals("dj mix") || q.equals("dj remix") || q.equals("dj set") || q.equals("dj mashup")
                || q.matches("(?:dj )?(?:koplo|funkot|breakbeat|nightcore|bootleg|slowed|sped up|mashup|rework)");
    }

    private static final String[][] REGIONAL_GENRES = {
        {"Indonesia","indonesia","indonesian","dangdut","koplo","funkot","keroncong","campursari","sunda","minang","batak","javanese","balinese","papua","ambon"},
        {"Malaysia","malaysia","malaysian","melayu","malay"},
        {"Korea","korea","korean","kpop","k pop","한국","한국어"},
        {"Japan","japan","jepang","japanese","jpop","j pop","日本","日本語"},
        {"China","china","chinese","mandarin","mandopop","中文","华语","華語"},
        {"India","india","indian","hindi","bollywood","tamil","telugu","punjabi","हिंदी","भारत"},
        {"Thailand","thailand","thai","เพลงไทย","ไทย"},
        {"Vietnam","vietnam","vietnamese","nhạc việt","tiếng việt"},
        {"Philippines","philippines","filipino","pinoy","opm","tagalog"},
        {"Arabic","arab","arabic","arabian","العربية","عربي"},
        {"Turkey","turkey","turki","turkish","türkçe","türkiye"},
        {"Iran","iran","iranian","persian","فارسی"},
        {"Russia","russia","rusia","russian","русская","русский"},
        {"Brazil","brazil","brasil","brazilian","funk brasileiro","baile funk"},
        {"Latin","latin","latino","latina","reggaeton","salsa","español","spanish"},
        {"English","english","inggris","british","uk pop","american","us pop"},
        {"France","france","prancis","french","français"},
        {"Germany","germany","jerman","german","deutsch"},
        {"Italy","italy","italia","italian","italiano"},
        {"Portugal","portugal","portuguese","português"},
        {"Africa","africa","african","afrobeats","amapiano","highlife"},
        {"Australia","australia","australian","aussie"}
    };

    private static String[] regionalAliases(String query) {
        String q=normalize(query);
        boolean regionalRequest=requestsRemix(q)||q.startsWith("lagu ")||q.startsWith("musik ")
                ||q.startsWith("music ")||q.endsWith(" music")||q.endsWith(" songs")||q.startsWith("songs ");
        if(!regionalRequest)return null; // A title literally called "Indonesia" remains an exact title.
        String core=remixCore(q).replaceFirst("^(?:lagu|musik|music|songs) ","")
                .replaceFirst(" (?:music|songs)$","").trim();
        for(String[] region:REGIONAL_GENRES)
            for(int i=0;i<3;i++) if(core.equals(normalize(region[i])))return region;
        return null;
    }

    /** Verified creator tags establish discovery relevance, never a specific song's identity. */
    static int metadataScore(String query,String evidence) {
        String tags=normalize(evidence);
        if(tags.isEmpty())return -1;
        String[] aliases=worldAliases(query);
        if(aliases==null && requiresIndonesianTitleEvidence(query)) {
            if(normalize(query).contains("viral"))return -1; // tags do not establish popularity.
            aliases=REGIONAL_GENRES[0];
        }
        if(aliases==null)return -1;
        Set<String> terms=words(tags);
        for(int i=1;i<aliases.length;i++) {
            String alias=normalize(aliases[i]);
            if(phrase(tags,alias)||terms.containsAll(words(alias)))return 86;
        }
        return -1;
    }

    private static String[] worldAliases(String query) {
        String q = normalize(query);
        if (q.isEmpty() || isBroadRemixQuery(q)) return null;
        String[] region=regionalAliases(q);
        if(region!=null)return region;
        String genre = requestsRemix(q) ? remixCore(q) : q;
        for (String[] row : WORLD_GENRES) {
            for (int i = 1; i < row.length; i++) if (genre.equals(normalize(row[i]))) return row;
        }
        return null;
    }

    static boolean isEvidencePreset(String query) {
        return isBroadRemixQuery(query) || worldAliases(query) != null || requiresIndonesianTitleEvidence(query);
    }

    static String providerQuery(String query) {
        String[] aliases = worldAliases(query);
        if (regionalAliases(query)!=null) return query; // keep the regional query; variants add other spellings.
        if (aliases == null) return query;
        if (!requestsRemix(query)) return aliases[1];
        String normalized = normalize(query);
        for (String cue : SPECIFIC_CUES) {
            if (phrase(normalized, cue)) return aliases[1] + " " + cue;
        }
        return aliases[1] + " remix";
    }

    private static int broadRemixScore(String query, String title) {
        if (query.equals("mashup") || query.equals("dj mashup")) return phrase(title, "mashup") ? 72 : -1;
        if (query.equals("dj set")) return phrase(title, "set") ? 72 : -1;
        if (query.equals("mix") || query.equals("dj mix"))
            return phrase(title, "mix") || phrase(title, "remix") ? 72 : -1;
        String style=query.replaceFirst("^dj ","");
        if(style.matches("koplo|funkot|breakbeat|nightcore|bootleg|slowed|sped up|rework"))
            return phrase(title,style)?72:-1;
        return hasVersionEvidence(title, query.equals("dj")) ? 72 : -1;
    }

    private static boolean hasVersionEvidence(String title, boolean acceptDjWord) {
        Set<String> tokens = words(title);
        for (String cue : REMIX_CUES) if ((acceptDjWord || !"dj".equals(cue)) && tokens.contains(cue)) return true;
        return tokens.contains("set") || tokens.contains("edit");
    }


    static String normalize(String input) {
        if (input == null) return "";
        // Latin accents can be optional for search, but script marks such as
        // Indic vowel signs and Japanese dakuten change the words themselves.
        String latinFolded = Normalizer.normalize(input, Normalizer.Form.NFKD)
                .replaceAll("(\\p{IsLatin})\\p{M}+", "$1");
        return Normalizer.normalize(latinFolded, Normalizer.Form.NFKC)
                .toLowerCase(Locale.ROOT).replaceAll("[^\\p{L}\\p{M}\\p{N}]+", " ").trim();
    }

    /** Recognize explicit version suffixes in non-Latin titles without changing artist identities. */
    static String normalizeEdition(String input) {
        String q=normalize(input);
        return q.replaceAll("(?iu)(?:混音版|混音|重混版|重混|リミックス版|リミックス|리믹스버전|리믹스|ремикс|ريمكس|ريميكس|रीमिक्स|รีมิกซ์)", " remix ")
                .replaceAll(" +"," ").trim();
    }

    private static Set<String> words(String normalized) {
        return new HashSet<>(Arrays.asList(normalized.split(" ")));
    }

    private static boolean phrase(String haystack, String needle) {
        return !needle.isEmpty() && (" " + haystack + " ").contains(" " + needle + " ");
    }

    static boolean requestsRemix(String query) {
        String[] terms = normalizeEdition(query).split(" ");
        return isBroadRemixQuery(query) || terms.length > 1 && (REMIX_CUES.contains(terms[0])
                || REMIX_CUES.contains(terms[terms.length - 1])
                || terms[terms.length - 1].equals("up") && terms[terms.length - 2].equals("sped")
                || terms[terms.length - 1].equals("down") && terms[terms.length - 2].equals("slowed"));
    }

    static String remixCore(String query) {
        String q = normalizeEdition(query);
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
        String q = normalizeEdition(query);
        String t = normalizeEdition(title);
        String a = normalize(artist);
        if (q.isEmpty() || t.isEmpty()) return -1;
        if (isBroadRemixQuery(q)) return broadRemixScore(q, t);
        String[] aliases = worldAliases(q);
        if (aliases != null) {
            boolean strongAlias = false;
            for (int i = 1; i < aliases.length; i++) {
                if (phrase(t, normalize(aliases[i]))) { strongAlias = true; break; }
            }
            if (!strongAlias || (requestsRemix(q) && !hasVersionEvidence(t, false))) return -1;
            if (requestsRemix(q)) {
                String core = remixCore(q);
                for (String cue : SPECIFIC_CUES) {
                    if (phrase(q, cue) && !phrase(core, cue) && !phrase(t, cue)) return -1;
                }
            }
            return 88;
        }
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
