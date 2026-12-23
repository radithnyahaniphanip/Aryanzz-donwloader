package app.aryanzz.music;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Edition intent for standalone Velora title search; independent from permission to play. */
final class VeloraSearchEdition {
    private static final int PLAIN = 0, DJ = 1, ORIGINAL = 2;
    private static final String STYLE = "mashup|koplo|funkot|breakbeat|nightcore|bootleg|slowed|sped up";
    private static final String STRONG = "remix|rework|" + STYLE;
    private static final Pattern STYLE_TOKEN = Pattern.compile("(?:^| )(" + STYLE + ")(?: |$)");
    private static final Pattern STRONG_TOKEN = Pattern.compile("(?:^| )(?:" + STRONG + "|dj mix|dj edit|dj set)(?: |$)");
    private static final Pattern NEGATED = Pattern.compile("(?:^| )(?:not(?: a)?|no|non|bukan|tanpa) (?:dj|remix|mix)(?: |$)");
    private static final Pattern QUALIFIED_SEPARATOR = Pattern.compile("[\\s\\p{Z}]+[-–—][\\s\\p{Z}]+");
    private static final Pattern ARTIST_CREDIT_SEPARATOR = Pattern.compile(
            "\\s*(?:[,;&/]|(?:\\s+)(?:feat\\.?|ft\\.?|featuring|and|dan|with)\\s+)\\s*",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern RAW_DJ_PREFIX = Pattern.compile("^dj[\\s\\p{Z}]+", Pattern.CASE_INSENSITIVE);
    private static final Pattern RAW_DJ_SUFFIX = Pattern.compile("[\\s\\p{Z}]+dj$", Pattern.CASE_INSENSITIVE);
    private static final Pattern TRAILING_CREDIT = Pattern.compile("^(.*?)\\s*(?:[\\[(]([^\\[\\]()]+)[\\])]|\\s+[-–—:]\\s+(.+))$");
    private static final Pattern BARE_EDITION_SUFFIX = Pattern.compile("^(.*?) (?:" + STRONG + "|dj mix|dj edit|dj set)$");
    private static final Pattern BARE_ORIGINAL_SUFFIX = Pattern.compile("^(.*?) (?:versi asli|versi original|original version|original mix|original|asli)$");
    private static final Pattern ARTIST_EDITION = Pattern.compile(
            "(?:^| )(?:remixed by|remix by|di remix oleh|remix oleh|diremix oleh|rework by|dj mix by|dj edit by)(?: |$)");

    private VeloraSearchEdition() {}

    static final class Search {
        final String core;
        final String style;
        final int kind;
        final boolean broad;
        final String creditedDj;

        Search(String core, String style, int kind, boolean broad, String creditedDj) {
            this.core = core;
            this.style = style;
            this.kind = kind;
            this.broad = broad;
            this.creditedDj = creditedDj;
        }

        boolean needsDj() { return kind == DJ; }
    }

    private static final class Recording {
        final String core, styleEvidence;
        final boolean dj;
        Recording(String core, boolean dj, String styleEvidence) {
            this.core = core;
            this.dj = dj;
            this.styleEvidence = styleEvidence;
        }
    }

    static Search parse(String value) {
        String raw = value == null ? "" : value.replaceAll("^[\\s\\p{Z}]+|[\\s\\p{Z}]+$", "");
        String title = MusicSearchRelevance.normalizeEdition(raw);
        if (raw.length() > 1 && (raw.startsWith("\"") && raw.endsWith("\"")
                || raw.startsWith("“") && raw.endsWith("”"))) return new Search(title, "", PLAIN, false, "");
        if (MusicSearchRelevance.isBroadRemixQuery(title)) return new Search("", requestedStyle(title), DJ, true, "");
        String[] pair = raw.split("[\\s\\p{Z}]+[-–—][\\s\\p{Z}]+", 2);
        if (pair.length == 2 && RAW_DJ_PREFIX.matcher(pair[0]).find()) {
            return new Search(norm(pair[1]), "", DJ, false, norm(pair[0]));
        }
        boolean operator = RAW_DJ_PREFIX.matcher(raw).find() || RAW_DJ_SUFFIX.matcher(raw).find();
        String core = operator ? MusicSearchRelevance.normalizeEdition(RAW_DJ_SUFFIX.matcher(RAW_DJ_PREFIX.matcher(raw).replaceFirst("")).replaceFirst("")) : title;
        Matcher trailing = BARE_EDITION_SUFFIX.matcher(core);
        if (trailing.matches() && !trailing.group(1).isEmpty()) {
            if (!isOriginalCredit(core)) {
                String remaining = trailing.group(1);
                return new Search(remaining, requestedStyle(core.substring(remaining.length())), DJ, false, "");
            }
        }
        if (operator && !core.isEmpty()) return new Search(core, "", DJ, false, "");
        Matcher original = BARE_ORIGINAL_SUFFIX.matcher(title);
        if (original.matches() && !original.group(1).isEmpty()) return new Search(original.group(1), "", ORIGINAL, false, "");
        if (title.startsWith("versi asli ") || title.startsWith("versi original ")) {
            int start = title.indexOf(' ', title.indexOf(' ') + 1);
            return new Search(title.substring(start + 1), "", ORIGINAL, false, "");
        }
        return new Search(title, "", PLAIN, false, "");
    }

    static int score(Search query, String typed, String title, String artist) {
        if (query.core.isEmpty() && !query.broad) return -1;
        Recording recording = describe(title, artist, null);
        if (query.kind == DJ) {
            if (!recording.dj || !styleMatches(query, recording)) return -1;
            if (!query.creditedDj.isEmpty() && !containsTokenPhrase(norm(artist) + " " + recording.styleEvidence,
                    query.creditedDj)) return -1;
            if (query.broad) return 75;
            if (query.core.equals(recording.core)) return 110;
            // Maintain actual title evidence for an explicit broad genre preset, not a different named song.
            return MusicSearchRelevance.isEvidencePreset(typed)
                    ? MusicSearchRelevance.score(typed, title, artist) : -1;
        }
        if (query.kind == PLAIN && exactArtist(typed, artist)) return 109;
        if (recording.dj) return -1; // No unrelated edit as a silent fallback for an unqualified title.
        if (query.kind == ORIGINAL) return query.core.equals(recording.core) ? 112 : -1;
        if (exactStandaloneHyphenatedTitle(typed,title)) return 110;
        int qualified = qualifiedPlainScore(typed, recording.core, artist);
        if (qualified != Integer.MIN_VALUE) return qualified;
        if (query.core.equals(recording.core) || query.core.equals(MusicSearchRelevance.normalizeEdition(title))) return 110;
        int general = MusicSearchRelevance.score(typed, title, artist);
        // Token bags alone can surface unrelated recordings when the user reverses title
        // and artist. Accept exact credits+title in either order before general phrase matching.
        String performer = norm(artist);
        if (!performer.isEmpty() && (query.core.equals(performer + " " + recording.core)
                || query.core.equals(recording.core + " " + performer))) return 106;
        return general == 70 || general == 80 ? -1 : general;
    }

    static int scoreTrack(Search query,String typed,MusicTrack t) {
        if(t==null)return -1;
        if(VeloraReleaseFeed.isLatestQuery(typed))
            return VeloraReleaseFeed.recent(t,System.currentTimeMillis())?100:-1;
        int direct=score(query,typed,t.title,t.artist);
        if(direct>=0)return direct;
        if(!MusicSearchRelevance.isEvidencePreset(typed))return -1;
        int metadata=MusicSearchRelevance.metadataScore(typed,t.discoveryEvidence);
        if(metadata<0)return -1;
        Recording recording=describe(t.title,t.artist,null);
        if(query.kind==DJ)return recording.dj&&styleMatches(query,recording)?metadata:-1;
        if(query.kind==PLAIN)return recording.dj?-1:metadata;
        return -1;
    }

    static boolean permitsDisplayTrack(Search query,String typed,MusicTrack t) {
        if(t==null)return false;
        if(MusicSearchRelevance.isEvidencePreset(typed)||VeloraReleaseFeed.isLatestQuery(typed))return scoreTrack(query,typed,t)>=0;
        return permitsDisplay(query,typed,t.title,t.artist);
    }

    static boolean permitsDisplay(Search query, String typed, String title, String artist) {
        // Keep verified aliases playable for unqualified queries, but never leak an edit.
        if (query.kind != PLAIN) return score(query, typed, title, artist) >= 0;
        Recording recording = describe(title, artist, null);
        if (exactArtist(typed, artist)) return true;
        if (recording.dj) return false;
        if (exactStandaloneHyphenatedTitle(typed,title)) return true;
        int qualified = qualifiedPlainScore(typed, recording.core, artist);
        return qualified == Integer.MIN_VALUE || qualified >= 0;
    }

    private static boolean exactStandaloneHyphenatedTitle(String typed,String title) {
        return typed!=null && title!=null && QUALIFIED_SEPARATOR.matcher(title).find()
                && norm(typed).equals(norm(title)) && VeloraTitleDirectory.search(typed).isEmpty();
    }

    private static boolean exactArtist(String query, String artist) {
        return MusicCatalogRepository.canSearchCreator(query)
                && !norm(artist).isEmpty()
                && AudiusSource.compactName(query).equals(AudiusSource.compactName(artist));
    }

    // MIN_VALUE means no reliable split was available; an empty result is not an invitation
    // to play an unrelated artist. Explicit artist-title separators work for any recording
    // and exact directory aliases support unpunctuated, known artist/title queries.
    private static int qualifiedPlainScore(String typed, String title, String artist) {
        if (typed == null) return Integer.MIN_VALUE;
        String[] pair = QUALIFIED_SEPARATOR.split(typed.trim(), 2);
        if (pair.length == 2 && !norm(pair[0]).isEmpty() && !norm(pair[1]).isEmpty()) {
            boolean match = (title.equals(norm(pair[0])) && hasArtistCredit(artist, norm(pair[1])))
                    || (title.equals(norm(pair[1])) && hasArtistCredit(artist, norm(pair[0])));
            return match ? 108 : -1;
        }
        String query = norm(typed);
        for (VeloraTitleDirectory.Reference ref : VeloraTitleDirectory.search(typed)) {
            String exactTitle = norm(ref.title);
            String qualifiedArtist = query.startsWith(exactTitle + " ")
                    ? query.substring(exactTitle.length() + 1)
                    : query.endsWith(" " + exactTitle)
                    ? query.substring(0, query.length() - exactTitle.length() - 1) : "";
            if (!hasArtistCredit(ref.artist, qualifiedArtist)) continue;
            if (title.equals(exactTitle) && hasArtistCredit(artist, qualifiedArtist)) return 108;
            return -1;
        }
        return Integer.MIN_VALUE;
    }

    private static boolean hasArtistCredit(String billing, String artist) {
        if (billing == null || artist.isEmpty()) return false;
        if (artist.equals(norm(billing))) return true;
        for (String credited : ARTIST_CREDIT_SEPARATOR.split(billing)) {
            if (artist.equals(norm(credited))) return true;
        }
        return false;
    }

    static boolean acceptsReference(Search query, String typed, String title, String artist, String edition) {
        Recording recording = describe(title, artist, edition);
        if (query.kind == DJ) {
            // Directory only returns exact verified aliases; named DJ aliases may
            // include the curator's name in addition to the recording's core.
            return recording.dj && styleMatches(query, recording)
                    && (query.core.equals(recording.core) || (containsTokenPhrase(norm(typed), recording.core)
                            && !norm(edition).isEmpty() && hasReferenceEditionAlias(typed, edition)));
        }
        if (recording.dj) {
            return query.kind == PLAIN && !norm(edition).isEmpty()
                    && containsTokenPhrase(norm(typed), recording.core)
                    && hasReferenceEditionAlias(typed, edition);
        }
        return query.kind != ORIGINAL || query.core.equals(recording.core);
    }

    private static boolean hasReferenceEditionAlias(String typed, String edition) {
        String words = norm(edition);
        return containsTokenPhrase(norm(typed), words)
                || containsTokenPhrase(norm(typed), words.replaceFirst(" (?:mix|remix)$", ""));
    }

    private static boolean styleMatches(Search query, Recording recording) {
        return query.style.isEmpty() || containsTokenPhrase(recording.styleEvidence, query.style);
    }

    private static Recording describe(String title, String artist, String edition) {
        String raw = title == null ? "" : title.trim();
        String core = MusicSearchRelevance.normalizeEdition(raw);
        String credit = MusicSearchRelevance.normalizeEdition(edition);
        boolean dj = !credit.isEmpty() && !NEGATED.matcher(credit).find() && !isOriginalCredit(credit)
                && (STRONG_TOKEN.matcher(credit).find() || containsTokenPhrase(credit, "dj"));
        String evidence = dj ? credit : "";
        Matcher tail = TRAILING_CREDIT.matcher(raw);
        if (tail.matches()) {
            String suffix = MusicSearchRelevance.normalizeEdition(tail.group(2) != null ? tail.group(2) : tail.group(3));
            if (suffix.matches("(?:feat|ft|featuring) .+") && !norm(tail.group(1)).isEmpty()) core = norm(tail.group(1));
            else if (isOriginalCredit(suffix)) core = norm(tail.group(1));
            else if (isDjCredit(suffix) || suffix.startsWith("dj ") && !NEGATED.matcher(suffix).find()) {
                core = norm(tail.group(1));
                evidence += " " + suffix;
                dj = true;
            }
        } else {
            Matcher original = BARE_ORIGINAL_SUFFIX.matcher(core);
            Matcher bare = BARE_EDITION_SUFFIX.matcher(core);
            if (original.matches() && !original.group(1).isEmpty()) core = original.group(1);
            else if (bare.matches() && isDjCredit(core) && !bare.group(1).isEmpty()) {
                evidence += " " + core.substring(bare.group(1).length());
                core = bare.group(1);
                dj = true;
            }
        }
        String performer = norm(artist);
        if (!NEGATED.matcher(performer).find() && ARTIST_EDITION.matcher(performer).find()) {
            dj = true;
            evidence += " " + performer;
        } else if (artist != null) {
            Matcher byline = TRAILING_CREDIT.matcher(artist.trim());
            if (byline.matches()) {
                String sourceEdition = norm(byline.group(2) != null ? byline.group(2) : byline.group(3));
                if (isDjCredit(sourceEdition)) {
                    dj = true;
                    evidence += " " + sourceEdition;
                }
            }
        }
        // A DJ-prefixed title containing an explicit remix cue is a version, not a stage-name guess.
        if(!dj&&RAW_DJ_PREFIX.matcher(raw).find()&&isDjCredit(MusicSearchRelevance.normalizeEdition(raw))) {
            dj=true;
            evidence+=" "+MusicSearchRelevance.normalizeEdition(raw);
        }
        if(dj&&isDjCredit(MusicSearchRelevance.normalizeEdition(raw)))
            evidence+=" "+MusicSearchRelevance.normalizeEdition(raw);
        // A bare 'DJ' in a stage name or a hyphenated title code is not a remix credit.
        if (dj && RAW_DJ_PREFIX.matcher(raw).find() && core.startsWith("dj ")) core = core.substring(3);
        return new Recording(core, dj, (evidence + " " + credit).trim().replaceAll(" +", " "));
    }

    private static boolean isDjCredit(String value) {
        return !NEGATED.matcher(value).find() && !isOriginalCredit(value) && STRONG_TOKEN.matcher(value).find();
    }

    private static boolean isOriginalCredit(String value) {
        return value.equals("original") || value.equals("asli") || value.equals("versi asli")
                || value.equals("versi original") || value.equals("original version")
                || value.equals("original mix") || value.endsWith(" original mix");
    }

    private static String requestedStyle(String value) {
        Matcher matcher = STYLE_TOKEN.matcher(value.trim());
        return matcher.find() ? matcher.group(1) : "";
    }

    private static String norm(String value) { return MusicSearchRelevance.normalize(value); }

    private static boolean containsTokenPhrase(String value, String phrase) {
        return !phrase.isEmpty() && (" " + value + " ").contains(" " + phrase + " ");
    }
}
