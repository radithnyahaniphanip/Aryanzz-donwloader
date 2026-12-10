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
import android.widget.EditText;
import android.widget.TextView;
import androidx.media3.session.MediaController;
import java.io.File;
import java.lang.reflect.Field;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.FutureTask;

/** Uses the microphone button and the real final-result boundary, without capturing test microphone audio. */
public final class VeloraVoiceTitleInstrumentation extends Instrumentation {
    @Override public void onCreate(Bundle args) { super.onCreate(args); start(); }

    @Override public void onStart() {
        Bundle report = new Bundle();
        try {
            Activity activity = startActivitySync(new Intent(Intent.ACTION_MAIN)
                    .setComponent(new ComponentName(getTargetContext().getPackageName(), MainActivity.class.getName()))
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            Field controllerField = field("controller");
            MediaController controller = await(() -> ui(() -> (MediaController) controllerField.get(activity)), 20_000, "Media3");
            File input = new File(getTargetContext().getFilesDir(), "lyrics-untagged.mp3");
            check(input.isFile() && input.length() > 0L, "Generated audio not found");
            String sound = Uri.fromFile(input).toString();
            MusicTrack localMatch = new MusicTrack("voice-owned-edm-fixture", "EDM Detection Mode",
                    "Tim uji lokal", "", "", sound, "local", "", 8_000L, false);
            MusicTrack dictated = new MusicTrack("voice-cassia-fixture", "Velora Cassia Fixture",
                    "Tim uji lokal", "", "", sound, "local", "", 8_000L, false);
            Field library = field("library");
            Field engine = field("veloraTitleVoiceEngine");
            Field query = field("searchQuery");
            ScriptedEngine fake = new ScriptedEngine();
            ui(() -> {
                @SuppressWarnings("unchecked") List<MusicTrack> seeds = (List<MusicTrack>) library.get(activity);
                seeds.add(localMatch); seeds.add(dictated);
                engine.set(activity, fake);
                check(activity.getResources().getConfiguration().screenWidthDp == 360, "Need 360dp compact Android");
                return null;
            });

            clickDescription("Cari");
            ui(() -> {
                check(found("Dikte judul lagu", true) != null, "No dedicated title mic");
                check(found("Buka filter genre dan remix", true) == null
                        && found("Tutup filter genre dan remix", true) == null
                        && found("Cakupan pencarian: Semua", true) == null
                        && found("Sumber pencarian: Wikimedia Commons", true) == null
                        && found("Kenali lagu menggunakan mikrofon", true) == null, "Legacy drawer or audio fingerprint remains");
                editor().setText("EDM Detection Mode");
                return null;
            });
            clickDescription("Dikte judul lagu");
            await(() -> ui(() -> found("Dikte di perangkat belum tersedia. Ketik judul lagu.", false)),
                    8_000, "inline typed fallback");
            ui(() -> {
                check(editor().getText().toString().equals("EDM Detection Mode"), "Fallback lost typed draft");
                check("".equals(query.get(activity)) && fake.started == 0, "Unavailable mic submitted a search");
                return null;
            });
            clickDescription("Jalankan pencarian musik");
            String localRow = "Lagu: EDM Detection Mode · Artis: Tim uji lokal";
            String onlineRow = "Lagu: EDM Detection Mode · Artis: Kevin MacLeod · Lisensi: CC BY 4.0 · Sumber: Incompetech";
            await(() -> ui(() -> found(localRow, true) != null && found(onlineRow, true) != null
                    ? Boolean.TRUE : null), 35_000, "same typed search has both stored and online native audio");
            ui(() -> {
                check(found("Cek katalog Apple Music", false) == null
                      && found("Buka filter genre dan remix", true) == null, "Legacy catalog/filter appeared after Search");
                return null;
            });
            clickDescription(localRow);
            await(() -> ui(() -> controller.getCurrentMediaItem() != null
                    && localMatch.key().equals(controller.getCurrentMediaItem().mediaId)
                    && controller.isPlaying() && controller.getCurrentPosition() >= 400L ? Boolean.TRUE : null),
                    12_000, "real native local audio playback");
            clickDescription("Kembali ke beranda");
            clickDescription("Cari");
            ui(() -> { fake.available = true; return null; });
            clickDescription("Dikte judul lagu");
            await(() -> ui(() -> found("Sebut judul lagu", false)), 7_000, "on-device dictation dialog");
            ui(() -> {
                check(fake.started == 1 && fake.callback != null, "Dictation did not enter the shared callback boundary");
                check("EDM Detection Mode".equals(query.get(activity)), "Typing search mutated before the final phrase");
                fake.callback.finalTitle("  Velora    Cassia Fixture  ");
                return null;
            });
            await(() -> ui(() -> found("Lagu: Velora Cassia Fixture · Artis: Tim uji lokal", true)),
                    8_000, "final voice title performs native Search immediately");
            ui(() -> {
                check("Velora Cassia Fixture".equals(query.get(activity)) && fake.closed == 1,
                        "Voice did not release the session or set normalized submitted title");
                return null;
            });

            clickDescription("Dikte judul lagu");
            clickText("Batal");
            ui(() -> { fake.callback.finalTitle("This result arrived after cancel"); return null; });
            SystemClock.sleep(400);
            ui(() -> {
                check("Velora Cassia Fixture".equals(query.get(activity)) && fake.closed == 2,
                        "Late cancelled voice result triggered a search");
                check(VeloraVoiceTitle.titleFromTranscript("https://youtube.com/watch?v=x").isEmpty(),
                        "A spoken URL was accepted by title-only input");
                return null;
            });
            ui(() -> { editor().setText("dj tabola bale"); return null; });
            clickDescription("Jalankan pencarian musik");
            await(() -> ui(() -> found("Ditemukan · belum bisa diputar", false)), 40_000,
                    "separate title-only reference section");
            ui(() -> {
                String label = "Rujukan: Tabola Bale · Silet Open Up feat. Jacson Zeran, Juan Reza & Diva Aurel & DJ Papa"
                        + " · Belum bisa diputar";
                View reference = found(label, true);
                check(reference != null && !reference.isClickable() && !reference.performClick(),
                        "Metadata reference unexpectedly plays or opens another app");
                check(found("Cek katalog Apple Music", false) == null
                        && controller.getCurrentMediaItem() != null
                        && localMatch.key().equals(controller.getCurrentMediaItem().mediaId),
                        "Metadata reference changed active playback or showed removed catalog CTA");
                return null;
            });
            report.putString("stream", "PASS Velora Cari voice: clean UI, one mixed search, on-device-only transcript and typed fallback\n"
                    + "PASS Velora Cari references: exact DJ edition visible but not playable, clickable or redirected\n");
            finish(Activity.RESULT_OK, report);
        } catch (Throwable error) {
            report.putString("stream", "FAIL Velora Cari voice: " + android.util.Log.getStackTraceString(error));
            finish(Activity.RESULT_CANCELED, report);
        }
    }

    private static final class ScriptedEngine implements VeloraVoiceTitle.Engine {
        boolean available;
        int started, closed;
        VeloraVoiceTitle.Result callback;

        @Override public boolean available() { return available; }
        @Override public VeloraVoiceTitle.Session start(VeloraVoiceTitle.Result result) {
            started++;
            callback = result;
            return () -> closed++;
        }
    }

    private static Field field(String name) throws Exception {
        Field value = MainActivity.class.getDeclaredField(name);
        value.setAccessible(true);
        return value;
    }

    private void clickDescription(String label) throws Exception { click(label, true); }
    private void clickText(String label) throws Exception { click(label, false); }

    private void click(String label, boolean desc) throws Exception {
        await(() -> ui(() -> {
            View candidate = found(label, desc);
            return candidate != null && candidate.performClick() ? Boolean.TRUE : null;
        }), 8_000, "visible action " + label);
    }

    private static EditText editor() {
        View first = findInWindows(v -> v instanceof EditText);
        if (!(first instanceof EditText)) throw new IllegalStateException("Search editor absent");
        return (EditText) first;
    }

    private static View found(String label, boolean desc) {
        return findInWindows(v -> {
            CharSequence seen = desc ? v.getContentDescription() : v instanceof TextView ? ((TextView) v).getText() : null;
            return seen != null && label.contentEquals(seen);
        });
    }

    private static View findInWindows(java.util.function.Predicate<View> condition) {
        List<View> roots = WindowInspector.getGlobalWindowViews();
        for (int i = roots.size() - 1; i >= 0; i--) {
            View node = visit(roots.get(i), condition);
            if (node != null) return node;
        }
        return null;
    }

    private static View visit(View node, java.util.function.Predicate<View> condition) {
        if (!node.isShown()) return null;
        if (condition.test(node)) return node;
        if (node instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) node;
            for (int i = 0; i < group.getChildCount(); i++) {
                View child = visit(group.getChildAt(i), condition);
                if (child != null) return child;
            }
        }
        return null;
    }

    private <T> T ui(Callable<T> call) throws Exception {
        FutureTask<T> task = new FutureTask<>(call);
        runOnMainSync(task);
        return task.get();
    }

    private static <T> T await(Callable<T> call, long milliseconds, String label) throws Exception {
        long deadline = SystemClock.uptimeMillis() + milliseconds;
        while (SystemClock.uptimeMillis() < deadline) {
            T answer = call.call();
            if (answer != null) return answer;
            SystemClock.sleep(90);
        }
        throw new AssertionError("Timed out: " + label);
    }

    private static void check(boolean pass, String message) {
        if (!pass) throw new AssertionError(message);
    }
}
