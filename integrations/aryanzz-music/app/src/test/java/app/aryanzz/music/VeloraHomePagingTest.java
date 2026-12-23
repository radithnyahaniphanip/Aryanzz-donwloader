package app.aryanzz.music;
import org.junit.Test;
import static org.junit.Assert.*;

public class VeloraHomePagingTest {
    @Test public void restoringScrollOrNoSwipeNeverTriggersMore() {
        assertFalse(VeloraHomePaging.mayExtend(false,false,false,300,1450,1500,380));
        assertFalse(VeloraHomePaging.mayExtend(true,false,true,300,1450,1500,380));
        assertFalse(VeloraHomePaging.mayExtend(true,true,false,300,1450,1500,380));
        assertFalse(VeloraHomePaging.mayExtend(true,false,false,1800,1450,1500,380));
        assertFalse(VeloraHomePaging.mayExtend(true,false,false,300,400,1500,380));
        assertTrue(VeloraHomePaging.mayExtend(true,false,false,300,1450,1500,380));
        assertFalse(VeloraHomePaging.mayExtend(false,false,false,350,1450,1500,380));
    }
}