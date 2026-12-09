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
import android.widget.ListView;
import android.widget.TextView;
import androidx.media3.common.MediaItem;
import androidx.media3.common.Player;
import androidx.media3.session.MediaController;
import java.io.DataOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.Arrays;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

/** Device regression for actual sleep UI, timer service, and generated local audio only. */
public final class VeloraSleepTimerInstrumentation extends Instrumentation {
    private static final String END = "Setelah lagu ini selesai";
    private static final String CANCEL = "Matikan timer";
    private static final long NEAR_END = 4_650L;
    private static final float ORIGINAL_VOLUME = .70f;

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

            MusicTrack first = localTrack("sleep-first", "Sleep first tone", 440);
            MusicTrack next = localTrack("sleep-next", "Sleep next tone", 660);
            List<MusicTrack> tracks = Arrays.asList(first, next);
            Method play = MainActivity.class.getDeclaredMethod("playTrack", MusicTrack.class, List.class);
            play.setAccessible(true);

            AtomicInteger automaticTransitions = new AtomicInteger();
            onUi(() -> {
                controller.addListener(new Player.Listener() {
                    @Override public void onMediaItemTransition(MediaItem item, int reason) {
                        if (reason == Player.MEDIA_ITEM_TRANSITION_REASON_AUTO
                                || reason == Player.MEDIA_ITEM_TRANSITION_REASON_REPEAT) {
                            automaticTransitions.incrementAndGet();
                        }
                    }
                });
                return null;
            });
            playFixture(activity, play, controller, tracks, Player.REPEAT_MODE_OFF);
            automaticTransitions.set(0);
            chooseTimer(END);
            onUi(() -> { controller.seekTo(NEAR_END); return null; });
            long queueResult = pausedAtBoundary(controller, first.key(), automaticTransitions);
            onUi(() -> { controller.play(); return null; });
            long resumedNext = awaitPlaying(controller, next.key(), "Explicit Play advances a cleared timer");

            playFixture(activity, play, controller, tracks, Player.REPEAT_MODE_ONE);
            automaticTransitions.set(0);
            chooseTimer(END);
            onUi(() -> { controller.seekTo(NEAR_END); return null; });
            long repeatResult = pausedAtBoundary(controller, first.key(), automaticTransitions);
            onUi(() -> { controller.play(); return null; });
            long repeatedPlayhead;
            try {
                repeatedPlayhead = await(() -> onUi(() -> first.key().equals(currentId(controller))
                        && controller.isPlaying() && controller.getCurrentPosition() >= 500
                        && controller.getCurrentPosition() < 2_500 ? controller.getCurrentPosition() : null),
                        8_000, "Explicit Play restarts the same track under repeat-one");
            } catch (AssertionError failure) {
                String snapshot = onUi(() -> "item=" + currentId(controller)
                        + ", pos=" + controller.getCurrentPosition() + ", state=" + controller.getPlaybackState()
                        + ", ready=" + controller.getPlayWhenReady() + ", playing=" + controller.isPlaying()
                        + ", transitionCount=" + automaticTransitions.get());
                throw new AssertionError(failure.getMessage() + ": " + snapshot, failure);
            }

            playFixture(activity, play, controller, tracks, Player.REPEAT_MODE_OFF);
            automaticTransitions.set(0);
            chooseTimer(END);
            onUi(() -> { controller.seekToNextMediaItem(); return null; });
            long manualSkip = awaitPlaying(controller, next.key(), "Manual Next still plays the selected song");
            onUi(() -> { controller.seekTo(NEAR_END); return null; });
            long finalTrack = pausedAtBoundary(controller, next.key(), automaticTransitions);

            playFixture(activity, play, controller, tracks, Player.REPEAT_MODE_OFF);
            chooseTimer(END);
            chooseTimer(CANCEL);
            onUi(() -> { controller.seekTo(NEAR_END); return null; });
            long cancelledNext = awaitPlaying(controller, next.key(),
                    "Cancel allows the actual next queued WAV to play");

            playFixture(activity, play, controller, tracks, Player.REPEAT_MODE_ALL);
            onUi(() -> { controller.setVolume(ORIGINAL_VOLUME); return null; });
            await(() -> onUi(() -> volumeIs(controller, ORIGINAL_VOLUME) ? Boolean.TRUE : null),
                    4_000, "Non-default input volume");
            sendShortFade(activity, 2_800, 2_300);
            float fading = await(() -> onUi(() -> controller.isPlaying()
                    && controller.getVolume() < .58f && controller.getVolume() > .08f
                    ? controller.getVolume() : null), 5_000, "Service actually fades volume while playing");
            chooseTimer(CANCEL);
            await(() -> onUi(() -> controller.isPlaying() && volumeIs(controller, ORIGINAL_VOLUME)
                    ? Boolean.TRUE : null), 4_000, "Cancel during fade restores volume without pause");
            SystemClock.sleep(2_850);
            onUi(() -> {
                ensure(controller.isPlaying() && volumeIs(controller, ORIGINAL_VOLUME),
                        "A cancelled fade callback still altered volume or stopped playback");
                return null;
            });

            sendShortFade(activity, 1_350, 900);
            await(() -> onUi(() -> controller.isPlaying() && controller.getVolume() < .57f
                    ? Boolean.TRUE : null), 4_000, "Second short fade actually started");
            await(() -> onUi(() -> !controller.getPlayWhenReady()
                    && !controller.isPlaying() && volumeIs(controller, ORIGINAL_VOLUME)
                    ? Boolean.TRUE : null), 5_000, "Completed fade pauses and restores base volume");
            report.putString("stream", "PASS end-of-track timer: previous track remained at " + queueResult
                    + " ms with zero automatic transitions; explicit Play resumed next to " + resumedNext
                    + " ms; repeat-one remained at " + repeatResult + " ms with zero repeat transitions, then resumed to "
                    + repeatedPlayhead + " ms"
                    + "; manual skip advanced selected track to " + manualSkip + " ms, then paused at " + finalTrack
                    + " ms; cancel let next play to " + cancelledNext + " ms\n"
                    + "PASS timer fade: observed intermediate volume " + fading
                    + ", cancel cleared pending pause and restored 0.70, completion paused and restored 0.70\n");
            finish(Activity.RESULT_OK, report);
        } catch (Throwable failure) {
            report.putString("stream", "FAIL sleep timer: " + android.util.Log.getStackTraceString(failure));
            finish(Activity.RESULT_CANCELED, report);
        }
    }

    private void playFixture(Activity activity, Method action, MediaController controller,
                             List<MusicTrack> tracks, int repeatMode) throws Exception {
        onUi(() -> {
            controller.setShuffleModeEnabled(false);
            controller.setRepeatMode(repeatMode);
            action.invoke(activity, tracks.get(0), tracks);
            return null;
        });
        await(() -> onUi(() -> tracks.get(0).key().equals(currentId(controller))
                && controller.getRepeatMode() == repeatMode && controller.isPlaying()
                && controller.getCurrentPosition() >= 160 && controller.getCurrentPosition() <= 2_500
                ? Boolean.TRUE : null), 15_000, "Real local WAV playback with requested repeat mode");
    }

    private long awaitPlaying(MediaController controller, String key, String missing) throws Exception {
        return await(() -> onUi(() -> key.equals(currentId(controller)) && controller.isPlaying()
                && controller.getCurrentPosition() >= 500 ? controller.getCurrentPosition() : null),
                8_000, missing);
    }

    private long pausedAtBoundary(MediaController controller, String original,
                                  AtomicInteger automaticTransitions) throws Exception {
        long at = await(() -> onUi(() -> !controller.getPlayWhenReady() && !controller.isPlaying()
                ? controller.getCurrentPosition() : null), 8_000, "End-of-track pauses actual Media3 playback");
        onUi(() -> {
            ensure(original.equals(currentId(controller)), "Timer selected the next track before pausing");
            long duration = controller.getDuration();
            // Renderer clock samples can land a few milliseconds past a terminal WAV frame.
            // Identity, zero transitions, and a stable position enforce that no new item starts.
            ensure(duration == 6_000L && at >= duration && at <= duration + 25L,
                    "Expected original-track end at " + duration + " ms, got " + at);
            ensure(automaticTransitions.get() == 0, "Next or repeated item started before the timer paused");
            return null;
        });
        SystemClock.sleep(600);
        onUi(() -> {
            ensure(!controller.isPlaying() && !controller.getPlayWhenReady()
                    && original.equals(currentId(controller)) && controller.getCurrentPosition() == at
                    && automaticTransitions.get() == 0, "Unexpected item transition after the timer pause");
            return null;
        });
        return at;
    }

    private void sendShortFade(Activity activity, long delay, long fade) throws Exception {
        onUi(() -> {
            Intent intent = new Intent(activity, MusicPlaybackService.class)
                    .setAction(MusicPlaybackService.ACTION_SET_SLEEP_TIMER)
                    .putExtra(MusicPlaybackService.EXTRA_SLEEP_TIMER_DELAY_MS, delay)
                    .putExtra(MusicPlaybackService.EXTRA_SLEEP_TIMER_FADE_OUT_MS, fade)
                    .putExtra(MusicPlaybackService.EXTRA_SLEEP_TIMER_END_OF_TRACK, false);
            activity.startService(intent);
            return null;
        });
    }

    private static boolean volumeIs(MediaController controller, float expected) {
        return Math.abs(controller.getVolume() - expected) < .025f;
    }

    private void chooseTimer(String choice) throws Exception {
        await(() -> onUi(() -> {
            for (View root : WindowInspector.getGlobalWindowViews()) {
                TextView button = findText(root, "TIMER TIDUR");
                if (button != null && button.performClick()) return Boolean.TRUE;
            }
            return null;
        }), 6_000, "Real Now Playing Timer button");
        await(() -> onUi(() -> {
            for (View root : WindowInspector.getGlobalWindowViews()) {
                TextView row = findText(root, choice);
                if (row == null) continue;
                View child = row;
                while (child.getParent() instanceof View) {
                    View parent = (View) child.getParent();
                    if (parent instanceof ListView) {
                        ListView list = (ListView) parent;
                        int position = list.getPositionForView(child);
                        if (position == ListView.INVALID_POSITION) return null;
                        return list.performItemClick(child, position, list.getItemIdAtPosition(position))
                                ? Boolean.TRUE : null;
                    }
                    child = parent;
                }
            }
            return null;
        }), 5_000, "Actual timer option " + choice);
    }

    private static TextView findText(View view, String label) {
        if (!view.isShown()) return null;
        if (view instanceof TextView && label.contentEquals(((TextView) view).getText())) return (TextView) view;
        if (view instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) view;
            for (int i = 0; i < group.getChildCount(); i++) {
                TextView match = findText(group.getChildAt(i), label);
                if (match != null) return match;
            }
        }
        return null;
    }

    private String currentId(MediaController controller) {
        return controller.getCurrentMediaItem() == null ? "" : controller.getCurrentMediaItem().mediaId;
    }

    private MusicTrack localTrack(String id, String title, int frequency) throws Exception {
        final int sampleRate = 8_000;
        final int samples = sampleRate * 6;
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
                "local", "", 6_000, false);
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
