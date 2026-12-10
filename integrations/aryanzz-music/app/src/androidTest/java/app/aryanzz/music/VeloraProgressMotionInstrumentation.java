package app.aryanzz.music;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.ComponentName;
import android.content.Intent;
import android.graphics.Rect;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.os.ParcelFileDescriptor;
import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.inspector.WindowInspector;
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

/** Verifies the progress effect on real compact Velora UI and respects both motion settings. */
public final class VeloraProgressMotionInstrumentation extends Instrumentation {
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
            MusicTrack track = localTrack("motionline-tone", "Fixture Motion", 440);
            Method play = MainActivity.class.getDeclaredMethod("playTrack", MusicTrack.class, List.class);
            play.setAccessible(true);
            onUi(() -> { play.invoke(activity, track, java.util.Collections.singletonList(track)); return null; });
            await(() -> onUi(() -> track.key().equals(currentId(controller)) && controller.isPlaying()
                    ? controller.getCurrentPosition() : null), 10_000, "Actual fixture playback");
            VeloraProgressSeekBar bar = await(() -> onUi(() -> {
                View view = described("Posisi putar");
                return view instanceof VeloraProgressSeekBar ? (VeloraProgressSeekBar) view : null;
            }), 4_000, "Real progress SeekBar with native accessibility label");
            tap(() -> described("Posisi putar"), .44f);
            await(() -> onUi(() -> controller.getCurrentPosition() >= 4_000
                    && bar.isAccentRunningForDisplay() ? Boolean.TRUE : null), 5_000,
                    "Touch sought to real playback position with motion active");
            int active = pixels(bar);
            boolean moving = false;
            for (int i = 0; i < 5 && !moving; i++) {
                SystemClock.sleep(125);
                moving = active != pixels(bar);
            }
            ensure(moving, "No rendered sweep movement at fixed progress");
            onUi(() -> { controller.pause(); return null; });
            await(() -> onUi(() -> !controller.isPlaying() && !bar.isAccentRunningForDisplay()
                    ? Boolean.TRUE : null), 2_000, "Pause stops motion");
            int still = pixels(bar);
            SystemClock.sleep(250);
            ensure(still == pixels(bar), "Paused progress line is not stable");

            Field motion = MainActivity.class.getDeclaredField("veloraInterfaceMotion");
            motion.setAccessible(true);
            onUi(() -> { motion.setBoolean(activity, false); controller.play(); return null; });
            await(() -> onUi(() -> controller.isPlaying() ? Boolean.TRUE : null), 3_000, "Playback resumed");
            SystemClock.sleep(600);
            ensure(onUi(() -> !bar.isAccentRunningForDisplay()), "App Reduced Motion was ignored");
            try {
                shell("settings put global animator_duration_scale 0");
                onUi(() -> { motion.setBoolean(activity, true); return null; });
                SystemClock.sleep(650);
                ensure(onUi(() -> controller.isPlaying() && !bar.isAccentRunningForDisplay()),
                        "Android reduced motion was ignored");
            } finally {
                shell("settings put global animator_duration_scale 1");
            }
            report.putString("stream", "PASS Velora playback progress motion: Native SeekBar touch seeks; real playing sweep pixels move, pause freezes, app and Android reduced motion respected.");
            finish(Activity.RESULT_OK, report);
        } catch (Throwable failure) {
            report.putString("stream", "FAIL Velora playback progress motion: " + android.util.Log.getStackTraceString(failure));
            finish(Activity.RESULT_CANCELED, report);
        }
    }

    private int pixels(VeloraProgressSeekBar bar) throws Exception {
        return onUi(() -> {
            int previous = bar.getProgress();
            bar.setProgress(510);
            Bitmap bitmap = Bitmap.createBitmap(bar.getWidth(), bar.getHeight(), Bitmap.Config.ARGB_8888);
            bitmap.eraseColor(Color.BLACK);
            bar.draw(new Canvas(bitmap));
            int width = bitmap.getWidth(), height = bitmap.getHeight();
            int[] pixels = new int[width * height];
            bitmap.getPixels(pixels, 0, width, 0, 0, width, height);
            bitmap.recycle();
            bar.setProgress(previous);
            return java.util.Arrays.hashCode(pixels);
        });
    }

    private void shell(String command) throws Exception {
        try (ParcelFileDescriptor.AutoCloseInputStream input = new ParcelFileDescriptor.AutoCloseInputStream(
                getUiAutomation().executeShellCommand(command))) {
            while (input.read() != -1) { /* wait for command completion */ }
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
        final int sampleRate = 16_000, seconds = 28, samples = sampleRate * seconds;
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
