package app.aryanzz.music;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

public final class ShazamSource {
    private ShazamSource() {}

    public static List<MusicTrack> discoverCharts(int limit) throws Exception {
        List<MusicTrack> shazam = new ArrayList<>();
        try {
            shazam = topIndonesia(limit);
        } catch (Exception ignored) {
            // Shazam's public chart endpoint is undocumented and may be blocked by some networks.
        }
        // Apple Music is used only as a chart/artwork metadata fallback. Its preview URL
        // must never be treated as a full-length native stream in ARYANZZ.
        try {
            List<MusicTrack> apple = AppleMusicSource.topCharts(limit);
            if (shazam.isEmpty()) return asDiscoveryTracks(apple, "Apple Music Indonesia chart metadata");
            if (!apple.isEmpty()) return mergeAppleArtwork(shazam, apple);
        } catch (Exception ignored) {
            // Keep the original Shazam chart available when the artwork catalogue is offline.
        }
        return shazam;
    }

    private static List<MusicTrack> asDiscoveryTracks(List<MusicTrack> apple, String provider) {
        List<MusicTrack> discovery = new ArrayList<>();
        for (MusicTrack track : apple) {
            if (track == null) continue;
            discovery.add(new MusicTrack(track.id, track.title, track.artist, track.album,
                    track.artworkUrl, "", "shazam_chart", track.sourceUrl, 0L, false,
                    provider + " · discovery only", "", "", ""));
        }
        return discovery;
    }

    private static List<MusicTrack> mergeAppleArtwork(List<MusicTrack> chart,
                                                       List<MusicTrack> apple) {
        List<MusicTrack> enriched = new ArrayList<>();
        for (MusicTrack chartTrack : chart) {
            MusicTrack match = findAppleMatch(chartTrack, apple);
            if (match == null) {
                enriched.add(chartTrack);
                continue;
            }
            String provider = "Shazam Charts Indonesia · Apple Music";
            enriched.add(new MusicTrack(chartTrack.id, chartTrack.title, chartTrack.artist, "",
                    match.artworkUrl, "", "shazam_chart", match.sourceUrl, 0L, false,
                    provider + " · artwork metadata", "", "", ""));
        }
        return enriched;
    }

    private static MusicTrack findAppleMatch(MusicTrack chartTrack, List<MusicTrack> apple) {
        if (chartTrack == null || apple == null) return null;
        String wantedTitle = normalize(chartTrack.title);
        String wantedArtist = normalize(chartTrack.artist);
        if (wantedTitle.isEmpty() || wantedArtist.isEmpty()) return null;
        for (MusicTrack candidate : apple) {
            if (candidate == null || !"apple_catalog".equals(candidate.source)) continue;
            if (!wantedTitle.equals(normalize(candidate.title))) continue;
            String candidateArtist = normalize(candidate.artist);
            if (!candidateArtist.isEmpty()
                    && (candidateArtist.equals(wantedArtist)
                    || candidateArtist.contains(wantedArtist)
                    || wantedArtist.contains(candidateArtist))) {
                return candidate;
            }
        }
        return null;
    }

    private static String normalize(String value) {
        if (value == null) return "";
        return value.toLowerCase(java.util.Locale.ROOT)
                .replaceAll("\\s*\\((feat\\.?|ft\\.?)[^)]*\\)", "")
                .replaceAll("\\s*\\[(feat\\.?|ft\\.?)[^]]*\\]", "")
                .replaceAll("[^\\p{L}\\p{N}]+", " ")
                .trim().replaceAll("\\s+", " ");
    }

    public static List<MusicTrack> topIndonesia(int limit) throws Exception {
        try {
            List<MusicTrack> local = fetchChart(
                    "https://www.shazam.com/services/charts/csv/top-200/indonesia/",
                    "Shazam Charts Indonesia", limit);
            if (!local.isEmpty()) return local;
        } catch (Exception ignored) {
            // The country slug is an undocumented upstream detail; use the world chart as fallback.
        }
        return fetchChart("https://www.shazam.com/services/charts/csv/top-200/world/",
                "Shazam Global Top 200", limit);
    }

    private static List<MusicTrack> fetchChart(String address, String provider, int limit)
            throws Exception {
        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        connection.setRequestMethod("GET");
        connection.setConnectTimeout(10000);
        connection.setReadTimeout(15000);
        connection.setInstanceFollowRedirects(true);
        connection.setRequestProperty("Accept", "*/*");
        connection.setRequestProperty("Accept-Language", "en-US");
        connection.setRequestProperty("X-Shazam-Platform", "IPHONE");
        connection.setRequestProperty("X-Shazam-AppVersion", "14.1.0");
        connection.setRequestProperty("User-Agent",
                "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1");
        try {
            int status = connection.getResponseCode();
            if (status < 200 || status >= 300) {
                throw new IllegalStateException("Shazam chart returned HTTP " + status);
            }
            StringBuilder body = new StringBuilder();
            try (InputStream input = connection.getInputStream();
                 BufferedReader reader = new BufferedReader(
                         new InputStreamReader(input, StandardCharsets.UTF_8))) {
                String line;
                while ((line = reader.readLine()) != null) body.append(line).append('\n');
            }

            List<String[]> rows = parseCsv(body.toString());
            List<MusicTrack> tracks = new ArrayList<>();
            int max = Math.max(1, Math.min(limit, 200));
            for (String[] row : rows) {
                if (row.length != 3) continue;
                String rank = row[0].trim();
                String artist = row[1].trim();
                String title = row[2].trim();
                if (!rank.matches("[0-9]+") || artist.isEmpty() || title.isEmpty()) continue;
                String id = rank + "-" + artist + "-" + title;
                tracks.add(new MusicTrack(id, title, artist, "", "", "",
                        "shazam_chart", "", 0L, false, provider, "", "", ""));
                if (tracks.size() >= max) break;
            }
            return tracks;
        } finally {
            connection.disconnect();
        }
    }

    private static List<String[]> parseCsv(String csv) {
        List<String[]> rows = new ArrayList<>();
        List<String> fields = new ArrayList<>();
        StringBuilder field = new StringBuilder();
        boolean quoted = false;
        for (int i = 0; i < csv.length(); i++) {
            char ch = csv.charAt(i);
            if (quoted) {
                if (ch == '"' && i + 1 < csv.length() && csv.charAt(i + 1) == '"') {
                    field.append('"');
                    i++;
                } else if (ch == '"') {
                    quoted = false;
                } else {
                    field.append(ch);
                }
            } else if (ch == '"' && field.length() == 0) {
                quoted = true;
            } else if (ch == ',') {
                fields.add(field.toString());
                field.setLength(0);
            } else if (ch == '\n' || ch == '\r') {
                if (ch == '\r' && i + 1 < csv.length() && csv.charAt(i + 1) == '\n') i++;
                fields.add(field.toString());
                field.setLength(0);
                if (!fields.isEmpty()) rows.add(fields.toArray(new String[0]));
                fields.clear();
            } else {
                field.append(ch);
            }
        }
        if (field.length() > 0 || !fields.isEmpty()) {
            fields.add(field.toString());
            rows.add(fields.toArray(new String[0]));
        }
        return rows;
    }
}
