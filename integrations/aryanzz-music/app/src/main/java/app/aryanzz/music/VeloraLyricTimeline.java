package app.aryanzz.music;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Offline presentation for authorized lyrics. Does not infer rights or recording identity. */
public final class VeloraLyricTimeline {
    public enum Format { UNAVAILABLE, WAVEFORM, PLAIN, TIMED }
    public enum Origin { USER_SUPPLIED, AUTHORIZED_PROVIDER, UNVERIFIED }
    public static final class Input {
        public final String recordingKey, provenance, plain, lrc;
        public final Origin origin;
        /** recordingKey comes from the stored manual association or independently resolved recording,
         * never the current player's key copied onto a title-only lookup result. */
        public Input(String key, Origin origin, String provenance, String plain, String lrc) {
            this.recordingKey = key;
            this.origin = origin;
            this.provenance = provenance;
            this.plain = plain;
            this.lrc = lrc;
        }
    }
    public static final class Word {
        public final long startMs, endMs;
        public final int textStart, textEnd;
        private Word(long from, long to, int left, int right) {
            startMs = from; endMs = to; textStart = left; textEnd = right;
        }
    }
    public static final class Line {
        public final long startMs;
        public final String text;
        public final List<Word> words;
        private Line(long time, String text, List<Word> words) {
            startMs = time; this.text = text;
            this.words = Collections.unmodifiableList(new ArrayList<>(words));
        }
    }
    public static final class Cursor {
        public final int lineIndex, wordIndex;
        public final long nextCueMs;
        private Cursor(int line, int word, long next) {
            lineIndex = line; wordIndex = word; nextCueMs = next;
        }
    }

    private static final int MAX_SOURCE_CHARS = 256 * 1024;
    private static final int MAX_CUES = 4096;
    private static final String TIME = "([0-9]{1,3}):([0-5][0-9])(?:[.:]([0-9]{1,3}))?";
    private static final Pattern LINE = Pattern.compile("\\[" + TIME + "\\]");
    private static final Pattern WORD = Pattern.compile("<" + TIME + ">");
    private static final Pattern OFFSET = Pattern.compile("(?i)^\\[offset\\s*:\\s*([+-]?\\d{1,7})\\]$");
    private static final Pattern META = Pattern.compile("(?i)^\\[[a-z][\\w-]*\\s*:[^\\]]*\\]$");
    private static final Cursor NO_CURSOR = new Cursor(-1, -1, -1L);

    public final Format format;
    public final String text;
    public final List<Line> lines;
    private final long durationMs;
    private final long[] cueEnds;
    private VeloraLyricTimeline(Format format, String text, List<Line> lines, long duration) {
        this(format, text, lines, duration, null);
    }

    private VeloraLyricTimeline(Format format, String text, List<Line> lines, long duration, long[] ends) {
        this.format = format; this.text = text;
        this.lines = Collections.unmodifiableList(new ArrayList<>(lines)); durationMs = duration;
        cueEnds = ends == null ? null : ends.clone();
    }

    /** Explicit caption end times leave instrumental gaps unhighlighted. */
    VeloraLyricTimeline withCueEnds(long[] ends) {
        if (format != Format.TIMED || ends == null || ends.length != lines.size()) return null;
        for (int i = 0; i < ends.length; i++) {
            long bound = i + 1 < lines.size() ? lines.get(i + 1).startMs : durationMs;
            if (ends[i] <= lines.get(i).startMs || ends[i] > bound) return null;
        }
        return new VeloraLyricTimeline(format, text, lines, durationMs, ends);
    }

    /** User import wins. An instrumental/no-vocals assertion must come from trusted metadata,
     * not a genre or title heuristic; DJ edits can contain real lyrics. */
    public static VeloraLyricTimeline select(String currentKey, long duration,
                                            boolean knownInstrumental, Input... candidates) {
        if (currentKey != null && !currentKey.trim().isEmpty() && candidates != null) {
            for (Origin wanted : new Origin[]{Origin.USER_SUPPLIED, Origin.AUTHORIZED_PROVIDER}) {
                if (wanted == Origin.AUTHORIZED_PROVIDER && knownInstrumental) break;
                for (Input item : candidates) {
                    if (item == null || item.origin != wanted || !currentKey.equals(item.recordingKey)) continue;
                    if (wanted == Origin.AUTHORIZED_PROVIDER && blank(item.provenance)) continue;
                    VeloraLyricTimeline result = build(item, Math.max(0L, duration));
                    if (result.format != Format.UNAVAILABLE) return result;
                }
            }
        }
        return new VeloraLyricTimeline(knownInstrumental ? Format.WAVEFORM : Format.UNAVAILABLE,
                "", Collections.emptyList(), duration);
    }

    private static boolean blank(String text) { return text == null || text.trim().isEmpty(); }
    private static String bounded(String text) {
        return text != null && text.length() <= MAX_SOURCE_CHARS ? text : "";
    }
    private static long millis(Matcher token) {
        String fraction = token.group(3);
        long ms = fraction == null ? 0L : Long.parseLong(fraction) *
                (fraction.length() == 1 ? 100L : fraction.length() == 2 ? 10L : 1L);
        return (Long.parseLong(token.group(1)) * 60L + Long.parseLong(token.group(2))) * 1000L + ms;
    }

    private static VeloraLyricTimeline build(Input item, long duration) {
        String plain = bounded(item.plain), lrc = bounded(item.lrc);
        String[] raw = lrc.replaceFirst("^\\uFEFF", "").split("\\r\\n|\\r|\\n", -1);
        long offsetMs = 0L;
        boolean hasOffset = false, malformed = false;
        for (String row : raw) {
            String value = row.trim();
            if (!value.regionMatches(true, 0, "[offset", 0, 7)) continue;
            Matcher offset = OFFSET.matcher(value);
            if (!offset.matches()) { malformed = true; continue; }
            long next = Long.parseLong(offset.group(1));
            if (Math.abs(next) > 3_600_000L || (hasOffset && offsetMs != next)) malformed = true;
            else { offsetMs = next; hasOffset = true; }
        }
        List<Line> cues = new ArrayList<>();
        List<String> fallback = new ArrayList<>();
        for (String original : raw) {
            String row = original.trim();
            if (row.isEmpty() || META.matcher(row).matches()) continue;
            Matcher tags = LINE.matcher(row);
            List<Long> starts = new ArrayList<>();
            int bodyStart = 0;
            while (tags.find() && tags.start() == bodyStart) {
                starts.add(Math.max(0L, millis(tags) + offsetMs));
                bodyStart = tags.end();
            }
            String body = row.substring(bodyStart);
            if (starts.isEmpty() && row.matches("^\\[\\d{1,3}:.*")) malformed = true;
            String display = WORD.matcher(body).replaceAll("").trim();
            if (display.isEmpty()) continue;
            fallback.add(display);
            for (long start : starts) {
                if (cues.size() >= MAX_CUES) { malformed = true; break; }
                if (duration > 0 && start >= duration) continue;
                List<Word> words = !malformed && starts.size() == 1
                        ? words(body, start, offsetMs) : Collections.emptyList();
                cues.add(new Line(start, display, words));
            }
        }
        if (blank(plain)) plain = String.join("\n", fallback);
        cues.sort(Comparator.comparingLong(line -> line.startMs));
        for (int i = 0; i + 1 < cues.size(); i++) {
            if (cues.get(i).startMs == cues.get(i + 1).startMs) malformed = true;
        }
        if (!malformed && !cues.isEmpty()) {
            for (int i = 0; i < cues.size(); i++) {
                Line line = cues.get(i);
                long boundary = i + 1 < cues.size() ? cues.get(i + 1).startMs
                        : duration > 0 ? duration : Long.MAX_VALUE;
                List<Word> valid = new ArrayList<>();
                for (Word word : line.words) if (word.endMs <= boundary) valid.add(word);
                if (valid.size() != line.words.size()) cues.set(i, new Line(line.startMs, line.text, valid));
            }
            return new VeloraLyricTimeline(Format.TIMED, plain, cues, duration);
        }
        if (!blank(plain)) return new VeloraLyricTimeline(Format.PLAIN, plain, Collections.emptyList(), duration);
        return new VeloraLyricTimeline(Format.UNAVAILABLE, "", Collections.emptyList(), duration);
    }

    private static List<Word> words(String body, long lineStart, long offset) {
        Matcher tags = WORD.matcher(body);
        StringBuilder display = new StringBuilder();
        List<Long> times = new ArrayList<>();
        List<Integer> positions = new ArrayList<>();
        int cursor = 0;
        while (tags.find()) {
            display.append(body, cursor, tags.start());
            long time = Math.max(0L, millis(tags) + offset);
            if (time < lineStart || (!times.isEmpty() && time <= times.get(times.size() - 1))) {
                return Collections.emptyList();
            }
            times.add(time); positions.add(display.length()); cursor = tags.end();
        }
        display.append(body.substring(cursor));
        int trim = 0;
        while (trim < display.length() && display.charAt(trim) <= ' ') trim++;
        int limit = display.length();
        while (limit > trim && display.charAt(limit - 1) <= ' ') limit--;
        List<Word> words = new ArrayList<>();
        // No guessed prefix start or final word duration; only adjacent explicit tags bound a word.
        for (int i = 0; i + 1 < times.size(); i++) {
            int first = Math.max(trim, positions.get(i)), last = Math.min(limit, positions.get(i + 1));
            while (first < last && Character.isWhitespace(display.charAt(first))) first++;
            while (last > first && Character.isWhitespace(display.charAt(last - 1))) last--;
            if (first < last) words.add(new Word(times.get(i), times.get(i + 1), first - trim, last - trim));
        }
        return words;
    }

    /** Paint from the player position (seeks/repeats included), not a running wall clock. */
    public Cursor cursorAt(long positionMs) {
        if (lines.isEmpty() || positionMs < 0L || (durationMs > 0 && positionMs >= durationMs)) return NO_CURSOR;
        int low = 0, high = lines.size();
        while (low < high) {
            int mid = (low + high) >>> 1;
            if (lines.get(mid).startMs <= positionMs) low = mid + 1; else high = mid;
        }
        if (low == 0) return new Cursor(-1, -1, lines.get(0).startMs);
        int active = low - 1;
        long next = low < lines.size() ? lines.get(low).startMs : durationMs > 0 ? durationMs : Long.MAX_VALUE;
        if (cueEnds != null) {
            if (positionMs >= cueEnds[active]) return new Cursor(-1, -1, next);
            next = Math.min(next, cueEnds[active]);
        }
        int wordIndex = -1;
        Line line = lines.get(active);
        for (int i = 0; i < line.words.size(); i++) {
            Word word = line.words.get(i);
            if (positionMs < word.startMs) { next = Math.min(next, word.startMs); break; }
            if (positionMs < word.endMs) { wordIndex = i; next = Math.min(next, word.endMs); break; }
        }
        return new Cursor(active, wordIndex, next == Long.MAX_VALUE ? -1L : next);
    }
}
