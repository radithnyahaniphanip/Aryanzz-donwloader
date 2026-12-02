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
 * Searches Wikimedia Commons for audio files with reusable open-license metadata.
 * The original file page, creator, license and attribution are retained.
 */
public final class WikimediaSource {
    private static final String API_ENDPOINT = "https://commons.wikimedia.org/w/api.php";
    private static final int CONNECT_TIMEOUT_MS = 10000;
    private static final int READ_TIMEOUT_MS = 15000;
    private static final int MAX_BODY_CHARS = 2_000_000;

    private WikimediaSource() {}

    public static List<MusicTrack> search(String query, int limit) throws Exception {
        String clean = query == null ? "" : query.trim();
        List<MusicTrack> tracks = new ArrayList<>();
        if (clean.isEmpty()) return tracks;

        String safeQuery = clean.replaceAll("[^\\p{L}\\p{N} _-]", " ")
                .replaceAll("\\s+", " ").trim();
        if (safeQuery.isEmpty()) return tracks;

        int safeLimit = Math.max(1, Math.min(limit, 20));
        String address = API_ENDPOINT
                + "?action=query"
                + "&format=json"
                + "&origin=*"
                + "&generator=search"
                + "&gsrsearch=" + encode("filetype:audio " + safeQuery)
                + "&gsrnamespace=6"
                + "&gsrlimit=" + Math.min(30, safeLimit * 2)
                + "&prop=imageinfo"
                + "&iiprop=url%7Cextmetadata";

        JSONObject payload = new JSONObject(get(address));
        JSONObject queryObject = payload.optJSONObject("query");
        JSONObject pages = queryObject == null ? null : queryObject.optJSONObject("pages");
        if (pages == null) return tracks;

        JSONArray pageIds = new JSONArray();
        for (String key : pages.keySet()) pageIds.put(key);
        for (int i = 0; i < pageIds.length() && tracks.size() < safeLimit; i++) {
            JSONObject page = pages.optJSONObject(pageIds.optString(i));
            if (page == null) continue;
            JSONArray imageInfo = page.optJSONArray("imageinfo");
            JSONObject info = imageInfo == null ? null : imageInfo.optJSONObject(0);
            if (info == null) continue;

            String mediaUrl = secureUrl(info.optString("url", ""));
            if (!isAudioFile(mediaUrl)) continue;

            JSONObject metadata = info.optJSONObject("extmetadata");
            if (metadata == null) continue;
            String licenseName = metadataValue(metadata, "LicenseShortName");
            String licenseUrl = secureUrl(metadataValue(metadata, "LicenseUrl"));
            if (!isOpenLicense(licenseUrl, licenseName)) continue;

            String pageTitle = cleanText(page.optString("title", ""));
            String title = metadataValue(metadata, "ObjectName");
            if (title.isEmpty()) title = pageTitle.replaceFirst("(?i)^File:", "").trim();
            if (title.isEmpty()) continue;

            String artist = metadataValue(metadata, "Artist");
            if (artist.isEmpty()) artist = metadataValue(metadata, "Credit");
            if (artist.isEmpty()) artist = "Kontributor Wikimedia Commons";

            String pageId = page.optString("pageid", "");
            if (pageId.isEmpty()) continue;
            String sourceUrl = "https://commons.wikimedia.org/?curid=" + pageId;
            String attribution = metadataValue(metadata, "Credit");
            if (attribution.isEmpty()) attribution = artist + ".";
            attribution = attribution + " Source: Wikimedia Commons. License: " + licenseUrl;

            tracks.add(new MusicTrack(
                    "commons-" + pageId,
                    title,
                    artist,
                    "",
                    "",
                    mediaUrl,
                    "wikimedia_commons",
                    sourceUrl,
                    0L,
                    false,
                    "Wikimedia Commons",
                    licenseName.isEmpty() ? "Creative Commons / Public Domain" : licenseName,
                    licenseUrl,
                    attribution
            ));
        }
        return tracks;
    }

    private static String metadataValue(JSONObject metadata, String key) {
        JSONObject entry = metadata.optJSONObject(key);
        return entry == null ? "" : cleanText(entry.optString("value", ""));
    }

    private static String cleanText(String value) {
        if (value == null) return "";
        return value.replaceAll("<[^>]*>", " ")
                .replace("&amp;", "&")
                .replace("&#39;", "'")
                .replace("&quot;", "\\\"")
                .replace("&lt;", "<")
                .replace("&gt;", ">")
                .replaceAll("\\s+", " ").trim();
    }

    private static boolean isAudioFile(String url) {
        if (url == null || url.isEmpty()) return false;
        String path = url.toLowerCase(Locale.ROOT).split("\\?", 2)[0];
        return path.matches(".*\\.(mp3|ogg|oga|opus|flac|wav|m4a|aac)$");
    }

    private static boolean isOpenLicense(String url, String shortName) {
        String normalizedUrl = url == null ? "" : url.toLowerCase(Locale.ROOT);
        String normalizedName = shortName == null ? "" : shortName.toLowerCase(Locale.ROOT);
        String combined = normalizedUrl + " " + normalizedName;
        if (combined.contains("by-nc") || combined.contains("by-nd")
                || combined.contains("non-commercial") || combined.contains("noncommercial")
                || combined.contains("no derivatives") || combined.contains("all rights reserved")) {
            return false;
        }
        return normalizedUrl.startsWith("https://creativecommons.org/licenses/by/")
                || normalizedUrl.startsWith("https://creativecommons.org/licenses/by-sa/")
                || normalizedUrl.startsWith("https://creativecommons.org/publicdomain/")
                || normalizedUrl.startsWith("http://creativecommons.org/licenses/by/")
                || normalizedUrl.startsWith("http://creativecommons.org/licenses/by-sa/")
                || normalizedUrl.startsWith("http://creativecommons.org/publicdomain/");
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

    private static String get(String address) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        connection.setRequestMethod("GET");
        connection.setConnectTimeout(CONNECT_TIMEOUT_MS);
        connection.setReadTimeout(READ_TIMEOUT_MS);
        connection.setInstanceFollowRedirects(true);
        connection.setRequestProperty("Accept", "application/json");
        connection.setRequestProperty("User-Agent", "ARYANZZMusic/1.0 (Wikimedia Commons audio search)");
        try {
            int status = connection.getResponseCode();
            InputStream stream = status >= 200 && status < 300
                    ? connection.getInputStream() : connection.getErrorStream();
            if (stream == null) throw new IllegalStateException("Wikimedia Commons returned HTTP " + status);
            StringBuilder body = new StringBuilder();
            try (InputStream input = stream;
                 BufferedReader reader = new BufferedReader(
                         new InputStreamReader(input, StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    body.append(line);
                    if (body.length() > MAX_BODY_CHARS) {
                        throw new IllegalStateException("Wikimedia Commons response is too large");
                    }
                }
            }
            if (status < 200 || status >= 300) {
                throw new IllegalStateException("Wikimedia Commons returned HTTP " + status);
            }
            return body.toString();
        } finally {
            connection.disconnect();
        }
    }
}
