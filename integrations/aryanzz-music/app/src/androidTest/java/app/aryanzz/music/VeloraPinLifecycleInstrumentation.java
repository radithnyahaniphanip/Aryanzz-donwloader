package app.aryanzz.music;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.os.ParcelFileDescriptor;
import android.os.SystemClock;
import android.view.View;
import android.view.ViewGroup;
import android.view.inspector.WindowInspector;
import android.widget.EditText;
import android.widget.TextView;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.FutureTask;

public final class VeloraPinLifecycleInstrumentation extends Instrumentation {
    private static final String FIXTURE_PIN = "4627";

    @Override public void onCreate(Bundle args) { super.onCreate(args); start(); }

    @Override public void onStart() {
        Bundle report = new Bundle();
        try {
            Context context = getTargetContext();
            SharedPreferences prefs = context.getSharedPreferences(MainActivity.PREFS, Context.MODE_PRIVATE);
            MusicPinManager.PinHash fixture = MusicPinManager.create(FIXTURE_PIN);
            check(prefs.edit().putString("app_pin_salt", fixture.salt)
                    .putString("app_pin_hash", fixture.hash)
                    .putString("app_pin_algorithm", fixture.algorithm).commit(), "seed test PIN");
            String pkg = context.getPackageName();
            Intent launcher = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
                    .setComponent(new ComponentName(pkg, MainActivity.class.getName()))
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED);
            Activity main = startActivitySync(launcher);
            waitFor(() -> locked(), "cold-start PIN");
            enterPin("4628");
            waitFor(() -> locked(), "incorrect PIN cannot unlock");
            unlock();

            clickDescription("Cari");
            assertRoute(main, "search");
            clickDescription("Beranda");
            assertRoute(main, "home");
            File tone = writeTone(context);
            MusicTrack song = new MusicTrack("lock-route-tone", "Lagu Uji Kunci Velora", "Tim uji",
                    "", "", Uri.fromFile(tone).toString(), "local", "", 6_000L, false);
            Method play = MainActivity.class.getDeclaredMethod("playTrack", MusicTrack.class, List.class);
            play.setAccessible(true);
            ui(() -> { play.invoke(main, song, Collections.singletonList(song)); return null; });
            assertRoute(main, "now");
            clickDescription("Kembali ke beranda");
            assertRoute(main, "home");
            clickDescription("Buka layar sedang diputar");
            assertRoute(main, "now");
            clickDescription("Kembali ke beranda");
            clickDescription("Pustaka");
            assertRoute(main, "library");
            clickText("♫  Podcast RSS   ›");
            waitFor(() -> visibleWithFocus("Podcast"), "Podcast activity");
            check(!locked(), "Podcast should share visible Velora PIN session");
            homeAndResume(pkg, "Podcast");
            unlock();
            clickDescription("Kembali");
            waitFor(() -> view("Pustaka", true) != null, "return to library");
            check(!locked(), "returning from Podcast must not relock MainActivity");
            clickDescription("Cari");
            assertRoute(main, "search");

            homeAndResume(pkg, "main");
            unlock();
            clickDescription("Beranda");
            assertRoute(main, "home");
            report.putString("stream", "PASS Velora PIN: cold and true relaunch lock; wrong PIN rejected; internal Home/Search/player/Library/Podcast stay unlocked; background Podcast also locks");
            finish(Activity.RESULT_OK, report);
        } catch (Throwable error) {
            report.putString("stream", android.util.Log.getStackTraceString(error));
            finish(Activity.RESULT_CANCELED, report);
        }
    }

    private void homeAndResume(String pkg, String top) throws Exception {
        shell("input keyevent KEYCODE_HOME");
        waitFor(() -> !ui(() -> WindowInspector.getGlobalWindowViews().stream()
                .anyMatch(View::hasWindowFocus)), "app no longer focused after Home");
        // Allow onStop to finish before the real launcher-style task resume.
        SystemClock.sleep(1100);
        shell("am start -W -a android.intent.action.MAIN -c android.intent.category.LAUNCHER"
                + " -f 0x10200000 -n " + pkg + "/app.aryanzz.music.MainActivity");
        waitFor(() -> locked(), top + " task reopen PIN");
        if ("Podcast".equals(top)) {
            check(view("Podcast", false) != null, "launcher did not restore the nested Podcast screen");
        }
    }

    private void assertRoute(Activity activity, String route) throws Exception {
        Field field = MainActivity.class.getDeclaredField("page");
        field.setAccessible(true);
        waitFor(() -> route.equals(ui(() -> field.get(activity))), "route " + route);
        check(!locked(), "PIN appeared during route " + route);
    }

    private void clickDescription(String name) throws Exception { click(name, true); }
    private void clickText(String name) throws Exception { click(name, false); }
    private void click(String name, boolean description) throws Exception {
        waitFor(() -> view(name, description) != null, "visible control " + name);
        check(ui(() -> {
            View v = find(name, description, false);
            return v != null && v.performClick();
        }), "Could not click " + name);
    }

    private void unlock() throws Exception {
        enterPin(FIXTURE_PIN);
        waitFor(() -> !locked(), "accepted exact PIN");
    }

    private void enterPin(String pin) throws Exception {
        ui(() -> {
            View e = find("Masukkan PIN", false, true);
            check(e instanceof EditText, "PIN field");
            ((EditText) e).setText(pin);
            View b = find("Buka", false, false);
            check(b != null && b.performClick(), "PIN unlock control");
            return null;
        });
        waitForIdleSync();
    }

    private File writeTone(Context context) throws Exception {
        int samples = 48000, rate = 8000, bytes = samples * 2;
        ByteBuffer data = ByteBuffer.allocate(44 + bytes).order(ByteOrder.LITTLE_ENDIAN);
        data.put("RIFF".getBytes("US-ASCII")).putInt(36 + bytes)
                .put("WAVEfmt ".getBytes("US-ASCII")).putInt(16).putShort((short) 1)
                .putShort((short) 1).putInt(rate).putInt(rate * 2).putShort((short) 2)
                .putShort((short) 16).put("data".getBytes("US-ASCII")).putInt(bytes);
        for (int i = 0; i < samples; i++) data.putShort((short) (2000 * Math.sin(2 * Math.PI * 440 * i / rate)));
        File file = new File(context.getFilesDir(), "velora-pin-route.wav");
        try (FileOutputStream stream = new FileOutputStream(file)) { stream.write(data.array()); }
        return file;
    }

    private boolean locked() throws Exception { return visibleWithFocus("Velora terkunci"); }
    private boolean visibleWithFocus(String label) throws Exception {
        return ui(() -> {
            for (View root : WindowInspector.getGlobalWindowViews())
                if (root.hasWindowFocus() && scan(root, label, false, false) != null) return true;
            return false;
        });
    }
    private View view(String label, boolean description) throws Exception {
        return ui(() -> find(label, description, false));
    }
    private View find(String label, boolean description, boolean hint) {
        for (View root : WindowInspector.getGlobalWindowViews()) {
            View found = scan(root, label, description, hint);
            if (found != null) return found;
        }
        return null;
    }
    private View scan(View view, String label, boolean description, boolean hint) {
        if (!view.isShown()) return null;
        CharSequence value = description ? view.getContentDescription()
                : view instanceof TextView ? (hint ? ((TextView) view).getHint() : ((TextView) view).getText()) : null;
        if (value != null && label.contentEquals(value)) return view;
        if (view instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) view;
            for (int i = 0; i < group.getChildCount(); i++) {
                View found = scan(group.getChildAt(i), label, description, hint);
                if (found != null) return found;
            }
        }
        return null;
    }

    private void shell(String command) throws Exception {
        ParcelFileDescriptor descriptor = getUiAutomation().executeShellCommand(command);
        try (InputStream in = new ParcelFileDescriptor.AutoCloseInputStream(descriptor)) {
            byte[] buffer = new byte[1024];
            while (in.read(buffer) != -1) { /* wait until shell finishes */ }
        }
    }
    private <T> T ui(Callable<T> action) throws Exception {
        FutureTask<T> task = new FutureTask<>(action);
        runOnMainSync(task);
        return task.get();
    }
    private void waitFor(Callable<Boolean> action, String label) throws Exception {
        long deadline = SystemClock.elapsedRealtime() + 15_000L;
        do {
            if (action.call()) return;
            SystemClock.sleep(75);
        } while (SystemClock.elapsedRealtime() < deadline);
        throw new AssertionError("Timed out: " + label);
    }
    private static void check(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }
}
