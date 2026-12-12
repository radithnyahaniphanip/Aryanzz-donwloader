package app.aryanzz.music;
import org.junit.Test;
import static org.junit.Assert.*;

public class VeloraTransitionPolicyTest {
    @Test public void boundsDurationAndRejectsShortTracks(){
        assertEquals(0,VeloraTransitionPolicy.seconds(-1));
        assertEquals(10,VeloraTransitionPolicy.seconds(100));
        assertFalse(VeloraTransitionPolicy.eligible(10000,6000,3));
        assertFalse(VeloraTransitionPolicy.eligible(6000,10000,3));
        assertFalse(VeloraTransitionPolicy.eligible(10000,10000,0));
        assertTrue(VeloraTransitionPolicy.eligible(7000,7000,3));
    }
    @Test public void continuousAlbumRequiresMatchingNonemptyArtistAndAlbum(){
        assertTrue(VeloraTransitionPolicy.preserveAlbum(true," Live Album ","live album"," Artist ","artist"));
        assertFalse(VeloraTransitionPolicy.preserveAlbum(false,"Album","Album","Artist","Artist"));
        assertFalse(VeloraTransitionPolicy.preserveAlbum(true,"Album","Album","Artist","Other"));
        assertFalse(VeloraTransitionPolicy.preserveAlbum(true,"","", "Artist","Artist"));
        assertFalse(VeloraTransitionPolicy.preserveAlbum(true,"Album","Album",null,null));
        assertFalse(VeloraTransitionPolicy.preserveAlbum(true,"Album","Other","Artist","Artist"));
    }
    @Test public void overlapHasComplementaryGainWithoutBoost(){
        for(int i=0;i<=100;i++){
            float fraction=i/100f;
            assertEquals(.75f,VeloraTransitionPolicy.incoming(.75f,fraction)+VeloraTransitionPolicy.outgoing(.75f,fraction),.000001f);
        }
        assertEquals(0f,VeloraTransitionPolicy.fraction(500,1000,3000),0);
        assertEquals(.5f,VeloraTransitionPolicy.fraction(2500,1000,3000),0);
        assertEquals(1f,VeloraTransitionPolicy.fraction(6000,1000,3000),0);
    }
}
