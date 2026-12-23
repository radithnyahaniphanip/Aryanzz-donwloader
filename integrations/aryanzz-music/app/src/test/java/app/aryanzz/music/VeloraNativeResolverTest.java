package app.aryanzz.music;
import java.util.Arrays;
import java.util.Collections;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.Test;
import static org.junit.Assert.*;

public class VeloraNativeResolverTest {
    private static MusicTrack track(String id,String title,String artist,long duration) {
        return new MusicTrack(id,title,artist,"","","https://example.invalid/audio","audius","",duration,false);
    }
    @Test public void selectsExactAuthorizedTrackAndIgnoresBrokenProvider() throws Exception {
        MusicTrack reference=track("ref","Song","Artist",180000);
        MusicTrack wrong=track("wrong","Song","Other artist",180000);
        MusicTrack preview=track("preview","Song","Artist",30000);
        MusicTrack blocked=track("blocked","Song","Artist",180000);
        MusicTrack correct=track("correct","Song","Artist",180000);
        AtomicInteger probes=new AtomicInteger();
        MusicTrack actual=VeloraNativeResolver.resolveWith(reference,Arrays.asList(
            q -> {throw new java.io.IOException("offline");},
            q -> Arrays.asList(wrong,preview,blocked,correct)),
            t -> !t.id.equals("blocked"),t -> {probes.incrementAndGet();return true;},1000L);
        assertSame(correct,actual);
        assertEquals(1,probes.get());
    }
    @Test public void triesTitleOnlyAndDoesNotReturnFailedProbe() throws Exception {
        MusicTrack reference=track("ref","Song","Artist",180000);
        MusicTrack match=track("match","Song","Artist",180000);
        assertSame(match,VeloraNativeResolver.resolveWith(reference,Collections.singletonList(
            q -> q.equals("Song")?Collections.singletonList(match):Collections.emptyList()),t->true,t->true,1000L));
        assertNull(VeloraNativeResolver.resolveWith(reference,Collections.singletonList(q->Collections.singletonList(match)),
            t->true,t->false,1000L));
    }
    @Test public void deadlineCancelsSlowProvider() throws Exception {
        MusicTrack reference=track("ref","Song","Artist",180000);
        assertNull(VeloraNativeResolver.resolveWith(reference,Collections.singletonList(
            q->{Thread.sleep(10000);return Collections.emptyList();}),t->true,t->true,20L));
    }
}
