package app.aryanzz.music;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.ComponentName;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.os.ParcelFileDescriptor;
import android.os.SystemClock;
import androidx.media3.common.C;
import androidx.media3.common.Player;
import androidx.media3.common.Timeline;
import androidx.media3.session.MediaController;
import java.io.DataOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.atomic.AtomicReference;

/** Exercises real service controls and durable queue restore on a disposable emulator APK. */
public final class VeloraPlaybackReopenInstrumentation extends Instrumentation {
    private static final String PREFIX = "local:reopen-fixture-";
    private static final int[] SHUFFLE_ORDER = {2, 0, 1};
    private static final long SAVED_POSITION = 4_300;
    private boolean coldRestore;

    @Override public void onCreate(Bundle args) {
        super.onCreate(args);
        coldRestore = "restore".equals(args.getString("stage"));
        start();
    }

    @Override public void onStart() {
        Bundle report = new Bundle();
        try {
            Intent launch = new Intent(Intent.ACTION_MAIN)
                    .setComponent(new ComponentName(getTargetContext().getPackageName(),
                            MainActivity.class.getName()))
                    .addCategory(Intent.CATEGORY_LAUNCHER)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            Activity activity = startActivitySync(launch);
            Field controllerField = MainActivity.class.getDeclaredField("controller");
            controllerField.setAccessible(true);
            MediaController controller = await(() -> onUi(() ->
                    (MediaController) controllerField.get(activity)), 20_000, "Media3 session");
            String proof = coldRestore ? verifyColdRestore(controller) : exerciseBackground(activity, controller);
            report.putString("stream", proof + " (PID " + android.os.Process.myPid() + ")\n");
            finish(Activity.RESULT_OK, report);
        } catch (Throwable failure) {
            report.putString("stream", "FAIL lifecycle: " + android.util.Log.getStackTraceString(failure));
            finish(Activity.RESULT_CANCELED, report);
        }
    }

    private String exerciseBackground(Activity activity, MediaController controller) throws Exception {
        MusicTrack first = localTrack("reopen-fixture-0", "Queue background tone", 440);
        MusicTrack second = localTrack("reopen-fixture-1", "Queue saved tone", 660);
        MusicTrack third = localTrack("reopen-fixture-2", "Queue next tone", 880);
        List<MusicTrack> tracks = Arrays.asList(first, second, third);
        Method play = MainActivity.class.getDeclaredMethod("playTrack", MusicTrack.class, List.class);
        Method shuffle = MainActivity.class.getDeclaredMethod("applyShuffleOrderToService", int[].class);
        play.setAccessible(true);
        shuffle.setAccessible(true);
        onUi(() -> { play.invoke(activity, first, tracks); return null; });
        long initial = await(() -> onUi(() ->
                activity.hasWindowFocus() && first.key().equals(currentId(controller))
                        && controller.isPlaying() && controller.getCurrentPosition() >= 200
                        ? controller.getCurrentPosition() : null),
                16_000, "Playing local tone with Velora in the foreground");

        systemCommand("input keyevent KEYCODE_HOME");
        long background = await(() -> onUi(() ->
                !activity.hasWindowFocus() && first.key().equals(currentId(controller))
                        && controller.isPlaying() && controller.getCurrentPosition() >= initial + 750
                        ? controller.getCurrentPosition() : null),
                10_000, "Media3 position advances while Velora has lost focus to Android Home");
        systemCommand("cmd media_session dispatch pause");
        await(() -> onUi(() -> !controller.getPlayWhenReady() && !controller.isPlaying()
                && first.key().equals(currentId(controller)) ? Boolean.TRUE : null),
                8_000, "Android's system media pause reaches the background session");
        long pausedBefore = onUi(() -> controller.getCurrentPosition());
        SystemClock.sleep(400);
        ensure(Math.abs(onUi(() -> controller.getCurrentPosition()) - pausedBefore) < 100,
                "Paused position kept advancing");

        onUi(() -> {
            controller.setRepeatMode(Player.REPEAT_MODE_ALL);
            controller.setShuffleModeEnabled(true);
            shuffle.invoke(activity, SHUFFLE_ORDER);
            controller.seekTo(1, SAVED_POSITION);
            return null;
        });
        await(() -> onUi(() ->
                second.key().equals(currentId(controller)) && savedControls(controller)
                        ? Boolean.TRUE : null), 10_000, "Live repeat/shuffle/selection before saving");
        SharedPreferences preferences = getTargetContext().getSharedPreferences(
                "aryanzz_music_local_v1", Activity.MODE_PRIVATE);
        await(() -> {
            MusicQueueStore.Snapshot snapshot = MusicQueueStore.load(preferences);
            if (snapshot == null || snapshot.tracks.size() != 3 || snapshot.currentIndex != 1
                    || !snapshot.tracks.get(1).key().equals(second.key()) || !snapshot.shuffleEnabled
                    || snapshot.repeatMode != Player.REPEAT_MODE_ALL
                    || !Arrays.equals(snapshot.shuffleOrder, SHUFFLE_ORDER)
                    || Math.abs(snapshot.positionMs - SAVED_POSITION) > 40) return null;
            return Boolean.TRUE;
        }, 15_000, "Production activity saves exact track, position, repeat and shuffle to disk");
        return "PASS background service advanced from " + initial + " to " + background
                + " ms, Android paused it, and saved the second track at 4300 ms with nondefault shuffle/repeat";
    }

    private String verifyColdRestore(MediaController controller) throws Exception {
        long restored = await(() -> onUi(() -> {
            if (controller.getPlaybackState() != Player.STATE_READY || controller.getMediaItemCount() != 3
                    || controller.getCurrentMediaItemIndex() != 1 || !savedControls(controller)) return null;
            ensure(!controller.getPlayWhenReady() && !controller.isPlaying(), "Cold restore unexpectedly plays audio");
            for (int i = 0; i < 3; i++) {
                ensure((PREFIX + i).equals(controller.getMediaItemAt(i).mediaId), "Queue changed while app was closed");
            }
            return controller.getCurrentPosition();
        }), 18_000, "Cold restore retains queue, nondefault shuffle/repeat and selected track");
        ensure(Math.abs(restored - SAVED_POSITION) <= 40, "Wrong restored position: " + restored);

        systemCommand("cmd media_session dispatch play");
        long resumed = await(() -> onUi(() -> controller.isPlaying() && (PREFIX + 1).equals(currentId(controller))
                && controller.getCurrentPosition() >= restored + 450 ? controller.getCurrentPosition() : null),
                9_000, "System media Play resumes the saved position");
        systemCommand("cmd media_session dispatch next");
        long next = await(() -> onUi(() -> controller.isPlaying() && (PREFIX + 2).equals(currentId(controller))
                && controller.getCurrentPosition() >= 350 ? controller.getCurrentPosition() : null),
                9_000, "System Next respects previous custom shuffle order and repeat-all wrap");
        onUi(() -> { controller.pause(); return null; });
        return "PASS cold restore paused at " + restored + " ms, Android resumed to " + resumed
                + " ms and Next followed the saved shuffle/repeat order to a new playhead at " + next + " ms";
    }

    private static boolean savedControls(MediaController player) {
        if (!player.getShuffleModeEnabled() || player.getRepeatMode() != Player.REPEAT_MODE_ALL
                || Math.abs(player.getCurrentPosition() - SAVED_POSITION) > 40) return false;
        Timeline timeline = player.getCurrentTimeline();
        int current = timeline.getFirstWindowIndex(true);
        for (int expected : SHUFFLE_ORDER) {
            if (expected != current) return false;
            current = timeline.getNextWindowIndex(current, Player.REPEAT_MODE_OFF, true);
        }
        return current == C.INDEX_UNSET;
    }

    private void systemCommand(String command) throws Exception {
        try (InputStream output = new ParcelFileDescriptor.AutoCloseInputStream(
                getUiAutomation().executeShellCommand(command))) {
            while (output.read() != -1) { /* Wait for the Android shell command to finish. */ }
        }
    }

    private String currentId(MediaController controller) {
        return controller.getCurrentMediaItem() == null ? "" : controller.getCurrentMediaItem().mediaId;
    }

    private MusicTrack localTrack(String id, String title, int frequency) throws Exception {
        final int sampleRate = 8_000;
        final int samples = sampleRate * 24;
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
                "local", "", 24_000, false);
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
