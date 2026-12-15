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
        return search(query, limit, sourceFilter, 1);
    }

    public static List<MusicTrack> search(String query, int limit, String sourceFilter, int page)
            throws Exception {
        String clean = query == null ? "" : query.trim();
        List<MusicTrack> tracks = new ArrayList<>();
        if (clean.isEmpty()) return tracks;

        int safeLimit = Math.max(1, Math.min(limit, 20));
        String address = SEARCH_ENDPOINT
                + "?q=" + URLEncoder.encode(clean, StandardCharsets.UTF_8.name())
                + "&category=music"
                + "&filter_dead=true"
                + "&page=" + Math.max(1, page)
                + "&page_size=" + safeLimit;
        String cleanSource = sourceFilter == null ? "" : sourceFilter.trim();
        if (!cleanSource.isEmpty()) {
            if (!cleanSource.matches("[a-z_]+")) {
                throw new IllegalArgumentException("Invalid Openverse source filter");
            }
            address += "&source=" + URLEncoder.encode(cleanSource, StandardCharsets.UTF_8.name());
        }

        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        connection.setRequestMethod("GET");
        connection.setConnectTimeout(CONNECT_TIMEOUT_MS);
        connection.setReadTimeout(READ_TIMEOUT_MS);
        connection.setInstanceFollowRedirects(true);
        connection.setRequestProperty("Accept", "application/json");
        connection.setRequestProperty("User-Agent", "ARYANZZMusic/1.0");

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

            JSONArray results = new JSONObject(body.toString()).optJSONArray("results");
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
                String normalizedLicenseCode = licenseCode.trim().toLowerCase(Locale.ROOT);
                String normalizedLicenseUrl = licenseUrl.toLowerCase(Locale.ROOT);
                boolean reusableLicenseCode = "by".equals(normalizedLicenseCode)
                        || "by-sa".equals(normalizedLicenseCode)
                        || "cc0".equals(normalizedLicenseCode)
                        || "pdm".equals(normalizedLicenseCode)
                        || "publicdomain".equals(normalizedLicenseCode);
                boolean reusableLicenseUrl = normalizedLicenseUrl.contains("/licenses/by/")
                        || normalizedLicenseUrl.contains("/licenses/by-sa/")
                        || normalizedLicenseUrl.contains("/publicdomain/");
                // Only CC BY, CC BY-SA, CC0 and Public Domain terms enter the
                // monetizable catalogue. NC, ND and unknown licences are excluded.
                if (!reusableLicenseCode && !reusableLicenseUrl) continue;
                if (normalizedLicenseCode.contains("by-nc")
                        || normalizedLicenseCode.contains("by-nd")
                        || normalizedLicenseCode.contains("non-commercial")
                        || normalizedLicenseCode.contains("noncommercial")
                        || normalizedLicenseCode.contains("no-derivatives")
                        || normalizedLicenseCode.contains("all rights reserved")
                        || normalizedLicenseUrl.contains("/by-nc/")
                        || normalizedLicenseUrl.contains("/by-nd/")) {
                    continue;
                }
                if (id.isEmpty() || title.isEmpty()
                        || !mediaUrl.startsWith("https://")
                        || !landingUrl.startsWith("https://")
                        || !licenseUrl.startsWith("https://")
                        || licenseCode.isEmpty()) {
                    continue;
                }

                String version = item.optString("license_version", "");
                String license = formatLicense(licenseCode, version);
                String creator = item.optString("creator", "Unknown creator");
                String provider = item.optString("provider",
                        item.optString("source", "Openverse"));
                String artwork = item.optString("thumbnail", "");
                // Openverse's API defines duration in milliseconds (not seconds).
                long durationMs = Math.max(0L,
                        Math.round(item.optDouble("duration", 0.0)));
                // Reject declared preview-sized assets. Unknown duration remains eligible
                // for discovery, but is not used as proof of a full-length recording.
                if (durationMs > 0L && durationMs <= 30000L) continue;

                tracks.add(new MusicTrack(
                        id, title, creator, "", artwork, mediaUrl,
                        "openverse", landingUrl, durationMs, false,
                        provider, license, licenseUrl,
                        item.optString("attribution", "")
                ));
            }
            return tracks;
        } finally {
            connection.disconnect();
        }
    }

    private static String formatLicense(String code, String version) {
        String normalized = code.trim().toLowerCase(Locale.ROOT);
        String label;
        if ("cc0".equals(normalized)) label = "CC0";
        else if ("publicdomain".equals(normalized) || "public-domain".equals(normalized)) {
            label = "Public Domain";
        } else label = "CC " + normalized.toUpperCase(Locale.ROOT);
        return version == null || version.trim().isEmpty()
                ? label : label + " " + version.trim();
    }
}
