package app.aryanzz.music;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** Pure preparation for a future, user-initiated YouTube Data API metadata import. No I/O or auth. */
final class YouTubePlaylistMetadataImport {
    static final String API_BASE = "https://youtube.googleapis.com/youtube/v3/";
    static final String READ_SCOPE = "https://www.googleapis.com/auth/youtube.readonly";
    private static final int PAGE_SIZE = 50;
    static final int MAX_IMPORT_ITEMS = 250;
    private static final int MAX_RESPONSE_CHARS = 512_000;
    private YouTubePlaylistMetadataImport() {}

    static String myPlaylistsRequest(String pageToken) {
        return "playlists?part=snippet%2Cstatus&mine=true&maxResults=" + PAGE_SIZE
                + "&fields=nextPageToken%2Citems(id%2Csnippet(title)%2Cstatus(privacyStatus))"
                + pageParameter(pageToken);
    }

    static String playlistItemsRequest(OwnedPlaylist selected, String pageToken) {
        if (selected == null) throw new IllegalArgumentException("Select an owned playlist first");
        return "playlistItems?part=snippet%2CcontentDetails&playlistId=" + selected.id
                + "&maxResults=" + PAGE_SIZE
                + "&fields=nextPageToken%2Citems(id%2Csnippet(title%2CplaylistId%2CvideoOwnerChannelTitle)%2CcontentDetails(videoId))"
                + pageParameter(pageToken);
    }

    static Page<OwnedPlaylist> parsePlaylists(String response) throws JSONException {
        JSONObject object = payload(response);
        JSONArray items = object.optJSONArray("items");
        List<OwnedPlaylist> result = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        if (items != null) for (int i = 0; i < items.length() && i < PAGE_SIZE; i++) {
            JSONObject row = items.optJSONObject(i);
            if (row == null) continue;
            String id = row.optString("id");
            JSONObject snippet = row.optJSONObject("snippet");
            JSONObject status = row.optJSONObject("status");
            String name = label(snippet, "title", 180);
            String privacy = label(status, "privacyStatus", 16);
            if (!id.matches("[A-Za-z0-9_-]{2,128}") || name.isEmpty() || !seen.add(id)) continue;
            result.add(new OwnedPlaylist(id, name, privacy));
        }
        return new Page<>(result, pageToken(object));
    }

    static Page<VideoReference> parseSelectedPlaylist(OwnedPlaylist selected, String response) throws JSONException {
        if (selected == null) throw new IllegalArgumentException("Select an owned playlist first");
        JSONObject object = payload(response);
        JSONArray items = object.optJSONArray("items");
        List<VideoReference> result = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        if (items != null) for (int i = 0; i < items.length() && i < PAGE_SIZE; i++) {
            JSONObject row = items.optJSONObject(i);
            if (row == null) continue;
            JSONObject snippet = row.optJSONObject("snippet");
            JSONObject details = row.optJSONObject("contentDetails");
            if (snippet == null || details == null || !selected.id.equals(snippet.optString("playlistId"))) continue;
            String itemId = row.optString("id");
            String videoId = details.optString("videoId");
            String title = label(snippet, "title", 180);
            if (!videoId.matches("[A-Za-z0-9_-]{11}") || !itemId.matches("[A-Za-z0-9_.-]{2,256}")
                    || title.isEmpty() || !seen.add(itemId)) continue;
            result.add(new VideoReference(selected.id, itemId, videoId, title, label(snippet, "videoOwnerChannelTitle", 160)));
        }
        return new Page<>(result, pageToken(object));
    }

    /** Preview a bounded set of references, never enqueue them or grant audio rights. */
    static List<VideoReference> reviewItems(OwnedPlaylist selected, List<Page<VideoReference>> pages) {
        if (selected == null) throw new IllegalArgumentException("Select an owned playlist first");
        List<VideoReference> result = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (Page<VideoReference> page : pages) {
            if (page == null) continue;
            for (VideoReference item : page.items) {
                if (result.size() >= MAX_IMPORT_ITEMS) return Collections.unmodifiableList(result);
                if (selected.id.equals(item.playlistId) && seen.add(item.itemId)) result.add(item);
            }
        }
        return Collections.unmodifiableList(result);
    }

    private static JSONObject payload(String response) throws JSONException {
        if (response == null || response.length() > MAX_RESPONSE_CHARS) throw new JSONException("Invalid metadata response");
        JSONObject object = new JSONObject(response);
        if (object.has("error")) throw new JSONException("YouTube metadata request was rejected");
        return object;
    }

    private static String label(JSONObject object, String key, int maxChars) {
        if (object == null) return "";
        String value = object.optString(key).replaceAll("\\p{Cc}", " ").trim();
        return value.length() <= maxChars ? value : value.substring(0, maxChars);
    }

    private static String pageToken(JSONObject response) throws JSONException {
        String token = response.optString("nextPageToken");
        if (token.length() > 512) throw new JSONException("Invalid page cursor");
        return token;
    }

    private static String pageParameter(String token) {
        if (token == null || token.isEmpty()) return "";
        if (token.length() > 512) throw new IllegalArgumentException("Invalid page cursor");
        try {
            return "&pageToken=" + URLEncoder.encode(token, StandardCharsets.UTF_8.name());
        } catch (java.io.UnsupportedEncodingException impossible) {
            throw new AssertionError(impossible);
        }
    }

    static final class Page<T> {
        final List<T> items;
        final String nextPageToken;
        private Page(List<T> items, String nextPageToken) {
            this.items = Collections.unmodifiableList(new ArrayList<>(items));
            this.nextPageToken = nextPageToken;
        }
    }

    static final class OwnedPlaylist {
        final String id, title, privacy;
        private OwnedPlaylist(String id, String title, String privacy) {
            this.id = id; this.title = title; this.privacy = privacy;
        }
    }

    /** Video/channel metadata only. No playable URL, queue conversion, local file or credentials. */
    static final class VideoReference {
        final String playlistId, itemId, videoId, title, channel;
        private VideoReference(String playlistId, String itemId, String videoId, String title, String channel) {
            this.playlistId = playlistId;
            this.itemId = itemId; this.videoId = videoId; this.title = title; this.channel = channel;
        }
    }
}
