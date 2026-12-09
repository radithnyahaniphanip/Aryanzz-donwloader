package app.aryanzz.music;

import android.app.Activity;
import android.app.Dialog;
import android.app.Instrumentation;
import android.content.ComponentName;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.view.View;
import android.view.ViewGroup;
import android.view.inspector.WindowInspector;
import android.widget.TextView;
import androidx.media3.session.MediaController;
import java.io.DataOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.atomic.AtomicReference;

/** In-process Android assertions for the real visible lyrics dialog and Media3 clock. */
public final class VeloraManualLyricInstrumentation extends Instrumentation {
    private static final String TITLE = "Synthetic recording";
    private static final String FIRST = "Alpha beta";
    private static final String SECOND = "Second cue";
    private static final String PLAIN = "Plain fixture words";

    @Override public void onCreate(Bundle args) {
        super.onCreate(args);
        start();
    }

    @Override public void onStart() {
        Bundle report = new Bundle();
        try {
            Intent launch = new Intent(Intent.ACTION_MAIN)
                    .setComponent(new ComponentName(getTargetContext().getPackageName(),
                            MainActivity.class.getName()))
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            Activity activity = startActivitySync(launch);
            Field controllerField = MainActivity.class.getDeclaredField("controller");
            controllerField.setAccessible(true);
            MediaController controller = await(() -> onUi(() ->
                    (MediaController) controllerField.get(activity)), 20_000, "Media3 connection");
            MusicTrack timed = localTrack("manual-timed-lyrics", TITLE, 440);
            MusicTrack plain = localTrack("manual-plain-lyrics", TITLE, 660);
            Field lyricsField = MainActivity.class.getDeclaredField("manualLyrics");
            lyricsField.setAccessible(true);
            Method play = MainActivity.class.getDeclaredMethod("playTrack", MusicTrack.class, List.class);
            play.setAccessible(true);
            onUi(() -> {
                @SuppressWarnings("unchecked")
                Map<String, String> saved = (Map<String, String>) lyricsField.get(activity);
                saved.put(timed.key(), "[offset:+350]\n[00:00.00]<00:00.00>Alpha <00:03.00>beta\n[00:04.00]Second cue");
                saved.put(plain.key(), PLAIN);
                play.invoke(activity, timed, Collections.singletonList(timed));
                return null;
            });
            await(() -> onUi(() -> timed.key().equals(currentId(controller)) && controller.isPlaying()
                    ? controller.getCurrentPosition() : null), 16_000, "Timed recording playback");
            onUi(() -> { controller.pause(); controller.seekTo(0); return null; });
            openLyrics();
            onUi(() -> { controller.play(); return null; });
            long highlighted = await(() -> onUi(() -> {
                TextView row = text(FIRST);
                if (row == null || !row.getTypeface().isBold() || !(row.getText() instanceof Spanned)) return null;
                Spanned value = (Spanned) row.getText();
                ForegroundColorSpan[] spans = value.getSpans(0, value.length(), ForegroundColorSpan.class);
                if (spans.length != 1 || value.getSpanStart(spans[0]) != 0 || value.getSpanEnd(spans[0]) != 5) return null;
                long ms = controller.getCurrentPosition();
                return controller.isPlaying() && ms >= 350 && ms < 3_350 ? ms : null;
            }), 8_000, "Only explicitly bounded first word selected at the live playhead");
            long changed = await(() -> onUi(() -> {
                TextView old = text(FIRST);
                TextView current = text(SECOND);
                long ms = controller.getCurrentPosition();
                return old != null && current != null && !old.getTypeface().isBold()
                        && current.getTypeface().isBold() && controller.isPlaying() && ms >= 4_350 ? ms : null;
            }), 10_000, "Playback selects the second line at its actual offset");
            onUi(() -> { controller.pause(); return null; });
            await(() -> onUi(() -> !controller.isPlaying() ? Boolean.TRUE : null), 4_000, "Pause");
            clickText(FIRST);
            long sought = await(() -> onUi(() -> {
                long ms = controller.getCurrentPosition();
                return Math.abs(ms - 350) <= 40 && !controller.isPlaying() ? ms : null;
            }), 6_000, "Tap seeks exactly to the imported 350-ms offset");
            await(() -> onUi(() -> {
                TextView row = text(FIRST);
                return row != null && row.getTypeface().isBold() ? Boolean.TRUE : null;
            }), 6_000, "Backward seek restores first-line highlighting");
            clickDesc("Tutup lirik");

            onUi(() -> { play.invoke(activity, plain, Collections.singletonList(plain)); return null; });
            await(() -> onUi(() -> plain.key().equals(currentId(controller)) && controller.isPlaying()
                    ? Boolean.TRUE : null), 16_000, "Different recording with the same name");
            openLyrics();
            await(() -> onUi(() -> {
                TextView manual = text(PLAIN);
                if (manual == null) return null;
                ensure(text(FIRST) == null && text(SECOND) == null, "Same title borrowed another recording's lyrics");
                ensure(!manual.isClickable(), "Plain lyrics unexpectedly acted as a timestamp");
                ensure(text("Synthetic QA") != null, "An established artist credit disappeared");
                return Boolean.TRUE;
            }), 8_000, "Recording-specific plain lyrics remain untimed");
            clickDesc("Tutup lirik");

            // A provider-only uploader row is not a reliable recording identity. This
            // fixture deliberately supplies no remote audio/lyrics and never contacts a provider.
            Field current = MainActivity.class.getDeclaredField("currentTrack");
            current.setAccessible(true);
            Field trackIndex = MainActivity.class.getDeclaredField("trackIndex");
            trackIndex.setAccessible(true);
            Field lyricsScreen = MainActivity.class.getDeclaredField("veloraLyricsScreen");
            lyricsScreen.setAccessible(true);
            Field request = MainActivity.class.getDeclaredField("veloraLyricsRequest");
            request.setAccessible(true);
            Method showPage = MainActivity.class.getDeclaredMethod("showPage", String.class);
            showPage.setAccessible(true);
            MusicTrack unavailable = new MusicTrack("fake-remote-lyrics", "Unavailable fixture",
                    "UnverifiedUploaderFixture", "", "", "", "audius", "", 16_000L, false);
            onUi(() -> {
                controller.pause();
                // Keep Media3's existing local WAV; supply a synthetic provider credit for
                // that UI slot only. showPage/updateMiniPlayer reconciles currentTrack from
                // the Media3 ID and would otherwise restore the preceding plain fixture.
                @SuppressWarnings("unchecked")
                Map<String, MusicTrack> indexed = (Map<String, MusicTrack>) trackIndex.get(activity);
                indexed.put(currentId(controller), unavailable);
                current.set(activity, unavailable);
                showPage.invoke(activity, "now");
                ensure(current.get(activity) == unavailable, "Provider fixture did not reach Now Playing");
                return null;
            });
            openLyrics();
            await(() -> onUi(() -> {
                Dialog dialog = (Dialog) lyricsScreen.get(activity);
                if (dialog == null || !dialog.isShowing() || dialog.getWindow() == null) return null;
                View root = dialog.getWindow().getDecorView();
                if (!root.isAttachedToWindow() || find(root, "Lirik belum tersedia", false) == null) return null;
                ensure(find(root, "Tambah lirik", false) != null, "Manual lyric action not rendered");
                ensure(find(root, "UnverifiedUploaderFixture", false) == null, "Unverified uploader leaked");
                ensure(find(root, "Coba AI Lyrics", false) == null, "Audio capture fallback is still visible");
                ensure(find(root, "Coba katalog lagi", false) == null, "Unsupported identity offered a catalog retry");
                ensure(request.get(activity) == null, "Unsupported identity queued a network lookup");
                return Boolean.TRUE;
            }), 8_000, "Actual unavailable lyrics content attached to the latest dialog");
            clickText("Tambah lirik");
            await(() -> onUi(() -> text("IMPOR LRC / TXT")), 6_000,
                    "Manual import remains reachable from the unavailable screen");

            report.putString("stream", "PASS unavailable lyrics hid the uploader, offered manual import,"
                    + " and made no catalog or AI audio request\n"
                    + "PASS manual LRC matched playback: highlighted explicit word at "
                    + highlighted + " ms, advanced to the next line at " + changed + " ms, sought back to "
                    + sought + " ms, and isolated an untimed same-title recording\n");
            finish(Activity.RESULT_OK, report);
        } catch (Throwable failure) {
            report.putString("stream", "FAIL manual LRC: " + android.util.Log.getStackTraceString(failure));
            finish(Activity.RESULT_CANCELED, report);
        }
    }

    private void openLyrics() throws Exception {
        clickText("LIRIK");
        await(() -> onUi(() -> text("Lirik · Velora")), 8_000, "Actual Velora lyrics screen");
    }

    private void clickText(String value) throws Exception { click(value, false); }
    private void clickDesc(String value) throws Exception { click(value, true); }
    private void click(String value, boolean description) throws Exception {
        await(() -> onUi(() -> {
            TextView button = lookup(value, description);
            return button != null && button.performClick() ? Boolean.TRUE : null;
        }), 6_000, "Action: " + value);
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

    private String currentId(MediaController controller) {
        return controller.getCurrentMediaItem() == null ? "" : controller.getCurrentMediaItem().mediaId;
    }

    private MusicTrack localTrack(String id, String title, int frequency) throws Exception {
        final int sampleRate = 8_000;
        final int samples = sampleRate * 16;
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
                "local", "", 16_000, false);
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
