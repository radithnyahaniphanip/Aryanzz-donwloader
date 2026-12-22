package app.aryanzz.music;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import java.util.List;
import static org.junit.Assert.*;

public class MusicUpdateReleaseOrderTest {
    private static JSONObject item(String tag, boolean draft, boolean prerelease) throws Exception {
        return new JSONObject().put("tag_name",tag).put("draft",draft).put("prerelease",prerelease);
    }
    @Test public void newestFirstSkipOldAndOtherChannels() throws Exception {
        JSONArray releases=new JSONArray().put(item("velora-lirava-300017",false,false))
                .put(item("aryanzz-music-999999",false,false))
                .put(item("velora-lirava-300019",true,false))
                .put(item("velora-lirava-300020",false,true))
                .put(item("velora-lirava-300015",false,false))
                .put(item("velora-lirava-300018",false,false))
                .put(item("velora-lirava-channel",false,false))
                .put(item("velora-lirava-9999999999",false,false));
        List<JSONObject> next=MusicUpdateManager.newerReleases(releases,"velora-lirava-",300015);
        assertEquals(2,next.size());
        assertEquals("velora-lirava-300018",next.get(0).optString("tag_name"));
        assertEquals("velora-lirava-300017",next.get(1).optString("tag_name"));
        assertTrue(MusicUpdateManager.newerReleases(releases,"velora-lirava-",300018).isEmpty());
    }
    @Test public void rejectsNonNumericAndOverflowTags() {
        assertEquals(-1,MusicUpdateManager.versionFromTag("velora-lirava-300018-preview","velora-lirava-"));
        assertEquals(-1,MusicUpdateManager.versionFromTag("velora-lirava-9999999999","velora-lirava-"));
        assertEquals(300018,MusicUpdateManager.versionFromTag("velora-lirava-300018","velora-lirava-"));
    }
}
