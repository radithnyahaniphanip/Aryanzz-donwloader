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
        public final int[] shuffleOrder;

        private Snapshot(List<MusicTrack> tracks, int currentIndex, long positionMs,
                         boolean shuffleEnabled, int repeatMode, int[] shuffleOrder) {
            this.tracks = tracks;
            this.currentIndex = currentIndex;
            this.positionMs = positionMs;
            this.shuffleEnabled = shuffleEnabled;
            this.repeatMode = repeatMode;
            this.shuffleOrder = shuffleOrder;
        }
    }

    private MusicQueueStore() {
    }

    public static void save(SharedPreferences preferences, List<MusicTrack> tracks,
                            int currentIndex, long positionMs, boolean shuffleEnabled,
                            int repeatMode, int[] shuffleOrder) {
        if (preferences == null || tracks == null || tracks.isEmpty()) {
            clear(preferences);
            return;
        }

        try {
            int safeCurrentIndex = Math.max(0, Math.min(tracks.size() - 1, currentIndex));
            int[] normalizedOrder = normalizeShuffleOrder(shuffleOrder, tracks.size());
            List<MusicTrack> savedTracks = new ArrayList<>();
            int[] oldToSavedIndex = new int[tracks.size()];
            java.util.Arrays.fill(oldToSavedIndex, -1);
            int savedCurrentIndex;

            if (tracks.size() <= MAX_QUEUE_ITEMS) {
                for (int i = 0; i < tracks.size(); i++) {
                    MusicTrack track = tracks.get(i);
                    if (track == null) continue;
                    oldToSavedIndex[i] = savedTracks.size();
                    savedTracks.add(track);
                }
                savedCurrentIndex = oldToSavedIndex[safeCurrentIndex];
                if (savedCurrentIndex < 0) savedCurrentIndex = 0;
            } else {
                // Oversized queues retain the current item and the next 499 tracks
                // in actual playback order, including the shuffled traversal order.
                int currentOrderPosition = 0;
                for (int i = 0; i < normalizedOrder.length; i++) {
                    if (normalizedOrder[i] == safeCurrentIndex) {
                        currentOrderPosition = i;
                        break;
                    }
                }
                List<Integer> playbackIndices = new ArrayList<>();
                for (int i = currentOrderPosition; i < normalizedOrder.length; i++) {
                    playbackIndices.add(normalizedOrder[i]);
                }
                if (normalizeRepeatMode(repeatMode) == 2) {
                    for (int i = 0; i < currentOrderPosition; i++) {
                        playbackIndices.add(normalizedOrder[i]);
                    }
                }
                for (int oldIndex : playbackIndices) {
                    if (savedTracks.size() >= MAX_QUEUE_ITEMS) break;
                    MusicTrack track = tracks.get(oldIndex);
                    if (track == null) continue;
                    oldToSavedIndex[oldIndex] = savedTracks.size();
                    savedTracks.add(track);
                }
                savedCurrentIndex = 0;
            }

            if (savedTracks.isEmpty()) {
                clear(preferences);
                return;
            }

            int[] savedShuffleOrder = tracks.size() > MAX_QUEUE_ITEMS
                    ? identityShuffleOrder(savedTracks.size())
                    : remapShuffleOrder(normalizedOrder, oldToSavedIndex, savedTracks.size());

            JSONArray savedTrackValues = new JSONArray();
            for (MusicTrack track : savedTracks) savedTrackValues.put(track.toJson());
            JSONArray savedOrderValues = new JSONArray();
            for (int index : savedShuffleOrder) savedOrderValues.put(index);

            JSONObject snapshot = new JSONObject();
            snapshot.put("schemaVersion", SCHEMA_VERSION);
            snapshot.put("tracks", savedTrackValues);
            snapshot.put("currentIndex", savedCurrentIndex);
            snapshot.put("positionMs", Math.max(0L,
                    Math.min(MAX_POSITION_MS, positionMs)));
            snapshot.put("shuffleEnabled", shuffleEnabled);
            snapshot.put("shuffleOrder", savedOrderValues);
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

            int count = Math.min(MAX_QUEUE_ITEMS, values.length());
            int requestedCurrentIndex = Math.max(0, Math.min(count - 1,
                    saved.optInt("currentIndex", 0)));
            int[] oldToLoadedIndex = new int[count];
            java.util.Arrays.fill(oldToLoadedIndex, -1);
            List<MusicTrack> tracks = new ArrayList<>();
            for (int i = 0; i < count; i++) {
                MusicTrack track = MusicTrack.fromJson(values.optJSONObject(i));
                if (track != null) {
                    oldToLoadedIndex[i] = tracks.size();
                    tracks.add(track);
                }
            }
            if (tracks.isEmpty()) return null;
            int restoredCurrentIndex = oldToLoadedIndex[requestedCurrentIndex];
            if (restoredCurrentIndex < 0) restoredCurrentIndex = 0;

            JSONArray savedOrder = saved.optJSONArray("shuffleOrder");
            int[] parsedOrder = new int[count];
            boolean validOrder = savedOrder != null && savedOrder.length() == count;
            if (validOrder) {
                for (int i = 0; i < count; i++) parsedOrder[i] = savedOrder.optInt(i, -1);
                validOrder = isValidPermutation(parsedOrder, count);
            }
            if (!validOrder) parsedOrder = identityShuffleOrder(count);
            int[] restoredOrder = remapShuffleOrder(
                    parsedOrder, oldToLoadedIndex, tracks.size());

            long position = Math.max(0L, Math.min(MAX_POSITION_MS,
                    saved.optLong("positionMs", 0L)));
            return new Snapshot(tracks, restoredCurrentIndex, position,
                    saved.optBoolean("shuffleEnabled", false),
                    normalizeRepeatMode(saved.optInt("repeatMode", 0)), restoredOrder);
        } catch (Exception ignored) {
            return null;
        }
    }

    private static int[] normalizeShuffleOrder(int[] order, int count) {
        return isValidPermutation(order, count) ? order.clone() : identityShuffleOrder(count);
    }

    private static boolean isValidPermutation(int[] order, int count) {
        if (order == null || order.length != count) return false;
        boolean[] seen = new boolean[count];
        for (int index : order) {
            if (index < 0 || index >= count || seen[index]) return false;
            seen[index] = true;
        }
        return true;
    }

    private static int[] identityShuffleOrder(int count) {
        int[] order = new int[Math.max(0, count)];
        for (int i = 0; i < order.length; i++) order[i] = i;
        return order;
    }

    private static int[] remapShuffleOrder(int[] order, int[] oldToNewIndex, int newCount) {
        int[] remapped = new int[Math.max(0, newCount)];
        boolean[] seen = new boolean[remapped.length];
        int written = 0;
        if (order != null && oldToNewIndex != null) {
            for (int oldIndex : order) {
                if (oldIndex < 0 || oldIndex >= oldToNewIndex.length) continue;
                int newIndex = oldToNewIndex[oldIndex];
                if (newIndex < 0 || newIndex >= seen.length || seen[newIndex]) continue;
                remapped[written++] = newIndex;
                seen[newIndex] = true;
            }
        }
        for (int i = 0; i < seen.length; i++) {
            if (!seen[i]) remapped[written++] = i;
        }
        return remapped;
    }

    public static void clear(SharedPreferences preferences) {
        if (preferences != null) preferences.edit().remove(KEY).apply();
    }

    private static int normalizeRepeatMode(int repeatMode) {
        // Media3 Player.REPEAT_MODE_OFF, ONE and ALL are 0, 1 and 2.
        return repeatMode == 1 || repeatMode == 2 ? repeatMode : 0;
    }
}
