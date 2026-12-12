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
 * Searches Openverse's openly licensed audio catalogue.
 *
 * Openverse indexes music from multiple providers. Results retain the creator,
 * provider, original landing page and license attribution so the app can show
 * the rights information alongside playback.
 */
public final class OpenverseSource {
    private static final String SEARCH_ENDPOINT = "https://api.openverse.org/v1/audio/";
    private static final int CONNECT_TIMEOUT_MS = 12000;
    private static final int READ_TIMEOUT_MS = 18000;

    private OpenverseSource() {}

    public static List<MusicTrack> search(String query, int limit) throws Exception {
        return search(query, limit, "");
    }

    public static List<MusicTrack> search(String query, int limit, String sourceFilter) throws Exception {
        return searchPage(query,limit,sourceFilter,1);
    }

    static List<MusicTrack> searchPage(String query,int limit,String sourceFilter,int page)throws Exception{
        if(page<1||page>20)return new ArrayList<>();
        String clean = query == null ? "" : query.trim();
        List<MusicTrack> tracks = new ArrayList<>();
        if (clean.isEmpty()) return tracks;

        int safeLimit = Math.max(1, Math.min(limit, 20));
        String address = SEARCH_ENDPOINT
                + "?q=" + URLEncoder.encode(clean, StandardCharsets.UTF_8.name())
                + "&category=music"
                + "&license=" + OpenverseMusicContract.LICENSE_FILTER
                + "&filter_dead=true"
                + "&page=" + page
                + "&page_size=" + safeLimit;
        String cleanSource = sourceFilter == null ? "" : sourceFilter.trim();
        if (!cleanSource.isEmpty()) {
            if (!cleanSource.matches("[a-z_]+")) {
                throw new IllegalArgumentException("Invalid Openverse source filter");
            }
            address += "&source=" + URLEncoder.encode(cleanSource, StandardCharsets.UTF_8.name());
        }

        return parseResults(fetchJson(address), safeLimit);
    }

    static List<MusicTrack> findById(String id) throws Exception {
        return findById(id, true);
    }

    static List<MusicTrack> findById(String id, boolean followRedirects) throws Exception {
        if (id == null || !id.matches("[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}"))
            return new ArrayList<>();
        JSONObject item = new JSONObject(fetchJson(SEARCH_ENDPOINT + id + "/", followRedirects));
        if (!id.equals(item.optString("id", ""))) return new ArrayList<>();
        return parseResults(new JSONObject().put("results", new JSONArray().put(item)).toString(), 1);
    }

    private static String fetchJson(String address) throws Exception {
        return fetchJson(address, true);
    }

    private static String fetchJson(String address, boolean followRedirects) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        connection.setRequestMethod("GET");
        connection.setConnectTimeout(CONNECT_TIMEOUT_MS);
        connection.setReadTimeout(READ_TIMEOUT_MS);
        connection.setInstanceFollowRedirects(followRedirects);
        connection.setRequestProperty("Accept", "application/json");
        connection.setRequestProperty("User-Agent", "Auralys/1.0");

        try {
            int status = connection.getResponseCode();
            InputStream stream = status >= 200 && status < 300
                    ? connection.getInputStream() : connection.getErrorStream();
            if (stream == null) throw new IllegalStateException("Openverse returned HTTP " + status);

            StringBuilder body = new StringBuilder();
            try (InputStream input = stream;
                 BufferedReader reader = new BufferedReader(
                         new InputStreamReader(input, StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) {
                    body.append(line);
                    if (body.length() > 2_000_000) {
                        throw new IllegalStateException("Openverse response is too large");
                    }
                }
            }
            if (status < 200 || status >= 300) {
                throw new IllegalStateException("Openverse returned HTTP " + status);
            }

            return body.toString();
        } finally {
            connection.disconnect();
        }
    }

    static List<MusicTrack> parseResults(String body, int safeLimit) throws Exception {
        List<MusicTrack> tracks = new ArrayList<>();
        JSONArray results = new JSONObject(body).optJSONArray("results");
        if (results == null) return tracks;

        for (int i = 0; i < results.length() && tracks.size() < safeLimit; i++) {
            JSONObject item = results.optJSONObject(i);
            if (item == null) continue;

            String category = item.optString("category", "music");
            if (!category.isEmpty() && !"music".equalsIgnoreCase(category)) continue;

            String id = item.optString("id", "");
            String title = item.optString("title", "").trim();
            String mediaUrl = item.optString("url", "");
            String landingUrl = item.optString("foreign_landing_url", "");
            String licenseUrl = item.optString("license_url", "");
            String licenseCode = item.optString("license", "");
            if (id.isEmpty() || title.isEmpty()
                    || !mediaUrl.startsWith("https://")
                    || !landingUrl.startsWith("https://")
                    || !licenseUrl.startsWith("https://")
                    || !isCommerciallyUsableLicense(licenseCode, licenseUrl)) {
                continue;
            }

            String version = item.optString("license_version", "");
            String license = formatLicense(licenseCode, version);
            String creator = item.optString("creator", "Unknown creator");
            String provider = item.optString("provider",
                    item.optString("source", "Openverse"));
            String artwork = secureUrl(item.optString("thumbnail", ""));
            long durationMs = OpenverseMusicContract.durationMs(item.optDouble("duration", 0.0));

            tracks.add(new MusicTrack(
                    id, title, creator, "", artwork, mediaUrl,
                    "openverse", landingUrl, durationMs, true,
                    provider, license, licenseUrl,
                    item.optString("attribution", "")
            ));
        }
        return tracks;
    }

    private static String secureUrl(String value) {
        if (value == null) return "";
        String clean = value.trim();
        if (clean.startsWith("http://")) clean = "https://" + clean.substring(7);
        try {
            URL parsed = new URL(clean);
            return "https".equalsIgnoreCase(parsed.getProtocol())
                    && parsed.getHost() != null && !parsed.getHost().isEmpty()
                    ? clean : "";
        } catch (Exception ignored) {
            return "";
        }
    }

    private static boolean isCommerciallyUsableLicense(String code, String licenseUrl) {
        String normalized = code == null ? "" : code.trim().toLowerCase(Locale.ROOT);
        String normalizedUrl = licenseUrl == null
                ? "" : licenseUrl.trim().toLowerCase(Locale.ROOT);

        // Do not trust a permissive code when its URL points to an NC or ND license.
        if (normalized.contains("nc") || normalized.contains("nd")
                || normalizedUrl.contains("/by-nc")
                || normalizedUrl.contains("/by-nd")
                || !isCreativeCommonsLicenseUrl(normalizedUrl)) {
            return false;
        }

        if ("cc0".equals(normalized)) {
            return normalizedUrl.contains("/publicdomain/zero/");
        }
        if ("pdm".equals(normalized) || "publicdomain".equals(normalized) || "public-domain".equals(normalized)) {
            return normalizedUrl.contains("/publicdomain/mark/");
        }
        if ("by".equals(normalized)) {
            return normalizedUrl.contains("/licenses/by/");
        }
        return "by-sa".equals(normalized) && normalizedUrl.contains("/licenses/by-sa/");
    }

    private static boolean isCreativeCommonsLicenseUrl(String value) {
        try {
            URL url = new URL(value);
            return "https".equalsIgnoreCase(url.getProtocol())
                    && "creativecommons.org".equalsIgnoreCase(url.getHost());
        } catch (Exception ignored) {
            return false;
        }
    }

    private static String formatLicense(String code, String version) {
        String normalized = code.trim().toLowerCase(Locale.ROOT);
        String label;
        if ("cc0".equals(normalized)) label = "CC0";
        else if ("pdm".equals(normalized) || "publicdomain".equals(normalized) || "public-domain".equals(normalized)) {
            label = "Public Domain";
        } else label = "CC " + normalized.toUpperCase(Locale.ROOT);
        return version == null || version.trim().isEmpty()
                ? label : label + " " + version.trim();
    }
}
