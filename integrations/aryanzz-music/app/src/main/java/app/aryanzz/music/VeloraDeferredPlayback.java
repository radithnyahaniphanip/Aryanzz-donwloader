package app.aryanzz.music;

import java.util.concurrent.Future;

/** Main-thread generation and cancellation gate for delayed playback actions. */
final class VeloraDeferredPlayback {
    private long generation;
    private boolean pending;
    private Future<?> job;

    long begin() {
        invalidate();
        pending = true;
        return generation;
    }

    void attach(long ticket, Future<?> future) {
        if (!pending || generation != ticket) {
            future.cancel(true);
            return;
        }
        if (job != null) job.cancel(true);
        job = future;
    }

    boolean finish(long ticket) {
        if (!pending || generation != ticket) return false;
        pending = false;
        job = null;
        return true;
    }

    void invalidate() {
        generation++;
        pending = false;
        Future<?> current = job;
        job = null;
        if (current != null) current.cancel(true);
    }
}
