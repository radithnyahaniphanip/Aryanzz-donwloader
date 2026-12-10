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
import android.widget.TextView;
import androidx.media3.session.MediaController;
import java.io.File;
import java.lang.reflect.Field;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.file.Files;
import java.util.Arrays;
import java.util.Collections;
import java.util.concurrent.Callable;
import java.util.concurrent.FutureTask;

public final class VeloraRecommendationsInstrumentation extends Instrumentation {
    @Override public void onCreate(Bundle args) {
        super.onCreate(args);
        start();
    }

    @Override public void onStart() {
        Bundle output = new Bundle();
        try {
            var prefs = getTargetContext().getSharedPreferences("aryanzz_music_local_v1", 0);
            if (!prefs.edit().clear().commit()) throw new AssertionError("Private fixture state not reset");
            Activity fresh = home();
            ui(() -> {
                if (find(fresh.getWindow().getDecorView(), "Untukmu", false) != null)
                    throw new AssertionError("Anonymous empty Home invented a recommendation");
                fresh.finish();
                return true;
            });
            waitForIdleSync();

            MusicTrack heard = local("rec-heard", "Heard Fixture", 440);
            MusicTrack next = local("rec-next", "Related Fixture", 660);
            MusicTrack missing = local("rec-missing", "Missing Recording", 0);
            MusicTrack catalog = new MusicTrack("rec-catalog", "Catalog Recording", "Synthetic QA",
                    "", "", "", "apple_catalog", "", 0, false);
            MusicLibraryStore.save(prefs, Arrays.asList(heard, next, missing, catalog),
                    Collections.emptySet(), Collections.singletonList(heard), Collections.emptyList(),
                    Collections.emptyMap(), Collections.emptyMap());
            Activity seeded = home();
            View suggestion = await(() -> ui(() -> find(seeded.getWindow().getDecorView(),
                    "Rekomendasi: Related Fixture", true)), "actual Home recommendation");
            Field field = MainActivity.class.getDeclaredField("controller");
            field.setAccessible(true);
            MediaController controller = await(() -> ui(() -> (MediaController) field.get(seeded)),
                    "Media3 controller");
            ui(() -> {
                View root = seeded.getWindow().getDecorView();
                if (find(root, "Untukmu", false) == null
                        || find(root, "Rekomendasi: Heard Fixture", true) != null
                        || find(root, "Rekomendasi: Missing Recording", true) != null
                        || find(root, "Rekomendasi: Catalog Recording", true) != null
                        || !suggestion.performClick())
                    throw new AssertionError("Incorrect Home recommendation content or action");
                return true;
            });
            long position = await(() -> ui(() -> controller.getCurrentMediaItem() != null
                    && next.key().equals(controller.getCurrentMediaItem().mediaId)
                    && controller.getMediaItemCount() == 1 && controller.isPlaying()
                    && controller.getCurrentPosition() >= 350 ? controller.getCurrentPosition() : null),
                    "recommended WAV playback");
            output.putString("stream", "PASS anonymous Home leaves empty shelf hidden; unheard available WAV played to " + position + " ms\n");
            finish(Activity.RESULT_OK, output);
        } catch (Throwable error) {
            output.putString("stream", "FAIL local recommendations: " + android.util.Log.getStackTraceString(error));
            finish(Activity.RESULT_CANCELED, output);
        }
    }

    private Activity home() {
        return startActivitySync(new Intent(Intent.ACTION_MAIN).setComponent(
                new ComponentName(getTargetContext().getPackageName(), MainActivity.class.getName()))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
    }

    private static View find(View view, String label, boolean description) {
        if (description ? label.equals(view.getContentDescription())
                : view instanceof TextView && label.contentEquals(((TextView) view).getText())) return view;
        if (view instanceof ViewGroup) {
            ViewGroup children = (ViewGroup) view;
            for (int i = 0; i < children.getChildCount(); i++) {
                View result = find(children.getChildAt(i), label, description);
                if (result != null) return result;
            }
        }
        return null;
    }

    private MusicTrack local(String id, String title, int hz) throws Exception {
        File file = new File(getTargetContext().getFilesDir(), id + ".wav");
        int rate = 8000;
        int count = rate * 4;
        if (hz != 0) {
            ByteBuffer data = ByteBuffer.allocate(44 + 2 * count).order(ByteOrder.LITTLE_ENDIAN);
            data.put(new byte[]{'R','I','F','F'}).putInt(36 + 2 * count);
            data.put(new byte[]{'W','A','V','E','f','m','t',' '}).putInt(16);
            data.putShort((short) 1).putShort((short) 1).putInt(rate).putInt(rate * 2);
            data.putShort((short) 2).putShort((short) 16);
            data.put(new byte[]{'d','a','t','a'}).putInt(count * 2);
            for (int i = 0; i < count; i++) data.putShort((short) (2200 * Math.sin(2 * Math.PI * i * hz / rate)));
            Files.write(file.toPath(), data.array());
        }
        return new MusicTrack(id, title, "Synthetic QA", "", "", Uri.fromFile(file).toString(),
                "local", "", 4000, false);
    }

    private <T> T ui(Callable<T> call) throws Exception {
        FutureTask<T> task = new FutureTask<>(call);
        runOnMainSync(task);
        return task.get();
    }

    private static <T> T await(Callable<T> call, String stage) throws Exception {
        long end = SystemClock.elapsedRealtime() + 20_000;
        do {
            T result = call.call();
            if (result != null) return result;
            SystemClock.sleep(90);
        } while (SystemClock.elapsedRealtime() < end);
        throw new AssertionError("Timed out: " + stage);
    }
}
