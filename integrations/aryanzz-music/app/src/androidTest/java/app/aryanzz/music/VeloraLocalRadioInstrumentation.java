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
import java.util.concurrent.atomic.AtomicReference;

/** Uses generated WAVs to check the actual Now Playing radio and Media3 queue. */
public final class VeloraLocalRadioInstrumentation extends Instrumentation {
    @Override public void onCreate(Bundle args) { super.onCreate(args); start(); }

    @Override public void onStart() {
        Bundle report = new Bundle();
        try {
            Activity activity = startActivitySync(new Intent(Intent.ACTION_MAIN)
                    .setComponent(new ComponentName(getTargetContext().getPackageName(), MainActivity.class.getName()))
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            Field controllerField = MainActivity.class.getDeclaredField("controller");
            Field libraryField = MainActivity.class.getDeclaredField("library");
            Field historyField = MainActivity.class.getDeclaredField("history");
            Field indexField = MainActivity.class.getDeclaredField("trackIndex");
            controllerField.setAccessible(true); libraryField.setAccessible(true); historyField.setAccessible(true);
            indexField.setAccessible(true);
            Field scopeField = MainActivity.class.getDeclaredField("searchScope");
            Field generationField = MainActivity.class.getDeclaredField("searchGeneration");
            Field radioRequestField = MainActivity.class.getDeclaredField("veloraRadioRequest");
            Field autoLyricsField = MainActivity.class.getDeclaredField("lyricsAutoOpen");
            Field currentTrackField = MainActivity.class.getDeclaredField("currentTrack");
            scopeField.setAccessible(true); generationField.setAccessible(true); radioRequestField.setAccessible(true);
            autoLyricsField.setAccessible(true); currentTrackField.setAccessible(true);
            Method route = MainActivity.class.getDeclaredMethod("showPage", String.class);
            route.setAccessible(true);
            MediaController player = await(() -> onUi(() ->
                    (MediaController) controllerField.get(activity)), 20_000, "Media3");
            MusicTrack prior = fixture("prior", "Earlier track", "Other", "local");
            MusicTrack seed = fixture("seed", "Radio seed", "Radio Artist", "local");
            MusicTrack later = fixture("later", "Replaced tail", "Other", "local");
            MusicTrack same = fixture("same", "Library song", "Radio Artist", "local");
            MusicTrack offline = fixture("offline", "Saved recording", "Radio Artist", "offline");
            MusicTrack recent = fixture("recent", "Recent local song", "Radio Artist", "local");
            MusicTrack duplicate = new MusicTrack("radio-dupe", same.title, same.artist, "",
                    same.artworkUrl, same.streamUrl, "local", "", 6_000, false);
            MusicTrack missing = new MusicTrack("radio-missing", "Missing song", seed.artist, "",
                    "", "file:///does-not-exist/velora.wav", "local", "", 6_000, false);
            MusicTrack remote = new MusicTrack("radio-remote", "Remote song", seed.artist, "",
                    "", "https://example.invalid/synthetic.wav", "audius", "", 6_000, false);
            Method play = MainActivity.class.getDeclaredMethod("playTrack", MusicTrack.class, List.class);
            play.setAccessible(true);
            final int searchGeneration = onUi(() -> {
                scopeField.set(activity, VeloraSearchSource.WIKIMEDIA);
                autoLyricsField.setBoolean(activity, false);
                @SuppressWarnings("unchecked")
                List<MusicTrack> library = (List<MusicTrack>) libraryField.get(activity);
                library.addAll(Arrays.asList(seed, same, duplicate, offline, missing, prior, remote));
                @SuppressWarnings("unchecked")
                List<MusicTrack> history = (List<MusicTrack>) historyField.get(activity);
                history.add(recent);
                play.invoke(activity, seed, Arrays.asList(prior, seed, later));
                player.setRepeatMode(Player.REPEAT_MODE_ALL);
                return generationField.getInt(activity);
            });
            await(() -> onUi(() -> player.isPlaying() && seed.key().equals(currentId(player))
                    && player.getCurrentPosition() >= 200 ? Boolean.TRUE : null), 12_000,
                    "Seed actually playing with an earlier and later item");
            // Pause during the two dialogs to verify the radio action never resumes or seeks.
            onUi(() -> { player.pause(); player.seekTo(1_500); return null; });
            await(() -> onUi(() -> !player.getPlayWhenReady() && player.getCurrentPosition() == 1_500
                    ? Boolean.TRUE : null), 5_000, "Expected paused playhead");
            openRadio();
            click("Batal", false);
            onUi(() -> { ensure(player.getMediaItemCount() == 3, "Cancel changed the queue"); return null; });
            openRadio();
            onUi(() -> {
                activity.startService(new Intent(activity, MusicPlaybackService.class)
                        .setAction(MusicPlaybackService.ACTION_SET_SLEEP_TIMER)
                        .putExtra(MusicPlaybackService.EXTRA_SLEEP_TIMER_END_OF_TRACK, true));
                return null;
            });
            click("Mulai radio lokal", false);
            await(() -> onUi(() -> {
                if (player.getMediaItemCount() != 4) return null;
                ensure(!player.getPlayWhenReady() && player.getCurrentPosition() == 1_500,
                        "Radio resumed or moved the current item");
                ensure(player.getRepeatMode() == Player.REPEAT_MODE_ALL, "Radio reset repeat");
                ensure(VeloraSearchSource.WIKIMEDIA.equals(scopeField.get(activity))
                        && generationField.getInt(activity) == searchGeneration,
                        "Local radio changed the selected source or initiated a catalog search");
                MusicTrack[] expected = {seed, same, offline, recent};
                for (int i = 0; i < expected.length; i++) {
                    ensure(expected[i].key().equals(player.getMediaItemAt(i).mediaId), "Incorrect radio order at " + i);
                }
                @SuppressWarnings("unchecked")
                java.util.Map<String, MusicTrack> index = (java.util.Map<String, MusicTrack>) indexField.get(activity);
                MusicTrack originalMetadata = index.get(offline.key());
                ensure(originalMetadata != null && offline.license.equals(originalMetadata.license)
                        && offline.attribution.equals(originalMetadata.attribution), "Original attribution was lost");
                ensure(player.getMediaItemAt(2).mediaMetadata.artworkUri == null,
                        "A radio item could trigger a remote notification artwork request");
                ensure(player.getMediaItemAt(1).mediaMetadata.artworkUri != null, "Local cover reference was lost");
                return Boolean.TRUE;
            }), 6_000, "Replace old queue with finite seed, local library and history only");
            onUi(() -> {
                player.setRepeatMode(Player.REPEAT_MODE_OFF);
                player.play();
                player.seekTo(5_250);
                return null;
            });
            long timedAt = await(() -> onUi(() -> !player.getPlayWhenReady()
                            && seed.key().equals(currentId(player)) && player.getCurrentPosition() >= 6_000
                            ? player.getCurrentPosition() : null), 7_000, "Already-armed sleep timer stops on the original seed");
            onUi(() -> { player.play(); return null; });
            long localPosition = advancing(player, same.key());
            onUi(() -> { player.seekToNextMediaItem(); return null; });
            long offlinePosition = advancing(player, offline.key());
            onUi(() -> { player.seekToNextMediaItem(); return null; });
            long historyPosition = advancing(player, recent.key());
            onUi(() -> { player.seekTo(5_250); return null; });
            await(() -> onUi(() -> player.getPlaybackState() == Player.STATE_ENDED
                    && recent.key().equals(currentId(player)) && player.getMediaItemCount() == 4
                    ? Boolean.TRUE : null), 7_000, "Finite radio ends without remote additions");
            onUi(() -> { play.invoke(activity, prior, Arrays.asList(prior)); return null; });
            await(() -> onUi(() -> prior.key().equals(currentId(player)) && player.isPlaying()
                    ? Boolean.TRUE : null), 10_000, "Unmatched artist actually playing");
            openRadio();
            await(() -> onUi(() -> findInWindows(
                    "Belum ada lagu lain dari artis ini yang siap diputar offline.", false)),
                    6_000, "Honest no-matching-song state");
            onUi(() -> { ensure(player.getMediaItemCount() == 1, "Empty radio changed queue"); return null; });
            click("Tutup", false);
            // Retain online provenance, but feed the test controller a harmless local WAV.
            // A fake transport is not needed: this is a real Media3 queue selected as an external source.
            onUi(() -> {
                @SuppressWarnings("unchecked")
                java.util.Map<String, MusicTrack> trackIndex = (java.util.Map<String, MusicTrack>) indexField.get(activity);
                trackIndex.put(remote.key(), remote);
                MediaItem playingRemoteFixture = remote.toMediaItem().buildUpon()
                        .setUri(seed.playableUrl()).build();
                player.setMediaItems(Arrays.asList(playingRemoteFixture, same.toMediaItem()));
                player.prepare();
                player.pause();
                currentTrackField.set(activity, remote);
                route.invoke(activity, "now");
                return null;
            });
            await(() -> onUi(() -> remote.key().equals(currentId(player)) && player.getMediaItemCount() == 2
                    ? Boolean.TRUE : null), 8_000, "Online-provenance fixture in the actual Media3 queue");
            final int radioRequest = onUi(() -> radioRequestField.getInt(activity));
            openRadio();
            await(() -> onUi(() -> findInWindows("Putar lagu dari perangkat dengan nama artis yang jelas.", false)),
                    6_000, "Remote seed is rejected in the local Radio UI");
            onUi(() -> {
                ensure(remote.key().equals(currentId(player)) && player.getMediaItemCount() == 2
                        && same.key().equals(player.getMediaItemAt(1).mediaId), "Remote rejection changed the queue");
                ensure(VeloraSearchSource.WIKIMEDIA.equals(scopeField.get(activity))
                        && generationField.getInt(activity) == searchGeneration
                        && radioRequestField.getInt(activity) == radioRequest,
                        "Remote rejection modified source, catalog request, or dispatched a Radio lookup");
                return null;
            });
            report.putString("stream", "PASS integrated radio retained scoped Commons and rejected an online seed without lookup or queue mutation\n"
                    + "PASS local radio kept paused seed at 1500 ms and real finite local/offline/history"
                    + " WAVs played at " + localPosition + "/" + offlinePosition + "/" + historyPosition
                    + " ms; sleep timer preserved at " + timedAt
                    + " ms; cancellation and empty state preserved the queue\n");
            finish(Activity.RESULT_OK, report);
        } catch (Throwable failure) {
            report.putString("stream", "FAIL local radio: " + android.util.Log.getStackTraceString(failure));
            finish(Activity.RESULT_CANCELED, report);
        }
    }

    private MusicTrack fixture(String id, String title, String artist, String source) throws Exception {
        MusicTrack wav = localTrack("radio-" + id, title, 450);
        return new MusicTrack(wav.id, title, artist, "",
                "offline".equals(source) ? "https://example.invalid/fixture-cover.png" : "file:///nonremote-cover.png",
                wav.streamUrl, source, "", wav.durationMs, false,
                "offline".equals(source) ? "Fixture source" : "", "offline".equals(source) ? "Verified license" : "",
                "", "offline".equals(source) ? "Fixture legal credit" : "");
    }

    private long advancing(MediaController player, String id) throws Exception {
        return await(() -> onUi(() -> id.equals(currentId(player)) && player.isPlaying()
                && player.getCurrentPosition() >= 450 ? player.getCurrentPosition() : null), 7_000, id);
    }

    private void openRadio() throws Exception {
        click("Kontrol pemutar lainnya", true);
        await(() -> onUi(() -> {
            TextView link = findInWindows("Radio lokal · Putar yang serupa", false);
            if (link == null) return null;
            View child = link;
            while (child.getParent() instanceof View) {
                View parent = (View) child.getParent();
                if (parent instanceof ListView) {
                    ListView list = (ListView) parent;
                    int position = list.getPositionForView(child);
                    return position != ListView.INVALID_POSITION
                            && list.performItemClick(child, position, list.getItemIdAtPosition(position))
                            ? Boolean.TRUE : null;
                }
                child = parent;
            }
            return null;
        }), 6_000, "Actual Radio menu");
    }

    private void click(String value, boolean description) throws Exception {
        await(() -> onUi(() -> {
            TextView view = findInWindows(value, description);
            return view != null && view.performClick() ? Boolean.TRUE : null;
        }), 7_000, "Click " + value);
    }

    private static TextView findInWindows(String value, boolean description) {
        List<View> roots = WindowInspector.getGlobalWindowViews();
        for (int i = roots.size() - 1; i >= 0; i--) {
            TextView found = find(roots.get(i), value, description);
            if (found != null) return found;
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
