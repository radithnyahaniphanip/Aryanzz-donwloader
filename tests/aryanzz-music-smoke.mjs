import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const base = new URL("../integrations/aryanzz-music/", import.meta.url);
const read = path => readFileSync(new URL(path, base), "utf8");
const gradle = read("app/build.gradle");
const manifest = read("app/src/main/AndroidManifest.xml");
const main = read("app/src/main/java/app/aryanzz/music/MainActivity.java");
const track = read("app/src/main/java/app/aryanzz/music/MusicTrack.java");
const service = read("app/src/main/java/app/aryanzz/music/MusicPlaybackService.java");
const strings = read("app/src/main/res/values/strings.xml");
const workflow = readFileSync(new URL("../.github/workflows/aryanzz-music-android.yml", import.meta.url), "utf8");

assert.ok(strings.includes("ARYANZZ Music"));
assert.ok(gradle.includes('namespace "app.aryanzz.music"'));
assert.ok(gradle.includes('applicationId "app.aryanzz.tube"'));
assert.ok(gradle.includes("media3-session"));
assert.ok(manifest.includes("FOREGROUND_SERVICE_MEDIA_PLAYBACK"));
assert.ok(manifest.includes("MODIFY_AUDIO_SETTINGS"));
assert.ok(manifest.includes(".MusicPlaybackService"));
assert.ok(service.includes("extends MediaSessionService"));
assert.ok(service.includes("new MediaSession.Builder"));
assert.ok(main.includes("ACTION_OPEN_DOCUMENT"));
assert.ok(main.includes("takePersistableUriPermission"));
assert.ok(main.includes("https://api.audius.co/v1"));
assert.ok(main.includes("/tracks/trending?limit="));
assert.ok(main.includes("/tracks/search?query="));
assert.ok(main.includes("https://lrclib.net/api/search"));
assert.ok(main.includes("new Equalizer"));
assert.ok(main.includes("setShuffleModeEnabled"));
assert.ok(main.includes("REPEAT_MODE_ALL"));
assert.ok(main.includes("createPlaylist"));
assert.ok(main.includes("favorites"));
assert.ok(track.includes("/stream?app_name=ARYANZZMusic"));
assert.ok(workflow.includes("assembleDebug"));
assert.ok(workflow.includes("android-emulator-runner"));
for (const forbidden of ["READ_MEDIA_AUDIO","READ_MEDIA_VIDEO","READ_MEDIA_IMAGES","READ_EXTERNAL_STORAGE","WRITE_EXTERNAL_STORAGE","CAMERA","RECORD_AUDIO","READ_CONTACTS","ACCESS_FINE_LOCATION"]) {
  assert.ok(!manifest.includes(forbidden), "Unexpected permission: " + forbidden);
}
assert.ok(!main.includes("youtube.com"));
assert.ok(!main.includes("open.spotify.com"));
assert.ok(!main.includes("Intent.ACTION_VIEW"));
console.log("PASS ARYANZZ Music: app identity, Audius, local picker, MediaSession, playlists, favorites, equalizer, lyrics and privacy checks");
