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
            int safeCurrentIndex = Math.max(0, Math.min(tracks.size() - 1, currentIndex));
            int startIndex = safeCurrentIndex;
            int endIndex = Math.min(tracks.size(), startIndex + MAX_QUEUE_ITEMS);
            int savedCurrentIndex = -1;
            for (int i = startIndex; i < endIndex; i++) {
                MusicTrack track = tracks.get(i);
                if (track == null) continue;
                if (i == safeCurrentIndex) savedCurrentIndex = savedTracks.length();
                savedTracks.put(track.toJson());
            }
            if (savedTracks.length() == 0) {
                clear(preferences);
                return;
            }
            if (savedCurrentIndex < 0) savedCurrentIndex = 0;

            JSONObject snapshot = new JSONObject();
            snapshot.put("schemaVersion", SCHEMA_VERSION);
            snapshot.put("tracks", savedTracks);
            snapshot.put("currentIndex", savedCurrentIndex);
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
            int requestedCurrentIndex = Math.max(0, Math.min(count - 1,
                    saved.optInt("currentIndex", 0)));
            int restoredCurrentIndex = -1;
            for (int i = 0; i < count; i++) {
                MusicTrack track = MusicTrack.fromJson(values.optJSONObject(i));
                if (track != null) {
                    if (i == requestedCurrentIndex) restoredCurrentIndex = tracks.size();
                    tracks.add(track);
                }
            }
            if (tracks.isEmpty()) return null;
            if (restoredCurrentIndex < 0) restoredCurrentIndex = 0;
            long position = Math.max(0L, Math.min(MAX_POSITION_MS,
                    saved.optLong("positionMs", 0L)));
            return new Snapshot(tracks, restoredCurrentIndex, position,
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
