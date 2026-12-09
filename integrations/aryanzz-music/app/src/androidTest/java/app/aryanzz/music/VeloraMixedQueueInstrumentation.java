package app.aryanzz.music;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.ComponentName;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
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

/** Runs only against a disposable Android QA build and uses generated audio. */
public final class VeloraMixedQueueInstrumentation extends Instrumentation {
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

            MusicTrack first = localTrack("queue-first", "Queue first tone", 440);
            MusicTrack second = localTrack("queue-second", "Queue next tone", 660);
            MusicTrack apple = metadata("apple_catalog", "qa-apple");
            MusicTrack youtube = metadata("youtube_music", "qa-youtube");
            Method play = MainActivity.class.getDeclaredMethod("playTrack", MusicTrack.class, List.class);
            play.setAccessible(true);
            onUi(() -> {
                play.invoke(activity, first, Arrays.asList(first, apple, youtube, second, second));
                return null;
            });

            await(() -> onUi(() -> first.key().equals(currentId(controller))
                    && controller.isPlaying() && controller.getCurrentPosition() >= 350
                    ? controller.getCurrentPosition() : null), 16_000, "First local audio playhead");
            onUi(() -> {
                ensure(controller.getMediaItemCount() == 2, "Expected two distinct authorized items");
                ensure(first.key().equals(controller.getMediaItemAt(0).mediaId), "Wrong starting item");
                ensure(second.key().equals(controller.getMediaItemAt(1).mediaId),
                        "A catalog row or duplicate entered the native queue");
                return null;
            });
            long secondPosition = await(() -> onUi(() -> second.key().equals(currentId(controller))
                    && controller.isPlaying() && controller.getCurrentPosition() >= 650
                    ? controller.getCurrentPosition() : null), 16_000, "Automatic next local audio playhead");

            report.putString("stream", "PASS mixed queue skipped Apple/YouTube metadata, de-duplicated next track,"
                    + " and played next synthetic WAV to " + secondPosition + " ms\n");
            finish(Activity.RESULT_OK, report);
        } catch (Throwable failure) {
            report.putString("stream", "FAIL mixed queue: " + android.util.Log.getStackTraceString(failure));
            finish(Activity.RESULT_CANCELED, report);
        }
    }

    private String currentId(MediaController controller) {
        return controller.getCurrentMediaItem() == null ? "" : controller.getCurrentMediaItem().mediaId;
    }

    private MusicTrack localTrack(String id, String title, int frequency) throws Exception {
        final int sampleRate = 8_000;
        final int samples = sampleRate * 4;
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
                "local", "", 4_000, false);
    }

    private MusicTrack metadata(String source, String id) {
        return new MusicTrack(id, "Catalog metadata fixture", "Synthetic QA", "", "", "",
                source, "", 0, false);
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
