package app.aryanzz.music;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import org.junit.Test;
import java.util.Arrays;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import static org.junit.Assert.*;

public class YouTubePlaylistMetadataImportTest {
    private static final String PLAYLIST = "PLtestPlaylist";
    private static final String VIDEO = "abcdefghijk";

    @Test public void officialRequestsAreReadOnlyAndRequireSelection() throws Exception {
        assertEquals("https://youtube.googleapis.com/youtube/v3/", YouTubePlaylistMetadataImport.API_BASE);
        assertEquals("https://www.googleapis.com/auth/youtube.readonly", YouTubePlaylistMetadataImport.READ_SCOPE);
        String playlistRequest = YouTubePlaylistMetadataImport.myPlaylistsRequest("cursor&mine=false");
        assertTrue(playlistRequest.startsWith("playlists?"));
        assertTrue(playlistRequest.contains("&mine=true&"));
        assertTrue(playlistRequest.endsWith("pageToken=cursor%26mine%3Dfalse"));
        assertFalse(playlistRequest.contains("&mine=false"));
        assertThrows(IllegalArgumentException.class,
                () -> YouTubePlaylistMetadataImport.playlistItemsRequest(null, null));
        String items = YouTubePlaylistMetadataImport.playlistItemsRequest(selected(PLAYLIST), null);
        assertTrue(items.startsWith("playlistItems?"));
        assertTrue(items.contains("&playlistId=" + PLAYLIST + "&"));
        assertFalse(items.contains("stream"));
    }

    @Test public void privateOwnedPlaylistsAndItemsAreReviewedAsMetadataOnly() throws Exception {
        YouTubePlaylistMetadataImport.OwnedPlaylist selected = selected(PLAYLIST);
        assertEquals("Private playlist", selected.title);
        assertEquals("private", selected.privacy);
        JSONObject response = new JSONObject().put("nextPageToken", "CURSOR")
                .put("items", new JSONArray().put(video("item-1", PLAYLIST, VIDEO))
                    .put(video("item-1", PLAYLIST, VIDEO))
                    .put(video("item-2", "PLanotherPlaylist", VIDEO))
                    .put(video("item-3", PLAYLIST, "../not-a-video")));
        YouTubePlaylistMetadataImport.Page<YouTubePlaylistMetadataImport.VideoReference> page =
                YouTubePlaylistMetadataImport.parseSelectedPlaylist(selected, response.toString());
        assertEquals(1, page.items.size());
        assertEquals(VIDEO, page.items.get(0).videoId);
        assertEquals("A listed title", page.items.get(0).title);
        assertEquals("A listed channel", page.items.get(0).channel);
        assertEquals("CURSOR", page.nextPageToken);
        assertEquals(1, YouTubePlaylistMetadataImport.reviewItems(selected, Arrays.asList(page, page)).size());
        assertTrue(YouTubePlaylistMetadataImport.reviewItems(selected("PLanotherPlaylist"), Collections.singletonList(page)).isEmpty());
    }

    @Test public void boundsAndRefusesProviderErrors() throws Exception {
        YouTubePlaylistMetadataImport.OwnedPlaylist selected = selected(PLAYLIST);
        List<YouTubePlaylistMetadataImport.Page<YouTubePlaylistMetadataImport.VideoReference>> pages = new ArrayList<>();
        for (int j = 0; j < 6; j++) {
            JSONArray items = new JSONArray();
            for (int i = 0; i < 55; i++) items.put(video("item-" + j + "-" + i, PLAYLIST, VIDEO));
            YouTubePlaylistMetadataImport.Page<YouTubePlaylistMetadataImport.VideoReference> p =
                    YouTubePlaylistMetadataImport.parseSelectedPlaylist(selected, new JSONObject().put("items", items).toString());
            assertEquals(50, p.items.size());
            pages.add(p);
        }
        assertEquals(250, YouTubePlaylistMetadataImport.reviewItems(selected, pages).size());
        assertThrows(JSONException.class,
                () -> YouTubePlaylistMetadataImport.parsePlaylists("{\"error\":{\"code\":403}}"));
        assertThrows(JSONException.class,
                () -> YouTubePlaylistMetadataImport.parsePlaylists(new JSONObject()
                        .put("nextPageToken", new String(new char[513]).replace('\0', 'X')).toString()));
    }

    private static YouTubePlaylistMetadataImport.OwnedPlaylist selected(String id) throws Exception {
        return YouTubePlaylistMetadataImport.parsePlaylists(new JSONObject().put("items", new JSONArray().put(
                new JSONObject().put("id", id).put("snippet", new JSONObject().put("title", "Private playlist"))
                        .put("status", new JSONObject().put("privacyStatus", "private")))).toString()).items.get(0);
    }

    private static JSONObject video(String item, String playlist, String video) throws Exception {
        return new JSONObject().put("id", item).put("snippet", new JSONObject()
                .put("title", "A listed title").put("playlistId", playlist)
                .put("videoOwnerChannelTitle", "A listed channel"))
                .put("contentDetails", new JSONObject().put("videoId", video));
    }
}
