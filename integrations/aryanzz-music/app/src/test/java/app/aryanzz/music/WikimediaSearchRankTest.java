package app.aryanzz.music;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

import java.util.List;

public class WikimediaSearchRankTest {
    @Test public void generatorRankWinsOverObjectOrderBeforeTheTwentyTrackCap() throws Exception {
        JSONObject pages = new JSONObject();
        for (int i = 0; i < 25; i++) {
            put(pages, 1000 + i, i + 4, "Licensed lower-ranked track " + i, true);
        }
        put(pages, 132304865, 2, "Musik Pengiring Tari Japin Sigam", true);
        put(pages, 800, 1, "First ranked but rights reserved", false);
        put(pages, 801, 3, "Audio without a reusable license", false);
        put(pages, 900, 0, "Missing rank", true);

        List<MusicTrack> result = WikimediaSource.parseTrackPages(response(pages), "");
        assertEquals(20, result.size());
        assertEquals("commons-132304865", result.get(0).id);
        assertEquals("Musik Pengiring Tari Japin Sigam", result.get(0).title);
        assertEquals("Ardzun", result.get(0).artist);
        assertEquals("commons-1000", result.get(1).id);
        assertEquals("commons-1018", result.get(19).id);
        assertFalse(result.stream().anyMatch(t -> t.id.equals("commons-800") || t.id.equals("commons-801")));
    }

    @Test public void directPageLookupStillWorksWithoutAProviderRank() throws Exception {
        JSONObject pages = new JSONObject();
        put(pages, 132304865, 0, "Musik Pengiring Tari Japin Sigam", true);
        List<MusicTrack> result = WikimediaSource.parseTrackPages(response(pages), "");
        assertEquals(1, result.size());
        assertEquals("commons-132304865", result.get(0).id);
    }

    @Test public void onlyTheImmediateCompleteGeneratorBatchCanContinue() throws Exception {
        JSONObject pages = new JSONObject();
        put(pages, 101, 1, "First result", true);
        JSONObject result = new JSONObject(response(pages)).put("batchcomplete", "");
        assertFalse(WikimediaSource.supportsNextBatch(result.toString()));
        JSONObject cursor = new JSONObject().put("continue", "gsroffset||").put("gsroffset", 40);
        result.put("continue", cursor);
        assertTrue(WikimediaSource.supportsNextBatch(result.toString()));
        cursor.put("iicontinue", "foreign");
        assertFalse(WikimediaSource.supportsNextBatch(result.toString()));
        cursor.remove("iicontinue");
        cursor.put("gsroffset", 80);
        assertFalse(WikimediaSource.supportsNextBatch(result.toString()));
        cursor.put("gsroffset", "40&gsrsearch=foreign");
        assertFalse(WikimediaSource.supportsNextBatch(result.toString()));
        cursor.put("gsroffset", 40).put("continue", "https://elsewhere.invalid/api");
        assertFalse(WikimediaSource.supportsNextBatch(result.toString()));
        cursor.put("continue", "gsroffset||");
        result.remove("batchcomplete");
        assertFalse(WikimediaSource.supportsNextBatch(result.toString()));
        assertTrue(WikimediaSource.searchNextPage(null, 20).isEmpty());
    }

    @Test public void nextBatchKeepsRankAndRightsAndYieldsDistinctAudio() throws Exception {
        JSONObject first = new JSONObject();
        put(first, 101, 1, "First licensed track", true);
        JSONObject next = new JSONObject();
        put(next, 204, 44, "Second licensed track", true);
        put(next, 203, 43, "Higher ranked second batch track", true);
        put(next, 202, 42, "No reusable license", false);
        List<MusicTrack> firstTracks = WikimediaSource.parseTrackPages(response(first), "");
        put(next, 205, 42, "Untrusted media host", true);
        next.getJSONObject("205").getJSONArray("imageinfo").getJSONObject(0)
                .put("url", "https://example.invalid/wikipedia/commons/foreign.ogg");
        List<MusicTrack> nextTracks = WikimediaSource.parseNextTrackPages(response(next));
        assertEquals(1, firstTracks.size());
        assertEquals(2, nextTracks.size());
        assertEquals("commons-203", nextTracks.get(0).id);
        assertEquals("commons-204", nextTracks.get(1).id);
        assertTrue(nextTracks.stream().noneMatch(t -> t.id.equals(firstTracks.get(0).id)));
    }

    private static String response(JSONObject pages) throws Exception {
        return new JSONObject().put("query", new JSONObject().put("pages", pages)).toString();
    }

    private static void put(JSONObject pages, int id, int rank, String title,
                            boolean licensed) throws Exception {
        JSONObject metadata = new JSONObject()
                .put("ObjectName", value(title))
                .put("Artist", value("Ardzun"))
                .put("Credit", value("Own work"));
        if (licensed) {
            metadata.put("LicenseUrl", value("https://creativecommons.org/licenses/by-sa/4.0"))
                    .put("LicenseShortName", value("CC BY-SA 4.0"));
        }
        JSONObject page = new JSONObject()
                .put("pageid", id)
                .put("title", "File:" + title + ".ogg")
                .put("imageinfo", new JSONArray().put(new JSONObject()
                        .put("url", "https://upload.wikimedia.org/wikipedia/commons/6/6a/" + id + ".ogg")
                        .put("extmetadata", metadata)));
        if (rank > 0) page.put("index", rank);
        pages.put(Integer.toString(id), page);
    }

    private static JSONObject value(String value) throws Exception {
        return new JSONObject().put("value", value);
    }
}
