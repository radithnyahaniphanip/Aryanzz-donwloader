package app.aryanzz.music;

import org.junit.Test;
import java.util.Arrays;
import java.util.Collections;
import static org.junit.Assert.*;

public class VeloraStorySelectionTest {
    @Test public void keepsOriginalOrderAndCapsAtFour() {
        assertEquals(Arrays.asList("B","C","D","E"), VeloraStorySelection.collect(
                Arrays.asList("A"," B ","C","D","E","F"),
                new boolean[]{false,true,true,true,true,true}));
    }
    @Test public void selectionLimitWorksBeforeOrAfterDialogToggles() {
        assertFalse(VeloraStorySelection.canAdd(new boolean[]{true,true,true,true,false},4));
        assertFalse(VeloraStorySelection.canAdd(new boolean[]{true,true,true,true,true},4));
        assertTrue(VeloraStorySelection.canAdd(new boolean[]{true,true,false,true,false},4));
        assertTrue(VeloraStorySelection.canAdd(new boolean[]{true,true,true,true,false},0));
        assertFalse(VeloraStorySelection.canAdd(new boolean[]{true},-1));
    }
    @Test public void ignoresBlankNullAndUnselectedLines() {
        assertEquals(Collections.singletonList("C"), VeloraStorySelection.collect(
                Arrays.asList(null," ","C","D"), new boolean[]{true,true,true}));
        assertTrue(VeloraStorySelection.collect(Collections.singletonList("A"),
                new boolean[]{false}).isEmpty());
    }
}
