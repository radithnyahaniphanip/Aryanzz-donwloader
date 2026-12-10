package app.aryanzz.music;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.ComponentName;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.View;
import android.view.ViewGroup;
import android.view.inspector.WindowInspector;
import android.widget.ImageView;
import android.widget.TextView;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.session.MediaController;
import java.io.DataOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.atomic.AtomicReference;

/** Verifies the real controls UI, countdown state from the existing playback service and expiry. */
@UnstableApi
public final class VeloraPlayerControlsInstrumentation extends Instrumentation {
    @Override public void onCreate(Bundle args) { super.onCreate(args); start(); }

    @Override public void onStart() {
        Bundle report = new Bundle();
        try {
            Activity activity = startActivitySync(new Intent(Intent.ACTION_MAIN)
                    .setComponent(new ComponentName(getTargetContext().getPackageName(), MainActivity.class.getName()))
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            Field field = MainActivity.class.getDeclaredField("controller");
            field.setAccessible(true);
            MediaController controller = await(() -> onUi(() -> (MediaController) field.get(activity)),
                    20_000, "Actual Media3 connection");
            MusicTrack track = localTrack("player-controls-track", "Sample kontrol pemutar", 440);
            Method play = MainActivity.class.getDeclaredMethod("playTrack", MusicTrack.class, List.class);
            play.setAccessible(true);
            onUi(() -> { play.invoke(activity, track, Collections.singletonList(track)); return null; });
            await(() -> onUi(() -> controller.isPlaying() ? Boolean.TRUE : null), 9_000, "fixture plays natively");
            onUi(() -> { controller.pause(); controller.seekTo(0); return null; });
            clickDesc("Kontrol pemutar lainnya");
            await(() -> onUi(() -> text("Kontrol pemutar")), 5_000, "custom controls sheet");
            onUi(() -> {
                TextView heading = text("Kontrol pemutar");
                View parent = (View) ((View) heading.getParent()).getParent();
                ensure(text(track.title) != null && hasArtwork(parent), "fallback logo and track title required");
                ensure(text("Radio lokal · Putar yang serupa") != null, "existing actions disappear");
                ensure(text("Timer tidur · Mati").getMinHeight() >= Math.round(48 * activity.getResources().getDisplayMetrics().density), "timer touch target is small");
                return null;
            });
            clickText("Timer tidur · Mati");
            clickText("15 menit");
            clickDesc("Kontrol pemutar lainnya");
            await(() -> onUi(() -> {
                TextView currentTimer = timerView();
                return currentTimer != null && currentTimer.performClick() ? Boolean.TRUE : null;
            }), 5_000, "active real 15 minute timer");
            clickText("Matikan timer");
            clickDesc("Kontrol pemutar lainnya");
            await(() -> onUi(() -> text("Timer tidur · Mati")), 6_000, "actual timer cancellation");

            // Shorten only the QA duration through the same service command as the preset.
            onUi(() -> {
                controller.seekTo(0);
                controller.play();
                activity.startService(new Intent(activity, MusicPlaybackService.class)
                        .setAction(MusicPlaybackService.ACTION_SET_SLEEP_TIMER)
                        .putExtra(MusicPlaybackService.EXTRA_SLEEP_TIMER_DELAY_MS, 3700L));
                return null;
            });
            await(() -> onUi(() -> controller.isPlaying() && text("Timer tidur · 0:03") != null ? Boolean.TRUE : null),
                    4_000, "visible countdown while playing");
            await(() -> onUi(() -> controller.isPlaying() && text("Timer tidur · 0:02") != null ? Boolean.TRUE : null),
                    3_000, "ticker decremented on same open controls");
            await(() -> onUi(() -> !controller.getPlayWhenReady() && controller.getCurrentPosition() >= 1000
                    && text("Timer tidur · Mati") != null ? Boolean.TRUE : null), 5_000, "timer expiry genuinely paused playback");
            clickText("Tutup");
            onUi(() -> { activity.finish(); return null; });
            report.putString("stream", "PASS Velora player controls: logo, track title, presets, cancellation, live countdown and real Media3 pause\n");
            finish(Activity.RESULT_OK, report);
        } catch (Throwable failure) {
            report.putString("stream", "FAIL player controls: " + android.util.Log.getStackTraceString(failure));
            finish(Activity.RESULT_CANCELED, report);
        }
    }

    private static boolean hasArtwork(View view) {
        if (view instanceof ImageView) return ((ImageView) view).getDrawable() != null;
        if (view instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) view;
            for (int i = 0; i < group.getChildCount(); i++) if (hasArtwork(group.getChildAt(i))) return true;
        }
        return false;
    }

    private static TextView timerView() {
        List<View> roots = WindowInspector.getGlobalWindowViews();
        for (View root : roots) {
            for (int s = 0; s <= 60; s++) {
                for (String min : new String[]{"14", "15"}) {
                    String label = String.format(java.util.Locale.ROOT, "Timer tidur · %s:%02d", min, s);
                    TextView match = find(root, label, false);
                    if (match != null) return match;
                }
            }
        }
        return null;
    }

    private void clickText(String value) throws Exception { click(value, false); }
    private void clickDesc(String value) throws Exception { click(value, true); }
    private void click(String value, boolean description) throws Exception {
        int[] target = await(() -> onUi(() -> {
            TextView button = lookup(value, description);
            android.graphics.Rect visible = new android.graphics.Rect();
            return button != null && button.getGlobalVisibleRect(visible)
                    ? new int[]{visible.centerX(), visible.centerY()} : null;
        }), 6_000, "Action: " + value);
        long at = SystemClock.uptimeMillis();
        for (int action : new int[]{android.view.MotionEvent.ACTION_DOWN, android.view.MotionEvent.ACTION_UP}) {
            android.view.MotionEvent touch = android.view.MotionEvent.obtain(at, SystemClock.uptimeMillis(),
                    action, target[0], target[1], 0);
            touch.setSource(android.view.InputDevice.SOURCE_TOUCHSCREEN);
            try { ensure(getUiAutomation().injectInputEvent(touch, true), "Unable to tap " + value); }
            finally { touch.recycle(); }
        }
    }
    private static TextView text(String value) { return lookup(value, false); }
    private static TextView lookup(String value, boolean description) {
        List<View> roots = WindowInspector.getGlobalWindowViews();
        for (int i = roots.size() - 1; i >= 0; i--) {
            TextView match = find(roots.get(i), value, description);
            if (match != null) return match;
        }
        return null;
    }
    private static TextView find(View view, String value, boolean description) {
        if (!view.isShown()) return null;
        if (view instanceof TextView) {
            TextView text = (TextView) view;
            CharSequence label = description ? text.getContentDescription() : text.getText();
            if (label != null && value.contentEquals(label)) return text;
        }
        if (view instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) view;
            for (int i = 0; i < group.getChildCount(); i++) {
                TextView found = find(group.getChildAt(i), value, description);
                if (found != null) return found;
            }
        }
        return null;
    }

    private MusicTrack localTrack(String id, String title, int frequency) throws Exception {
        final int sampleRate = 8_000;
        final int samples = sampleRate * 8;
        File file = new File(getTargetContext().getFilesDir(), id + ".wav");
        try (DataOutputStream out = new DataOutputStream(new FileOutputStream(file))) {
            out.writeBytes("RIFF"); out.writeInt(Integer.reverseBytes(36 + samples * 2));
            out.writeBytes("WAVEfmt "); out.writeInt(Integer.reverseBytes(16));
            out.writeShort(Short.reverseBytes((short) 1));
            out.writeShort(Short.reverseBytes((short) 1));
            out.writeInt(Integer.reverseBytes(sampleRate)); out.writeInt(Integer.reverseBytes(sampleRate * 2));
            out.writeShort(Short.reverseBytes((short) 2)); out.writeShort(Short.reverseBytes((short) 16));
            out.writeBytes("data"); out.writeInt(Integer.reverseBytes(samples * 2));
            for (int i = 0; i < samples; i++) {
                short tone = (short) (2600 * Math.sin(2 * Math.PI * i * frequency / sampleRate));
                out.writeShort(Short.reverseBytes(tone));
            }
        }
        return new MusicTrack(id, title, "Synthetic QA", "", "", Uri.fromFile(file).toString(),
                "local", "", 8_000, false);
    }

    private static void ensure(boolean pass, String why) {
        if (!pass) throw new AssertionError(why);
    }

    private <T> T onUi(Callable<T> call) throws Exception {
        AtomicReference<T> result = new AtomicReference<>();
        AtomicReference<Exception> error = new AtomicReference<>();
        AtomicReference<AssertionError> assertion = new AtomicReference<>();
        runOnMainSync(() -> {
            try { result.set(call.call()); }
            catch (Exception e) { error.set(e); }
            catch (AssertionError e) { assertion.set(e); }
        });
        if (error.get() != null) throw error.get();
        if (assertion.get() != null) throw assertion.get();
        return result.get();
    }

    private static <T> T await(Callable<T> supplier, long millis, String missing) throws Exception {
        long end = SystemClock.elapsedRealtime() + millis;
        do {
            T value = supplier.call();
            if (value != null) return value;
            SystemClock.sleep(90);
        } while (SystemClock.elapsedRealtime() < end);
        throw new AssertionError("Timed out: " + missing);
    }
}
