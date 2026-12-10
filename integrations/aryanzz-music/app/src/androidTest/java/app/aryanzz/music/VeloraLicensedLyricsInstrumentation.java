package app.aryanzz.music;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.ComponentName;
import android.content.Intent;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.View;
import android.view.ViewGroup;
import android.view.inspector.WindowInspector;
import android.widget.EditText;
import android.widget.TextView;
import androidx.media3.session.MediaController;
import java.lang.reflect.Field;
import java.util.concurrent.Callable;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Predicate;

public final class VeloraLicensedLyricsInstrumentation extends Instrumentation {
    private static final String FIRST = "Should old acquaintance be forgot,";
    private static final String SECOND = "and never brought to mind?";
    private boolean daisy;
    @Override public void onCreate(Bundle args) {
        super.onCreate(args);
        daisy = args != null && "daisy".equals(args.getString("recording"));
        start();
    }

    @Override public void onStart() {
        Bundle report = new Bundle();
        try {
            MusicTrack wrong = new MusicTrack("commons-161935023", "Auld Lang Syne", "Bautsch", "", "",
                    "https://upload.wikimedia.org/wikipedia/commons/a/a6/AuldLangSyne.ogg",
                    "wikimedia_commons", "https://commons.wikimedia.org/?curid=161935023", 42734L, false);
            need(VeloraLicensedLyrics.forTrack(wrong) == null, "Other version received the timed subtitle");
            MusicTrack wrongDaisy = new MusicTrack("commons-20938944", "Daisy Bell", "Edward M. Favor", "", "",
                    "https://upload.wikimedia.org/wikipedia/commons/6/65/Daisy_Bell_sung_by_Edward_M._Favor.ogg",
                    "wikimedia_commons", "https://commons.wikimedia.org/?curid=20938944", 134510L, false);
            need(VeloraLicensedLyrics.forTrack(wrongDaisy) == null,
                    "Same title, artist and duration on an undenoised file should not inherit captions");
            final String first = daisy ? "There is a flower within my heart, Daisy, Daisy!" : FIRST;
            final String second = daisy ? "Planted one day by a glancing dart," : SECOND;
            final String last = daisy ? "But you'll look sweet upon the seat Of a bicycle built for two!" : "for auld lang syne.";
            final String expected = daisy ? "wikimedia_commons:commons-113488113" : "wikimedia_commons:commons-5109838";
            final String label = daisy ? "Lagu: Daisy Bell · Artis: Edward M. Favor ·" : "Lagu: Auld Lang Syne · Artis: Frank C. Stanley ·";
            Activity app = startActivitySync(new Intent(Intent.ACTION_MAIN).setComponent(new ComponentName(
                    getTargetContext().getPackageName(), MainActivity.class.getName())).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            Field controllerField = MainActivity.class.getDeclaredField("controller");
            controllerField.setAccessible(true);
            MediaController c = await(() -> ui(() -> (MediaController) controllerField.get(app)), 20_000, "Media3");
            click(v -> desc(v).equals("Cari"), "Cari");
            EditText entry = (EditText) await(() -> ui(() -> view(v -> v instanceof EditText)), 8_000, "Search input");
            ui(() -> { entry.setText(daisy ? "Edward M Favor Daisy Bell" : "Frank C Stanley Auld Lang Syne"); return null; });
            click(v -> desc(v).equals("Jalankan pencarian musik"), "Submit exact artist/title");
            click(v -> desc(v).startsWith(label), "Pinned exact search result");
            await(() -> ui(() -> c.getCurrentMediaItem() != null
                    && expected.equals(c.getCurrentMediaItem().mediaId)
                    && c.isPlaying() && c.getCurrentPosition() > 450 ? Boolean.TRUE : null), 30_000, "Exact native playback");
            click(v -> text(v).equals("LIRIK"), "Open Lyrics");
            await(() -> ui(() -> view(v -> text(v).equals("Lirik rekaman ini · tersinkron"))), 8_000, "Automatic matched lyrics");
            ui(() -> { c.pause(); c.seekTo(daisy ? 7_000 : 13_500); return null; });
            await(() -> ui(() -> bold(first) && !bold(second) ? Boolean.TRUE : null), 7_000, "First caption after seek");
            ui(() -> { c.seekTo(daisy ? 14_100 : 20_600); return null; });
            await(() -> ui(() -> !bold(first) && bold(second) ? Boolean.TRUE : null), 7_000, "Second caption after seek");
            ui(() -> { c.seekTo(daisy ? 131_000 : 70_000); return null; });
            await(() -> ui(() -> !bold(first) && !bold(second)
                    && !bold(last) ? Boolean.TRUE : null), 7_000, "No highlight outside caption cues");
            report.putString("stream", "PASS Velora licensed lyrics: exact Commons search & native playback, automatic timed lines after seek, instrumental gap and mismatched recording exclusion.\n");
            finish(Activity.RESULT_OK, report);
        } catch (Throwable t) {
            report.putString("stream", "FAIL Velora licensed lyrics: " + android.util.Log.getStackTraceString(t));
            finish(Activity.RESULT_CANCELED, report);
        }
    }

    private static boolean bold(String lyric) {
        return view(v -> v instanceof TextView && text(v).equals(lyric) && ((TextView) v).getTypeface().isBold()) != null;
    }
    private static String desc(View v) { return v.getContentDescription() == null ? "" : v.getContentDescription().toString(); }
    private static String text(View v) { return v instanceof TextView ? String.valueOf(((TextView) v).getText()) : ""; }
    private static View view(Predicate<View> predicate) {
        java.util.List<View> roots = WindowInspector.getGlobalWindowViews();
        for (int i = roots.size() - 1; i >= 0; i--) {
            View target = find(roots.get(i), predicate);
            if (target != null) return target;
        }
        return null;
    }
    private static View find(View candidate, Predicate<View> predicate) {
        if (!candidate.isShown()) return null;
        if (predicate.test(candidate)) return candidate;
        if (candidate instanceof ViewGroup) {
            ViewGroup g = (ViewGroup) candidate;
            for (int i = 0; i < g.getChildCount(); i++) {
                View hit = find(g.getChildAt(i), predicate);
                if (hit != null) return hit;
            }
        }
        return null;
    }
    private void click(Predicate<View> matcher, String action) throws Exception {
        await(() -> ui(() -> {
            View target = view(matcher);
            return target != null && target.performClick() ? Boolean.TRUE : null;
        }), 70_000, action);
    }
    private static void need(boolean b, String s) { if (!b) throw new AssertionError(s); }
    private <T> T ui(Callable<T> c) throws Exception {
        AtomicReference<T> out = new AtomicReference<>();
        AtomicReference<Throwable> error = new AtomicReference<>();
        runOnMainSync(() -> { try { out.set(c.call()); } catch (Throwable t) { error.set(t); } });
        if (error.get() != null) throw new AssertionError(error.get());
        return out.get();
    }
    private static <T> T await(Callable<T> action, long ms, String label) throws Exception {
        long end = SystemClock.elapsedRealtime() + ms;
        do {
            T result = action.call();
            if (result != null) return result;
            SystemClock.sleep(100);
        } while (SystemClock.elapsedRealtime() < end);
        throw new AssertionError("Waiting for " + label);
    }
}
