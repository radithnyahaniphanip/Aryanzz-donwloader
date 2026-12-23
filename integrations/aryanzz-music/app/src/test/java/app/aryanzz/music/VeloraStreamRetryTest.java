package app.aryanzz.music;
import org.junit.Test;
import static org.junit.Assert.*;
public class VeloraStreamRetryTest {
    @Test public void transientErrorsAreBounded() {
        for (int code : new int[]{408,429,500,502,503,504}) {
            assertEquals(1500L,VeloraStreamRetry.httpDelay(code,1));
            assertEquals(12000L,VeloraStreamRetry.httpDelay(code,4));
            assertEquals(-1L,VeloraStreamRetry.httpDelay(code,5));
        }
    }
    @Test public void terminalHttpErrorsAreNotRetried() {
        for (int code : new int[]{400,401,403,404,410,415,416,451})
            assertEquals(-1L,VeloraStreamRetry.httpDelay(code,1));
        assertEquals(-1L,VeloraStreamRetry.transportDelay(0));
    }
}
