package app.aryanzz.music;

import java.util.concurrent.FutureTask;
import org.junit.Test;
import static org.junit.Assert.*;

public final class VeloraDeferredPlaybackTest {
    @Test public void pauseRejectsEvenAnAlreadyPostedResultAndCancelsWork() {
        VeloraDeferredPlayback gate = new VeloraDeferredPlayback();
        long request = gate.begin();
        FutureTask<Void> task = new FutureTask<>(() -> null);
        gate.attach(request, task);
        gate.invalidate();
        assertTrue(task.isCancelled());
        assertFalse(gate.finish(request));
    }

    @Test public void newerSelectionOnSameMediaRejectsOldResult() {
        VeloraDeferredPlayback gate = new VeloraDeferredPlayback();
        long old = gate.begin();
        long current = gate.begin();
        assertFalse(gate.finish(old));
        assertTrue(gate.finish(current));
        assertFalse(gate.finish(current));
    }

    @Test public void futureAttachedAfterPauseIsImmediatelyCancelled() {
        VeloraDeferredPlayback gate = new VeloraDeferredPlayback();
        long request = gate.begin();
        gate.invalidate();
        FutureTask<Void> late = new FutureTask<>(() -> null);
        gate.attach(request, late);
        assertTrue(late.isCancelled());
    }

    @Test public void matchingMetadataCannotScheduleAnUnverifiedNativeReplacement() {
        MusicTrack row = new MusicTrack("sample", "Song", "Artist", "", "",
                "https://example.com/audio.ogg", "wikimedia_commons",
                "https://commons.wikimedia.org/?curid=123", 62000L, false,
                "Wikimedia Commons", "CC BY 4.0",
                "https://creativecommons.org/licenses/by/4.0/", "Artist");
        assertFalse(MusicCatalogRepository.hasAuthorizedAutomaticFallback(row));
        assertNull(MusicCatalogRepository.findExactPlayableAlternative(row));
    }
}
