package app.aryanzz.music;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.ComponentName;
import android.content.Intent;
import android.graphics.Rect;
import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.inspector.WindowInspector;
import androidx.media3.common.Player;
import androidx.media3.session.MediaController;
import java.io.DataOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Predicate;

/** Real Media3, native Touch SeekBar, and fresh audible-range PCM after natural EOF. */
public final class VeloraEndedSeekInstrumentation extends Instrumentation {
    @Override public void onCreate(Bundle args) {
        super.onCreate(args);
        start();
    }

    @Override public void onStart() {
        Bundle report = new Bundle();
        try {
            Activity activity = startActivitySync(new Intent(Intent.ACTION_MAIN)
                    .setComponent(new ComponentName(getTargetContext().getPackageName(), MainActivity.class.getName()))
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            int widthDp = onUi(() -> activity.getResources().getConfiguration().screenWidthDp);
            ensure(widthDp >= 352 && widthDp <= 368, "Not running at a compact width: " + widthDp);
            Field holder = MainActivity.class.getDeclaredField("controller");
            holder.setAccessible(true);
            MediaController controller = await(() -> onUi(() ->
                    (MediaController) holder.get(activity)), 20_000, "Media3 controller connection");
            MusicTrack first = localTrack("ended-seek-previous", "Fixture Sebelum", 330);
            MusicTrack track = localTrack("ended-seek-tone", "Fixture Ulang", 440);
            Method play = MainActivity.class.getDeclaredMethod("playTrack", MusicTrack.class, List.class);
            play.setAccessible(true);
            onUi(() -> {
                play.invoke(activity, track, java.util.Arrays.asList(first, track));
                controller.setRepeatMode(Player.REPEAT_MODE_OFF);
                return null;
            });
            await(() -> onUi(() -> track.key().equals(currentId(controller)) && controller.isPlaying()
                    ? controller.getCurrentPosition() : null), 10_000, "Actual fixture playback");
            long ended = await(() -> onUi(() -> controller.getPlaybackState() == Player.STATE_ENDED
                    && controller.getCurrentPosition() >= controller.getDuration() - 100
                    ? controller.getCurrentPosition() : null), 18_000, "Natural EOF of the active recording");
            ensure(onUi(controller::getPlayWhenReady), "Natural completion should preserve playWhenReady");

            MusicAudioCaptureProcessor.startCaptureSession(24_000);
            try {
                tap(() -> described("Posisi putar"), .22f);
                long restarted = await(() -> onUi(() -> track.key().equals(currentId(controller))
                        && controller.getMediaItemCount() == 2 && controller.getCurrentMediaItemIndex() == 1
                        && first.key().equals(controller.getMediaItemAt(0).mediaId) && controller.isPlaying()
                        && controller.getCurrentPosition() >= 2_700 && controller.getCurrentPosition() < 8_000
                        ? controller.getCurrentPosition() : null), 6_000, "Same queue resumes when scrubbed after EOF");
                byte[] pcm = await(() -> MusicAudioCaptureProcessor.snapshotWav(6),
                        12_000, "Fresh post-EOF PCM decoded by the real renderer");
                int peak = 0;
                for (int i = 44; i + 1 < pcm.length; i += 2) {
                    peak = Math.max(peak, Math.abs((short)((pcm[i] & 255) | ((pcm[i + 1] & 255) << 8))));
                }
                ensure(peak > 1000, "Post-EOF PCM is silent or incorrect, peak=" + peak);
                onUi(() -> { controller.pause(); return null; });
                await(() -> onUi(() -> !controller.getPlayWhenReady() ? Boolean.TRUE : null),
                        2_000, "Explicit pause held");
                tap(() -> described("Posisi putar"), .45f);
                long pausedAt = await(() -> onUi(() -> controller.getCurrentPosition() >= 4_100
                        && controller.getCurrentPosition() <= 6_800 ? controller.getCurrentPosition() : null),
                        5_000, "Paused seek updates position");
                SystemClock.sleep(750);
                ensure(onUi(() -> !controller.getPlayWhenReady() && !controller.isPlaying()
                        && Math.abs(controller.getCurrentPosition() - pausedAt) < 150),
                        "Ordinary paused seek must not restart playback");
                report.putString("stream", "PASS Velora ended seek: natural EOF " + ended
                        + " ms; scrub resumed same item at " + restarted + " ms; non-silent renderer PCM peak="
                        + peak + "; paused scrub remained paused.");
            } finally {
                MusicAudioCaptureProcessor.stopCaptureSession();
            }
            finish(Activity.RESULT_OK, report);
        } catch (Throwable failure) {
            report.putString("stream", "FAIL Velora ended seek: " + android.util.Log.getStackTraceString(failure));
            finish(Activity.RESULT_CANCELED, report);
        }
    }

    private static View described(String description) {
        return find(v -> description.contentEquals(v.getContentDescription() == null
                ? "" : v.getContentDescription()));
    }

    private static View find(Predicate<View> predicate) {
        List<View> roots = WindowInspector.getGlobalWindowViews();
        for (int i = roots.size() - 1; i >= 0; i--) {
            View found = findIn(roots.get(i), predicate);
            if (found != null) return found;
        }
        return null;
    }

    private static View findIn(View view, Predicate<View> predicate) {
        if (!view.isShown()) return null;
        if (predicate.test(view)) return view;
        if (view instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) view;
            for (int i = 0; i < group.getChildCount(); i++) {
                View found = findIn(group.getChildAt(i), predicate);
                if (found != null) return found;
            }
        }
        return null;
    }

    private void tap(Callable<View> locate, float xFraction) throws Exception {
        View target = await(() -> onUi(locate), 5_000, "Tap target");
        onUi(() -> {
            target.requestRectangleOnScreen(new Rect(0, 0, target.getWidth(), target.getHeight()), true);
            return null;
        });
        int[] position = await(() -> onUi(() -> {
            Rect seen = new Rect();
            if (!target.getLocalVisibleRect(seen)) return null;
            int rawX = Math.round(target.getWidth() * xFraction);
            int rawY = target.getHeight() / 2;
            if (!seen.contains(rawX, rawY)) return null;
            int[] coordinates = new int[2];
            target.getLocationOnScreen(coordinates);
            return new int[]{coordinates[0] + rawX, coordinates[1] + rawY};
        }), 3_000, "Tap target center on screen");
        long timestamp = SystemClock.uptimeMillis();
        MotionEvent down = MotionEvent.obtain(timestamp, timestamp, MotionEvent.ACTION_DOWN, position[0], position[1], 0);
        MotionEvent up = MotionEvent.obtain(timestamp, timestamp + 32, MotionEvent.ACTION_UP, position[0], position[1], 0);
        try { sendPointerSync(down); sendPointerSync(up); }
        finally { down.recycle(); up.recycle(); }
    }

    private static String currentId(MediaController controller) {
        return controller.getCurrentMediaItem() == null ? "" : controller.getCurrentMediaItem().mediaId;
    }

    private MusicTrack localTrack(String id, String title, int frequency) throws Exception {
        final int sampleRate = 16_000, seconds = 12, samples = sampleRate * seconds;
        File file = new File(getTargetContext().getFilesDir(), id + ".wav");
        try (DataOutputStream out = new DataOutputStream(new FileOutputStream(file))) {
            out.writeBytes("RIFF"); out.writeInt(Integer.reverseBytes(36 + samples * 2));
            out.writeBytes("WAVEfmt "); out.writeInt(Integer.reverseBytes(16));
            out.writeShort(Short.reverseBytes((short) 1)); out.writeShort(Short.reverseBytes((short) 1));
            out.writeInt(Integer.reverseBytes(sampleRate)); out.writeInt(Integer.reverseBytes(sampleRate * 2));
            out.writeShort(Short.reverseBytes((short) 2)); out.writeShort(Short.reverseBytes((short) 16));
            out.writeBytes("data"); out.writeInt(Integer.reverseBytes(samples * 2));
            for (int i = 0; i < samples; i++) {
                short tone = (short) (2600 * Math.sin(2 * Math.PI * i * frequency / sampleRate));
                out.writeShort(Short.reverseBytes(tone));
            }
        }
        return new MusicTrack(id, title, "Synthetic QA", "", "", Uri.fromFile(file).toString(),
                "local", "", seconds * 1000L, false);
    }

    private static void ensure(boolean ok, String detail) {
        if (!ok) throw new AssertionError(detail);
    }

    private <T> T onUi(Callable<T> call) throws Exception {
        AtomicReference<T> result = new AtomicReference<>();
        AtomicReference<Throwable> failure = new AtomicReference<>();
        runOnMainSync(() -> {
            try { result.set(call.call()); }
            catch (Throwable error) { failure.set(error); }
        });
        if (failure.get() != null) throw new IllegalStateException(failure.get());
        return result.get();
    }

    private static <T> T await(Callable<T> call, long timeout, String failing) throws Exception {
        long deadline = SystemClock.elapsedRealtime() + timeout;
        do {
            T result = call.call();
            if (result != null) return result;
            SystemClock.sleep(70);
        } while (SystemClock.elapsedRealtime() < deadline);
        throw new AssertionError("Timed out: " + failing);
    }
}
