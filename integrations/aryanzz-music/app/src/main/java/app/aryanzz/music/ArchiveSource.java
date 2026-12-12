package app.aryanzz.music;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Read-only discovery and streaming adapter for openly licensed Internet Archive audio.
 *
 * Search is restricted to items that declare a Creative Commons or Public Domain
 * license URL. The original item page and license are retained for attribution.
 * This adapter only discovers streams. The separate offline cache accepts only the
 * open licenses verified here and preserves the original attribution metadata.
 */
public final class ArchiveSource {
    private static final String SEARCH_ENDPOINT = "https://archive.org/advancedsearch.php";
    private static final String METADATA_ENDPOINT = "https://archive.org/metadata/";
    private static final int CONNECT_TIMEOUT_MS = 8000;
    private static final int READ_TIMEOUT_MS = 12000;
    private static final int MAX_BODY_CHARS = 3_000_000;

    private ArchiveSource() {}

    public static List<MusicTrack> search(String query, int limit) throws Exception {
        return searchPage(query,limit,1);
    }

    static List<MusicTrack> searchPage(String query,int limit,int page)throws Exception{
        if(page<1||page>20)return new ArrayList<>();
        String clean = query == null ? "" : query.trim();
        List<MusicTrack> tracks = new ArrayList<>();
        if (clean.isEmpty()) return tracks;

        String safeQuery = clean.replaceAll("[^\\p{L}\\p{N} ]", " ")
                .replaceAll("\\s+", " ").trim();
        if (safeQuery.isEmpty()) return tracks;

        int safeLimit = Math.max(1, Math.min(limit, 10));
        StringBuilder termClauses = new StringBuilder();
        String[] terms = safeQuery.split("\\s+");
        int usedTerms = 0;
        for (String term : terms) {
            if (term.isEmpty() || usedTerms >= 8) continue;
            if (usedTerms > 0) termClauses.append(" AND ");
            String quoted = "\"" + term + "\"";
            termClauses.append("(title:").append(quoted)
                    .append(" OR creator:").append(quoted)
                    .append(" OR subject:").append(quoted).append(")");
            usedTerms++;
        }
        if (usedTerms == 0) return tracks;
        String lucene = "mediatype:audio AND licenseurl:http* AND NOT collection:librivox* AND NOT collection:audio_book* AND NOT collection:podcast* AND (" + termClauses + ")";
        StringBuilder address = new StringBuilder(SEARCH_ENDPOINT)
                .append("?q=").append(encode(lucene))
                .append("&fl%5B%5D=identifier")
                .append("&fl%5B%5D=title")
                .append("&fl%5B%5D=creator")
                .append("&fl%5B%5D=licenseurl")
                .append("&fl%5B%5D=collection")
                .append("&fl%5B%5D=subject")
                .append("&fl%5B%5D=access-restricted-item")
                .append("&rows=").append(Math.min(60, safeLimit * 6))
                .append("&page=").append(page).append("&sort%5B%5D=downloads%20desc&sort%5B%5D=identifier%20asc&output=json");

        JSONObject payload = new JSONObject(get(address.toString()));
        JSONObject response = payload.optJSONObject("response");
        JSONArray docs = response == null ? null : response.optJSONArray("docs");
        if (docs == null) return tracks;

        for (int i = 0; i < docs.length() && tracks.size() < safeLimit; i++) {
            JSONObject doc = docs.optJSONObject(i);
            if (doc == null) continue;

            String identifier = doc.optString("identifier", "").trim();
            String licenseUrl = secureUrl(firstString(doc.opt("licenseurl")));
            String title = cleanText(doc.optString("title", ""));
            String creator = cleanText(firstString(doc.opt("creator")));
            String collections = cleanText(allStrings(doc.opt("collection")));
            String subjects = cleanText(allStrings(doc.opt("subject")));
            if (identifier.isEmpty() || title.isEmpty() || !isOpenLicense(licenseUrl)) continue;
            if (isTruthy(firstString(doc.opt("access-restricted-item")))) continue;
            if (isSpokenWordItem(identifier, title, collections, subjects)) continue;

            try {
                String filesAddress = METADATA_ENDPOINT + encodePathSegment(identifier)
                        + "/files?start=0&count=80";
                JSONObject filePayload = new JSONObject(get(filesAddress));
                JSONArray files = filePayload.optJSONArray("result");
                if (files == null) files = filePayload.optJSONArray("files");
                if (files == null) continue;

                JSONObject selected = choosePlayableFile(files);
                if (selected == null) continue;

                String fileName = selected.optString("name", "").trim();
                if (fileName.isEmpty()) continue;
                String streamUrl = "https://archive.org/download/" + encodePathSegment(identifier)
                        + "/" + encodePathSegment(fileName);
                String sourceUrl = "https://archive.org/details/" + encodePathSegment(identifier);
                long durationMs = parseDurationMs(selected.opt("length"));
                String year = cleanText(doc.optString("year", ""));
                String album = year;
                String artwork = "https://archive.org/services/img/" + encodePathSegment(identifier);
                String attribution = title + " by " + creator
                        + ". Source: Internet Archive. License: " + licenseUrl;

                tracks.add(new MusicTrack(
                        identifier + "-" + fileName,
                        title,
                        creator.isEmpty() ? "Unknown creator" : creator,
                        album,
                        artwork,
                        streamUrl,
                        "internet_archive",
                        sourceUrl,
                        durationMs,
                        true,
                        "Internet Archive",
                        formatLicense(licenseUrl),
                        licenseUrl,
                        attribution
                ));
            } catch (Exception itemError) {
                // One unavailable Archive item must not prevent other catalogue results.
            }
        }
        return tracks;
    }

    private static JSONObject choosePlayableFile(JSONArray files) {
        JSONObject best = null;
        int bestRank = Integer.MAX_VALUE;
        for (int i = 0; i < files.length(); i++) {
            JSONObject file = files.optJSONObject(i);
            if (file == null || isTruthy(file.optString("private", "false"))) continue;
            String name = file.optString("name", "").trim().toLowerCase(Locale.ROOT);
            String format = file.optString("format", "").toLowerCase(Locale.ROOT);
            int rank;
            if (name.endsWith(".mp3")) rank = 0;
            else if (name.endsWith(".m4a")) rank = 1;
            else if (name.endsWith(".ogg") || name.endsWith(".oga")) rank = 2;
            else if (name.endsWith(".opus")) rank = 3;
            else if (name.endsWith(".flac")) rank = 4;
            else if (name.endsWith(".wav")) rank = 5;
            else continue;

            if (format.contains("encrypted") || format.contains("metadata")
                    || format.contains("thumbnail")) continue;
            if (rank < bestRank) {
                best = file;
                bestRank = rank;
            }
        }
        return best;
    }

    private static String get(String address) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        connection.setRequestMethod("GET");
        connection.setConnectTimeout(CONNECT_TIMEOUT_MS);
        connection.setReadTimeout(READ_TIMEOUT_MS);
        connection.setInstanceFollowRedirects(true);
        connection.setRequestProperty("Accept", "application/json");
        connection.setRequestProperty("User-Agent", "Auralys/1.0 (read-only catalogue)");
        try {
            int status = connection.getResponseCode();
            InputStream stream = status >= 200 && status < 300
                    ? connection.getInputStream() : connection.getErrorStream();
            if (stream == null) throw new IllegalStateException("Internet Archive returned HTTP " + status);
            StringBuilder body = new StringBuilder();
            try (InputStream input = stream;
                 BufferedReader reader = new BufferedReader(
                         new InputStreamReader(input, StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    body.append(line);
                    if (body.length() > MAX_BODY_CHARS) {
                        throw new IllegalStateException("Internet Archive response is too large");
                    }
                }
            }
            if (status < 200 || status >= 300) {
                throw new IllegalStateException("Internet Archive returned HTTP " + status);
            }
            return body.toString();
        } finally {
            connection.disconnect();
        }
    }

    private static String firstString(Object value) {
        if (value == null || value == JSONObject.NULL) return "";
        if (value instanceof JSONArray) {
            JSONArray array = (JSONArray) value;
            return array.length() == 0 ? "" : array.optString(0, "");
        }
        return String.valueOf(value);
    }

    private static String allStrings(Object value) {
        if (value == null || value == JSONObject.NULL) return "";
        if (value instanceof JSONArray) {
            JSONArray array = (JSONArray) value;
            List<String> values = new ArrayList<>();
            for (int i = 0; i < array.length(); i++) {
                String item = array.optString(i, "").trim();
                if (!item.isEmpty()) values.add(item);
            }
            return String.join(" ", values);
        }
        return String.valueOf(value);
    }

    private static boolean isSpokenWordItem(String identifier, String title, String collection, String subject) {
        String combined = (identifier + " " + title + " " + collection + " " + subject)
                .toLowerCase(Locale.ROOT).replace('-', '_').replace(' ', '_');
        return combined.contains("librivox")
                || combined.contains("audio_book")
                || combined.contains("audiobook")
                || combined.contains("podcast")
                || combined.contains("spoken_word")
                || combined.contains("lecture")
                || combined.contains("speech")
                || combined.contains("talk_radio");
    }

    private static String cleanText(String value) {
        if (value == null) return "";
        return value.replaceAll("<[^>]*>", " ").replaceAll("\\s+", " ").trim();
    }

    private static boolean isTruthy(String value) {
        if (value == null) return false;
        String normalized = value.trim().toLowerCase(Locale.ROOT);
        return "true".equals(normalized) || "1".equals(normalized) || "yes".equals(normalized);
    }

    private static boolean isOpenLicense(String value) {
        String normalized = value == null ? "" : value.toLowerCase(Locale.ROOT);
        boolean creativeCommons = normalized.startsWith("https://creativecommons.org/licenses/")
                || normalized.startsWith("http://creativecommons.org/licenses/");
        boolean publicDomain = normalized.startsWith("https://creativecommons.org/publicdomain/")
                || normalized.startsWith("http://creativecommons.org/publicdomain/");
        return (creativeCommons && !normalized.contains("/by-nc")
                && !normalized.contains("/by-nd"))
                || publicDomain;
    }

    private static String formatLicense(String url) {
        String normalized = url == null ? "" : url.toLowerCase(Locale.ROOT);
        if (normalized.contains("/publicdomain/")) return "Public Domain";
        if (normalized.contains("/licenses/")) return "Creative Commons (see license)";
        return "Open license (see source)";
    }

    private static long parseDurationMs(Object value) {
        if (value == null || value == JSONObject.NULL) return 0L;
        String raw = String.valueOf(value).trim();
        try {
            if (raw.contains(":")) {
                String[] parts = raw.split(":");
                double seconds = 0;
                for (String part : parts) seconds = seconds * 60 + Double.parseDouble(part);
                return Math.max(0L, (long) (seconds * 1000.0));
            }
            return Math.max(0L, (long) (Double.parseDouble(raw) * 1000.0));
        } catch (Exception ignored) {
            return 0L;
        }
    }

    private static String secureUrl(String value) {
        if (value == null) return "";
        String clean = value.trim();
        if (clean.startsWith("http://")) clean = "https://" + clean.substring(7);
        return clean.startsWith("https://") ? clean : "";
    }

    private static String encode(String value) throws Exception {
        return URLEncoder.encode(value, StandardCharsets.UTF_8.name());
    }

    private static String encodePathSegment(String value) throws Exception {
        return URLEncoder.encode(value, StandardCharsets.UTF_8.name()).replace("+", "%20");
    }
}
