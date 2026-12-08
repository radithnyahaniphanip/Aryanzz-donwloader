package app.aryanzz.music;

import android.content.Context;
import android.content.SharedPreferences;

import androidx.media3.common.MediaItem;
import androidx.media3.common.MediaMetadata;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.Comparator;
import java.util.Date;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** Local listening ledger used for top tracks, artists, albums and recap summaries. */
public final class MusicStatsStore {
    private static final String PREFERENCES = "aryanzz_music_local_v1";
    private static final String KEY = "listening_stats_v1";
    private static final Object LOCK = new Object();

    public static final class TrackStat {
        public final String mediaId;
        public final String title;
        public final String artist;
        public final String album;
        public final int plays;
        public final long listenedMs;
        public final long lastPlayedAt;

        TrackStat(String mediaId, String title, String artist, String album, int plays,
                  long listenedMs, long lastPlayedAt) {
            this.mediaId = mediaId == null ? "" : mediaId;
            this.title = title;
            this.artist = artist;
            this.album = album;
            this.plays = plays;
            this.listenedMs = listenedMs;
            this.lastPlayedAt = lastPlayedAt;
        }
    }

    public static final class NamedStat {
        public final String name;
        public final int plays;
        public final long listenedMs;

        NamedStat(String name, int plays, long listenedMs) {
            this.name = name;
            this.plays = plays;
            this.listenedMs = listenedMs;
        }
    }

    public static final class Summary {
        public final int totalPlays;
        public final long totalMs;
        public final int last30DaysPlays;
        public final long last30DaysMs;
        public final List<TrackStat> topSongs;
        public final List<NamedStat> topArtists;
        public final List<NamedStat> topAlbums;

        Summary(int totalPlays, long totalMs, int last30DaysPlays, long last30DaysMs,
                List<TrackStat> topSongs, List<NamedStat> topArtists,
                List<NamedStat> topAlbums) {
            this.totalPlays = totalPlays;
            this.totalMs = totalMs;
            this.last30DaysPlays = last30DaysPlays;
            this.last30DaysMs = last30DaysMs;
            this.topSongs = topSongs;
            this.topArtists = topArtists;
            this.topAlbums = topAlbums;
        }
    }

    private static final class MutableNamedStat {
        String name;
        int plays;
        long listenedMs;
    }

    private MusicStatsStore() {}

    public static void recordPlayStarted(Context context, MediaItem item) {
        if (context == null || item == null) return;
        synchronized (LOCK) {
            JSONObject root = load(context);
            JSONObject songs = object(root, "songs");
            String key = mediaKey(item);
            JSONObject stat = songs.optJSONObject(key);
            if (stat == null) stat = new JSONObject();
            long now = System.currentTimeMillis();
            try {
                putMetadata(stat, item);
                stat.put("plays", stat.optInt("plays", 0) + 1);
                stat.put("lastPlayedAt", now);
                songs.put(key, stat);
                root.put("songs", songs);

                JSONObject days = object(root, "days");
                String dayKey = dayKey(now);
                JSONObject day = days.optJSONObject(dayKey);
                if (day == null) day = new JSONObject();
                day.put("plays", day.optInt("plays", 0) + 1);
                days.put(dayKey, day);
                root.put("days", days);
                save(context, root);
            } catch (JSONException ignored) {}
        }
    }

    public static void recordListeningTime(Context context, MediaItem item, long deltaMs) {
        if (context == null || item == null || deltaMs <= 0L) return;
        long boundedDelta = Math.min(30000L, deltaMs);
        synchronized (LOCK) {
            JSONObject root = load(context);
            JSONObject songs = object(root, "songs");
            String key = mediaKey(item);
            JSONObject stat = songs.optJSONObject(key);
            if (stat == null) stat = new JSONObject();
            long now = System.currentTimeMillis();
            try {
                putMetadata(stat, item);
                stat.put("listenedMs", stat.optLong("listenedMs", 0L) + boundedDelta);
                stat.put("lastPlayedAt", now);
                songs.put(key, stat);
                root.put("songs", songs);

                JSONObject days = object(root, "days");
                String dayKey = dayKey(now);
                JSONObject day = days.optJSONObject(dayKey);
                if (day == null) day = new JSONObject();
                day.put("listenedMs", day.optLong("listenedMs", 0L) + boundedDelta);
                days.put(dayKey, day);
                root.put("days", days);
                save(context, root);
            } catch (JSONException ignored) {}
        }
    }

    public static Summary getSummary(Context context) {
        JSONObject root = load(context);
        JSONObject songs = object(root, "songs");
        ArrayList<TrackStat> tracks = new ArrayList<>();
        Map<String, MutableNamedStat> artists = new HashMap<>();
        Map<String, MutableNamedStat> albums = new HashMap<>();
        int totalPlays = 0;
        long totalMs = 0L;

        JSONArray keys = songs.names();
        if (keys != null) {
            for (int i = 0; i < keys.length(); i++) {
                String key = keys.optString(i);
                JSONObject item = songs.optJSONObject(key);
                if (item == null) continue;
                String title = item.optString("title", "Unknown title");
                String artist = item.optString("artist", "Unknown artist");
                String album = item.optString("album", "");
                int plays = Math.max(0, item.optInt("plays", 0));
                long listenedMs = Math.max(0L, item.optLong("listenedMs", 0L));
                long lastPlayedAt = Math.max(0L, item.optLong("lastPlayedAt", 0L));
                tracks.add(new TrackStat(key, title, artist, album, plays, listenedMs, lastPlayedAt));
                totalPlays += plays;
                totalMs += listenedMs;
                merge(artists, artist, plays, listenedMs);
                merge(albums, album, plays, listenedMs);
            }
        }

        Collections.sort(tracks, Comparator
                .comparingLong((TrackStat stat) -> stat.listenedMs).reversed()
                .thenComparing(Comparator.comparingInt((TrackStat stat) -> stat.plays).reversed()));
        List<NamedStat> topArtists = finish(artists);
        List<NamedStat> topAlbums = finish(albums);

        int recentPlays = 0;
        long recentMs = 0L;
        JSONObject days = object(root, "days");
        JSONArray dayKeys = days.names();
        String cutoff = cutoffDayKey();
        if (dayKeys != null) {
            for (int i = 0; i < dayKeys.length(); i++) {
                String key = dayKeys.optString(i);
                if (key.compareTo(cutoff) < 0) continue;
                JSONObject day = days.optJSONObject(key);
                if (day == null) continue;
                recentPlays += Math.max(0, day.optInt("plays", 0));
                recentMs += Math.max(0L, day.optLong("listenedMs", 0L));
            }
        }

        return new Summary(totalPlays, totalMs, recentPlays, recentMs,
                limitTracks(tracks, 5), limitNamed(topArtists, 5), limitNamed(topAlbums, 5));
    }

    public static List<TrackStat> getRecentlyPlayed(Context context, int limit) {
        ArrayList<TrackStat> tracks = new ArrayList<>();
        if (context == null || limit <= 0) return tracks;
        JSONObject songs = object(load(context), "songs");
        JSONArray keys = songs.names();
        if (keys != null) {
            for (int i = 0; i < keys.length(); i++) {
                String key = keys.optString(i, "");
                JSONObject item = songs.optJSONObject(key);
                if (item == null) continue;
                int plays = Math.max(0, item.optInt("plays", 0));
                if (plays <= 0) continue;
                tracks.add(new TrackStat(key,
                        item.optString("title", "Unknown title"),
                        item.optString("artist", "Unknown artist"),
                        item.optString("album", ""),
                        plays,
                        Math.max(0L, item.optLong("listenedMs", 0L)),
                        Math.max(0L, item.optLong("lastPlayedAt", 0L))));
            }
        }
        Collections.sort(tracks, Comparator
                .comparingLong((TrackStat stat) -> stat.lastPlayedAt).reversed()
                .thenComparing(Comparator.comparingInt((TrackStat stat) -> stat.plays).reversed()));
        int count = Math.min(1000, limit);
        return new ArrayList<>(tracks.subList(0, Math.min(count, tracks.size())));
    }

    private static JSONObject load(Context context) {
        SharedPreferences preferences = context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE);
        try { return new JSONObject(preferences.getString(KEY, "{}")); }
        catch (Exception ignored) { return new JSONObject(); }
    }

    private static void save(Context context, JSONObject root) {
        context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)
                .edit().putString(KEY, root.toString()).apply();
    }

    private static JSONObject object(JSONObject parent, String key) {
        JSONObject value = parent.optJSONObject(key);
        return value == null ? new JSONObject() : value;
    }

    private static String mediaKey(MediaItem item) {
        String key = item.mediaId == null ? "" : item.mediaId.trim();
        if (!key.isEmpty()) return key;
        return value(item.mediaMetadata.title) + "|" + value(item.mediaMetadata.artist);
    }

    private static void putMetadata(JSONObject target, MediaItem item) throws JSONException {
        MediaMetadata metadata = item.mediaMetadata;
        String title = value(metadata.title);
        String artist = value(metadata.artist);
        String album = value(metadata.albumTitle);
        if (!title.isEmpty()) target.put("title", title);
        if (!artist.isEmpty()) target.put("artist", artist);
        if (!album.isEmpty()) target.put("album", album);
    }

    private static String value(CharSequence value) {
        return value == null ? "" : value.toString().trim();
    }

    private static void merge(Map<String, MutableNamedStat> values, String name,
                              int plays, long listenedMs) {
        if (name == null || name.trim().isEmpty()) return;
        String normalized = name.trim().toLowerCase(Locale.ROOT);
        MutableNamedStat stat = values.get(normalized);
        if (stat == null) {
            stat = new MutableNamedStat();
            stat.name = name.trim();
            values.put(normalized, stat);
        }
        stat.plays += plays;
        stat.listenedMs += listenedMs;
    }

    private static List<NamedStat> finish(Map<String, MutableNamedStat> values) {
        ArrayList<NamedStat> result = new ArrayList<>();
        for (MutableNamedStat item : values.values()) {
            result.add(new NamedStat(item.name, item.plays, item.listenedMs));
        }
        Collections.sort(result, Comparator
                .comparingLong((NamedStat stat) -> stat.listenedMs).reversed()
                .thenComparing(Comparator.comparingInt((NamedStat stat) -> stat.plays).reversed()));
        return result;
    }

    private static List<TrackStat> limitTracks(List<TrackStat> values, int limit) {
        return new ArrayList<>(values.subList(0, Math.min(limit, values.size())));
    }

    private static List<NamedStat> limitNamed(List<NamedStat> values, int limit) {
        return new ArrayList<>(values.subList(0, Math.min(limit, values.size())));
    }

    private static String dayKey(long timestamp) {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date(timestamp));
    }

    private static String cutoffDayKey() {
        Calendar calendar = Calendar.getInstance();
        calendar.add(Calendar.DAY_OF_YEAR, -29);
        return dayKey(calendar.getTimeInMillis());
    }
}
