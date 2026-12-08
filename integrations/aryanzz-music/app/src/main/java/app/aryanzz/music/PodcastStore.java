package app.aryanzz.music;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** Stores HTTPS RSS/Atom subscriptions in the existing app-private preference file. */
public final class PodcastStore {
    private static final String PREFERENCES = "aryanzz_music_local_v1";
    private static final String KEY_FEEDS = "podcast_feeds_v1";
    private static final int MAX_FEEDS = 100;

    private PodcastStore() {}

    public static List<String> load(Context context) {
        ArrayList<String> result = new ArrayList<>();
        if (context == null) return result;
        SharedPreferences preferences = context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE);
        try {
            JSONArray values = new JSONArray(preferences.getString(KEY_FEEDS, "[]"));
            Set<String> seen = new HashSet<>();
            for (int i = 0; i < values.length() && result.size() < MAX_FEEDS; i++) {
                String url = values.optString(i, "").trim();
                if (PodcastSource.isValidFeedUrl(url) && seen.add(url)) result.add(url);
            }
        } catch (Exception ignored) {}
        return result;
    }

    public static boolean add(Context context, String feedUrl) {
        if (context == null || !PodcastSource.isValidFeedUrl(feedUrl)) return false;
        String url = feedUrl.trim();
        List<String> feeds = load(context);
        if (feeds.contains(url) || feeds.size() >= MAX_FEEDS) return false;
        feeds.add(url);
        return save(context, feeds);
    }

    public static void remove(Context context, String feedUrl) {
        if (context == null || feedUrl == null) return;
        List<String> feeds = load(context);
        feeds.remove(feedUrl.trim());
        save(context, feeds);
    }

    private static boolean save(Context context, List<String> feeds) {
        JSONArray values = new JSONArray();
        for (String url : feeds) values.put(url);
        return context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)
                .edit().putString(KEY_FEEDS, values.toString()).commit();
    }
}
