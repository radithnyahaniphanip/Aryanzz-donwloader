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
import android.widget.SeekBar;
import android.widget.TextView;
import androidx.media3.session.MediaController;
import java.io.DataOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Predicate;

/** Verifies the real narrow player, queue navigation and on-screen seek. */
public final class VeloraCompactPlayerInstrumentation extends Instrumentation {
    private static final String[] ACTION_LABELS = {"LIRIK", "ANTREAN", "BAGIKAN", "TIMER TIDUR", "LAINNYA"};
    private static final String[] ACTION_NAMES = {"Lirik", "Antrean pemutaran", "Bagikan lagu", "Timer tidur",
            "Kontrol pemutar lainnya"};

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
            float density = activity.getResources().getDisplayMetrics().density;
            Field holder = MainActivity.class.getDeclaredField("controller");
            holder.setAccessible(true);
            MediaController controller = await(() -> onUi(() ->
                    (MediaController) holder.get(activity)), 20_000, "Media3 connection");
            MusicTrack first = localTrack("compact-player-one", "Fixture Kecil A", 330);
            MusicTrack second = localTrack("compact-player-two", "Fixture Kecil B", 440);
            Method play = MainActivity.class.getDeclaredMethod("playTrack", MusicTrack.class, List.class);
            play.setAccessible(true);
            onUi(() -> {
                play.invoke(activity, first, Arrays.asList(first, second));
                return null;
            });
            await(() -> onUi(() -> first.key().equals(currentId(controller)) && controller.isPlaying() ?
                    controller.getCurrentPosition() : null), 12_000, "First fixture playing");
            await(() -> onUi(() -> {
                View action = described("Kontrol pemutar lainnya");
                return action != null && action.getWidth() > 0 ? action : null;
            }), 5_000, "Action rows laid out");
            onUi(() -> {
                Object top = null;
                Object bottom = null;
                for (int i = 0; i < ACTION_NAMES.length; i++) {
                    TextView action = (TextView) described(ACTION_NAMES[i]);
                    ensure(action != null, "Missing action " + ACTION_NAMES[i]);
                    ensure(ACTION_LABELS[i].contentEquals(action.getText()), "Wrong visible button label");
                    ensure(action.getLayout().getLineCount() == 1 && action.getLayout().getEllipsisCount(0) == 0,
                            "Label wrapped or cut at 360dp: " + action.getText());
                    ensure(action.getWidth() / density >= 47.5f && action.getHeight() / density >= 47.5f
                            && action.isClickable() && action.isFocusable(), "Action target too small or inaccessible");
                    if (i == 0) top = action.getParent();
                    if (i == 3) bottom = action.getParent();
                    ensure(action.getParent() == (i < 3 ? top : bottom), "Actions not in expected 3 + 2 rows");
                }
                ensure(top != bottom, "Actions squeezed onto a single row");
                return null;
            });
            tap(() -> described("Antrean pemutaran"), .5f);
            await(() -> onUi(() -> textEquals("Antrean pemutaran · 2 lagu")), 5_000, "Native two-song queue dialog");
            tap(() -> textEquals("2. " + second.title), .5f);
            long nextAt = await(() -> onUi(() -> second.key().equals(currentId(controller))
                    && controller.isPlaying() && controller.getCurrentPosition() >= 200
                    ? controller.getCurrentPosition() : null), 8_000, "Tapped queue row starts second recording");

            tap(() -> described("Timer tidur"), .5f);
            await(() -> onUi(() -> textEquals("15 menit")), 5_000, "Timer preset in original dialog");
            tap(() -> textEquals("Batal"), .5f);

            tap(() -> described("Kembali ke beranda"), .5f);
            tap(() -> described("Buka layar sedang diputar"), .5f);
            View seek = await(() -> onUi(() -> described("Posisi putar")), 5_000, "Native seek bar after mini-player");
            ensure(seek instanceof SeekBar, "Playback timeline is not the actual native SeekBar");
            tap(() -> described("Posisi putar"), .68f);
            long seeksTo = await(() -> onUi(() -> second.key().equals(currentId(controller))
                    && controller.getCurrentPosition() > 12_000 ? controller.getCurrentPosition() : null),
                    6_000, "Real seek from Now Playing");
            report.putString("stream", "PASS compact player " + widthDp + "dp: all five labels visible in 3+2, "
                    + "queue opened and played second item to " + nextAt + " ms, timer opened, mini-player returned, "
                    + "real seek to " + seeksTo + " ms");
            finish(Activity.RESULT_OK, report);
        } catch (Throwable failure) {
            report.putString("stream", "FAIL compact player: " + android.util.Log.getStackTraceString(failure));
            finish(Activity.RESULT_CANCELED, report);
        }
    }

    private static View described(String description) {
        return find(v -> description.contentEquals(v.getContentDescription() == null
                ? "" : v.getContentDescription()));
    }

    private static View textEquals(String text) {
        return find(v -> v instanceof TextView && text.contentEquals(((TextView) v).getText()));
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
        final int sampleRate = 8_000, seconds = 24, samples = sampleRate * seconds;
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
