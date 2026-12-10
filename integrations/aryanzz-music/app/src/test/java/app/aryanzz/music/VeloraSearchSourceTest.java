package app.aryanzz.music;
import org.junit.Test;
import static org.junit.Assert.*;

public class VeloraSearchSourceTest {
    @Test public void selectedSourceDispatchesOnlyOneProviderOrNone() {
        assertEquals(VeloraSearchSource.Request.DEVICE_ONLY, VeloraSearchSource.plan("local", VeloraOpenRecording.GAMELAN));
        assertEquals(VeloraSearchSource.Request.REGULAR, VeloraSearchSource.plan("all", VeloraOpenRecording.GAMELAN));
        assertEquals(VeloraSearchSource.Request.WIKIMEDIA_EXACT, VeloraSearchSource.plan("wikimedia_commons", VeloraOpenRecording.GAMELAN));
        assertEquals(VeloraSearchSource.Request.WIKIMEDIA_SEARCH, VeloraSearchSource.plan("wikimedia_commons", null));
        assertEquals(VeloraSearchSource.Request.NO_MATCH, VeloraSearchSource.plan("wikimedia_commons", VeloraOpenRecording.SAMBA));
        assertTrue(VeloraSearchSource.accepts("wikimedia_commons", "CC BY 4.0"));
        assertFalse(VeloraSearchSource.accepts("openverse", "CC BY 4.0"));
        assertFalse(VeloraSearchSource.accepts("wikimedia_commons", ""));
    }
}
