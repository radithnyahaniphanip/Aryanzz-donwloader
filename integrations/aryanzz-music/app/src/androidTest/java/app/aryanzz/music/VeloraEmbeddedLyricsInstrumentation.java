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
import android.widget.EditText;
import android.widget.ImageView;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.drawable.BitmapDrawable;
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
            onUi(() -> {
                ensure(text("Mulai dengarkan") != null, "Fresh anonymous Home not loaded");
                assertHomeDemosAbsent();
                return null;
            });
            Method play = MainActivity.class.getDeclaredMethod("playTrack", MusicTrack.class, List.class);
            play.setAccessible(true);
            File input = new File(getTargetContext().getFilesDir(), "lyrics-untagged.mp3");
            ensure(input.isFile() && input.length() > 0, "Missing generated MP3");
            ByteArrayOutputStream rawSync = framePrefix(true);
            try (DataOutputStream out = new DataOutputStream(rawSync)) {
                // ID3 SYLT permits each event to be a syllable or word. These
                // timestamps must sync full lines, not fall back to plain text.
                syncFragment(out, "Em", 500);
                syncFragment(out, "bedded", 700);
                syncFragment(out, " green", 1_100);
                syncFragment(out, "\nEm", 2_600);
                syncFragment(out, "bedded", 2_850);
                syncFragment(out, " blue", 3_300);
            }
            ByteArrayOutputStream rawPlain = framePrefix(false);
            rawPlain.write("Embedded plain test".getBytes(StandardCharsets.UTF_8));
            MusicTrack timed = fixture(input, "tag-timed", "SYLT", rawSync.toByteArray());
            MusicTrack plain = fixture(input, "tag-plain", "USLT", rawPlain.toByteArray());
            MusicTrack none = fixture(input, "tag-none", null, null);
            verifyMotion(activity, play, controller, none);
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
            verifyPlayableOnlyBrowse(activity, play, controller, libraryField, input);
            report.putString("stream", "PASS embedded local lyrics: fragmented SYLT lines at " + first + "/" + second
                    + " ms; imported sidecar outranked tags; USLT stayed plain; local miss stayed offline\n"
                    + "PASS local artist entry: UI browse preserved paused position and queue, excludes remote/cloud/other artist, local Media3 played at 360dp\n"
                    + "PASS playable-only Velora search: clean cold and seeded Home, no Apple fallback, licensed-or-empty title policy, real permitted and neutral cover and local Media3 playback\n"
                    + "PASS Velora motion: route and card motion settles; player feedback; app toggle and Android reduced motion respected\n");
            finish(Activity.RESULT_OK, report);
        } catch (Throwable failure) {
            report.putString("stream", "FAIL embedded local lyrics: " + android.util.Log.getStackTraceString(failure));
            finish(Activity.RESULT_CANCELED, report);
        }
    }

    private void verifyMotion(Activity activity, Method play,
                              MediaController controller, MusicTrack localTrack) throws Exception {
        Field hostField = MainActivity.class.getDeclaredField("pageHost");
        hostField.setAccessible(true);
        Method motion = MainActivity.class.getDeclaredMethod("veloraMotionEnabled");
        motion.setAccessible(true);
        await(() -> onUi(() -> Boolean.TRUE.equals(motion.invoke(activity))
                ? Boolean.TRUE : null), 4_000, "Android animations and Velora motion enabled");

        assertLiveRoute(activity, hostField, "Cari", true);
        assertLiveRoute(activity, hostField, "Pustaka", false);
        assertLiveRoute(activity, hostField, "Beranda", false);
        playTrack(activity, play, controller, localTrack);
        await(() -> onUi(() -> {
            View mini = byDescription("Buka layar sedang diputar");
            if (mini != null) return null;
            return byDescription("Kembali ke beranda");
        }), 4_000, "full player controls");
        onUi(() -> {
            View back = byDescription("Kembali ke beranda");
            ensure(back != null && back.performClick(), "Full player Back did not navigate");
            View mini = byDescription("Buka layar sedang diputar");
            ensure(mini != null && mini.getTranslationY() > 4 && mini.getAlpha() < 0.90f,
                    "Mini player did not make a one-shot entrance");
            return null;
        });
        await(() -> onUi(() -> {
            View mini = byDescription("Buka layar sedang diputar");
            return mini != null && unit(mini.getAlpha()) && zero(mini.getTranslationY()) ? Boolean.TRUE : null;
        }), 3_000, "mini player settled");
        assertLiveRoute(activity, hostField, "Buka layar sedang diputar", false);
        clickDesc("Jeda");
        await(() -> onUi(() -> {
            View button = byDescription("Putar");
            return !controller.isPlaying() && button != null && button.getScaleX() < 0.995f
                    ? Boolean.TRUE : null;
        }), 3_000, "actual play state pulse");
        await(() -> onUi(() -> {
            View button = byDescription("Putar");
            return button != null && unit(button.getScaleX()) ? Boolean.TRUE : null;
        }), 3_000, "pause feedback settled");

        clickDesc("Kembali ke beranda");
        clickDesc("Pengaturan");
        clickClickableAncestor("Tampilan");
        clickClickableAncestor("Gerakan antarmuka");
        clickText("Matikan gerakan");
        ensure(onUi(() -> Boolean.FALSE.equals(motion.invoke(activity))), "App motion toggle did not persist");
        assertStillRoute(activity, hostField, "Cari");
        clickDesc("Pengaturan");
        clickClickableAncestor("Tampilan");
        clickClickableAncestor("Gerakan antarmuka");
        clickText("Aktifkan gerakan");
        ensure(onUi(() -> Boolean.TRUE.equals(motion.invoke(activity))), "App motion did not turn back on");

        try {
            writeAnimatorScale("0");
            await(() -> onUi(() -> Boolean.FALSE.equals(motion.invoke(activity))
                    ? Boolean.TRUE : null), 4_000, "Android reduced motion active");
            assertStillRoute(activity, hostField, "Pustaka");
        } finally {
            writeAnimatorScale("1");
        }
        await(() -> onUi(() -> Boolean.TRUE.equals(motion.invoke(activity))
                ? Boolean.TRUE : null), 4_000, "Android default motion restored");
        ensure(onUi(() -> activity.getResources().getConfiguration().screenWidthDp == 360), "Motion test needs 360dp");
    }

    private void writeAnimatorScale(String value) throws Exception {
        android.os.ParcelFileDescriptor output = getUiAutomation().executeShellCommand(
                "settings put global animator_duration_scale " + value);
        try (java.io.InputStream input = new android.os.ParcelFileDescriptor.AutoCloseInputStream(output)) {
            while (input.read() != -1) { /* wait for the shell to finish */ }
        }
    }

    private void clickClickableAncestor(String label) throws Exception {
        await(() -> onUi(() -> {
            View candidate = text(label);
            while (candidate != null) {
                if (candidate.isClickable() && candidate.performClick()) return Boolean.TRUE;
                candidate = candidate.getParent() instanceof View ? (View) candidate.getParent() : null;
            }
            return null;
        }), 6_000, "settings action " + label);
    }

    private ViewGroup pageView(Activity activity, Field host) throws Exception {
        return (ViewGroup) ((ViewGroup) host.get(activity)).getChildAt(0);
    }

    private void assertLiveRoute(Activity activity, Field host, String action, boolean horizontal) throws Exception {
        Field running = MainActivity.class.getDeclaredField("veloraPageMotion");
        running.setAccessible(true);
        java.util.concurrent.CountDownLatch finished = new java.util.concurrent.CountDownLatch(1);
        java.util.concurrent.atomic.AtomicInteger observedFrames = new java.util.concurrent.atomic.AtomicInteger();
        java.util.concurrent.atomic.AtomicBoolean sawStagger = new java.util.concurrent.atomic.AtomicBoolean();
        java.util.concurrent.atomic.AtomicBoolean sawSettle = new java.util.concurrent.atomic.AtomicBoolean();
        java.util.concurrent.atomic.AtomicBoolean cancelled = new java.util.concurrent.atomic.AtomicBoolean();
        onUi(() -> {
            View button = byDescription(action);
            ensure(button != null && button.performClick(), "Missing route action " + action);
            ViewGroup target = pageView(activity, host);
            ensure(target.getAlpha() < 0.98f, "No entry frame for " + action);
            ensure(horizontal ? zero(target.getTranslationY()) : target.getTranslationY() > 2f,
                    "Wrong route axis for " + action);
            List<View> entries = new java.util.ArrayList<>();
            for (int i = 0; i < target.getChildCount(); i++) {
                View child = target.getChildAt(i);
                if (horizontal ? child.getTranslationX() > 1f : child.getTranslationY() > 1f) entries.add(child);
            }
            boolean soleCari = horizontal && "Cari".equals(action) && entries.size() == 1
                    && "Jelajahi online".equals(String.valueOf(entries.get(0).getContentDescription()));
            ensure(soleCari || (entries.size() >= 2 && entries.size() <= 4),
                    "Expected meaningful staged children for " + action);
            android.animation.ValueAnimator animator = (android.animation.ValueAnimator) running.get(activity);
            ensure(animator != null && animator.isStarted(), "No live route animator for " + action);
            View first = entries.get(0), later = entries.get(entries.size() - 1);
            final float initialAlpha = first.getAlpha();
            final float initialShift = horizontal ? first.getTranslationX() : first.getTranslationY();

            // Attach in the same main-thread turn as the real tap. The product
            // update listener runs first, so we see the actual view transforms
            // for every produced frame without sampling on an adb/UI polling clock.
            animator.addUpdateListener(frame -> {
                observedFrames.incrementAndGet();
                float earlyShift = horizontal ? first.getTranslationX() : first.getTranslationY();
                float laterShift = horizontal ? later.getTranslationX() : later.getTranslationY();
                if (soleCari ? first.getAlpha() - initialAlpha > 0.02f && initialShift - earlyShift > 0.65f
                        : first.getAlpha() - later.getAlpha() > 0.02f && laterShift - earlyShift > 0.65f) {
                    sawStagger.set(true);
                }
            });
            animator.addListener(new android.animation.AnimatorListenerAdapter() {
                @Override public void onAnimationCancel(android.animation.Animator animation) { cancelled.set(true); }

                @Override public void onAnimationEnd(android.animation.Animator animation) {
                    // MainActivity's production onEnd runs first and resets all properties.
                    boolean settled = unit(target.getAlpha()) && zero(target.getTranslationY());
                    for (View entry : entries) {
                        settled &= unit(entry.getAlpha()) && zero(entry.getTranslationX())
                                && zero(entry.getTranslationY());
                    }
                    sawSettle.set(settled);
                    finished.countDown();
                }
            });
            return null;
        });
        ensure(finished.await(4, java.util.concurrent.TimeUnit.SECONDS), "No real animation completion for " + action);
        ensure(!cancelled.get(), "Route animation was cancelled before completion for " + action);
        ensure(observedFrames.get() >= 2 && sawStagger.get(), "No real stagger for " + action
                + " across " + observedFrames.get() + " produced frames");
        ensure(sawSettle.get(), "Animation did not reset route and card properties for " + action);
    }

    private void assertStillRoute(Activity activity, Field host, String action) throws Exception {
        onUi(() -> {
            View button = byDescription(action);
            ensure(button != null && button.performClick(), "Missing reduced-motion route action");
            ViewGroup target = pageView(activity, host);
            ensure(unit(target.getAlpha()) && zero(target.getTranslationY()), "Reduced motion still moved route");
            for (int i = 0; i < target.getChildCount(); i++) {
                View child = target.getChildAt(i);
                ensure(unit(child.getAlpha()) && zero(child.getTranslationX()) && zero(child.getTranslationY()),
                        "Reduced motion still moved a card");
            }
            return null;
        });
    }

    private static boolean unit(float value) { return Math.abs(value - 1f) < 0.005f; }
    private static boolean zero(float value) { return Math.abs(value) < 0.05f; }

    private void verifyPlayableOnlyBrowse(Activity activity, Method play,
                                          MediaController controller, Field libraryField, File input) throws Exception {
        String sound = Uri.fromFile(input).toString();
        File art = new File(getTargetContext().getFilesDir(), "test-owned-cover.png");
        Bitmap cover = Bitmap.createBitmap(16, 16, Bitmap.Config.ARGB_8888);
        cover.eraseColor(Color.MAGENTA);
        try (FileOutputStream output = new FileOutputStream(art)) {
            ensure(cover.compress(Bitmap.CompressFormat.PNG, 100, output), "Synthetic local cover did not encode");
        } finally { cover.recycle(); }
        MusicTrack gamelan = new MusicTrack("fixture-home-a", "Gamelan angka 1 Kraton Ngayogyakarta",
                "Fixture credit", "", "", sound, "local", "", 8_000, false);
        MusicTrack samba = new MusicTrack("fixture-home-b", "Samba par ici", "Fixture credit",
                "", "", sound, "offline", "", 8_000, false);
        MusicTrack owned = new MusicTrack("fixture-direct-owned", "Velora Zinnia Fixture", "DJ Fixture credit",
                "", Uri.fromFile(art).toString(), sound, "local", "", 8_000, false);
        MusicTrack blank = new MusicTrack("fixture-direct-blank", "Velora Zinnia Fixture", "Kredit lain",
                "", "", sound, "local", "", 8_000, false);
        MusicTrack remix = new MusicTrack("fixture-direct-remix", "Velora Zinnia Fixture",
                "DJ Fixture credit (remix)", "", "", sound, "local", "", 8_000, false);
        Method eligible = MainActivity.class.getDeclaredMethod("isVeloraAuthorizedSearchAudio", MusicTrack.class);
        eligible.setAccessible(true);
        MusicTrack metadata = new MusicTrack("metadata-only", "DJ Tabola Bale", "Fixture artist", "",
                "", "", "apple_catalog", "https://music.apple.com/id/song/test/123", 0L, false);
        MusicTrack preview = new MusicTrack("preview", "DJ Tabola Bale", "Fixture artist", "",
                "", "https://audio.example.invalid/preview/sample.mp3", "openverse", "https://example.invalid/authorized",
                30_000, false, "Fixture catalog", "CC BY", "https://creativecommons.org/licenses/by/4.0/", "Fixture artist");
        MusicTrack missingLicense = new MusicTrack("unlicensed", "DJ Tabola Bale", "Fixture artist", "",
                "", "https://audio.example.invalid/original.mp3", "openverse", "https://example.invalid/authorized",
                180_000, false, "Fixture catalog", "", "", "");
        onUi(() -> {
            ensure(Boolean.FALSE.equals(eligible.invoke(activity, metadata))
                    && Boolean.FALSE.equals(eligible.invoke(activity, preview))
                    && Boolean.FALSE.equals(eligible.invoke(activity, missingLicense)),
                    "Non-playable or unlicensed title candidate passed the admission rule");
            @SuppressWarnings("unchecked")
            List<MusicTrack> items = (List<MusicTrack>) libraryField.get(activity);
            items.add(gamelan); items.add(samba); items.add(owned); items.add(blank); items.add(remix);
            Field favorites = MainActivity.class.getDeclaredField("favorites");
            favorites.setAccessible(true);
            @SuppressWarnings("unchecked")
            java.util.Set<String> likes = (java.util.Set<String>) favorites.get(activity);
            likes.add(gamelan.key()); likes.add(owned.key());
            return null;
        });
        playTrack(activity, play, controller, gamelan);
        onUi(() -> {
            activity.onBackPressed();
            assertHomeDemosAbsent();
            ensure(gamelan.key().equals(currentId(controller)), "Home filter stopped active audio");
            return null;
        });
        clickViewDesc("Cari");
        runTitleSearch("dj tabola bale");
        await(() -> onUi(() -> anyTextContaining("Belum ada hasil yang bisa diputar")
                || anyTextContaining("Tidak ada rekaman yang cocok dan bisa diputar")
                || anyTextContaining("Belum ada audio versi DJ yang bisa diputar.") ? Boolean.TRUE : null),
                45_000, "honest ordinary DJ title empty screen");
        onUi(() -> {
            ensure(!anyTextContaining("Apple Music") && !anyTextContaining("Ditemukan di katalog"),
                    "Apple catalogue action or metadata appeared in ordinary search");
            return null;
        });

        runTitleSearch("Velora Zinnia Fixture");
        String ownedRow = "Lagu: Velora Zinnia Fixture · Artis: DJ Fixture credit";
        String blankRow = "Lagu: Velora Zinnia Fixture · Artis: Kredit lain";
        await(() -> onUi(() -> {
            View a = byDescription(ownedRow), b = byDescription(blankRow);
            Integer real = coverCenter(a), placeholder = coverCenter(b);
            return real != null && real == Color.MAGENTA && placeholder != null
                    && placeholder != Color.MAGENTA ? Boolean.TRUE : null;
        }), 12_000, "permitted local cover and generated neutral fallback");
        runTitleSearch("dj velora zinnia fixture");
        String remixRow = "Lagu: Velora Zinnia Fixture · Artis: DJ Fixture credit (remix)";
        await(() -> onUi(() -> byDescription(remixRow) != null && byDescription(ownedRow) == null
                && byDescription(blankRow) == null ? Boolean.TRUE : null), 7_000, "explicit remix credit and exact local title");
        clickViewDesc(remixRow);
        await(() -> onUi(() -> remix.key().equals(currentId(controller))
                && controller.isPlaying() && controller.getCurrentPosition() >= 600L
                && controller.getDuration() >= 7_900L ? Boolean.TRUE : null),
                12_000, "ordinary result starts full device audio in Media3");
    }

    private void runTitleSearch(String value) throws Exception {
        await(() -> onUi(() -> {
            TextView input = lookup("Cari lagu, album, artis…", false);
            EditText field = input instanceof EditText ? (EditText) input : firstEditText();
            if (field == null) return null;
            field.setText(value);
            return Boolean.TRUE;
        }), 7_000, "real title input");
        clickDesc("Jalankan pencarian musik");
    }

    private static EditText firstEditText() {
        for (View root : WindowInspector.getGlobalWindowViews()) {
            EditText match = findEdit(root);
            if (match != null) return match;
        }
        return null;
    }

    private static EditText findEdit(View view) {
        if (!view.isShown()) return null;
        if (view instanceof EditText) return (EditText) view;
        if (view instanceof ViewGroup) {
            ViewGroup children = (ViewGroup) view;
            for (int i = 0; i < children.getChildCount(); i++) {
                EditText match = findEdit(children.getChildAt(i));
                if (match != null) return match;
            }
        }
        return null;
    }

    private void clickViewDesc(String value) throws Exception {
        await(() -> onUi(() -> {
            View view = byDescription(value);
            return view != null && view.performClick() ? Boolean.TRUE : null;
        }), 7_000, "visible action " + value);
    }

    private static View byDescription(String value) {
        for (View root : WindowInspector.getGlobalWindowViews()) {
            View match = findAny(root, value, true);
            if (match != null) return match;
        }
        return null;
    }

    private static boolean anyTextContaining(String value) {
        for (View root : WindowInspector.getGlobalWindowViews()) {
            if (findAny(root, value, false) != null) return true;
        }
        return false;
    }

    private static View findAny(View view, String value, boolean description) {
        if (!view.isShown()) return null;
        CharSequence current = description ? view.getContentDescription()
                : view instanceof TextView ? ((TextView) view).getText() : null;
        if (current != null && (description ? value.contentEquals(current) : current.toString().contains(value))) {
            return view;
        }
        if (view instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) view;
            for (int i = 0; i < group.getChildCount(); i++) {
                View match = findAny(group.getChildAt(i), value, description);
                if (match != null) return match;
            }
        }
        return null;
    }

    private static void assertHomeDemosAbsent() {
        ensure(!anyTextContaining("Gamelan angka 1 Kraton Ngayogyakarta")
                && !anyTextContaining("Samba par ici"), "Removed demo is still shown on Home");
    }

    private static Integer coverCenter(View row) {
        if (!(row instanceof ViewGroup)) return null;
        View child = ((ViewGroup) row).getChildAt(0);
        if (!(child instanceof ImageView) || !(((ImageView) child).getDrawable() instanceof BitmapDrawable)) return null;
        Bitmap bitmap = ((BitmapDrawable) ((ImageView) child).getDrawable()).getBitmap();
        return bitmap == null ? null : bitmap.getPixel(bitmap.getWidth() / 2, bitmap.getHeight() / 2);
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

    private static void syncFragment(DataOutputStream out, String fragment, int timestamp) throws Exception {
        out.write(fragment.getBytes(StandardCharsets.UTF_8));
        out.writeByte(0);
        out.writeInt(timestamp);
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
