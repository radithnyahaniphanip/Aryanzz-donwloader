package app.aryanzz.music;

import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Reads and writes ARYANZZ Music's app-private library snapshot.
 *
 * This class deliberately preserves the existing JSON keys and value shapes so
 * the first architecture extraction does not require a user-data migration.
 */
public final class MusicLibraryStore {
    private static final String STORE_KEY = "store";
    private static final int MAX_SEARCH_HISTORY = 10;

    private MusicLibraryStore() {
    }

    public static void load(
            SharedPreferences preferences,
            List<MusicTrack> library,
            Set<String> favorites,
            List<MusicTrack> history,
            List<String> searchHistory,
            Map<String, String> manualLyrics,
            Map<String, ArrayList<String>> playlists,
            Map<String, MusicTrack> trackIndex) {
        try {
            JSONObject stored = new JSONObject(preferences.getString(STORE_KEY, "{}"));

            JSONArray tracks = stored.optJSONArray("library");
            if (tracks != null) {
                for (int i = 0; i < tracks.length(); i++) {
                    MusicTrack track = MusicTrack.fromJson(tracks.optJSONObject(i));
                    if (track != null) {
                        library.add(track);
                        trackIndex.put(track.key(), track);
                    }
                }
            }

            JSONArray liked = stored.optJSONArray("favorites");
            if (liked != null) {
                for (int i = 0; i < liked.length(); i++) {
                    favorites.add(liked.optString(i));
                }
            }

            JSONArray recent = stored.optJSONArray("history");
            if (recent != null) {
                for (int i = 0; i < recent.length() && history.size() < 500; i++) {
                    MusicTrack track = MusicTrack.fromJson(recent.optJSONObject(i));
                    if (track != null) {
                        history.add(track);
                        trackIndex.put(track.key(), track);
                    }
                }
            }

            JSONArray searches = stored.optJSONArray("searchHistory");
            if (searches != null) {
                for (int i = 0; i < searches.length()
                        && searchHistory.size() < MAX_SEARCH_HISTORY; i++) {
                    String query = searches.optString(i, "").trim();
                    if (!query.isEmpty() && !searchHistory.contains(query)) {
                        searchHistory.add(query);
                    }
                }
            }

            JSONObject savedLyrics = stored.optJSONObject("manualLyrics");
            if (savedLyrics != null) {
                JSONArray lyricKeys = savedLyrics.names();
                if (lyricKeys != null) {
                    for (int i = 0; i < lyricKeys.length(); i++) {
                        String key = lyricKeys.optString(i);
                        String value = savedLyrics.optString(key, "").trim();
                        if (!key.isEmpty() && !value.isEmpty()) {
                            manualLyrics.put(key, value);
                        }
                    }
                }
            }

            JSONObject savedPlaylists = stored.optJSONObject("playlists");
            if (savedPlaylists != null) {
                JSONArray names = savedPlaylists.names();
                if (names != null) {
                    for (int i = 0; i < names.length(); i++) {
                        String name = names.optString(i);
                        JSONArray ids = savedPlaylists.optJSONArray(name);
                        ArrayList<String> values = new ArrayList<>();
                        if (ids != null) {
                            for (int j = 0; j < ids.length(); j++) {
                                values.add(ids.optString(j));
                            }
                        }
                        playlists.put(name, values);
                    }
                }
            }
        } catch (Exception ignored) {
            // Preserve the existing behavior: an invalid local snapshot does not
            // prevent the rest of the app from starting.
        }
    }

    public static void save(
            SharedPreferences preferences,
            List<MusicTrack> library,
            Set<String> favorites,
            List<MusicTrack> history,
            List<String> searchHistory,
            Map<String, String> manualLyrics,
            Map<String, ArrayList<String>> playlists) {
        try {
            JSONObject stored = new JSONObject();

            JSONArray tracks = new JSONArray();
            for (MusicTrack track : library) {
                tracks.put(track.toJson());
            }

            JSONArray liked = new JSONArray();
            for (String id : favorites) {
                liked.put(id);
            }

            JSONArray recent = new JSONArray();
            for (MusicTrack track : history) {
                recent.put(track.toJson());
            }

            JSONArray searches = new JSONArray();
            for (String query : searchHistory) {
                searches.put(query);
            }

            JSONObject savedLyrics = new JSONObject();
            for (Map.Entry<String, String> entry : manualLyrics.entrySet()) {
                savedLyrics.put(entry.getKey(), entry.getValue());
            }

            JSONObject savedPlaylists = new JSONObject();
            for (Map.Entry<String, ArrayList<String>> entry : playlists.entrySet()) {
                JSONArray ids = new JSONArray();
                for (String id : entry.getValue()) {
                    ids.put(id);
                }
                savedPlaylists.put(entry.getKey(), ids);
            }

            stored.put("library", tracks);
            stored.put("favorites", liked);
            stored.put("history", recent);
            stored.put("searchHistory", searches);
            stored.put("manualLyrics", savedLyrics);
            stored.put("playlists", savedPlaylists);

            preferences.edit().putString(STORE_KEY, stored.toString()).apply();
        } catch (Exception ignored) {
            // Keep persistence best-effort, matching the pre-extraction behavior.
        }
    }
}
