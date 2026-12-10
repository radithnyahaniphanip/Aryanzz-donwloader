package app.aryanzz.music;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;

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
