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
import android.widget.ListView;
import androidx.media3.session.MediaController;
import java.io.ByteArrayOutputStream;
import java.io.DataOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.atomic.AtomicReference;

/** Actual Now Playing lyrics, using generated audio and synthetic ID3 frames only. */
public final class VeloraEmbeddedLyricsInstrumentation extends Instrumentation {
    @Override public void onCreate(Bundle args) { super.onCreate(args); start(); }

    @Override public void onStart() {
        Bundle report = new Bundle();
        try {
            Activity activity = startActivitySync(new Intent(Intent.ACTION_MAIN)
                    .setComponent(new ComponentName(getTargetContext().getPackageName(), MainActivity.class.getName()))
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            Field field = MainActivity.class.getDeclaredField("controller");
            Field manual = MainActivity.class.getDeclaredField("manualLyrics");
            Field request = MainActivity.class.getDeclaredField("veloraLyricsRequest");
            field.setAccessible(true); manual.setAccessible(true); request.setAccessible(true);
            MediaController controller = await(() -> onUi(() ->
                    (MediaController) field.get(activity)), 20_000, "Media3");
            Method play = MainActivity.class.getDeclaredMethod("playTrack", MusicTrack.class, List.class);
            play.setAccessible(true);
            File input = new File(getTargetContext().getFilesDir(), "lyrics-untagged.mp3");
            ensure(input.isFile() && input.length() > 0, "Missing generated MP3");
            ByteArrayOutputStream rawSync = framePrefix(true);
            try (DataOutputStream out = new DataOutputStream(rawSync)) {
                out.write("Embedded green".getBytes(StandardCharsets.UTF_8));
                out.writeByte(0); out.writeInt(500);
                out.write("\nEmbedded blue".getBytes(StandardCharsets.UTF_8));
                out.writeByte(0); out.writeInt(2_600);
            }
            ByteArrayOutputStream rawPlain = framePrefix(false);
            rawPlain.write("Embedded plain test".getBytes(StandardCharsets.UTF_8));
            MusicTrack timed = fixture(input, "tag-timed", "SYLT", rawSync.toByteArray());
            MusicTrack plain = fixture(input, "tag-plain", "USLT", rawPlain.toByteArray());
            MusicTrack none = fixture(input, "tag-none", null, null);
            playTrack(activity, play, controller, timed);
            onUi(() -> { controller.pause(); controller.seekTo(0); return null; });
            openLyrics();
            await(() -> onUi(() -> text("Lirik di file · mengikuti timestamp")), 8_000, "Timed embedded mode");
            onUi(() -> { controller.play(); return null; });
            long first = active(controller, "Embedded green", 500, 2_600);
            long second = active(controller, "Embedded blue", 2_600, 4_500);
            clickDesc("Tutup lirik");

            onUi(() -> {
                @SuppressWarnings("unchecked")
                Map<String, String> imported = (Map<String, String>) manual.get(activity);
                imported.put(timed.key(), "[00:00.00]Imported sidecar wins");
                return null;
            });
            openLyrics();
            await(() -> onUi(() -> text("Imported sidecar wins")), 6_000, "Saved sidecar outranks the file tag");
            onUi(() -> { ensure(text("Embedded blue") == null, "Lower-priority embedded cue was shown"); return null; });
            clickDesc("Tutup lirik");

            playTrack(activity, play, controller, plain);
            openLyrics();
            await(() -> onUi(() -> text("Lirik di file · tanpa sinkron")), 8_000, "Plain USLT mode");
            onUi(() -> {
                TextView row = text("Embedded plain test");
                ensure(row != null && !row.isClickable(), "Plain tag must not act as timing");
                ensure(text("Imported sidecar wins") == null, "Another recording inherited the sidecar");
                return null;
            });
            clickDesc("Tutup lirik");

            playTrack(activity, play, controller, none);
            openLyrics();
            await(() -> onUi(() -> text("Lirik belum tersedia")), 8_000, "Untagged local file");
            onUi(() -> {
                ensure(request.get(activity) == null && text("Coba katalog lagi") == null,
                        "Local miss offered a network lookup");
                ensure(text("Tambah lirik") != null, "Local miss should allow explicit import");
                return null;
            });
            clickDesc("Tutup lirik");
            MusicTrack other = new MusicTrack("artist-neighbour", "Lagu artis yang sama", "fixture artist", "",
                    "", plain.playableUrl(), "offline", "", 8_000, false);
            MusicTrack unrelated = new MusicTrack("artist-unrelated", "Lagu artis berbeda", "Artis lain", "",
                    "", plain.playableUrl(), "local", "", 8_000, false);
            MusicTrack online = new MusicTrack("artist-online", "Tidak boleh muncul online", "Fixture artist", "",
                    "", "https://example.invalid/music.mp3", "url", "", 8_000, false);
            MusicTrack fakeLocal = new MusicTrack("artist-cloud", "Tidak boleh muncul cloud", "Fixture artist", "",
                    "", "content://example.invalid/audio/123", "local", "", 8_000, false);
            Field libraryField = MainActivity.class.getDeclaredField("library");
            libraryField.setAccessible(true);
            onUi(() -> {
                @SuppressWarnings("unchecked")
                List<MusicTrack> items = (List<MusicTrack>) libraryField.get(activity);
                items.add(none); items.add(other); items.add(unrelated); items.add(online); items.add(fakeLocal);
                return null;
            });
            onUi(() -> { controller.pause(); controller.seekTo(1_000L); return null; });
            await(() -> onUi(() -> !controller.isPlaying() && controller.getCurrentPosition() >= 950L
                    ? Boolean.TRUE : null), 7_000, "paused seed at 1s");
            clickDesc("Kontrol pemutar lainnya");
            clickDialogItem("Buka artis di perangkat");
            await(() -> onUi(() -> text("Lagu di perangkat")), 7_000, "artist view through Now Playing");
            onUi(() -> {
                ensure(text("Lagu artis yang sama") != null, "Same-artist offline track missing");
                ensure(text("Lagu artis berbeda") == null && text("Tidak boleh muncul online") == null
                        && text("Tidak boleh muncul cloud") == null, "The artist view displayed non-device tracks");
                ensure(none.key().equals(currentId(controller)) && !controller.isPlaying()
                        && controller.getMediaItemCount() == 1
                        && controller.getCurrentPosition() >= 950L && controller.getCurrentPosition() <= 1_150L,
                        "Opening the artist changed playback, position, or queue");
                return null;
            });
            clickText("← Kembali ke Artis");
            await(() -> onUi(() -> text("Artis")), 7_000, "return to normal artist filter");
            Field pageField = MainActivity.class.getDeclaredField("page");
            pageField.setAccessible(true);
            playTrack(activity, play, controller, none);
            clickDesc("Kontrol pemutar lainnya");
            clickDialogItem("Buka artis di perangkat");
            await(() -> onUi(() -> {
                TextView label = text("Lagu artis yang sama");
                if (label == null || label.getParent() == null || !(label.getParent().getParent() instanceof View)) {
                    return null;
                }
                View row = (View) label.getParent().getParent();
                return row.performClick() ? Boolean.TRUE : null;
            }), 7_000, "native track row click");
            await(() -> onUi(() -> other.key().equals(currentId(controller)) && controller.isPlaying()
                    && controller.getCurrentPosition() >= 300L && "now".equals(pageField.get(activity))
                    ? Boolean.TRUE : null), 12_000, "same-artist track plays through Media3");
            onUi(() -> {
                ensure(controller.getMediaItemCount() == 2, "Only device artist recordings should be queued");
                ensure(activity.getResources().getConfiguration().screenWidthDp == 360,
                        "Expected compact 360dp Android device");
                return null;
            });
            report.putString("stream", "PASS embedded local lyrics: real SYLT cues at " + first + "/" + second
                    + " ms; imported sidecar outranked tags; USLT stayed plain; local miss stayed offline\n"
                    + "PASS local artist entry: UI browse preserved paused position and queue, excludes remote/cloud/other artist, local Media3 played at 360dp\n");
            finish(Activity.RESULT_OK, report);
        } catch (Throwable failure) {
            report.putString("stream", "FAIL embedded local lyrics: " + android.util.Log.getStackTraceString(failure));
            finish(Activity.RESULT_CANCELED, report);
        }
    }

    private void playTrack(Activity activity, Method play, MediaController controller, MusicTrack track) throws Exception {
        onUi(() -> { play.invoke(activity, track, Collections.singletonList(track)); return null; });
        await(() -> onUi(() -> track.key().equals(currentId(controller)) && controller.isPlaying()
                ? Boolean.TRUE : null), 12_000, "Actual MP3 playback for " + track.id);
    }

    private long active(MediaController controller, String line, long minimum, long maximum) throws Exception {
        return await(() -> onUi(() -> {
            TextView row = text(line);
            long ms = controller.getCurrentPosition();
            return row != null && row.getTypeface().isBold() && controller.isPlaying()
                    && ms >= minimum && ms < maximum ? ms : null;
        }), 7_000, "Active timed line " + line);
    }

    private static ByteArrayOutputStream framePrefix(boolean timed) {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        bytes.write(3); bytes.write('e'); bytes.write('n'); bytes.write('g');
        if (timed) { bytes.write(2); bytes.write(1); }
        bytes.write(0);
        return bytes;
    }

    private MusicTrack fixture(File input, String id, String frame, byte[] body) throws Exception {
        File file = new File(getTargetContext().getFilesDir(), id + ".mp3");
        try (DataOutputStream output = new DataOutputStream(new FileOutputStream(file));
             FileInputStream original = new FileInputStream(input)) {
            if (frame != null) {
                output.writeBytes("ID3"); output.writeByte(4); output.writeByte(0); output.writeByte(0);
                writeSynchsafe(output, 10 + body.length);
                output.writeBytes(frame); writeSynchsafe(output, body.length); output.writeShort(0);
                output.write(body);
            }
            byte[] block = new byte[8192];
            for (int count; (count = original.read(block)) != -1;) output.write(block, 0, count);
        }
        return new MusicTrack(id, "Same fixture title", "Fixture artist", "",
                "file:///fixture-cover.png", Uri.fromFile(file).toString(), "local", "", 8_000, false);
    }

    private static void writeSynchsafe(DataOutputStream out, int value) throws Exception {
        for (int shift = 21; shift >= 0; shift -= 7) out.writeByte(value >> shift & 127);
    }

    private void clickDialogItem(String value) throws Exception {
        await(() -> onUi(() -> {
            for (View root : WindowInspector.getGlobalWindowViews()) {
                ListView list = findList(root);
                if (list == null) continue;
                for (int i = 0; i < list.getCount(); i++) {
                    if (!value.equals(list.getItemAtPosition(i))) continue;
                    View row = list.getChildAt(i - list.getFirstVisiblePosition());
                    if (row == null) { list.setSelection(i); return null; }
                    return list.performItemClick(row, i, list.getItemIdAtPosition(i))
                            ? Boolean.TRUE : null;
                }
            }
            return null;
        }), 7_000, "Dialog action: " + value);
    }

    private static ListView findList(View view) {
        if (!view.isShown()) return null;
        if (view instanceof ListView) return (ListView) view;
        if (view instanceof ViewGroup) {
            ViewGroup container = (ViewGroup) view;
            for (int i = 0; i < container.getChildCount(); i++) {
                ListView found = findList(container.getChildAt(i));
                if (found != null) return found;
            }
        }
        return null;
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
