package app.aryanzz.music;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.ComponentName;
import android.content.Intent;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.View;
import android.view.ViewGroup;
import android.widget.EditText;
import android.widget.ProgressBar;
import android.widget.TextView;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.concurrent.Callable;
import java.util.concurrent.atomic.AtomicReference;

/** Drives the actual rendered Search progress against a controlled pending request. */
public final class VeloraSearchProgressInstrumentation extends Instrumentation {
    @Override public void onCreate(Bundle arguments) {
        super.onCreate(arguments);
        start();
    }

    @Override public void onStart() {
        Bundle report = new Bundle();
        try {
            Activity activity = startActivitySync(new Intent(Intent.ACTION_MAIN)
                    .setComponent(new ComponentName(getTargetContext().getPackageName(), MainActivity.class.getName()))
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            Method page = MainActivity.class.getDeclaredMethod("showPage", String.class);
            page.setAccessible(true);
            Field query = field("searchQuery");
            Field loading = field("searchLoading");
            Field startedAt = field("veloraSearchStartedAtMs");
            View root = activity.getWindow().getDecorView();
            final long started = ui(() -> {
                long now = SystemClock.elapsedRealtime();
                query.set(activity, "Synthetic query with delayed provider");
                loading.setBoolean(activity, true);
                startedAt.setLong(activity, now);
                page.invoke(activity, "search");
                require(text(root, "Mencari") != null, "missing initial Mencari label");
                require(find(root, ProgressBar.class) != null, "missing spinner");
                require(text(root, "Masih mencari…") == null, "slow label rendered early");
                return now;
            });
            long slowAt = -1;
            long deadline = started + 5_000L;
            while (SystemClock.elapsedRealtime() < deadline) {
                if (ui(() -> text(root, "Masih mencari…") != null)) {
                    slowAt = SystemClock.elapsedRealtime();
                    break;
                }
                SystemClock.sleep(45L);
            }
            require(slowAt >= started + 1_950L, "slow label did not follow actual two-second wait");
            ui(() -> {
                EditText input = find(root, EditText.class);
                require(input != null, "missing Search input");
                input.setText("A newer query not yet submitted");
                require(find(root, ProgressBar.class) == null, "progress leaked from stale query");
                loading.setBoolean(activity, false);
                page.invoke(activity, "search");
                require(find(root, ProgressBar.class) == null && text(root, "Mencari") == null
                        && text(root, "Masih mencari…") == null, "progress leaked after completion");
                return null;
            });
            report.putString("stream", "PASS Velora Search spinner: initial Mencari, slow label after "
                    + (slowAt - started) + " ms, stale edit and finished state cleared");
            finish(Activity.RESULT_OK, report);
        } catch (Throwable failure) {
            report.putString("stream", "FAIL Search progress: " + android.util.Log.getStackTraceString(failure));
            finish(Activity.RESULT_CANCELED, report);
        }
    }

    private Field field(String name) throws Exception {
        Field value = MainActivity.class.getDeclaredField(name);
        value.setAccessible(true);
        return value;
    }
    private <T> T ui(Callable<T> visit) throws Exception {
        AtomicReference<T> result = new AtomicReference<>();
        AtomicReference<Throwable> failure = new AtomicReference<>();
        runOnMainSync(() -> {
            try { result.set(visit.call()); }
            catch (Throwable error) { failure.set(error); }
        });
        if (failure.get() != null) throw new IllegalStateException(failure.get());
        return result.get();
    }
    private static void require(boolean condition, String detail) {
        if (!condition) throw new AssertionError(detail);
    }
    private static TextView text(View v, String target) {
        if (!v.isShown()) return null;
        if (v instanceof TextView && target.contentEquals(((TextView) v).getText())) return (TextView) v;
        if (v instanceof ViewGroup) {
            ViewGroup g = (ViewGroup) v;
            for (int i = 0; i < g.getChildCount(); i++) {
                TextView found = text(g.getChildAt(i), target);
                if (found != null) return found;
            }
        }
        return null;
    }
    private static <T extends View> T find(View v, Class<T> type) {
        if (!v.isShown()) return null;
        if (type.isInstance(v)) return type.cast(v);
        if (v instanceof ViewGroup) {
            ViewGroup g = (ViewGroup) v;
            for (int i = 0; i < g.getChildCount(); i++) {
                T found = find(g.getChildAt(i), type);
                if (found != null) return found;
            }
        }
        return null;
    }
}
