import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const base = new URL("../integrations/aryanzz-music/", import.meta.url);
const read = path => readFileSync(new URL(path, base), "utf8");
const gradle = read("app/build.gradle");
const manifest = read("app/src/main/AndroidManifest.xml");
const main = read("app/src/main/java/app/aryanzz/music/MainActivity.java");
const track = read("app/src/main/java/app/aryanzz/music/MusicTrack.java");
const service = read("app/src/main/java/app/aryanzz/music/MusicPlaybackService.java");
const openverse = read("app/src/main/java/app/aryanzz/music/OpenverseSource.java");
const archive = read("app/src/main/java/app/aryanzz/music/ArchiveSource.java");
const wikimedia = read("app/src/main/java/app/aryanzz/music/WikimediaSource.java");
const lyrics = read("app/src/main/java/app/aryanzz/music/LyricsSource.java");
const strings = read("app/src/main/res/values/strings.xml");
const workflow = readFileSync(new URL("../.github/workflows/aryanzz-music-android.yml", import.meta.url), "utf8");
const worker = readFileSync(new URL("../src/index.js", import.meta.url), "utf8");
const wrangler = readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8");
const liveSmoke = readFileSync(new URL("./aryanzz-music-live-smoke.mjs", import.meta.url), "utf8");
const playbackSmoke = read("scripts/emulator-playback-smoke.py");

assert.ok(strings.includes("ARYANZZ Music"));
assert.ok(main.includes("Color.rgb(20, 19, 18)"));
assert.ok(main.includes("Color.rgb(195, 107, 73)"));
assert.ok(main.includes("YOUR SOUND, YOUR SPACE"));
assert.ok(main.includes('{"⌂", "Beranda", "home"}'));
assert.ok(main.includes('{"⌕", "Cari", "search"}'));
assert.ok(main.includes('{"▤", "Pustaka", "library"}'));
assert.ok(!main.includes("PURPLE"));

assert.ok(gradle.includes('namespace "app.aryanzz.music"'));
assert.ok(gradle.includes('applicationId "app.aryanzz.tube"'));
assert.ok(gradle.includes("media3-exoplayer"));
assert.ok(gradle.includes("media3-session"));
assert.ok(!gradle.includes("ARYANZZ_ANDROID_KEYSTORE")
  && !gradle.includes("signingConfig signingConfigs.release"));
assert.ok(gradle.includes("200000 + ciRunNumber")
  && gradle.includes('versionName "2.0.${ciRunNumber}"'));

assert.ok(manifest.includes("FOREGROUND_SERVICE_MEDIA_PLAYBACK"));
assert.ok(manifest.includes("MODIFY_AUDIO_SETTINGS"));
assert.ok(manifest.includes(".MusicPlaybackService"));
assert.ok(!manifest.includes("POST_NOTIFICATIONS"));
assert.ok(!manifest.includes("InAppOfficialPlayerActivity"));
assert.ok(!manifest.includes("WebView"));

assert.ok(main.includes("ACTION_OPEN_DOCUMENT"));
assert.ok(main.includes("takePersistableUriPermission"));
assert.ok(main.includes("https://api.audius.co/v1"));
assert.ok(main.includes("OpenverseSource.search"));
assert.ok(main.includes("ArchiveSource.search"));
assert.ok(main.includes("WikimediaSource.search"));

const search = main.slice(main.indexOf("private void searchAllSources"),
  main.indexOf("private List<MusicTrack> fetchAudius"));
assert.equal((search.match(/searchTasks\.add\(searchIo\.submit/g) || []).length, 4,
  "Online search must query only the four direct-stream providers.");
for (const forbidden of ["YouTubeMusicSource", "AppleMusicSource", "ShazamSource",
  "MusicCollection", "openOfficialPlayer", "openOfficialUrl", "official_url"]) {
  assert.ok(!main.includes(forbidden), "Unsupported catalogue or web-player path remains: " + forbidden);
}
assert.ok(!main.includes("addOfficialProviderSearch"));
assert.ok(!main.includes("addInAppStreamingInfo"));
assert.ok(!main.includes("Intent.ACTION_VIEW"));
assert.ok(!main.includes("YouTube Music"));
assert.ok(!main.includes("Apple Music"));
assert.ok(!main.includes("Shazam Charts"));
assert.ok(!main.includes("Charts Musik Indonesia"));
assert.ok(!main.includes("Kembali ke hasil pencarian"));
assert.ok(!main.includes("Lagu dan video"));
assert.ok(!main.includes("Album, artis, dan playlist"));
assert.ok(main.includes("Hanya lagu dengan audio langsung yang ditampilkan."));
assert.ok(main.includes("PUTAR LANGSUNG DI ARYANZZ"));
assert.ok(!main.includes("CARI STREAM LANGSUNG DI ARYANZZ"));

const searchPublish = main.slice(main.indexOf("private void publishSearchResults"),
  main.indexOf("private boolean isPlayableTrack"));
assert.ok(searchPublish.includes("if (!isPlayableTrack(track)) continue;"),
  "Catalogue-only or non-audio results must never enter search results.");
const trackRows = main.slice(main.indexOf("private void addTrackRows"),
  main.indexOf("private void addSection"));
assert.ok(trackRows.includes("if (isPlayableTrack(candidate)) queue.add(candidate);"),
  "Every displayed track row must be playable by the native player.");
assert.ok(trackRows.includes('"PUTAR LANGSUNG DI ARYANZZ"'));
assert.ok(!trackRows.includes("CARI STREAM"));
const trending = main.slice(main.indexOf("private void loadTrending"),
  main.indexOf("private void searchAllSources"));
assert.ok(trending.includes("if (!isPlayableTrack(track)) continue;"));
assert.ok(!trending.includes("YouTubeMusicSource"));
assert.ok(main.includes("private void removeUnavailableTrack"));
assert.ok(main.includes("private void handlePlaybackFailureFallback"));
assert.ok(main.includes("controller.clearMediaItems()"));
assert.ok(main.includes("Stream tidak tersedia. Lagu dihapus dari hasil."));
assert.ok(main.includes("findSameTitleAudiusTrack"));
assert.ok(main.includes("findSameTitleOpenverseTrack"));
assert.ok(main.includes("findSameTitleArchiveTrack"));
assert.ok(main.includes("findSameTitleCommonsTrack"));
assert.ok(main.includes("playbackFallbackAttempted.remove(track.key())"));

assert.ok(main.includes("private boolean isLikelyDirectAudioUrl"));
assert.ok(main.includes("!isLikelyDirectAudioUrl(address)"));
assert.ok(main.includes("URL file audio langsung"));
assert.ok(!main.includes("tautan layanan musik HTTPS"));
assert.ok(track.includes("private static boolean isDirectAudioUrl"));
assert.ok(track.includes("return isDirectAudioUrl(streamUrl) ? streamUrl : \"\";"));
assert.ok(track.includes('if ("apple_catalog".equals(source) || "youtube_music".equals(source)'));
assert.ok(track.includes('"shazam_chart".equals(source) || "official_url".equals(source)'));
assert.ok(track.includes("/stream?app_name=ARYANZZMusic"));
assert.ok(track.includes("mp3|m4a|aac|ogg|oga|opus|flac|wav"));
assert.ok(track.includes('"api.audius.co".equals(host)'));
assert.ok(main.includes('"api.audius.co".equals(host)'));
assert.ok(!track.includes("aryanzz-ytmusic://"));

assert.ok(openverse.includes("https://api.openverse.org/v1/audio/"));
assert.ok(openverse.includes("&category=music"));
assert.ok(openverse.includes("foreign_landing_url"));
assert.ok(openverse.includes("license_url"));
assert.ok(archive.includes("https://archive.org/advancedsearch.php"));
assert.ok(archive.includes("https://archive.org/metadata/"));
assert.ok(archive.includes("choosePlayableFile"));
assert.ok(archive.includes("archive.org/download/"));
assert.ok(archive.includes('!normalized.contains("/by-nc")'));
assert.ok(archive.includes('!normalized.contains("/by-nd")'));
assert.ok(wikimedia.includes("https://commons.wikimedia.org/w/api.php"));
assert.ok(wikimedia.includes("iiprop=url%7Cextmetadata"));
assert.ok(wikimedia.includes("isAudioFile"));
assert.ok(wikimedia.includes("creativecommons.org/licenses/by/"));

assert.ok(lyrics.includes("https://lrclib.net/api/"));
assert.ok(lyrics.includes('BASE_URL + "search?q="'));
assert.ok(lyrics.includes("track_name="));
assert.ok(lyrics.includes("artist_name="));
assert.ok(lyrics.includes("duration="));
assert.ok(lyrics.includes("parseSyncedLyrics"));
assert.ok(lyrics.includes("matchScore(track, item)"));
assert.ok(lyrics.includes("difference > 6L"));
assert.ok(lyrics.includes("artistUnknown"));
assert.ok(main.includes("LyricsSource.find"));
assert.ok(main.includes("requestLyrics(track)") && main.includes("updateNowLyrics")
  && main.includes("nowLyricsContainer"));

assert.ok(service.includes("extends MediaSessionService"));
assert.ok(service.includes("new MediaSession.Builder"));
assert.ok(service.includes("DefaultHttpDataSource.Factory"));
assert.ok(service.includes('setUserAgent("ARYANZZMusic/2.1 (Android in-app audio player)")'));
assert.ok(service.includes("setAllowCrossProtocolRedirects(true)"));
assert.ok(!service.includes("ResolvingDataSource") && !service.includes("resolveStream"));
assert.ok(main.includes("private final ExecutorService artworkIo = Executors.newFixedThreadPool(4)"));
assert.ok(main.includes("LruCache<String, Bitmap>"));
assert.ok(main.includes("safeArtworkHost(cleanAddress)"));
assert.ok(main.includes("artworkIo.shutdownNow()"));
assert.ok(main.includes("new Equalizer"));
assert.ok(main.includes("setShuffleModeEnabled"));
assert.ok(main.includes("REPEAT_MODE_ALL"));
assert.ok(main.includes("createPlaylist"));
assert.ok(main.includes("favorites"));

assert.ok(workflow.includes("Select automatic Android debug signing"));
assert.ok(workflow.includes("assembleDebug"));
assert.ok(workflow.includes("adb uninstall app.aryanzz.tube"));
assert.ok(!workflow.includes("ARYANZZ_ANDROID_KEYSTORE"));
assert.ok(!workflow.includes("ytmusic") && !workflow.includes("apple-music")
  && !workflow.includes("shazam-chart"));
assert.ok(workflow.includes("Probe Audius live catalogue and stream"));
assert.ok(workflow.includes("Probe Openverse openly licensed music catalogue"));
assert.ok(workflow.includes("Probe Internet Archive openly licensed audio catalogue"));
assert.ok(workflow.includes("Probe Wikimedia Commons openly licensed audio catalogue"));
assert.ok(workflow.includes("Probe LRCLIB exact and synchronized lyrics"));
assert.ok(workflow.includes('test "$VERSION_CODE" -gt 1109'));
assert.ok(workflow.includes("android-emulator-runner"));
assert.ok(workflow.includes("aryanzz-tube-1109.apk"));
assert.ok(workflow.includes("versionCode=1109"));
assert.ok(workflow.includes("Android 13 compatibility smoke test"));
assert.ok(workflow.includes("emulator-playback-smoke.py"));
assert.ok(workflow.includes("build-artifacts/audius-stream-url.txt"));
assert.ok(workflow.includes("aryanzz-music-playing.png"));

assert.ok(liveSmoke.includes('writeFileSync("build-artifacts/audius-stream-url.txt"'));
assert.ok(liveSmoke.includes('writeFileSync("build-artifacts/audius-track-meta.json"'));
assert.ok(playbackSmoke.includes("uiautomator"));
assert.ok(playbackSmoke.includes("Streaming URL"));
assert.ok(playbackSmoke.includes("Tambah audio langsung"));
assert.ok(playbackSmoke.includes("URL file audio langsung (MP3, M4A, OGG, FLAC, WAV)"));
assert.ok(playbackSmoke.includes("ARYANZZ_QA_SAMPLE"));
assert.ok(playbackSmoke.includes("PLAYING") && playbackSmoke.includes("position="));

for (const forbidden of ["READ_MEDIA_AUDIO","READ_MEDIA_VIDEO","READ_MEDIA_IMAGES",
  "READ_EXTERNAL_STORAGE","WRITE_EXTERNAL_STORAGE","CAMERA","RECORD_AUDIO",
  "READ_CONTACTS","ACCESS_FINE_LOCATION","ACCESS_COARSE_LOCATION"]) {
  assert.ok(!manifest.includes(forbidden), "Unexpected permission: " + forbidden);
}
assert.ok(worker.includes("aryanzz-(music|tube)-"));
assert.ok(worker.includes("aryanzz-music.apk"));
assert.ok(worker.includes("aryanzz-music-update.json"));
assert.ok(worker.includes("product,downloadUrl:pinned.href"));
assert.ok(worker.includes("range=\"bytes=0-0\""));
assert.ok(worker.includes("ARYANZZ_MUSIC_PUBLIC_RELEASE"));
assert.ok(wrangler.includes('ARYANZZ_MUSIC_PUBLIC_RELEASE = "true"'));
assert.ok(wrangler.includes('ARYANZZ_MUSIC_MIN_PUBLIC_VERSION = "200000"'));
assert.ok(wrangler.includes('ARYANZZ_MUSIC_PUBLIC_RELEASE = "false"'));

console.log("PASS ARYANZZ Music: direct-stream-only search, native playback, lyrics, local library, MediaSession, artwork, licensing and Android QA");
