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
import android.widget.TextView;
import androidx.media3.session.MediaController;
import java.io.ByteArrayInputStream;
import java.io.DataOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.atomic.AtomicReference;

/** Triggers the actual Lyrics import button, returning a synthetic picker selection to Android. */
public final class VeloraLyricFileImportInstrumentation extends Instrumentation {
    private static final String TIMED = "[offset:+125]\r\n[00:00.500]Lirik impor Bahasa\r\n[00:02.300]Nada uji kedua\r\n";

    @Override public void onCreate(Bundle args) { super.onCreate(args); start(); }

    @Override public void onStart() {
        Bundle report = new Bundle();
        try {
            verifyBoundedDecoder();
            Activity activity = startActivitySync(new Intent(Intent.ACTION_MAIN)
                    .setComponent(new ComponentName(getTargetContext().getPackageName(), MainActivity.class.getName()))
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            Field controllerField = MainActivity.class.getDeclaredField("controller");
            Field lyrics = MainActivity.class.getDeclaredField("manualLyrics");
            controllerField.setAccessible(true);
            lyrics.setAccessible(true);
            MediaController controller = await(() -> onUi(() -> (MediaController) controllerField.get(activity)),
                    20_000, "Actual Media3 connection");
            MusicTrack track = localTrack("lyric-import-track", "Import fixture", 440);
            Method play = MainActivity.class.getDeclaredMethod("playTrack", MusicTrack.class, List.class);
            play.setAccessible(true);
            onUi(() -> { play.invoke(activity, track, Collections.singletonList(track)); return null; });
            await(() -> onUi(() -> controller.isPlaying() ? Boolean.TRUE : null), 12_000, "Generated WAV playing");
            onUi(() -> { controller.pause(); controller.seekTo(0); return null; });

            File binary = write("wrong-content.lrc", new byte[]{(byte) 0xC3, 40, 0});
            File windows = write("sample-windows.LRC", withBom(TIMED, true));
            AtomicReference<File> selection = new AtomicReference<>(binary);
            List<Intent> received = new ArrayList<>();
            ActivityMonitor picker = new ActivityMonitor() {
                @Override public ActivityResult onStartActivity(Intent intent) {
                    if (!Intent.ACTION_OPEN_DOCUMENT.equals(intent.getAction())) return null;
                    received.add(new Intent(intent));
                    Intent data = new Intent().setDataAndType(Uri.fromFile(selection.get()), "application/octet-stream");
                    return new ActivityResult(Activity.RESULT_OK, data);
                }
            };
            addMonitor(picker);
            try {
                openLyrics();
                clickText("Tambah lirik");
                clickText("IMPOR LRC / TXT");
                await(() -> onUi(() -> received.size() == 1
                        && text("IMPOR LRC / TXT") == null ? Boolean.TRUE : null), 7_000, "Binary picker result handled");
                onUi(() -> {
                    ensure(!((Map<?, ?>) lyrics.get(activity)).containsKey(track.key()),
                            "Binary data was accepted or replaced saved lyrics");
                    ensure(received.get(0).hasCategory(Intent.CATEGORY_OPENABLE)
                            && "*/*".equals(received.get(0).getType())
                            && !received.get(0).hasExtra(Intent.EXTRA_MIME_TYPES),
                            "Picker still excludes files Android classifies as octet-stream");
                    return null;
                });

                selection.set(windows);
                openLyrics();
                clickText("Tambah lirik");
                clickText("IMPOR LRC / TXT");
                await(() -> onUi(() -> text("LRC manual · mengikuti timestamp")), 8_000,
                        "BOM UTF-16 LRC selection becomes a timed lyric");
                onUi(() -> {
                    ensure(received.size() == 2, "Actual document launcher was not reached twice");
                    String saved = (String) ((Map<?, ?>) lyrics.get(activity)).get(track.key());
                    ensure(TIMED.replace("\r\n", "\n").trim().equals(saved), "Wrong recording or altered timing");
                    controller.play();
                    return null;
                });
                long first = active(controller, "Lirik impor Bahasa", 625, 2_425);
                long next = active(controller, "Nada uji kedua", 2_425, 4_000);
                clickDesc("Tutup lirik");
                report.putString("stream", "PASS local lyric picker imports BOM UTF-16 and rejects invalid text; "
                        + "real same-recording timed lines at " + first + "/" + next + " ms\n");
                finish(Activity.RESULT_OK, report);
            } finally {
                removeMonitor(picker);
            }
        } catch (Throwable failure) {
            report.putString("stream", "FAIL local lyric import: " + android.util.Log.getStackTraceString(failure));
            finish(Activity.RESULT_CANCELED, report);
        }
    }

    private static void verifyBoundedDecoder() throws Exception {
        String text = "[00:00.20]Uji é";
        ensure(text.equals(VeloraLyricImport.read("sample.lrc", new ByteArrayInputStream(withBom(text, false)))),
                "UTF-16BE BOM did not round trip");
        ensure(text.equals(VeloraLyricImport.read("sample.TXT",
                new ByteArrayInputStream(text.getBytes(StandardCharsets.UTF_8)))), "UTF-8 did not round trip");
        reject("wrong.mp3", text.getBytes(StandardCharsets.UTF_8));
        reject("big.lrc", new byte[VeloraLyricImport.MAX_BYTES + 1]);
        reject("fake.lrc", new byte[]{'I', 'D', '3', 0, 9});
    }

    private static void reject(String name, byte[] bytes) throws Exception {
        try {
            VeloraLyricImport.read(name, new ByteArrayInputStream(bytes));
            throw new AssertionError("Unexpected allowed file " + name);
        } catch (VeloraLyricImport.InvalidFile expected) { /* Correct. */ }
    }

    private static byte[] withBom(String text, boolean littleEndian) {
        byte[] data = text.getBytes(littleEndian ? StandardCharsets.UTF_16LE : StandardCharsets.UTF_16BE);
        byte[] result = new byte[data.length + 2];
        result[0] = (byte) (littleEndian ? 0xFF : 0xFE);
        result[1] = (byte) (littleEndian ? 0xFE : 0xFF);
        System.arraycopy(data, 0, result, 2, data.length);
        return result;
    }

    private File write(String name, byte[] bytes) throws Exception {
        File file = new File(getTargetContext().getFilesDir(), name);
        try (FileOutputStream out = new FileOutputStream(file)) { out.write(bytes); }
        return file;
    }

    private long active(MediaController controller, String line, long minimum, long maximum) throws Exception {
        return await(() -> onUi(() -> {
            TextView row = text(line);
            long ms = controller.getCurrentPosition();
            return row != null && row.getTypeface().isBold() && controller.isPlaying()
                    && ms >= minimum && ms < maximum ? ms : null;
        }), 7_000, "Active imported line " + line);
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
