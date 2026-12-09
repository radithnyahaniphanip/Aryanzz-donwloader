package app.aryanzz.music;

import android.text.Html;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Bounded HTML-to-plain parsers for the public page pointers returned by the Zemer resolver. */
public final class ZemerLyricsPageParser {
    private static final Pattern ARTICLE = Pattern.compile("(?is)<article\\b.*?</article>");
    private static final Pattern RELATED_CUT = Pattern.compile(
            "(?is)<ul[^>]*class=[\"'][^\"']*related-list|<h\\d[^>]*>\\s*Other Songs from");
    private static final Pattern JYRICS_LABEL = Pattern.compile(
            "(?i)^\\(?\\s*(verse|chorus|bridge|intro|outro|pre-?chorus|hook|refrain|interlude|פזמון|בית)\\s*[\\d\\w]*\\s*:?\\s*\\)?$");
    private static final Pattern JYRICS_CREDIT = Pattern.compile(
            "(?i)^\\(?\\s*(composed|arranged|written|lyrics|words|music|produced|recorded|later recorded|originally|from the album|album)\\b[^\\n]*\\bby\\b|^\\(?\\s*(composed|arranged|recorded)\\b|^(מילים|לחן|עיבוד|הפקה)\\s*:");
    private static final Pattern NAV = Pattern.compile("(?i)^(Print|SHARE|Added by|admin)$");
    private static final Pattern SHIRONET_SPAN = Pattern.compile(
            "(?is)<span[^>]*class=[\"'][^\"']*artist_lyrics_text[^\"']*[\"'][^>]*>(.*?)</span>");
    private static final Pattern SHIRONET_LABEL = Pattern.compile(
            "(?i)^\\(?\\s*(פזמון|בית|גשר|מעבר|סיום|פתיחה|verse|chorus|bridge|intro|outro)\\s*[\\d\\w]*\\s*:?\\s*\\)?$");
    private static final Pattern TAB4U_CELL = Pattern.compile(
            "(?is)<td\\s+class=[\"'](chords|song)[^\"']*[\"'][^>]*>(.*?)</td>");
    private static final Pattern SECTION = Pattern.compile("^[\\p{L}\" ]{2,12}:$");
    private static final Pattern HEBREW = Pattern.compile("[א-ת]");
    private static final Pattern ZEMIROT_DIV = Pattern.compile(
            "(?is)<div\\s+id=[\"']hebrew[\"'][^>]*>(.*?)</div>");
    private static final Pattern SENTENCE_END = Pattern.compile("(?<=[.:!?])\\s+");
    private static final Pattern LYRICS_TRANSLATE_OPEN = Pattern.compile(
            "(?is)<div\\b[^>]*id=[\"']song-body[\"'][^>]*>");
    private static final Pattern DIV_TAG = Pattern.compile("(?is)</?div\\b[^>]*>");
    private static final Pattern BLOCK_END = Pattern.compile(
            "(?i)</(?:p|div|li|h[1-6]|tr|article|section)\\s*>");
    private static final Pattern BR = Pattern.compile("(?i)<br\\s*/?>");
    private static final Pattern TAG = Pattern.compile("(?s)<[^>]+>");
    private static final Pattern SCRIPT_STYLE = Pattern.compile(
            "(?is)<script[\\s\\S]*?</script>|<style[\\s\\S]*?</style>|<!--[\\s\\S]*?-->");

    private ZemerLyricsPageParser() {}

    public static String parseJyrics(String html) {
        if (html == null || html.trim().isEmpty()) return "";
        Matcher article = ARTICLE.matcher(html);
        String page = article.find() ? article.group() : html;
        Matcher related = RELATED_CUT.matcher(page);
        if (related.find()) page = page.substring(0, related.start());
        String[] rows = toText(page).split("\\n", -1);
        int lyricHeading = -1;
        for (int i = 0; i < rows.length; i++) {
            if ("LYRIC".equalsIgnoreCase(rows[i].trim())) { lyricHeading = i; break; }
        }
        int start = lyricHeading >= 0 ? lyricHeading + 1 : 0;
        List<String> body = new ArrayList<>();
        boolean headerRemoved = false;
        for (int i = start; i < rows.length; i++) {
            String line = rows[i].trim();
            if (line.toLowerCase(Locale.ROOT).startsWith("other songs from")) break;
            if (NAV.matcher(line).matches()) continue;
            if (!headerRemoved && !line.isEmpty()) { headerRemoved = true; continue; }
            if (JYRICS_LABEL.matcher(line).matches() || JYRICS_CREDIT.matcher(line).find()) continue;
            appendLine(body, line);
        }
        return trimBlankLines(body);
    }

    public static String parseShironet(String html) {
        if (html == null || html.trim().isEmpty()) return "";
        Matcher span = SHIRONET_SPAN.matcher(html);
        if (!span.find()) return "";
        String[] rows = toText(span.group(1)).split("\\n", -1);
        List<String> body = new ArrayList<>();
        for (String raw : rows) {
            String line = raw.trim();
            if (SHIRONET_LABEL.matcher(line).matches()) continue;
            appendLine(body, line);
        }
        return trimBlankLines(body);
    }

    public static String parseTab4u(String html) {
        if (html == null || html.trim().isEmpty()) return "";
        Matcher cells = TAB4U_CELL.matcher(html);
        List<String> body = new ArrayList<>();
        while (cells.find()) {
            if (!"song".equalsIgnoreCase(cells.group(1))) continue;
            String line = toText(cells.group(2)).replaceAll("\\s+", " ").trim();
            if (line.isEmpty() || SECTION.matcher(line).matches()
                    || !HEBREW.matcher(line).find()) continue;
            body.add(line);
        }
        return body.size() >= 6 ? join(body, "\n") : "";
    }

    public static String parseZemirotDb(String html) {
        if (html == null || html.trim().isEmpty()) return "";
        Matcher div = ZEMIROT_DIV.matcher(html);
        if (!div.find()) return "";
        List<String> rows = nonEmptyLines(toText(BR.matcher(div.group(1)).replaceAll("\n")));
        if (rows.size() <= 2) {
            String joined = join(rows, " ");
            rows = nonEmptyLines(join(SENTENCE_END.split(joined), "\n"));
        }
        List<String> hebrew = new ArrayList<>();
        for (String line : rows) if (HEBREW.matcher(line).find()) hebrew.add(line);
        String joinedHebrew = join(hebrew, " ");
        int words = joinedHebrew.trim().isEmpty() ? 0 : joinedHebrew.trim().split("\\s+").length;
        return words >= 12 ? join(hebrew, "\n") : "";
    }

    public static String parseLyricsTranslate(String html) {
        if (html == null || html.trim().isEmpty()) return "";
        Matcher open = LYRICS_TRANSLATE_OPEN.matcher(html);
        if (!open.find()) return "";
        int start = open.end();
        int depth = 1;
        Matcher divs = DIV_TAG.matcher(html);
        divs.region(start, html.length());
        int end = -1;
        while (divs.find()) {
            if (divs.group().startsWith("</")) depth--;
            else depth++;
            if (depth == 0) { end = divs.start(); break; }
        }
        if (end < 0) return "";
        String body = toText(BR.matcher(html.substring(start, end)).replaceAll("\n"));
        return body.trim();
    }

    private static String toText(String html) {
        String value = SCRIPT_STYLE.matcher(String.valueOf(html)).replaceAll("");
        value = BR.matcher(value).replaceAll("\n");
        value = BLOCK_END.matcher(value).replaceAll("\n");
        value = TAG.matcher(value).replaceAll("");
        return Html.fromHtml(value, Html.FROM_HTML_MODE_LEGACY).toString()
                .replace('\u00a0', ' ')
                .replace("\r", "")
                .replaceAll("[ \\t]+\\n", "\n")
                .trim();
    }

    private static List<String> nonEmptyLines(String text) {
        List<String> lines = new ArrayList<>();
        for (String raw : String.valueOf(text).split("\\n")) {
            String line = raw.trim();
            if (!line.isEmpty()) lines.add(line);
        }
        return lines;
    }

    private static void appendLine(List<String> lines, String line) {
        if (!line.isEmpty() || (!lines.isEmpty() && !lines.get(lines.size() - 1).isEmpty())) {
            lines.add(line);
        }
    }

    private static String trimBlankLines(List<String> lines) {
        while (!lines.isEmpty() && lines.get(0).isEmpty()) lines.remove(0);
        while (!lines.isEmpty() && lines.get(lines.size() - 1).isEmpty()) lines.remove(lines.size() - 1);
        return join(lines, "\n");
    }

    private static String join(List<String> values, String separator) {
        StringBuilder result = new StringBuilder();
        for (String value : values) {
            if (result.length() > 0) result.append(separator);
            result.append(value);
        }
        return result.toString();
    }

    private static String join(String[] values, String separator) {
        StringBuilder result = new StringBuilder();
        for (String value : values) {
            if (result.length() > 0) result.append(separator);
            result.append(value);
        }
        return result.toString();
    }
}
