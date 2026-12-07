import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const base = new URL("../integrations/aryanzz-music/", import.meta.url);
const read = path => readFileSync(new URL(path, base), "utf8");
const gradle = read("app/build.gradle");
const manifest = read("app/src/main/AndroidManifest.xml");
const main = read("app/src/main/java/app/aryanzz/music/MainActivity.java");
const genreBlock = main.match(/String\\[\\]\\[\\] genres = \\{([\\s\\S]*?)\\n        };\\s*\\n        int\\[\\] genreColors = \\{([\\s\\S]*?)\\n        };/);
assert.ok(genreBlock, "Home page genre labels and colors must be declared together.");
const genreCount = (genreBlock[1].match(/\\{\\s*"/g) || []).length;
const genreColorCount = (genreBlock[2].match(/Color\\.rgb\\(/g) || []).length;
assert.ok(genreColorCount >= genreCount,
  "Every home page genre tile needs a matching color (" + genreCount + " genres, " + genreColorCount + " colors).");

const track = read("app/src/main/java/app/aryanzz/music/MusicTrack.java");
const artwork = read("app/src/main/java/app/aryanzz/music/MusicArtwork.java");
const service = read("app/src/main/java/app/aryanzz/music/MusicPlaybackService.java");
const openverse = read("app/src/main/java/app/aryanzz/music/OpenverseSource.java");
const archive = read("app/src/main/java/app/aryanzz/music/ArchiveSource.java");
const archiveLive = readFileSync(new URL("../tests/internet-archive-live-smoke.mjs", import.meta.url), "utf8");
const wikimedia = read("app/src/main/java/app/aryanzz/music/WikimediaSource.java");
const youtube = read("app/src/main/java/app/aryanzz/music/YouTubeMusicSource.java");
const apple = read("app/src/main/java/app/aryanzz/music/AppleMusicSource.java");
const shazam = read("app/src/main/java/app/aryanzz/music/ShazamSource.java");
const collection = read("app/src/main/java/app/aryanzz/music/MusicCollection.java");
const lyrics = read("app/src/main/java/app/aryanzz/music/LyricsSource.java");
const audioCapture = read("app/src/main/java/app/aryanzz/music/MusicAudioCaptureProcessor.java");
const updateManager = read("app/src/main/java/app/aryanzz/music/MusicUpdateManager.java");
const aiLyrics = readFileSync(new URL("../src/music-ai-lyrics.js", import.meta.url), "utf8");
const aiLyricsSmoke = readFileSync(new URL("../tests/music-ai-lyrics-smoke.mjs", import.meta.url), "utf8");
const aiLyricsSecuritySmoke = readFileSync(new URL("../tests/music-ai-lyrics-security-smoke.mjs", import.meta.url), "utf8");
const providerRegistry = read("app/src/main/java/app/aryanzz/music/ProviderPlaybackRegistry.java");
const workflow = readFileSync(new URL("../.github/workflows/aryanzz-music-android.yml", import.meta.url), "utf8");
const updateLiveSmoke = readFileSync(new URL("../tests/aryanzz-music-update-live-smoke.mjs", import.meta.url), "utf8");
const worker = readFileSync(new URL("../src/index.js", import.meta.url), "utf8");
const wrangler = readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8");
const playbackSmoke = read("scripts/emulator-playback-smoke.py");

assert.ok(gradle.includes('namespace "app.aryanzz.music"'));
assert.ok(gradle.includes('applicationId "app.aryanzz.tube"'));
assert.ok(gradle.includes('project.findProperty("musicApiBaseUrl")')
  && gradle.includes('buildConfigField "String", "MUSIC_API_BASE_URL"'),
  "The Music APK must support a build-time HTTPS API origin for isolated QA.");
assert.ok(gradle.includes("media3-exoplayer") && gradle.includes("media3-session"));
assert.ok(manifest.includes("FOREGROUND_SERVICE_MEDIA_PLAYBACK"));
assert.ok(manifest.includes(".MusicPlaybackService"));
assert.ok(manifest.includes("REQUEST_INSTALL_PACKAGES") && manifest.includes("FileProvider"));
assert.ok(!manifest.includes("READ_MEDIA_AUDIO") && !manifest.includes("READ_EXTERNAL_STORAGE"));
assert.ok(service.includes("extends MediaSessionService"));
assert.ok(service.includes("new MediaSession.Builder"));
assert.ok(service.includes("DefaultHttpDataSource.Factory"));
assert.ok(service.includes("RetryRateLimitedLoadErrorPolicy") && service.includes("code == 429 || code == 503")
  && service.includes("setLoadErrorHandlingPolicy"), "Media3 must retry temporary provider rate limits before falling back.");
assert.ok(wikimedia.includes("CACHE_TTL_MS") && wikimedia.includes("REQUEST_INTERVAL_MS")
  && wikimedia.includes("backoffUntilMs") && wikimedia.includes("cleanMediaUrl"),
  "Wikimedia search must cache results, throttle requests and remove tracking parameters from media URLs.");
assert.ok(service.includes("setHandleAudioBecomingNoisy(true)"));
assert.ok(main.includes("WindowCompat.setDecorFitsSystemWindows(getWindow(), false)"));
assert.ok(main.includes('serifText("Beranda", 26, TEXT, false)'));
assert.ok(main.includes('private LinearLayout buildHistoryPage()'));
assert.ok(main.includes('new Dialog(this, android.R.style.Theme_Material_NoActionBar)'));
assert.ok(main.includes('Auralys · Burnt Orange'));
assert.ok(main.includes("loadAppearancePreferences();")
  && main.includes('prefs.getInt("ui_accent", ACCENT)')
  && main.includes('putBoolean("mini_waveform", miniWaveformEnabled)')
  && main.includes("playing && miniWaveformEnabled")
  && main.includes("grid_cell_size")
  && main.includes("display_scale_percent")
  && main.includes("show_auto_liked"),
  "Auralys appearance preferences must load before shell creation and persist across launches.");
assert.ok(main.includes('{"⌂", "Beranda", "home"}'));
assert.ok(main.includes('{"⌕", "Cari", "search"}'));
assert.ok(main.includes('{"▤", "Pustaka", "library"}'));
assert.ok(main.includes("scaleX(selected ? 1.035f : 1f)")
  && main.includes("new OvershootInterpolator(1.12f)"),
  "The selected bottom-navigation tab must animate when the active page changes.");

assert.ok(main.includes("private boolean isNativePlayableTrack(MusicTrack track)"));
assert.ok(main.includes("List<MediaItem> replacementQueue") && main.includes("controller.setMediaItems(replacementQueue, failedIndex, 0L)"),
  "A source fallback must preserve the rest of the user's playback queue.");
assert.ok(main.includes("showProviderIntegrationInfo"));
assert.ok(main.includes("ProviderPlaybackRegistry.playbackRequirement(track.source)"));
assert.ok(!main.includes('addProfileAction(view, "♫", "Layanan streaming"'),
  "The obsolete Layanan streaming settings row must be removed.");
assert.ok(main.includes("int artworkHeight = screenHeightDp < 720f ? 205 : 245"));
assert.ok(!main.includes("nowPlayingArtwork.animate") && !main.includes("artworkRotation"), "Keep album artwork still while audio visualizers animate.");
assert.ok(main.includes("private void animatePageTree(View view, int[] order, int depth)")
  && main.includes("new DecelerateInterpolator()")
  && main.includes("setStartDelay(delay)"),
  "Every Music page must use staggered fade-and-rise entrance animation.");
assert.ok(main.includes("private void installPressFeedback(View target)")
  && main.includes("MotionEvent.ACTION_DOWN")
  && main.includes("new OvershootInterpolator(1.15f)"),
  "Interactive Music controls must have tactile press/release motion.");
assert.ok(main.includes("private LinearLayout addStatusBadge(String label)")
  && main.includes("ambientAnimations.add(pulse)")
  && main.includes("startAmbientAnimations()"),
  "Home and Now Playing status badges must pulse using the selected accent color.");
assert.ok(main.includes("miniVisualizerAnimations")
  && main.includes("miniWaveform")
  && main.includes("syncAnimatorList(miniVisualizerAnimations, showMiniWave)"),
  "The mini-player must show an animated equalizer while audio is playing.");
assert.ok(main.includes("private void setArtworkBitmap(ImageView target, Bitmap bitmap)")
  && main.includes("private void pulseControl(View target)")
  && main.includes("setDuration(280L)"),
  "Artwork and playback-control state changes must animate smoothly.");
assert.ok(main.includes("lineView.animate()")
  && main.includes("selected ? 240L : 170L"),
  "Synchronized lyrics must animate the active line as playback progresses.");
assert.ok(main.includes("protected void onStart()")
  && main.includes("protected void onStop()")
  && main.includes("stopAmbientAnimations();")
  && main.includes("stopPlaybackAnimations();"),
  "Decorative animations must pause when the app leaves the foreground.");
assert.ok(main.includes("animateShellEntrance(header, 0L)")
  && main.includes("animateShellEntrance(bottomNav, 90L)")
  && main.includes("animateShellEntrance(miniPlayer, 0L)"),
  "The persistent app shell must animate into view.");
assert.ok(!main.includes("artworkRotation"), "The album artwork in Now Playing must remain still.");
assert.ok(providerRegistry.includes("YouTube Music"));
assert.ok(providerRegistry.includes("Jalur playback full-track resmi yang terpisah belum terintegrasi."));
assert.ok(providerRegistry.includes("Readiness.ACTIVE"));
assert.ok(providerRegistry.includes("Apple Music"));
assert.ok(providerRegistry.includes("SoundCloud"));
assert.ok(providerRegistry.includes("PlaybackMode.DISCOVERY_ONLY"));
assert.ok(!/new ProviderInfo\("soundcloud", "SoundCloud",\s*PlaybackMode\.OFFICIAL_EMBEDDED_PLAYER/.test(providerRegistry));
assert.ok(providerRegistry.includes("TIDAL"));
assert.ok(providerRegistry.includes("Deezer"));
assert.ok(providerRegistry.includes("Audius"));
assert.ok(providerRegistry.includes("OFFICIAL_EMBEDDED_PLAYER"));
assert.ok(providerRegistry.includes("OFFICIAL_PROVIDER_SDK"));
assert.ok(providerRegistry.includes("PARTNER_PLAYBACK_SDK"));
assert.ok(providerRegistry.includes("DEVELOPER_TOKEN_AND_USER_AUTH_REQUIRED"));
assert.ok(providerRegistry.includes("PARTNER_ACCESS_REQUIRED"));
assert.ok(providerRegistry.includes("METADATA_ONLY"));
assert.ok(main.includes('"audius".equals(source)'));
assert.ok(main.includes('"openverse".equals(source)'));
assert.ok(main.includes('"internet_archive".equals(source)'));
assert.ok(main.includes('"wikimedia_commons".equals(source)'));
assert.ok(main.includes('"url".equals(source)'));
assert.ok(main.includes('return "https".equals(scheme) && uri.getHost() != null;'));
assert.ok(main.includes("if (!isNativePlayableTrack(track)) {"),
  "Media3 must accept only direct native-playable audio streams.");
assert.ok(main.includes("if (!isNativePlayableTrack(item)) continue;"),
  "Metadata-only catalogue entries must never enter the native Media3 queue.");
assert.ok(main.includes("private boolean isDisplayableTrack(MusicTrack track)"));
assert.ok(main.includes("if (isNativePlayableTrack(track)) return true;"));
assert.ok(main.includes('"youtube_music".equals(track.source)')
  && main.includes('"apple_catalog".equals(track.source)'));
assert.ok(!main.includes("YouTubeMusicSource.searchCatalog"),
  "YouTube catalogue metadata must be listed as individual songs, not mixed collection results.");
assert.ok(main.includes("YouTubeMusicSource.searchSongs(query.trim(), 50)")
  && main.includes("AppleMusicSource.search(query.trim(), 50)"),
  "Search must include Indonesian YouTube Music and Apple Music catalogue results.");
assert.ok(main.includes("openDiscoveryTrack(track)")
  && main.includes("Intent.ACTION_VIEW"),
  "Metadata-only results must open their official provider and never masquerade as native streams.");
assert.ok(main.includes("ShazamSource.discoverCharts"));
assert.ok(shazam.includes("asDiscoveryTracks"));
assert.ok(shazam.includes('track.artworkUrl, "", "shazam_chart"'),
  "Apple Music chart metadata must never pass a preview URL into native playback.");
assert.ok(shazam.includes('match.artworkUrl, "", "shazam_chart"'),
  "Apple Music may enrich chart artwork only, not provide a playable stream.");
assert.ok(!main.includes("openOfficialPlayer(") && !main.includes("openProviderInApp("));
assert.ok(!main.includes("openCollection(") && !main.includes("YouTubeMusicSource.getCollectionTracks"),
  "Catalogue-only album and playlist links must not open provider pages.");
assert.ok(!manifest.includes(".InAppOfficialPlayerActivity"));
assert.ok(!manifest.includes(".YouTubeOfficialPlayerActivity"));
assert.ok(!main.includes("YouTubeOfficialPlayerActivity") && !main.includes("YouTubeOfficialSource.search"));
assert.ok(workflow.includes("Probe Apple Music catalogue"));
assert.ok(workflow.includes("Probe Shazam charts"));
assert.ok(!workflow.includes("Verify YouTube Music official in-app embedded playback"));
assert.ok(youtube.includes("never creates a") && youtube.includes("native Media3 playback queue"));
assert.ok(apple.includes("itunes.apple.com/search"));
assert.ok(shazam.includes("topIndonesia"));
assert.ok(collection.includes("youtube_music_"));
assert.ok(!main.includes("addExternalProviderSearch"), "External provider web-search chips must not appear in the music player flow.");
assert.ok(main.includes("private void searchAllSources(String query)"));
assert.ok(main.includes("fetchAudius(") && main.includes("OpenverseSource.search")
  && main.includes("ArchiveSource.search") && main.includes("WikimediaSource.search"));
assert.ok(main.includes("completedSources[0] >= 6"));
assert.ok(main.includes("if (completedSources[0] >= 6 && searchResults.isEmpty())"));
assert.ok(main.includes("Hasil musik & versi tersedia"));
assert.ok(main.includes("addSearchGenreChips(view)"));
assert.ok(main.includes('{"DJ Remix", "DJ remix"}'));
assert.ok(main.includes('{"DJ Set", "DJ set"}'));
assert.ok(main.includes('{"DJ Mashup", "DJ mashup"}'));
assert.ok(main.includes('{"DJ Indonesia", "DJ Indonesia remix"}'));
assert.ok(main.includes('{"Dangdut Remix", "dangdut remix"}'));
assert.ok(main.includes('{"Koplo", "dangdut koplo remix"}'));
assert.ok(main.includes('{"Funkot", "funkot remix"}'));
assert.ok(main.includes('{"Breakbeat", "breakbeat DJ mix"}'));
assert.ok(main.includes('{"Bass Boosted", "bass boosted DJ remix"}'));
assert.ok(main.includes('{"Nightcore", "nightcore remix"}'));
assert.ok(main.includes('{"Slowed + Reverb", "slowed reverb remix"}'));
assert.ok(main.includes('{"Sped Up", "sped up remix"}'));
assert.ok(main.includes('{"Phonk", "phonk remix"}'));
assert.ok(main.includes('{"EDM", "electronic dance music remix"}'));
assert.ok(main.includes('{"Deep House", "deep house DJ mix"}'));
assert.ok(main.includes('{"Techno", "techno DJ mix"}'));
assert.ok(main.includes('{"Hardstyle", "hardstyle DJ mix"}'));
assert.ok(main.includes('{"Drum & Bass", "drum and bass DJ mix"}'));
assert.ok(main.includes('{"Dubstep", "dubstep remix"}'));
assert.ok(main.includes('{"DJ Mashup", "DJ mashup"}'));
assert.ok(main.includes('serifText("Hasil musik & versi tersedia", 19, TEXT, true)')
  && main.includes("addSearchGenreChips(view)"),
  "The search screen must keep native-playable results and genre discovery visible.");
assert.ok(main.includes('if (searchQuery.isEmpty()) {'));
assert.ok(main.includes('Pilih genre di atas atau cari judul lagu, artis, DJ, atau remix.'));
assert.ok(main.includes('searchGeneration++;'));
assert.ok(main.includes("private void loadTrending()"));
assert.ok(main.includes("/tracks/trending?limit=30"));
assert.ok(main.includes('String[] queries = {"DJ remix", "DJ mix", "DJ set", "DJ mashup", "DJ Indonesia remix"}'));
assert.ok(main.includes('String[] queries = {"dangdut remix", "dangdut koplo remix", "funkot remix"'));
assert.ok(main.includes('String[] queries = {"nightcore remix", "slowed reverb remix", "sped up remix"'));
assert.ok(main.includes('Uri.encode(query)') && main.includes('&limit=40&sort_method=relevant'));
assert.ok(main.includes('OpenverseSource.search(query, 20)'));
assert.ok(main.includes('ArchiveSource.search("DJ remix", 10)'));
assert.ok(main.includes('if (!exists && djMixes.size() < 300) djMixes.add(track)'));
assert.ok(main.includes('completedSources.incrementAndGet() >= 6) djMixesLoadComplete = true'));
assert.ok(main.includes('Math.min(20, djMixes.size())')
  && main.includes('selectedCollectionTitle = "DJ & Remix · " + djMixes.size() + " track"'),
  "The home DJ & Remix shelf must show a bounded playable preview and expose the full collection.");
assert.ok(main.includes('Math.min(120, collectionTracks.size())'));
assert.ok(main.includes('djMore.setOnClickListener(v -> {')
  && main.includes('collectionTracks.addAll(djMixes)'),
  "The DJ & Remix see-all action must open the full collection.");
assert.ok(main.includes("private void publishDjMixes"));
assert.ok(main.includes('addSection(pageView, "Liked Music", "Lihat semua"'));
assert.ok(main.includes('addSection(pageView, "Speed dial", "Putar cepat"'));
assert.ok(main.includes('addSection(pageView, "Trending playlists", "Playlist saya"'));
assert.ok(main.includes('addSection(pageView, "Teratas · Indonesia", "Charts"'));
assert.ok(main.includes('addSection(pageView, "Mood & Genre", "Jelajahi"'));
assert.ok(main.includes('serifText("DJ & Remix", 22, TEXT, false)'));
assert.ok(main.includes('private int accentColor = ACCENT;'),
  "The persisted Auralys accent must initialize from the default burnt-orange theme.");
assert.ok(main.includes("private void addTrackShelf"));
assert.ok(main.includes("if (isDisplayableTrack(track)) cards.addView(horizontalTrackCard(track, queue)"));

assert.ok(main.includes("private boolean isDisplayableTrack(MusicTrack track)"));
assert.ok(main.includes("if (isNativePlayableTrack(track)) return true;"));
assert.ok(main.includes("completedSources.incrementAndGet() >= 4"));
assert.ok(main.includes("YouTubeMusicSource.trending()")
  && main.includes("AppleMusicSource.topCharts(50)"));
assert.ok(!main.includes('serifText("Album & playlist"'));
assert.ok(main.includes("Mencari lagu Indonesia, remix, dan katalog musik…"));
assert.ok(main.includes("Mencari versi yang bisa diputar langsung"));
assert.ok(main.includes("Belum ada versi stream langsung yang cocok"));
assert.ok(!main.includes("InAppOfficialPlayerActivity"));
assert.ok(main.includes("MusicArtwork.create(track, 384)"));
assert.ok(main.includes("private void loadArtwork(ImageView target, MusicTrack track)"));
assert.ok(main.includes('final String generatedKey = "generated:" + requestToken'));
assert.ok(main.includes("loadArtwork(target, track.artworkUrl, generated, requestToken)"));
assert.ok(main.includes("artworkIo.execute(() -> {"));
assert.ok(main.includes("requestToken.equals(target.getTag())"));
assert.ok(main.includes("target.getDrawable() == null"));
assert.ok(artwork.includes("Bitmap create(MusicTrack track, int requestedSize)"));
assert.ok(artwork.includes("track.title") && artwork.includes("track.artist"));
assert.ok(artwork.includes("LinearGradient") && artwork.includes("Canvas"));
assert.ok(main.includes("loadArtwork(art, currentTrack);"));
assert.ok(main.includes("loadArtwork(art, track);"));
assert.ok(main.includes("loadArtwork(miniArtView, currentTrack);"));
assert.ok(main.includes("artworkCache.put(address, result)"));
assert.ok(main.includes("artworkIo.shutdownNow()"));

assert.ok(main.includes("LyricsSource.findWithAi") && main.includes("parseSyncedLyrics"));
assert.ok(main.includes("MusicAudioCaptureProcessor.snapshotWav(AI_LYRICS_SAMPLE_SECONDS)"));
assert.ok(main.includes("snapshotDurationMs(AI_LYRICS_SAMPLE_SECONDS)") && main.includes("sampleStartMs"));
assert.ok(main.includes("AI sedang mengumpulkan audio yang sedang diputar"));
assert.ok(main.includes("AI_LYRICS_SESSION_MS = 5L * 60L * 1000L"));
assert.ok(main.includes("startCaptureSession(AI_LYRICS_SESSION_MS)"));
assert.ok(main.includes("nextAiAnalysisAt") && main.includes("mergeAiSnippetAlignment"));
assert.ok(main.includes("checkForMusicUpdate(true)") && main.includes("MusicUpdateManager.checkForUpdate()"));
assert.ok(main.includes("if (activityDestroyed || isFinishing() || isDestroyed() || io.isShutdown()) return;")
  && main.includes("catch (java.util.concurrent.RejectedExecutionException rejected)")
  && main.includes("Music update check skipped because the activity executor is shutting down.")
  && main.includes("Music update download skipped because the activity executor is shutting down."),
  "Automatic and manual update work must safely handle Activity teardown and executor rejection.");
assert.ok(main.includes("musicUpdateCheckPending = true") && main.includes("musicUpdateCheckPending = false"));
assert.ok(main.includes('preferences.edit().putLong("music_update_last_check", System.currentTimeMillis()).apply();'));
assert.ok(main.includes("downloadAndInstallMusicUpdate"));
assert.ok(main.includes("pendingMusicUpdateApk"));
assert.ok(!main.includes("addOpenverseSourceFilters(view)"));
assert.ok(!main.includes('serifText("Di perangkat"'));
assert.ok(main.includes('addProfileAction(view, "♫", "Lirik", "Lirik tersinkronisasi · AI Lyrics jika belum tersedia"'));
assert.ok(main.includes('new Dialog(this, android.R.style.Theme_Material_NoActionBar)')
  && main.includes('dialog.setOnDismissListener(ignored ->')
  && main.includes('main.removeCallbacks(syncLyrics)')
  && main.includes('lyricsTextSize')
  && main.includes('lyricsAutoScroll')
  && main.includes('lyricsTapToSeek'),
  "AI Lyrics must use the full-screen synchronized reader with configurable typography and lifecycle cleanup.");
assert.ok(main.includes("clearLegacyImportedLyrics"));
assert.ok(main.includes("ai_lyrics_audio_consent"));
assert.ok(main.includes("private void showLyrics()")
  && main.includes("private void showLyricsForTrack(MusicTrack track, boolean autoOpen)")
  && main.includes("lyrics.setOnClickListener(v -> showLyricsForTrack(currentTrack, true))")
  && main.includes("lyricsAutoOpen"),
  "Now Playing must open catalogue lyrics automatically and retain AI Lyrics as the fallback.");
assert.doesNotMatch(main, /lyricsPicker|openLyricsPicker|importLyricsFromUri|Impor LRC\/TXT/);
assert.ok(audioCapture.includes("implements AudioProcessor"));
assert.ok(audioCapture.includes("inputBuffer.slice()")
  && audioCapture.includes("inputBuffer.position(inputBuffer.limit())")
  && !audioCapture.includes("output.put(inputBuffer)"),
 "Audio capture must be a zero-copy pass-through and must never copy a buffer onto itself.");
assert.ok(audioCapture.includes("TARGET_SAMPLE_RATE = 16000") && audioCapture.includes("RING_SECONDS = 20"));
assert.ok(audioCapture.includes("MAX_CAPTURE_SESSION_MS = 5L * 60L * 1000L"));
assert.ok(audioCapture.includes("startCaptureSession") && audioCapture.includes("stopCaptureSession"));
assert.ok(audioCapture.includes("snapshotWav")
  && audioCapture.includes("new byte[]{'R','I','F','F'}")
  && audioCapture.includes("new byte[]{'W','A','V','E'}"));
assert.ok(audioCapture.includes("count < TARGET_SAMPLE_RATE * seconds"));
assert.ok(audioCapture.includes("resetCaptureWindow"));
assert.ok(audioCapture.includes("formatChanged")
  && audioCapture.includes("inputAudioFormat.sampleRate < TARGET_SAMPLE_RATE"));
assert.ok(service.includes("setAudioProcessors(new AudioProcessor[]{lyricsCapture})"));
assert.ok(service.includes("MusicAudioCaptureProcessor.resetCaptureWindow()"));
assert.ok(lyrics.includes('BuildConfig.MUSIC_API_BASE_URL + "/api/music/lyrics-ai"')
  && !lyrics.includes("https://aryanzz-donwloader.aryanz.workers.dev/api/music/lyrics-ai"),
  "AI Lyrics must use the configured API origin so private QA APKs can target a preview Worker.");
assert.ok(lyrics.includes('setRequestProperty("Content-Type", "audio/wav")')
  && lyrics.includes("findWithAi")
  && lyrics.includes("findByMetadata")
  && lyrics.includes("https://lrclib.net/api/")
  && lyrics.includes("isExactCatalogMatch")
  && lyrics.includes('"LRCLIB", note, false, 0'),
  "The lyrics screen must first look up exact LRCLIB metadata, keep catalogue matches distinct from AI audio verification, and use AI only as fallback.");
assert.ok(lyrics.includes("sampleEndMs"));
assert.doesNotMatch(lyrics, /fromImported|Impor LRC\/TXT/);
assert.ok(aiLyrics.includes("@cf/openai/whisper-large-v3-turbo"));
assert.ok(aiLyrics.includes("env.AI.run") && aiLyrics.includes("verifyTranscript"));
assert.ok(aiLyrics.includes("alignPlainLyrics") && aiLyrics.includes("LRCLIB"));
assert.ok(aiLyrics.includes("sampleEndMs") && aiLyrics.includes("sampleDurationMs"));
assert.ok(aiLyrics.includes("isMultiTrackMix") && aiLyrics.includes("RATE_LIMIT_MS"));
assert.ok(aiLyrics.includes("PCM mono 16 kHz 16-bit"));
assert.ok(aiLyrics.includes("inspectPcmWav") && aiLyrics.includes("MAX_AUDIO_DATA_BYTES"));
assert.ok(worker.includes("MUSIC_AI_LYRICS_MAX_BODY_BYTES") && worker.includes("request.clone()"));
assert.ok(workflow.includes("node tests/music-ai-lyrics-smoke.mjs"));
assert.ok(workflow.includes("node tests/music-ai-lyrics-security-smoke.mjs"));
assert.ok(workflow.includes("music_api_base_url")
  && workflow.includes("-PmusicApiBaseUrl=")
  && workflow.includes("refs/heads/main"),
  "A private QA API override must be manual and blocked on the production branch.");
assert.ok(aiLyricsSecuritySmoke.includes("worker.fetch") && aiLyricsSecuritySmoke.includes("audio/wav"));
assert.ok(aiLyricsSmoke.includes("nextRemixSection"));
assert.ok(worker.includes("handleMusicAiLyrics") && worker.includes("/api/music/lyrics-ai"));
assert.ok(aiLyricsSmoke.includes("syncMode, \"ai-snippet\""));
assert.ok(aiLyricsSmoke.includes("no guessed lyrics"));
assert.ok(main.includes("new Equalizer"));
assert.ok(main.includes("setShuffleModeEnabled"));
assert.ok(main.includes("REPEAT_MODE_ALL"));
assert.ok(main.includes("createPlaylist"));
assert.ok(main.includes("favorites"));
assert.ok(main.includes("showQueueDialog"));
assert.ok(main.includes("showPlaybackSpeedDialog"));
assert.ok(main.includes("showSleepTimerDialog"));
assert.ok(main.includes("showVolumeDialog"));
assert.ok(main.includes("private void showLicenseInfo"));
assert.ok(updateManager.includes("api.github.com/repos/radithnyahaniphanip/Aryanzz-donwloader/releases"));
assert.ok(updateManager.includes("MessageDigest.getInstance(\"SHA-256\")"));
assert.ok(updateManager.includes("verifyPackageAndSignature"));
assert.ok(updateManager.includes("getApkContentsSigners"));
assert.ok(updateManager.includes("FileProvider.getUriForFile"));
assert.ok(updateManager.includes("canRequestPackageInstalls"));
assert.ok(updateLiveSmoke.includes("process.env.GITHUB_TOKEN")
  && workflow.includes("GITHUB_TOKEN: ${{ github.token }}"),
  "The live Music update-channel check must use the scoped GitHub Actions token to avoid anonymous API rate limits.");
assert.ok(updateManager.includes("Exception manifestFailure = null")
  && updateManager.includes("if (best == null && manifestFailure != null) throw manifestFailure;")
  && updateManager.includes("An older release with a missing or temporarily unavailable manifest"),
  "A stale release manifest must not hide a newer valid Music update.");
assert.ok(openverse.includes("https://api.openverse.org/v1/audio/"));
assert.ok(openverse.includes("license_url") && openverse.includes("foreign_landing_url"));
assert.ok(openverse.includes("isCommerciallyUsableLicense")
  && openverse.includes('"cc0".equals(normalized)')
  && openverse.includes('"by-sa".equals(normalized)')
  && !openverse.includes('"by-nc".equals(normalized)'),
  "Openverse discovery must exclude non-commercial and no-derivatives licenses from the playable catalogue.");
assert.ok(archive.includes("https://archive.org/advancedsearch.php"));
assert.ok(archive.includes("licenseurl:http*") && archive.includes("archive.org/download/"));
assert.ok(archive.includes("isSpokenWordItem") && archive.includes("collection:librivox*")
  && archive.includes("audio_book*"), "Internet Archive audiobooks and spoken-word collections must not be shown as music.");
assert.ok(archiveLive.includes("isSpokenWordItem") && archiveLive.includes("archive-track-meta.json"));
assert.ok(wikimedia.includes("commons.wikimedia.org/w/api.php"));
assert.ok(wikimedia.includes("iiprop=url%7Cextmetadata"));
assert.ok(track.includes("/stream?app_name=ARYANZZMusic"));
assert.ok(track.includes("return streamUrl;"));
assert.ok(!track.includes("aryanzz-ytmusic://"));
assert.ok(main.includes("private final ExecutorService searchIo = Executors.newFixedThreadPool(6)")
  && main.includes("private final ExecutorService lyricsIo = Executors.newSingleThreadExecutor()"));
assert.ok(main.includes("private final ExecutorService artworkIo = Executors.newFixedThreadPool(4)")
  && main.includes("private final ExecutorService artworkFallbackIo = Executors.newFixedThreadPool(2)")
  && main.includes("artworkFallbackIo.execute(() -> {"));
assert.ok(main.includes("cancelSearchTasks()"));
assert.ok(main.includes("searchResultsAutoScrolled"));
assert.ok(main.includes("safeArtworkHost(address)"));
assert.ok(main.includes("getResponseCode()"));
assert.ok(main.includes("image/webp,image/png,image/jpeg"));
assert.ok(main.includes("if (activityDestroyed || isFinishing() || isDestroyed()) return;"));
assert.ok(main.includes("RejectedExecutionException"));
assert.ok(playbackSmoke.includes("uiautomator"));
assert.ok(playbackSmoke.includes("recover_launcher_anr()")
  && playbackSmoke.includes("# First-boot Pixel Launcher")
  && playbackSmoke.includes('search_tab = wait_for_node(text_fragment="Cari"'),
  "The emulator test must dismiss a Pixel Launcher ANR overlay before querying the Music app.");
assert.ok(playbackSmoke.includes('if find_node(last_root, text_fragment="Pixel Launcher isn\'t responding") is not None:')
  && playbackSmoke.includes("recover_launcher_anr()"),
  "The emulator UI wait loop must recover from a launcher ANR whenever it appears.");
assert.ok(playbackSmoke.includes("wait_for_media_playing"));
assert.ok(playbackSmoke.includes("wait_for_audius_result(TRACK_TITLE, TRACK_ARTIST)"));
assert.ok(playbackSmoke.includes('attrs.get("class") != "android.widget.LinearLayout"')
  && playbackSmoke.includes('row_description.lower().startswith("lagu:")'),
  "The emulator must tap the accessible track row, never the EditText containing the search query.");
assert.ok(playbackSmoke.includes("catalogue_result = wait_for_audius_result(TRACK_TITLE, TRACK_ARTIST)")
  && playbackSmoke.includes("tap_node(catalogue_result)")
  && !playbackSmoke.includes("catalogue_result = wait_for_audius_result(TRACK_TITLE, TRACK_ARTIST, timeout=15)"),
  "The emulator must tap the fresh result-row bounds without sending BACK after the keyboard is already dismissed.");
assert.ok(playbackSmoke.includes("openverse-track-meta.json"));
assert.ok(playbackSmoke.includes("archive-track-meta.json"));
assert.ok(playbackSmoke.includes("wikimedia-track-meta.json"));
assert.ok(playbackSmoke.includes("expected_title=qa_title"));
assert.ok(workflow.includes("Publish installable APK artifact before emulator QA"));
assert.ok(workflow.includes("android-emulator-runner"));
assert.ok(workflow.includes("aryanzz-music-playing.png"));
assert.ok(workflow.includes("ARYANZZ_MUSIC_PUBLIC_RELEASE"));
assert.ok(worker.includes("aryanzz-music-update.json"));
assert.ok(wrangler.includes('ARYANZZ_MUSIC_PUBLIC_RELEASE = "false"'));
assert.ok(wrangler.includes("[previews.ai]") && wrangler.includes('binding = "AI"')
  && wrangler.includes('ARYANZZ_BUILD_VERSION = "__ARYANZZ_VERSION__"'),
  "The private Music Preview must expose Workers AI for AI Lyrics without inheriting production D1 or paid-provider bindings.");
assert.ok(wrangler.includes('ARYANZZ_MUSIC_PROVIDER_AUTH_ENABLED = "false"'));
assert.ok(worker.includes('import { handleAppleMusicDeveloperToken } from "./music-provider-auth.js";'));
assert.ok(worker.includes('if(url.pathname==="/api/music/apple/developer-token")return handleAppleMusicDeveloperToken(request,env);'));
console.log("PASS ARYANZZ Music: native Media3 streams, provider readiness safeguards, reference-style Now Playing UI, Shazam charts, DJ/remix discovery, artwork, lyrics, queue and privacy checks.");
