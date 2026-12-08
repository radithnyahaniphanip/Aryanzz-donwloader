import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const base = new URL("../integrations/aryanzz-music/", import.meta.url);
const read = path => readFileSync(new URL(path, base), "utf8");
const gradle = read("app/build.gradle");
const manifest = read("app/src/main/AndroidManifest.xml");
const main = read("app/src/main/java/app/aryanzz/music/MainActivity.java");
const track = read("app/src/main/java/app/aryanzz/music/MusicTrack.java");
const service = read("app/src/main/java/app/aryanzz/music/MusicPlaybackService.java");
const youtube = read("app/src/main/java/app/aryanzz/music/YouTubeMusicSource.java");
const openverse = read("app/src/main/java/app/aryanzz/music/OpenverseSource.java");
const apple = read("app/src/main/java/app/aryanzz/music/AppleMusicSource.java");
const shazam = read("app/src/main/java/app/aryanzz/music/ShazamSource.java");
const archive = read("app/src/main/java/app/aryanzz/music/ArchiveSource.java");
const wikimedia = read("app/src/main/java/app/aryanzz/music/WikimediaSource.java");
const lyrics = read("app/src/main/java/app/aryanzz/music/LyricsSource.java");
const officialPlayer = read("app/src/main/java/app/aryanzz/music/InAppOfficialPlayerActivity.java");
const collection = read("app/src/main/java/app/aryanzz/music/MusicCollection.java");
const strings = read("app/src/main/res/values/strings.xml");
const workflow = readFileSync(new URL("../.github/workflows/aryanzz-music-android.yml", import.meta.url), "utf8");
const worker = readFileSync(new URL("../src/index.js", import.meta.url), "utf8");
const wrangler = readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8");
const youtubePlayback = readFileSync(new URL("../tests/ytmusic-playback-live-smoke.mjs", import.meta.url), "utf8");
const liveSmoke = readFileSync(new URL("../tests/aryanzz-music-live-smoke.mjs", import.meta.url), "utf8");
const playbackSmoke = read("scripts/emulator-playback-smoke.py");

assert.ok(strings.includes("ARYANZZ Music"));
assert.ok(main.includes("Color.rgb(20, 19, 18)"));
assert.ok(main.includes("Color.rgb(195, 107, 73)"));
assert.ok(main.includes("WELCOME TO YOUR MUSIC SPACE"));
assert.ok(main.includes("Musik favoritmu,\\ndalam satu tempat."));
assert.ok(main.includes("YOUR SOUND, YOUR SPACE"));
assert.ok(main.includes('{"⌂", "Beranda", "home"}'));
assert.ok(main.includes('{"⌕", "Cari", "search"}'));
assert.ok(main.includes('{"▤", "Pustaka", "library"}'));
assert.ok(!main.includes("PURPLE"));
assert.ok(!main.includes('case "profile"'));
assert.ok(gradle.includes('namespace "app.aryanzz.music"'));
assert.ok(gradle.includes('applicationId "app.aryanzz.tube"'));
assert.ok(gradle.includes("media3-session"));
assert.ok(!gradle.includes("ARYANZZ_ANDROID_KEYSTORE")
  && !gradle.includes("signingConfig signingConfigs.release"),
  "ARYANZZ Music builds must use automatic Android debug signing without a custom keystore.");
assert.ok(gradle.includes("200000 + ciRunNumber")
  && gradle.includes("versionName \"2.0.${ciRunNumber}\""));
assert.ok(manifest.includes("FOREGROUND_SERVICE_MEDIA_PLAYBACK"));
assert.ok(manifest.includes("MODIFY_AUDIO_SETTINGS"));
assert.ok(!manifest.includes("POST_NOTIFICATIONS"));
assert.ok(manifest.includes(".MusicPlaybackService"));
assert.ok(manifest.includes(".InAppOfficialPlayerActivity") && officialPlayer.includes("WebView"),
  "Official provider pages must load in ARYANZZ's in-app player.");
assert.ok(service.includes("extends MediaSessionService"));
assert.ok(service.includes("new MediaSession.Builder"));
assert.ok(service.includes("DefaultHttpDataSource.Factory"));
assert.ok(service.includes('setUserAgent("ARYANZZMusic/2.1 (Android in-app audio player)")'));
assert.ok(main.includes("ACTION_OPEN_DOCUMENT"));
assert.ok(main.includes("takePersistableUriPermission"));
assert.ok(main.includes("https://api.audius.co/v1"));
assert.ok(main.includes("YouTubeMusicSource.searchCatalog"));
assert.ok(main.includes("OpenverseSource.search"));
assert.ok(main.includes("ArchiveSource.search"));
assert.ok(main.includes("WikimediaSource.search"));
assert.ok(main.includes("addInAppStreamingInfo(view)"));
assert.ok(main.includes("private void addInAppStreamingInfo"));
assert.ok(main.includes('boolean providerPage = !isLikelyDirectAudioUrl(address)')
  && main.includes("private boolean isLikelyDirectAudioUrl")
  && main.includes('else if ("official_url".equals(track.source))')
  && main.includes("URL audio / tautan layanan musik HTTPS")
  && main.includes('return "Pemutar resmi";'),
  "User-added direct audio must use Media3 while music-service pages must use an official player inside ARYANZZ.");
assert.ok(track.includes('"official_url".equals(source)')
  && track.includes('"apple_catalog".equals(source)'),
  "Official provider web pages must never be passed to the native Media3 audio queue.");
assert.ok(!main.includes("addExternalProviderSearch"));
assert.ok(main.includes("addOfficialProviderSearch(view)")
  && main.includes("private void addOfficialProviderSearch")
  && main.includes('openOfficialUrl(address, provider[0] + " · " + query')
  && main.includes("open.spotify.com/search/")
  && main.includes("soundcloud.com/search/sounds")
  && main.includes("music.amazon.com/search/")
  && main.includes("listen.tidal.com/search"),
  "Major provider searches must open inside the ARYANZZ official player, not an external browser.");
assert.ok(main.includes("Wikimedia Commons"));
assert.ok(main.includes("Wikimedia · Openverse"));
assert.ok(main.includes("LyricsSource.find"));
assert.ok(main.includes("parseSyncedLyrics"));
assert.ok(main.includes("requestLyrics(track)") && main.includes("updateNowLyrics")
  && main.includes("nowLyricsContainer"),
  "Lyrics must load automatically in the now-playing screen and sync to native playback.");
assert.ok(officialPlayer.includes("EXTRA_SHOW_LYRICS")
  && officialPlayer.includes("Lirik tersinkronisasi tersedia")
  && officialPlayer.includes("LyricsSource.find"),
  "Official-provider playback must show matching lyrics, with the sync limitation stated clearly.");
assert.ok(main.includes("findSameTitleCommonsTrack"));
assert.ok(main.includes('"wikimedia_commons"'));
assert.ok(main.includes("completedSources.incrementAndGet() >= 5"));
assert.ok(main.includes("completedSources[0] >= 6"));
assert.ok(wikimedia.includes("commons.wikimedia.org/w/api.php"));
assert.ok(wikimedia.includes("iiprop=url%7Cextmetadata"));
assert.ok(wikimedia.includes("creativecommons.org/licenses/by/"));
assert.ok(wikimedia.includes("commons.wikimedia.org/?curid="));
assert.ok(wikimedia.includes("isAudioFile"));
assert.ok(lyrics.includes("https://lrclib.net/api/"));
assert.ok(lyrics.includes("track_name="));
assert.ok(lyrics.includes("artist_name="));
assert.ok(lyrics.includes("duration="));
assert.ok(lyrics.includes("parseSyncedLyrics"));
assert.ok(lyrics.includes("matchScore(track, item)"));
assert.ok(lyrics.includes("candidateArtist.isEmpty()"));
assert.ok(lyrics.includes("difference > 6L"));
assert.ok(lyrics.includes("artistUnknown"), "Lyrics matching must reject ambiguous title-only matches.");
assert.ok(main.includes("Integer.compare(playbackPriority(left), playbackPriority(right))"));
assert.ok(main.includes("PUTAR LANGSUNG DI ARYANZZ"));
assert.ok(main.includes("CARI STREAM LANGSUNG DI ARYANZZ")
  && !main.includes("PREVIEW 30 DETIK"),
  "Catalogue-only commercial tracks must search for a full-length stream and never present Apple's short preview as the primary player.");
assert.ok(main.includes("KATALOG · AUDIO TIDAK TERSEDIA"));
assert.ok(archive.includes('!normalized.contains("/by-nd")'));
assert.ok(main.includes("findSameTitleArchiveTrack"));
assert.ok(main.includes("findSameTitleCommonsTrack"));
assert.ok(main.includes("WikimediaSource.search(") && main.includes('failedTrack.title + " " + failedTrack.artist, 10'));
assert.ok(main.includes("ArchiveSource.search(\n                            failedTrack.title +"));
assert.ok(main.includes("ViewCompat.setOnApplyWindowInsetsListener(root"));
assert.ok(main.includes("WindowCompat.setDecorFitsSystemWindows(getWindow(), false)"));
assert.ok(main.includes("WindowInsetsCompat.Type.systemBars()"));
assert.ok(main.includes("Lagu chart ditemukan, tetapi sumber audio yang dapat diputar belum tersedia. Tidak dialihkan ke website."));
assert.ok(main.includes('"internet_archive"'));
assert.ok(archive.includes("https://archive.org/advancedsearch.php"));
assert.ok(archive.includes("https://archive.org/metadata/"));
assert.ok(archive.includes("licenseurl:http*"));
assert.ok(archive.includes("creativecommons.org"));
assert.ok(archive.includes('!normalized.contains("/by-nc")'));
assert.ok(archive.includes("archive.org/download/"));
assert.ok(archive.includes("choosePlayableFile"));
assert.ok(main.includes("AppleMusicSource.search"));
assert.ok(main.includes("playFullLengthAlternative(track)")
  && main.includes("findDirectStreamAlternative")
  && main.includes("durationCompatible(original, candidate)")
  && main.includes("Direct Audius match search failed")
  && main.includes("Direct Openverse match search failed")
  && main.includes("Direct Internet Archive match search failed")
  && main.includes("Direct Wikimedia Commons match search failed")
  && main.includes("private final ExecutorService playbackLookupIo = Executors.newFixedThreadPool(3)")
  && main.includes("playbackLookupIo.shutdownNow()")
  && main.includes("playbackLookupGeneration"),
 "Apple, YouTube and chart selections must search exact direct streams across all supported sources without blocking catalogue search or allowing stale lookups to override the latest tap.");
assert.ok(track.includes('"apple_catalog".equals(source) || "youtube_music".equals(source)')
  && track.includes('"shazam_chart".equals(source)')
  && track.includes("if (\"audius\".equals(source))")
  && track.includes("isHttpsUrl(streamUrl)"),
 "Commercial catalogue metadata and legacy preview URLs must never be passed to the native audio player.");
assert.ok(apple.includes('item.optLong("trackTimeMillis", 0L)')
  && !apple.includes('optString("previewUrl", "")')
  && !apple.includes("preview 30 detik"),
 "Apple catalogue duration metadata must remain full-length while short preview URLs are excluded from in-app playback.");
assert.ok(apple.includes('item.optLong("trackTimeMillis", 0L)')&&!apple.includes("previewUrl.isEmpty() ? item.optLong"),
 "Lyrics matching must use the full Apple track duration, not the 30-second preview length.");
assert.ok(main.includes("openOfficialPlayer(catalogueTrack)")
  && !main.includes('dialog.setPositiveButton("Buka di ARYANZZ"')
  && main.includes("Tautan sumber: ")
  && main.includes("boolean officialPlayerAvailable = InAppOfficialPlayerActivity.supportsTrack(")
  && main.includes("Pemutar resmi tersedia di dalam ARYANZZ.")
  && main.includes('"official_url".equals(track.source)'),
 "Catalogue-only rows must use an in-app player fallback, while user-added provider links must be reported as playable through their official in-app player.");
assert.ok(main.includes("ShazamSource.discoverCharts"));
assert.ok(main.includes("resolveShazamChartTrack"));
assert.ok(main.includes("activityDestroyed"));
assert.ok(main.includes("RejectedExecutionException"));
assert.ok(main.includes("if (activityDestroyed || isFinishing() || isDestroyed() || pageHost == null) return;"));
assert.ok(main.includes("Charts Musik Indonesia"));
assert.ok(main.includes('return "Apple Music";'));
assert.ok(main.includes('return "Shazam Charts";'));
assert.ok(apple.includes("https://itunes.apple.com/search"));
assert.ok(apple.includes("&entity=song&country="));
assert.ok(apple.includes('"apple_catalog"'));
assert.ok(apple.includes("trackViewUrl"));
assert.ok(shazam.includes("https://www.shazam.com/services/charts/csv/top-200/indonesia/"));
assert.ok(shazam.includes("https://www.shazam.com/services/charts/csv/top-200/world/"));
assert.ok(shazam.includes("parseCsv"));
assert.ok(shazam.includes("AppleMusicSource.topCharts"));
assert.ok(shazam.includes("X-Shazam-Platform"));
assert.ok(apple.includes("https://rss.marketingtools.apple.com/api/v2/id/music/most-played/50/songs.json"));
assert.ok(apple.includes("Apple Music Top 50 Indonesia"));
assert.ok(apple.includes('item.optJSONObject("artwork")')
  && apple.includes('artworkObject.optString("url"'),
  "Apple RSS artwork must be read from its nested artwork.url field.");
assert.ok(shazam.includes("mergeAppleArtwork") && shazam.includes("findAppleMatch"),
  "Shazam chart entries should be enriched with exact Apple chart artwork matches.");
assert.ok(officialPlayer.includes("youtube-nocookie.com/embed/")
  && officialPlayer.includes("?autoplay=1&playsinline=1&controls=1&rel=0")
  && officialPlayer.includes("embed.music.apple.com")
  && officialPlayer.includes("https://open.spotify.com/embed/")
  && officialPlayer.includes("w.soundcloud.com/player/")
  && officialPlayer.includes("widget.deezer.com/widget/")
  && officialPlayer.includes("https://embed.tidal.com/")
  && officialPlayer.includes("mixcloud.com/widget/iframe/")
  && officialPlayer.includes("audiomack.com/embed/song/")
  && officialPlayer.includes('"youtu.be"')
  && officialPlayer.includes('"spotify.link"')
  && officialPlayer.includes("isOfficialMusicHost")
  && officialPlayer.includes("embeddedPlayerForNavigation")
  && officialPlayer.includes("request.isForMainFrame()")
  && officialPlayer.includes("view.loadUrl(embed)")
  && officialPlayer.includes("setMediaPlaybackRequiresUserGesture(false)")
  && officialPlayer.includes("setAcceptThirdPartyCookies(webView, true)")
  && officialPlayer.includes("isAllowedUrl")
  && officialPlayer.includes("CookieManager"),
  "Official YouTube, Apple, Spotify, SoundCloud, Deezer, Tidal, Mixcloud and Audiomack players must be routed inside ARYANZZ.");
assert.ok(main.includes("addOpenverseSourceFilters"));
assert.ok(main.includes("Jamendo"));
assert.ok(main.includes("Freesound"));
assert.ok(main.includes("Wikimedia"));
assert.ok(openverse.includes("&source="));
assert.ok(main.includes("findSameTitleOpenverseTrack"));
assert.ok(main.includes("showLicenseInfo"));
assert.ok(main.includes('return "Openverse";'));
assert.ok(openverse.includes("https://api.openverse.org/v1/audio/"));
assert.ok(openverse.includes("&category=music"));
assert.ok(openverse.includes("foreign_landing_url"));
assert.ok(openverse.includes("license_url"));
assert.ok(openverse.includes("attribution"));
assert.ok(track.includes("public final String provider"));
assert.ok(track.includes("public final String licenseUrl"));
assert.ok(main.includes("YouTubeMusicSource.getCollectionTracks"));
assert.ok(main.includes("addCollectionRows"));
assert.ok(main.includes("openCollection"));
assert.ok(collection.includes("browseId"));
assert.ok(youtube.includes("public static CatalogResults searchCatalog"));
assert.ok(youtube.includes("public static List<MusicTrack> getCollectionTracks"));
assert.ok(youtube.includes("MPRE"));
assert.ok(youtube.includes("youtube.com/playlist?list="));
assert.ok(main.includes("YouTubeMusicSource.trending()"));
assert.ok(main.includes("FROM THE CATALOGUE"));
assert.ok(main.includes("↻  Coba lagi"));
assert.ok(main.includes("Katalog belum dapat dimuat. Periksa koneksi internet lalu coba lagi."));
assert.ok(main.includes("Musik populer"));
assert.ok(main.includes("publishTrending"));
assert.ok(main.includes("publishSearchResults"));
assert.ok(main.includes("lagu populer Indonesia"));
assert.ok(main.includes("handleYouTubePlaybackFallback"));
const fallbackHandler = main.slice(main.indexOf("private void handleYouTubePlaybackFallback"), main.indexOf("private MusicTrack findSameTitleAudiusTrack"));
assert.ok(fallbackHandler.includes("activityDestroyed || isFinishing() || isDestroyed()"), "Playback fallback must not update a destroyed Activity.");
assert.ok(fallbackHandler.includes("RejectedExecutionException"), "Playback fallback must handle executor shutdown races without crashing.");
assert.ok(main.includes("findSameTitleAudiusTrack"));
assert.ok(main.includes("private final ExecutorService searchIo = Executors.newFixedThreadPool(6)"), "Interactive catalogue searches need their own bounded executor so they are not queued behind trending requests.");
assert.ok(main.includes("private final List<Future<?>> searchTasks = new ArrayList<>()"), "Search requests must be tracked so stale work can be cancelled.");
assert.ok(main.includes("cancelSearchTasks();") && main.includes("searchTasks.add(searchIo.submit("), "Starting a new search must cancel previous provider requests.");
assert.ok(main.includes("final String sourceFilter = openverseSourceFilter"), "Each search must use the source filter captured when it started.");
assert.ok(main.includes("refreshCurrentPagePreservingScroll()"), "Incremental provider results must not reset the user's scroll position.");
assert.ok(main.includes("if (activityDestroyed || isFinishing() || isDestroyed()) return;"), "Asynchronous UI callbacks must not update a destroyed Activity.");
assert.ok(main.includes("playbackFallbackAttempted.remove(track.key())"), "A deliberate manual retry must be allowed after an earlier playback fallback attempt.");
assert.ok(main.includes("searchIo.shutdownNow()"), "Search executor must stop with the Activity lifecycle.");
assert.ok(main.includes("normalizeTrackTitle"));
assert.ok(main.includes('sourceLabel(fallback.source)'));
assert.ok(main.includes("Memutar versi yang cocok dari "));
assert.ok(main.includes("Info sumber katalog"));
assert.ok(main.includes('details.append("\\nLisensi: ").append(track.license)'), "Track source details must expose the supplied license.");
assert.ok(main.includes('details.append("\\nAtribusi: ").append(track.attribution)'), "Track source details must expose required attribution.");
assert.ok(main.includes('details.append("\\nTautan lisensi: ").append(track.licenseUrl)'), "Track source details must expose the license URL.");
assert.ok(main.includes("ARYANZZ mempertahankan informasi lisensi dan atribusi"), "Copyright messaging must distinguish catalogue metadata from ownership.");
assert.ok(main.includes("Tautan sumber: "), "Source reference URL must remain visible for provenance.");
assert.ok(main.includes("Katalog saja — audio tidak tersedia untuk diputar."), "Catalogue-only tracks must be clearly distinguished from playable audio.");
assert.ok(main.includes("showTrackSourceInfo"));
assert.ok(main.includes("ⓘ Info"));
assert.ok(!main.includes("Intent.ACTION_VIEW")
  && main.includes("addInAppStreamingInfo(view)")
  && main.includes("InAppOfficialPlayerActivity.EXTRA_URL"),
  "Music playback and official provider fallbacks must stay inside ARYANZZ rather than launch an external browser.");
assert.ok(!main.includes("openTrackSource("),"Provider handoff must remain explicit in the source-info dialog, not silently launch an app on tap");
assert.ok(main.includes("source.setOnClickListener(v -> showTrackSourceInfo(currentTrack))"));
assert.ok(main.includes('playbackLabel = "CARI STREAM LANGSUNG DI ARYANZZ"')
  && main.includes("playFullLengthAlternative(track)")
  && main.includes("InAppOfficialPlayerActivity.supportsTrack(catalogueTrack.source"),
  "YouTube and Apple catalogue entries must search direct in-app audio first and keep the official fallback inside ARYANZZ.");
assert.ok(main.includes("Membuka pemutar resmi di dalam ARYANZZ")
  || main.includes("Pemutar resmi dibuka di dalam ARYANZZ"),
  "Catalogue-only results must explain the in-app official full-playback route");
assert.ok(youtube.includes("/youtubei/v1/search"));
assert.ok(youtube.includes("/youtubei/v1/browse"));
assert.ok(!youtube.includes("/youtubei/v1/player")&&!youtube.includes("googlevideo.com")
  &&!youtube.includes("racyCheckOk")&&!youtube.includes("signatureCipher"),
  "YouTube Music integration must not extract audio streams or bypass provider playback controls.");
assert.ok(track.includes('return isHttpsUrl(streamUrl) ? streamUrl : "";')
  && track.includes("hasAllowedLocalScheme(streamUrl)")
  && !track.includes("aryanzz-ytmusic://"),
  "The native player may only receive explicit provider-validated audio URLs or local document URIs.");
assert.ok(!service.includes("ResolvingDataSource")&&!service.includes("resolveStream"));
assert.ok(youtube.includes("?alt=json"));
assert.ok(youtube.includes("currentWebVersion"));
assert.ok(youtube.includes("musicResponsiveListItemRenderer"));
assert.ok(!track.includes("aryanzz-ytmusic://")&&!service.includes("aryanzz-ytmusic"),
  "No custom YouTube audio scheme may enter the Media3 playback service.");
assert.ok(main.includes("showTrackSourceInfo(failedTrack)") && main.includes("Online music playback failed for ") &&
 main.includes("ARYANZZ tetap di dalam aplikasi"), "If playback fails and no alternative matches, show an in-app notice rather than opening an external music app.");
assert.ok(main.includes("private final ExecutorService artworkIo = Executors.newFixedThreadPool(4)") && main.includes("LruCache<String, Bitmap>") && main.includes("artworkCache.put(cleanAddress, result)"), "Artwork downloads must not queue behind catalogue requests and should use an in-memory cache.");
assert.ok(main.includes("safeArtworkHost(cleanAddress)") && main.includes("getResponseCode()") && main.includes("image/webp,image/png,image/jpeg"), "Artwork requests must use provider-friendly image headers and report failed hosts.");
assert.ok(main.includes("artworkIo.shutdownNow()"), "Artwork requests must stop with the Activity lifecycle.");
assert.ok(main.includes("artworkIo = Executors.newFixedThreadPool(4)") && main.includes("LruCache<String, Bitmap>") && main.includes("artworkCache.put(cleanAddress, result)"));
assert.ok(main.includes("safeArtworkHost(cleanAddress)") && main.includes("getResponseCode()") && main.includes("image/webp,image/png,image/jpeg"));
assert.ok(main.includes("artworkIo.shutdownNow()"), "Artwork requests must be stopped with the Activity lifecycle.");
assert.ok(service.includes("DefaultDataSource.Factory")&&!service.includes("ResolvingDataSource")
  &&!service.includes("resolveStream"), "The Media3 service must play only explicit, authorized stream URLs.");
assert.ok(!service.includes("aryanzz-ytmusic")&&!track.includes("aryanzz-ytmusic://"),
  "No custom YouTube extraction scheme may enter the playback pipeline.");
assert.ok(gradle.includes("media3-exoplayer")
  && gradle.includes("media3-exoplayer-hls")
  && gradle.includes("media3-exoplayer-dash")
  && gradle.includes("media3-session"),
  "The native Media3 player must include file, HLS and DASH streaming support.");
assert.ok(workflow.includes("Select automatic Android debug signing")
  && workflow.includes("assembleDebug")
  && workflow.includes("adb uninstall app.aryanzz.tube")
  && !workflow.includes("ARYANZZ_ANDROID_KEYSTORE")
  && !workflow.includes("assembleRelease"),
  "CI must build with automatic debug signing and clean-install when the previous app uses another signing certificate.");
assert.ok(main.includes("/tracks/trending?limit="));
assert.ok(main.includes("/tracks/search?query="));
assert.ok(lyrics.includes('BASE_URL + "search?q="'));
assert.ok(main.includes("new Equalizer"));
assert.ok(main.includes("setShuffleModeEnabled"));
assert.ok(main.includes("REPEAT_MODE_ALL"));
assert.ok(main.includes("createPlaylist"));
assert.ok(main.includes("favorites"));
assert.ok(track.includes("/stream?app_name=ARYANZZMusic"));
assert.ok(workflow.includes("assembleDebug"));
assert.ok(workflow.includes("aryanzz-music-live-smoke.mjs"));
assert.ok(workflow.includes("apple-music-live-smoke.mjs"));
assert.ok(workflow.includes("shazam-chart-live-smoke.mjs"));
assert.ok(workflow.includes('test "$VERSION_CODE" -gt 1109'));
assert.ok(!workflow.includes("ARYANZZ_ANDROID_KEYSTORE_BASE64")
  && workflow.includes('echo "ARYANZZ_BUILD_VARIANT=debug" >> "$GITHUB_ENV"'));
assert.ok(workflow.includes("ARYANZZ_BUILD_VARIANT"));
assert.ok(workflow.includes("android-emulator-runner"));
assert.ok(workflow.includes("build-artifacts/logcat.txt"));
assert.ok(workflow.includes("app.aryanzz.music.MainActivity"));
assert.ok(workflow.includes("adb shell pidof app.aryanzz.tube > build-artifacts/app-pid.txt"));
assert.ok(workflow.includes("aryanzz-tube-1109.apk"));
assert.ok(workflow.includes("versionCode=1109"));
assert.ok(workflow.includes("versionCode=200"));
assert.ok(workflow.includes("! grep -E 'FATAL EXCEPTION"));
assert.ok(workflow.includes("aryanzz-music-home.png"));
assert.ok(liveSmoke.includes('writeFileSync("build-artifacts/audius-stream-url.txt"') && liveSmoke.includes('writeFileSync("build-artifacts/audius-track-meta.json"'), "The live Audius probe must hand a verified stream to the emulator playback test.");
assert.ok(playbackSmoke.includes("uiautomator") && playbackSmoke.includes("Streaming URL") && playbackSmoke.includes("ARYANZZ_QA_SAMPLE"));
assert.ok(playbackSmoke.includes("recover_launcher_anr")&&playbackSmoke.includes("Pixel Launcher isn't responding")&&playbackSmoke.includes('text_fragment="Wait"'),
 "The emulator playback test must recover a launcher ANR overlay without masking ARYANZZ app crashes.");
assert.ok(playbackSmoke.includes("PLAYING\\(3\\)") && playbackSmoke.includes("position=") && playbackSmoke.includes("media_session"));
assert.ok(workflow.includes("emulator-playback-smoke.py") && workflow.includes("build-artifacts/audius-stream-url.txt") && workflow.includes("aryanzz-music-playing.png"));
for (const forbidden of ["READ_MEDIA_AUDIO","READ_MEDIA_VIDEO","READ_MEDIA_IMAGES","READ_EXTERNAL_STORAGE","WRITE_EXTERNAL_STORAGE","CAMERA","RECORD_AUDIO","READ_CONTACTS","ACCESS_FINE_LOCATION"]) {
  assert.ok(!manifest.includes(forbidden), "Unexpected permission: " + forbidden);
}
assert.ok(main.includes('"Spotify", "https://open.spotify.com/search/"')
  && main.includes("addOfficialProviderSearch(view)"));
assert.ok(officialPlayer.includes("https://open.spotify.com/embed/")
  && officialPlayer.includes("embeddedPlayerForNavigation"));
assert.ok(main.includes("openOfficialUrl") && main.includes("openOfficialPlayer")
  && !main.includes("Intent.ACTION_VIEW"),
  "Provider search and playback handoffs must stay inside ARYANZZ, never an external browser.");
assert.ok(main.includes("Uri.parse(address)"));
assert.ok(track.includes("private String inferredMimeType(String address)")
  && track.includes('return "audio/mpeg";')
  && track.includes('return "audio/mp4";')
  && track.includes("builder.setMimeType(mimeType)"),
  "Native Media3 playback must infer common audio MIME types so direct streams from each source can play in-app.");
assert.ok(track.includes('"openverse".equals(source)')
  && track.includes('"internet_archive".equals(source)')
  && track.includes('"wikimedia_commons".equals(source)')
  && track.includes('"url".equals(source)')
  && track.includes("isHttpsUrl(streamUrl)"),
  "Only provider-validated HTTPS audio URLs may enter the online native player.");
assert.ok(service.includes("setAllowCrossProtocolRedirects(true)")
  && service.includes('"Accept", "audio/*,application/octet-stream;q=0.9,*/*;q=0.8"'),
  "The in-app player must support provider CDN redirects and audio response headers.");
assert.ok(workflow.includes("internet-archive-live-smoke.mjs"));
assert.ok(workflow.includes("wikimedia-live-smoke.mjs"));
assert.ok(workflow.includes("lyrics-live-smoke.mjs"));
assert.ok(youtubePlayback.includes("official playback handoff")&&youtubePlayback.includes("direct stream extraction is disabled"),
 "YouTube Music live smoke must validate the official provider handoff rather than probe private stream endpoints.");
assert.ok(workflow.includes("adb reconnect device"));
assert.ok(workflow.includes("adb shell pidof app.aryanzz.tube > build-artifacts/app-pid.txt"));
assert.ok(workflow.includes("push:\n    branches: [main, 'feature/aryanzz-music-*', 'aryanzz-music-3-playback-first']"), "Music QA should run on main, Music feature branches, and the playback-first rebuild branch.");
assert.ok(!workflow.includes("\n  pull_request:"), "Feature Music QA must not duplicate the same branch run through both push and pull_request events.");
assert.ok(workflow.includes("group: aryanzz-music-${{ github.ref_name }}-${{ github.event_name }}"), "Manual and push Music QA jobs must not cancel each other through a shared concurrency key.");
assert.ok(worker.includes("aryanzz-(music|tube)-") && worker.includes("aryanzz-music.apk") && worker.includes("aryanzz-music-update.json") && worker.includes("product,downloadUrl:pinned.href"), "Worker update manifest must resolve Music and legacy Tube tags to their correct signed APK assets.");
assert.ok(worker.includes('method:isHead?"GET":request.method') && worker.includes('range="bytes=0-0"') && worker.includes("content-range"), "APK HEAD checks must safely probe GitHub release assets with a one-byte GET and validate the full file size.");
assert.ok(worker.includes("ARYANZZ_MUSIC_PUBLIC_RELEASE") && worker.includes("ARYANZZ_MUSIC_MIN_PUBLIC_VERSION") && worker.includes("taggedResponse.ok") && worker.includes("asset?.digest"), "Music public downloads require a product-specific release gate and SHA-256 metadata.");
assert.ok(wrangler.includes('ARYANZZ_MUSIC_PUBLIC_RELEASE = "true"') && wrangler.includes('ARYANZZ_MUSIC_MIN_PUBLIC_VERSION = "200000"') && wrangler.includes('ARYANZZ_MUSIC_PUBLIC_RELEASE = "false"'), "Production and preview Music release gates must be separate.");
console.log("PASS ARYANZZ Music: app identity, multi-source catalogues, Audius in-emulator playback, synced lyrics, local library, MediaSession, playlists, favorites, artwork cache, equalizer and privacy checks");
