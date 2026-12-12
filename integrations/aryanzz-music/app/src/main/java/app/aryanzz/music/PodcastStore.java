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

    private static final String KEY_TRACKS = "podcast_recent_tracks_v1";
    private static final int MAX_TRACKS = 500;

    public static List<MusicTrack> loadTracks(Context context) {
        ArrayList<MusicTrack> result = new ArrayList<>();
        if (context == null) return result;
        SharedPreferences preferences = context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE);
        try {
            JSONArray values = new JSONArray(preferences.getString(KEY_TRACKS, "[]"));
            Set<String> seen = new HashSet<>();
            for (int i = 0; i < values.length() && result.size() < MAX_TRACKS; i++) {
                MusicTrack track = MusicTrack.fromJson(values.optJSONObject(i));
                if (track == null || !"podcast".equals(track.source)
                        || !PodcastFeedParser.isHttpsUrl(track.playableUrl())
                        || !seen.add(track.key())) continue;
                result.add(track);
            }
        } catch (Exception ignored) {}
        return result;
    }

    public static MusicTrack findTrack(Context context, String mediaId) {
        if (mediaId == null || mediaId.trim().isEmpty()) return null;
        if(BuildConfig.VELORA_LIRAVA_PREVIEW){MusicTrack local=VeloraPodcastDownloads.find(context,mediaId);if(local!=null)return local;}
        for (MusicTrack track : loadTracks(context)) {
            if (mediaId.equals(track.key())) return track;
        }
        return null;
    }

    public static void rememberTrack(Context context, MusicTrack track) {
        if (context == null || track == null || !"podcast".equals(track.source)
                || !PodcastFeedParser.isHttpsUrl(track.playableUrl())) return;
        List<MusicTrack> tracks = loadTracks(context);
        tracks.removeIf(item -> item.key().equals(track.key()));
        tracks.add(0, track);
        if (tracks.size() > MAX_TRACKS) tracks = new ArrayList<>(tracks.subList(0, MAX_TRACKS));
        JSONArray values = new JSONArray();
        for (MusicTrack item : tracks) values.put(item.toJson());
        context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)
                .edit().putString(KEY_TRACKS, values.toString()).commit();
    }

    private static final String KEY_PROGRESS = "velora_podcast_progress_v1";

    static long resumablePosition(long position,long duration) {
        if (position < 5000L || position > 604800000L) return 0L;
        if (duration > 0L && position >= Math.max(0L,duration-10000L)) return 0L;
        return position;
    }

    static synchronized long resumePosition(Context context,String mediaId,long duration) {
        if (mediaId == null || !mediaId.startsWith("podcast:")) return 0L;
        try {
            JSONArray rows = new JSONArray(context.getSharedPreferences(PREFERENCES,Context.MODE_PRIVATE).getString(KEY_PROGRESS,"[]"));
            for(int i=0;i<rows.length()&&i<MAX_TRACKS;i++){
                org.json.JSONObject row=rows.optJSONObject(i);
                if(row!=null&&mediaId.equals(row.optString("id")))return resumablePosition(row.optLong("position"),duration);
            }
        } catch(Exception ignored){}
        return 0L;
    }

    static synchronized void saveProgress(Context context,String mediaId,long position,long duration) {
        if(mediaId==null||!mediaId.startsWith("podcast:")||mediaId.length()>8192)return;
        SharedPreferences prefs=context.getSharedPreferences(PREFERENCES,Context.MODE_PRIVATE);
        long value=resumablePosition(position,duration);
        if(resumePosition(context,mediaId,0L)==value)return;
        try {
            JSONArray previous=new JSONArray(prefs.getString(KEY_PROGRESS,"[]"));
            JSONArray next=new JSONArray();
            if(value>0)next.put(new org.json.JSONObject().put("id",mediaId).put("position",value));
            for(int i=0;i<previous.length()&&next.length()<MAX_TRACKS;i++){
                org.json.JSONObject row=previous.optJSONObject(i);
                if(row!=null&&!mediaId.equals(row.optString("id")))next.put(row);
            }
            prefs.edit().putString(KEY_PROGRESS,next.toString()).apply();
        }catch(Exception ignored){}
    }

    private static boolean save(Context context, List<String> feeds) {
        JSONArray values = new JSONArray();
        for (String url : feeds) values.put(url);
        return context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)
                .edit().putString(KEY_FEEDS, values.toString()).commit();
    }
}
