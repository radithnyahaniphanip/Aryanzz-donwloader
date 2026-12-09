package app.aryanzz.music;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.io.OutputStreamWriter;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** Import/export helpers for user-owned CSV and extended M3U playlists. */
public final class PlaylistInterchange {
    private static final int MAX_INPUT_CHARS = 2_000_000;
    public static final class Entry {
        public final String title;
        public final String artist;
        public final String album;
        public final long durationMs;
        public final String url;
        public final String artworkUrl;

        Entry(String title, String artist, String album, long durationMs,
              String url, String artworkUrl) {
            this.title = clean(title);
            this.artist = clean(artist);
            this.album = clean(album);
            this.durationMs = Math.max(0L, durationMs);
            this.url = clean(url);
            this.artworkUrl = clean(artworkUrl);
        }
    }

    private PlaylistInterchange() {}

    public static List<Entry> parse(InputStream input) throws IOException {
        if (input == null) throw new IOException("File playlist tidak dapat dibaca.");
        ArrayList<String> lines = new ArrayList<>();
        int totalChars = 0;
        try (BufferedReader reader = new BufferedReader(
                new InputStreamReader(input, StandardCharsets.UTF_8))) {
            String line;
            while ((line = reader.readLine()) != null) {
                if (lines.size() >= 10000) {
                    throw new IOException("Playlist terlalu besar (maksimum 10.000 baris).");
                }
                totalChars += line.length() + 1;
                if (totalChars > MAX_INPUT_CHARS) {
                    throw new IOException("File playlist terlalu besar (maksimum 2 MB teks).");
                }
                lines.add(line);
            }
        }
        String first = "";
        for (String line : lines) {
            if (!line.trim().isEmpty()) { first = line.trim(); break; }
        }
        if (first.startsWith("#EXTM3U")) return parseM3u(lines);
        return parseCsv(lines);
    }

    private static List<Entry> parseM3u(List<String> lines) {
        ArrayList<Entry> entries = new ArrayList<>();
        String title = "";
        String artist = "";
        String album = "";
        long durationMs = 0L;
        for (String raw : lines) {
            String line = raw == null ? "" : raw.trim();
            if (line.isEmpty() || line.startsWith("#EXTM3U")) continue;
            if (line.startsWith("#EXTINF:")) {
                String payload = line.substring(8);
                int comma = payload.indexOf(',');
                String seconds = comma < 0 ? payload : payload.substring(0, comma);
                try { durationMs = Math.max(0L, Long.parseLong(seconds.trim())) * 1000L; }
                catch (Exception ignored) { durationMs = 0L; }
                String label = comma < 0 ? "" : payload.substring(comma + 1).trim();
                int separator = label.indexOf(" - ");
                if (separator > 0) {
                    artist = label.substring(0, separator).trim();
                    title = label.substring(separator + 3).trim();
                } else {
                    title = label;
                    artist = "";
                }
                continue;
            }
            if (line.startsWith("#EXTALB:")) {
                album = line.substring(8).trim();
                continue;
            }
            if (line.startsWith("#EXTART:")) {
                artist = line.substring(8).trim();
                continue;
            }
            if (line.startsWith("#")) continue;
            entries.add(new Entry(title, artist, album, durationMs, line, ""));
            title = "";
            artist = "";
            album = "";
            durationMs = 0L;
        }
        return entries;
    }

    private static List<Entry> parseCsv(List<String> lines) throws IOException {
        ArrayList<Entry> entries = new ArrayList<>();
        if (lines.isEmpty()) return entries;
        List<String> first = parseCsvLine(lines.get(0));
        Map<String, Integer> columns = new LinkedHashMap<>();
        for (int i = 0; i < first.size(); i++) {
            String header = first.get(i).trim().toLowerCase(Locale.ROOT)
                    .replaceAll("[^a-z0-9]+", "_").replaceAll("^_+|_+$", "");
            if ("track_name".equals(header) || "name".equals(header)) header = "title";
            else if ("artist_name".equals(header)) header = "artist";
            else if ("album_name".equals(header)) header = "album";
            else if ("duration".equals(header) || "duration_ms".equals(header)) header = "duration_ms";
            columns.put(header, i);
        }
        boolean hasHeader = columns.containsKey("title") && columns.containsKey("artist");
        int start = hasHeader ? 1 : 0;
        for (int lineIndex = start; lineIndex < lines.size(); lineIndex++) {
            String raw = lines.get(lineIndex);
            if (raw == null || raw.trim().isEmpty()) continue;
            List<String> values = parseCsvLine(raw);
            String title = field(values, columns, hasHeader, 0, "title");
            String artist = field(values, columns, hasHeader, 1, "artist");
            String album = field(values, columns, hasHeader, 2, "album");
            String duration = field(values, columns, hasHeader, 3, "duration_ms");
            String url = field(values, columns, hasHeader, 4, "stream_url");
            if (url.isEmpty()) url = field(values, columns, hasHeader, 5, "url");
            if (url.isEmpty()) url = field(values, columns, hasHeader, 6, "source_url");
            String artwork = field(values, columns, hasHeader, 7, "artwork_url");
            long durationMs = parseDuration(duration);
            if (!title.isEmpty() || !url.isEmpty()) {
                entries.add(new Entry(title, artist, album, durationMs, url, artwork));
            }
        }
        return entries;
    }

    private static String field(List<String> values, Map<String, Integer> columns,
                                boolean hasHeader, int fallbackIndex, String name) {
        int index = hasHeader ? columns.getOrDefault(name, -1) : fallbackIndex;
        return index >= 0 && index < values.size() ? clean(values.get(index)) : "";
    }

    private static long parseDuration(String value) {
        try { return Math.max(0L, Long.parseLong(value.trim())); }
        catch (Exception ignored) { return 0L; }
    }

    private static List<String> parseCsvLine(String line) throws IOException {
        ArrayList<String> fields = new ArrayList<>();
        StringBuilder field = new StringBuilder();
        boolean quoted = false;
        for (int i = 0; i < line.length(); i++) {
            char c = line.charAt(i);
            if (c == '"') {
                if (quoted && i + 1 < line.length() && line.charAt(i + 1) == '"') {
                    field.append('"');
                    i++;
                } else {
                    quoted = !quoted;
                }
            } else if (c == ',' && !quoted) {
                fields.add(field.toString());
                field.setLength(0);
            } else {
                field.append(c);
            }
        }
        if (quoted) throw new IOException("Format CSV memiliki tanda kutip yang tidak berpasangan.");
        fields.add(field.toString());
        return fields;
    }

    public static void exportM3u(List<MusicTrack> tracks, OutputStream output)
            throws IOException {
        if (tracks == null || output == null) throw new IOException("Playlist tidak tersedia.");
        try (OutputStreamWriter writer = new OutputStreamWriter(output, StandardCharsets.UTF_8)) {
            writer.write("#EXTM3U\n");
            int written = 0;
            for (MusicTrack track : tracks) {
                if (track == null) continue;
                String url = clean(track.playableUrl());
                if (url.isEmpty()) continue;
                long seconds = track.durationMs > 0L ? Math.round(track.durationMs / 1000.0) : -1L;
                writer.write("#EXTINF:" + seconds + "," + clean(track.artist) + " - " + clean(track.title) + "\n");
                if (!track.album.isEmpty()) writer.write("#EXTALB:" + clean(track.album) + "\n");
                writer.write(url + "\n");
                written++;
            }
            if (written == 0) throw new IOException("Tidak ada lagu dengan alamat media untuk diekspor.");
            writer.flush();
        }
    }

    public static void exportCsv(List<MusicTrack> tracks, OutputStream output)
            throws IOException {
        if (tracks == null || output == null) throw new IOException("Playlist tidak tersedia.");
        try (OutputStreamWriter writer = new OutputStreamWriter(output, StandardCharsets.UTF_8)) {
            writer.write("title,artist,album,duration_ms,stream_url,source_url,artwork_url,provider,license,license_url,attribution\n");
            for (MusicTrack track : tracks) {
                if (track == null) continue;
                String[] fields = {
                        track.title, track.artist, track.album, String.valueOf(track.durationMs),
                        track.playableUrl(), track.sourceUrl, track.artworkUrl, track.provider,
                        track.license, track.licenseUrl, track.attribution
                };
                for (int i = 0; i < fields.length; i++) {
                    if (i > 0) writer.write(",");
                    writer.write(csv(fields[i]));
                }
                writer.write("\n");
            }
            writer.flush();
        }
    }

    private static String csv(String value) {
        String clean = clean(value).replace("\r", " ").replace("\n", " ");
        return "\"" + clean.replace("\"", "\"\"") + "\"";
    }

    private static String clean(String value) {
        return value == null ? "" : value.trim();
    }
}
