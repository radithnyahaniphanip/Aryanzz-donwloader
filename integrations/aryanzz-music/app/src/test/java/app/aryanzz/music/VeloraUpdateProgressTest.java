package app.aryanzz.music;
import org.junit.Test;
import static org.junit.Assert.*;
public class VeloraUpdateProgressTest {
    @Test public void progressMatchesActualByteFraction() {
        assertEquals(0,VeloraUpdateProgress.perMille(0,400));
        assertEquals(250,VeloraUpdateProgress.perMille(100,400));
        assertEquals(1000,VeloraUpdateProgress.perMille(400,400));
        assertEquals(1000,VeloraUpdateProgress.perMille(Long.MAX_VALUE,Long.MAX_VALUE));
        assertEquals(-1,VeloraUpdateProgress.perMille(12,-1));
        assertEquals(-1,VeloraUpdateProgress.perMille(-1,400));
    }
    @Test public void noSimulatedRateOrTotal() {
        assertEquals("",VeloraUpdateProgress.speedLabel(500,0));
        assertEquals("1.00 MB/s",VeloraUpdateProgress.speedLabel(1048576,1000));
        assertEquals("512 KB/s",VeloraUpdateProgress.speedLabel(1048576,2000));
        assertEquals("1.00 MB / 4.00 MB",VeloraUpdateProgress.bytesLabel(1048576,4194304));
        assertEquals("1.00 MB",VeloraUpdateProgress.bytesLabel(1048576,-1));
    }
}
