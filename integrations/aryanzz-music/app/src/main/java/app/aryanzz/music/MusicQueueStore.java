package app.aryanzz.music;

import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * Persists the last playable Media3 queue without changing the library JSON schema.
 *
 * The caller remains responsible for validating source URLs before restoring
 * entries into Media3. Queue snapshots are bounded to avoid unbounded preference
 * growth when a user starts a very large catalogue result set.
 */
public final class MusicQueueStore {
    private static final String KEY = "playback_queue_snapshot_v1";
    private static final int SCHEMA_VERSION = 1;
    private static final int MAX_QUEUE_ITEMS = 500;
    private static final long MAX_POSITION_MS = 24L * 60L * 60L * 1000L;

    public static final class Snapshot {
        public final List<MusicTrack> tracks;
        public final int currentIndex;
        public final long positionMs;
        public final boolean shuffleEnabled;
        public final int repeatMode;

        private Snapshot(List<MusicTrack> tracks, int currentIndex, long positionMs,
                         boolean shuffleEnabled, int repeatMode) {
            this.tracks = tracks;
            this.currentIndex = currentIndex;
            this.positionMs = positionMs;
            this.shuffleEnabled = shuffleEnabled;
            this.repeatMode = repeatMode;
        }
    }

    private MusicQueueStore() {
    }

    public static void save(SharedPreferences preferences, List<MusicTrack> tracks,
                            int currentIndex, long positionMs, boolean shuffleEnabled,
                            int repeatMode) {
        if (preferences == null || tracks == null || tracks.isEmpty()) {
            clear(preferences);
            return;
        }

        try {
            JSONArray savedTracks = new JSONArray();
            int count = Math.min(MAX_QUEUE_ITEMS, tracks.size());
            for (int i = 0; i < count; i++) {
                MusicTrack track = tracks.get(i);
                if (track != null) savedTracks.put(track.toJson());
            }
            if (savedTracks.length() == 0) {
                clear(preferences);
                return;
            }

            JSONObject snapshot = new JSONObject();
            snapshot.put("schemaVersion", SCHEMA_VERSION);
            snapshot.put("tracks", savedTracks);
            snapshot.put("currentIndex", Math.max(0,
                    Math.min(savedTracks.length() - 1, currentIndex)));
            snapshot.put("positionMs", Math.max(0L,
                    Math.min(MAX_POSITION_MS, positionMs)));
            snapshot.put("shuffleEnabled", shuffleEnabled);
            snapshot.put("repeatMode", normalizeRepeatMode(repeatMode));
            snapshot.put("savedAt", System.currentTimeMillis());
            preferences.edit().putString(KEY, snapshot.toString()).apply();
        } catch (Exception ignored) {
            // Queue persistence is best-effort and must never interrupt playback.
        }
    }

    public static Snapshot load(SharedPreferences preferences) {
        if (preferences == null) return null;
        try {
            String raw = preferences.getString(KEY, "");
            if (raw == null || raw.trim().isEmpty()) return null;

            JSONObject saved = new JSONObject(raw);
            if (saved.optInt("schemaVersion", -1) != SCHEMA_VERSION) return null;
            JSONArray values = saved.optJSONArray("tracks");
            if (values == null || values.length() == 0) return null;

            List<MusicTrack> tracks = new ArrayList<>();
            int count = Math.min(MAX_QUEUE_ITEMS, values.length());
            for (int i = 0; i < count; i++) {
                MusicTrack track = MusicTrack.fromJson(values.optJSONObject(i));
                if (track != null) tracks.add(track);
            }
            if (tracks.isEmpty()) return null;

            int index = Math.max(0, Math.min(tracks.size() - 1,
                    saved.optInt("currentIndex", 0)));
            long position = Math.max(0L, Math.min(MAX_POSITION_MS,
                    saved.optLong("positionMs", 0L)));
            return new Snapshot(tracks, index, position,
                    saved.optBoolean("shuffleEnabled", false),
                    normalizeRepeatMode(saved.optInt("repeatMode", 0)));
        } catch (Exception ignored) {
            return null;
        }
    }

    public static void clear(SharedPreferences preferences) {
        if (preferences != null) preferences.edit().remove(KEY).apply();
    }

    private static int normalizeRepeatMode(int repeatMode) {
        // Media3 Player.REPEAT_MODE_OFF, ONE and ALL are 0, 1 and 2.
        return repeatMode == 1 || repeatMode == 2 ? repeatMode : 0;
    }
}
