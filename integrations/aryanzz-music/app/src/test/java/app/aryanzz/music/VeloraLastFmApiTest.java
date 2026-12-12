package app.aryanzz.music;

import java.util.HashMap;
import java.util.Map;
import org.json.JSONObject;
import org.junit.Test;
import static org.junit.Assert.*;

public class VeloraLastFmApiTest {
    @Test public void signsSortedParametersWithoutFormatCallbackOrSignature()throws Exception{
        Map<String,String> values=new HashMap<>();
        values.put("track","Example Song");values.put("method","track.scrobble");
        values.put("sk","def");values.put("artist","Example Artist");values.put("api_key","abc");
        values.put("format","json");values.put("callback","ignored");values.put("api_sig","old");
        assertEquals("fe0c2a20c1f081279110174118765aae",VeloraLastFmApi.signature(values,"secret"));
    }
    @Test public void scrobbleRequestUsesOnlyMusicMetadataAndSession()throws Exception{
        JSONObject event=new JSONObject().put("id","local-queue-id").put("artist","Example Artist")
            .put("track","Example Song").put("album","Album").put("timestamp",1700000000L).put("duration",180)
            .put("privateUrl","https://example.invalid/private");
        Map<String,String> params=VeloraLastFmApi.scrobbleParameters(event,"session");
        assertEquals(6,params.size());
        assertEquals("1700000000",params.get("timestamp"));
        assertEquals("session",params.get("sk"));
        assertFalse(params.containsKey("id"));assertFalse(params.containsKey("privateUrl"));
    }
    @Test public void onlyAcceptedScrobblesCanBeAcknowledged()throws Exception{
        assertTrue(VeloraLastFmApi.accepted(new JSONObject("{\"scrobbles\":{\"@attr\":{\"accepted\":1,\"ignored\":0}}}")));
        assertFalse(VeloraLastFmApi.accepted(new JSONObject("{\"scrobbles\":{\"@attr\":{\"accepted\":0,\"ignored\":1}}}")));
        assertFalse(VeloraLastFmApi.accepted(new JSONObject("{\"error\":9}")));
        assertFalse(VeloraLastFmApi.accepted(new JSONObject("{}")));
    }
}
