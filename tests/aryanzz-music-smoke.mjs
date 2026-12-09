import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const base = new URL("../integrations/aryanzz-music/", import.meta.url);
const read = path => readFileSync(new URL(path, base), "utf8");
const gradle = read("app/build.gradle");
const manifest = read("app/src/main/AndroidManifest.xml");
const main = read("app/src/main/java/app/aryanzz/music/MainActivity.java");
const emulatorSmoke = read("scripts/emulator-playback-smoke.py");
const audiusLive = readFileSync(new URL("../tests/aryanzz-music-live-smoke.mjs", import.meta.url), "utf8");
const track = read("app/src/main/java/app/aryanzz/music/MusicTrack.java");
const audius = read("app/src/main/java/app/aryanzz/music/AudiusSource.java");
const funkwhale = read("app/src/main/java/app/aryanzz/music/FunkwhaleSource.java");
const jamendo = read("app/src/main/java/app/aryanzz/music/JamendoSource.java");
const ccmixter = read("app/src/main/java/app/aryanzz/music/CcMixterSource.java");
const audioVerifier = read("app/src/main/java/app/aryanzz/music/MusicAudioUrlVerifier.java");
const audioEffects = read("app/src/main/java/app/aryanzz/music/MusicAudioEffectsController.java");
const queueStore = read("app/src/main/java/app/aryanzz/music/MusicQueueStore.java");
const catalogRepository = read("app/src/main/java/app/aryanzz/music/MusicCatalogRepository.java");
const libraryStore = read("app/src/main/java/app/aryanzz/music/MusicLibraryStore.java");
const offlineDownloadManager = read("app/src/main/java/app/aryanzz/music/MusicOfflineDownloadManager.java");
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
const lyricsTransform = read("app/src/main/java/app/aryanzz/music/LyricsTransformSource.java");
const zemerPageParser = read("app/src/main/java/app/aryanzz/music/ZemerLyricsPageParser.java");
const lyricsShare = read("app/src/main/java/app/aryanzz/music/LyricsShareCardRenderer.java");
const fileProviderPaths = read("app/src/main/res/xml/music_file_paths.xml");
const audioCapture = read("app/src/main/java/app/aryanzz/music/MusicAudioCaptureProcessor.java");
const recognition = read("app/src/main/java/app/aryanzz/music/MusicRecognitionSource.java");
const microphoneCapture = read("app/src/main/java/app/aryanzz/music/MusicMicrophoneCapture.java");
const updateManager = read("app/src/main/java/app/aryanzz/music/MusicUpdateManager.java");
const backup = read("app/src/main/java/app/aryanzz/music/MusicBackupManager.java");
const pinManager = read("app/src/main/java/app/aryanzz/music/MusicPinManager.java");
const playlistInterchange = read("app/src/main/java/app/aryanzz/music/PlaylistInterchange.java");
const statsStore = read("app/src/main/java/app/aryanzz/music/MusicStatsStore.java");
const podcastParser = read("app/src/main/java/app/aryanzz/music/PodcastFeedParser.java");
const podcastSource = read("app/src/main/java/app/aryanzz/music/PodcastSource.java");
const podcastStore = read("app/src/main/java/app/aryanzz/music/PodcastStore.java");
const podcastActivity = read("app/src/main/java/app/aryanzz/music/PodcastActivity.java");
const podcastParserTest = read("scripts/PodcastFeedParserTest.java");
const privacyPolicy = readFileSync(new URL("../public/aryanzz-music-privacy.html", import.meta.url), "utf8");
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
  && gradle.includes('buildConfigField "String", "MUSIC_API_BASE_URL"')
  && gradle.includes('buildConfigField "String", "JAMENDO_CLIENT_ID"')
  && gradle.includes('System.getenv("JAMENDO_CLIENT_ID")'),
  "The Music APK must support a build-time HTTPS API origin for isolated QA.");
assert.ok(gradle.includes("media3-exoplayer") && gradle.includes("media3-exoplayer-hls") && gradle.includes("media3-session"));
assert.ok(manifest.includes("FOREGROUND_SERVICE_MEDIA_PLAYBACK"));
assert.ok(manifest.includes(".MusicPlaybackService"));
assert.ok(manifest.includes("REQUEST_INSTALL_PACKAGES") && manifest.includes("FileProvider"));
assert.ok(!manifest.includes("READ_MEDIA_AUDIO") && !manifest.includes("READ_EXTERNAL_STORAGE"));
assert.ok(manifest.includes('android:name="android.permission.RECORD_AUDIO"')
  && manifest.includes('android:name="android.hardware.microphone" android:required="false"'),
  "Ambient song recognition must request microphone permission only as an optional device feature.");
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
assert.ok(main.includes("audioEffects.attach(sessionId, bassBoostLevel, reverbLevel)")
  && main.includes("applyBassBoostLevel()")
  && main.includes("applyReverbLevel()")
  && main.includes("audioEffects.release()"),
  "MainActivity must delegate device audio-effect lifecycle and controls to the audio-effects controller.");
assert.ok(audioEffects.includes("new Equalizer(0, audioSessionId)")
  && audioEffects.includes("new BassBoost(0, audioSessionId)")
  && audioEffects.includes("new EnvironmentalReverb(0, audioSessionId)")
  && audioEffects.includes("setBandLevel")
  && audioEffects.includes("saveCustomLevels")
  && audioEffects.includes("restoreCustomLevels")
  && audioEffects.includes("audio_eq_custom_levels"),
  "The audio-effects controller must preserve equalizer bands, bass/reverb and custom preset persistence.");
assert.ok(main.includes('String[] presets = {"Flat", "Bass Boost", "Treble", "Vokal", "Pop"')
  && main.includes("applyEqualizerPreset")
  && main.includes("persistCustomEqualizerLevels")
  && main.includes("restoreCustomEqualizerLevels"),
  "Equalizer presets and user-adjusted band levels must persist locally.");
assert.ok(main.includes("speed.setMax(35)")
  && main.includes("0.25f + progress * 0.05f")
  && main.includes("playbackPitchLock")
  && main.includes("new PlaybackParameters(speed, pitch)")
  && main.includes("Slowed + Reverb")
  && main.includes("Nightcore"),
  "Playback speed must support 0.25x–2x, pitch lock and quick effects.");
const libraryOptions = main.match(/private LinearLayout buildLibraryPage\(\)[\s\S]*?String\[\]\[\] options = \{([\s\S]*?)\};/)?.[1] ?? "";
assert.ok(libraryOptions.includes('{"↓ Unduhan", "downloads"}')
  && libraryOptions.includes('{"♡ Favorit", "favorites"}')
  && main.includes("libraryFilter = option[1]")
  && main.includes('private boolean canDownloadOffline(MusicTrack track)')
  && main.includes("track.downloadable")
  && main.includes("if (canDownload)")
  && main.includes("downloadTrackOffline(track)")
  && main.includes("removeOfflineTrack(track)")
  && main.includes('if (offline)')
  && main.includes('"offline".equals(track.source)'),
  "The library must retain its separate offline filter and only offer eligible download/remove actions.");
assert.ok(openverse.includes('"openverse", landingUrl, durationMs, true')
  && archive.includes('durationMs,\n                        true,\n                        "Internet Archive"')
  && wikimedia.includes('0L,\n                    true,\n                    "Wikimedia Commons"'),
  "Open-license Openverse, Internet Archive and Wikimedia tracks must retain offline-download eligibility.");
assert.ok(offlineDownloadManager.includes("MAX_DOWNLOAD_BYTES")
  && offlineDownloadManager.includes("150L * 1024L * 1024L")
  && offlineDownloadManager.includes("setInstanceFollowRedirects(false)")
  && offlineDownloadManager.includes("requireHttps")
  && offlineDownloadManager.includes("getFilesDir()")
  && offlineDownloadManager.includes("deleteIfOwned"),
  "Offline downloads must use app-private storage, HTTPS-only redirects, a size limit and owned-file deletion.");
assert.ok(main.includes('{"⌂", "Beranda", "home"}'));
assert.ok(main.includes('{"⌕", "Cari", "search"}'));
assert.ok(main.includes('{"◈", "Jelajahi", "browse"}'));
assert.ok(main.includes('{"♫", "Pustaka", "library"}'));
assert.ok(main.includes("scaleX(selected ? 1.035f : 1f)")
  && main.includes("new OvershootInterpolator(1.12f)"),
  "The selected bottom-navigation tab must animate when the active page changes.");

assert.ok(main.includes("private boolean isNativePlayableTrack(MusicTrack track)"));
assert.ok(main.includes("searchHistory")
  && main.includes("save_search_history")
  && main.includes("Pencarian terakhir")
  && main.includes("while (searchHistory.size() > 10)"),
  "Search history must be local, optional, capped at ten items and clearable.");
assert.ok(main.includes("private void showManualLyricsDialog(MusicTrack track)")
  && main.includes("manualLyrics.put(key, value)")
  && main.includes('lyricsAction.setText("LIRIK MANUAL")')
  && main.includes("Impor LRC mempertahankan timestamp")
  && main.includes("Lirik TXT diimpor tanpa timestamp."),
  "Manual lyrics must be editable per track and must not claim synchronization without timestamps.");
assert.ok(main.includes("MusicLibraryStore.load(")
  && main.includes("MusicLibraryStore.save("),
  "MainActivity must delegate local library persistence to its dedicated store.");
assert.ok(libraryStore.includes('stored.put("manualLyrics", savedLyrics)')
  && libraryStore.includes('stored.put("searchHistory", searches)')
  && libraryStore.includes('stored.put("playlists", savedPlaylists)')
  && libraryStore.includes("MAX_SEARCH_HISTORY = 10"),
  "The extracted library store must preserve manual lyrics, search history, playlists and the ten-query load cap.");
assert.ok(!main.includes('stored.put("manualLyrics"')
  && !main.includes('stored.put("searchHistory"'),
  "MainActivity must not own the JSON persistence schema.");
assert.ok(main.includes("List<MediaItem> replacementQueue") && main.includes("controller.setMediaItems(replacementQueue, failedIndex, 0L)"),
  "A source fallback must preserve the rest of the user's playback queue.");
assert.ok(main.includes("showProviderIntegrationInfo"));
assert.ok(main.includes("ProviderPlaybackRegistry.playbackRequirement(track.source)"));
assert.ok(!main.includes('addProfileAction(view, "♫", "Layanan streaming"'),
  "The disconnected streaming-services settings row must stay removed.");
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
  "Home and Now Playing status badges must have a live emerald pulse.");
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
assert.ok(main.includes("showMusicRecognitionConsentDialog")
  && main.includes("music_recognition_audio_consent")
  && main.includes("Cabut izin AudD")
  && main.includes("Cabut semua izin audio"),
  "AudD audio processing must require a separate revocable consent.");
assert.ok(main.includes("if (activityDestroyed || !dialog.isShowing())")
  && main.includes("catch (RejectedExecutionException rejected)"),
  "Lyrics background work must stop cleanly when the Activity is destroyed.");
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
assert.ok(main.includes("return isNativePlayableTrack(track)"));
assert.ok(!main.includes("YouTubeMusicSource.searchCatalog"), "YouTube catalogue metadata must not be exposed as a playable search result.");
assert.ok(catalogRepository.includes("AppleMusicSource.search(query.trim(), 40)")
  && main.slice(
    main.indexOf("MusicCatalogRepository.searchAppleCatalog(normalizedQuery)"),
    main.indexOf("searchTasks.add", main.indexOf("MusicCatalogRepository.searchAppleCatalog(normalizedQuery)") + 1)
  ).includes("publishCatalogResults(")
  && !main.slice(
    main.indexOf("MusicCatalogRepository.searchAppleCatalog(normalizedQuery)"),
    main.indexOf("searchTasks.add", main.indexOf("MusicCatalogRepository.searchAppleCatalog(normalizedQuery)") + 1)
  ).includes("publishSearchResults(")
  && !main.includes("Katalog metadata · bukan audio")
  && !main.includes("Lihat metadata katalog")
  && main.includes("showCatalogMetadataActions")
  && main.includes("resolveCatalogTrack(track);"),
  "Apple catalogue metadata may support chart/artwork discovery but must not appear in ordinary song search.");
assert.ok(main.includes("ShazamSource.discoverCharts"));
assert.ok(shazam.includes("asDiscoveryTracks"));
assert.ok(shazam.includes('track.artworkUrl, "", "shazam_chart", track.sourceUrl')
  && shazam.includes('match.artworkUrl, "", "shazam_chart", match.sourceUrl'),
  "Apple chart discovery may retain official store links but must never pass preview audio into native playback.");
assert.ok(main.includes("private final List<MusicTrack> indonesiaCharts")
  && main.includes("ShazamSource.discoverCharts(50)")
  && main.includes("Top 50 Indonesia")
  && main.includes("addDiscoveryTrackShelf")
  && main.includes("publishIndonesiaCharts"),
  "Home must surface the Indonesia Top 50 discovery shelf while keeping chart entries separate from full streams.");
assert.ok(!main.includes("openOfficialPlayer(") && !main.includes("openProviderInApp("));
assert.ok(!main.includes("openCollection(")
  && main.includes("openYouTubeCollection(collection)")
  && main.includes("YouTubeMusicSource.getCollectionTracks(collection, 100)")
  && main.includes("isDiscoveryMetadataTrack(track)")
  && main.includes('"youtube_music".equals(track.source)')
  && main.includes("showCatalogMetadataActions(track)")
  && main.includes("resolveCatalogTrack(track);"),
  "YouTube Music collections may expose metadata only; they must never open provider playback.");
assert.ok(main.includes("MusicCatalogRepository.searchYouTubeCatalog(normalizedQuery)")
  && main.includes("publishCatalogResults(requestId, normalizedQuery, catalog.tracks, catalog.collections")
  && main.includes("Katalog metadata · Apple Music & YouTube Music")
  && main.includes("Album, artis & playlist · YouTube Music")
  && youtube.includes("getCollectionTracks(MusicCollection collection, int limit)"),
  "YouTube Music song and collection metadata must be searchable without being treated as playable audio.");
assert.ok(emulatorSmoke.includes("def wait_for_edit_text_value(expected, package_name, timeout=10):")
  && emulatorSmoke.includes("time.sleep(0.6)")
  && emulatorSmoke.includes("wait_for_edit_text_value(search_query, APP_PACKAGE, timeout=10)")
  && emulatorSmoke.includes('adb("shell", "input", "keyevent", "66")')
  && emulatorSmoke.includes('text_fragment="Pencarian: " + search_query')
  && emulatorSmoke.includes("search_button = wait_for_node(**search_selector, timeout=10)")
  && emulatorSmoke.includes('TRACK_SEARCH_QUERY = str(TRACK_META.get("searchQuery") or "").strip()')
  && audiusLive.includes('base + "/tracks/search"')
  && audiusLive.includes('String(item.id) === String(candidate.id)')
  && audiusLive.includes("searchQuery,")
  && audiusLive.includes("matchIndex < 12")
  && audiusLive.includes("searchRank: selected.searchRank")
  && audiusLive.includes("p{L}") && audiusLive.includes("p{N}")
  && emulatorSmoke.includes("flags=re.UNICODE")
  && emulatorSmoke.includes('TRACK_SEARCH_QUERY.replace("_", " ")'),
  "Emulator QA must submit and verify the IME search state using a live Audius track already confirmed discoverable by the app's title-search endpoint.");
assert.ok(!manifest.includes(".InAppOfficialPlayerActivity"));
assert.ok(!manifest.includes(".YouTubeOfficialPlayerActivity"));
assert.ok(!main.includes("YouTubeOfficialPlayerActivity") && !main.includes("YouTubeOfficialSource.search"));
assert.ok(workflow.includes("Probe Apple Music catalogue"));
assert.ok(workflow.includes("Probe Shazam charts"));
assert.ok(!workflow.includes("Verify YouTube Music official in-app embedded playback"));
assert.ok(youtube.includes("never creates a") && youtube.includes("native Media3 playback queue"));
assert.ok(apple.includes("itunes.apple.com/search"));
assert.ok(!apple.includes("previewUrl")
  && apple.includes("public static String findArtwork"),
  "Apple Music catalogue metadata must never expose promotional preview audio.");
assert.ok(lyrics.includes("findWithAi")
  && lyrics.includes('appendQueryParameter("fingerprintVerified", "true")')
  && lyrics.includes("Math.abs(track.durationMs - candidateMs) > 12000L"),
  "AI lyrics must verify the sung audio against a matching catalogue recording.");
assert.ok(main.includes("lookupCatalogLyrics(track, false)")
  && main.includes("lookupCatalogLyrics(track, true)")
  && main.includes("LyricsSource.findWithProviders(track, getEnabledLyricsProviders())")
  && main.includes("maybeStartAutomaticAiLyrics(match)")
  && main.includes("if (isPlaying) {")
  && main.includes("maybeStartAutomaticAiLyrics(currentTrack)")
  && main.includes("AI_LYRICS_SAMPLE_SECONDS = 15")
  && main.includes("requestAiLyricsFallback(track)")
  && main.includes("Lirik belum ditemukan")
  && main.includes("MusicCatalogRepository.searchRelatedRemixes(normalizedQuery)")
  && lyrics.includes("official\\\\s+audio")
  && lyrics.includes("retryAfterMillis(connection.getHeaderField(\"Retry-After\"))")
  && !main.includes("apple_preview")
  && !main.includes("preview 30 detik"),
  "Lyrics must try enabled metadata-matched providers in priority order, then use opt-in audio verification only as a fallback.");
assert.ok(lyrics.includes('replaceAll("\\\\s*\\\\((official\\\\s+(music\\\\s+)?video|official\\\\s+audio|lyrics?|audio|visualizer|mv|remaster(?:ed)?|radio\\\\s+edit)\\\\)", "")')
  && lyrics.includes("retryAfterMillis(connection.getHeaderField(\"Retry-After\"))")
  && lyrics.includes("status == 429 || status >= 500")
  && lyrics.includes("fetchCatalogBodyWithRetry")
  && lyrics.includes("Thread.sleep(delayMs)"),
  "LRCLIB matching must normalize common release labels and surface rate-limit/server failures instead of silently returning broken lyrics.");
assert.ok(shazam.includes("topIndonesia"));
assert.ok(shazam.includes("Never label a global chart as an Indonesian chart")
  && !shazam.includes("Shazam Global Top 200"),
  "The Indonesia chart shelf must not silently substitute a global chart under an Indonesia label.");
assert.ok(collection.includes("youtube_music_"));
assert.ok(!main.includes("addExternalProviderSearch"), "External provider web-search chips must not appear in the music player flow.");
assert.ok(main.includes("private void searchAllSources(String query)"));
assert.ok(main.includes("fetchAudius(")
  && main.includes("MusicCatalogRepository.searchAudius(normalizedQuery)")
  && main.includes("MusicCatalogRepository.searchOpenverse(normalizedQuery, sourceFilter)")
  && main.includes("MusicCatalogRepository.searchInternetArchive(normalizedQuery)")
  && main.includes("MusicCatalogRepository.searchWikimedia(normalizedQuery)")
  && main.includes("MusicCatalogRepository.searchFunkwhale(normalizedQuery)")
  && main.includes("MusicCatalogRepository.searchJamendo(normalizedQuery)")
  && main.includes("MusicCatalogRepository.searchCcMixter(normalizedQuery)")

  && main.includes("MusicCatalogRepository.searchRelatedRemixes(normalizedQuery)"));
assert.ok(catalogRepository.includes("AudiusSource.fetch")
  && catalogRepository.includes("OpenverseSource.search")
  && catalogRepository.includes("ArchiveSource.search")
  && catalogRepository.includes("WikimediaSource.search")
  && catalogRepository.includes("FunkwhaleSource.search")
  && catalogRepository.includes("JamendoSource.search")
  && catalogRepository.includes("CcMixterSource.search")
  && catalogRepository.includes("queryVariants(query, 2)")
  && catalogRepository.includes("coreQuery(clean)")
  && catalogRepository.includes("jedag jedug remix")
  && catalogRepository.includes("dangdut koplo remix"),
  "The catalogue repository must fan out across expanded providers and retry Indonesian searches without generic DJ/remix words.");
assert.ok(main.includes("return AudiusSource.fetch(path)"),
  "MainActivity must delegate Audius discovery to the provider adapter.");
assert.ok(audius.includes("https://api.audius.co/v1")
  && audius.includes("https://discoveryprovider.audius.co/v1")
  && audius.includes("app_name=Auralys")
  && audius.includes("MAX_RESPONSE_CHARS = 2_000_000")
  && audius.includes("is_streamable")
  && audius.includes("is_downloadable")
  && audius.includes('item.optString("title", "Untitled")')
  && audius.includes('item.optLong("duration", 0L) * 1000L')
  && audius.includes('"https://audius.co" + permalink'),
  "The Audius adapter must preserve host fallback, bounded responses, track metadata and download eligibility.");
assert.ok(funkwhale.includes("https://open.audio")
  && funkwhale.includes('"/api/" + version + "/tracks/?q="')
  && funkwhale.includes('new String[]{"v1", "v2"}')
  && funkwhale.includes("listen_url")
  && funkwhale.includes("is_playable")
  && funkwhale.includes('"funkwhale"')
  && funkwhale.includes('"https".equalsIgnoreCase(resolved.getProtocol())'),
  "Funkwhale must use its documented v1/v2 track APIs and a real HTTPS listen_url.");
assert.ok(jamendo.includes("BuildConfig.JAMENDO_CLIENT_ID")
  && jamendo.includes("audiodownload_allowed")
  && jamendo.includes('optString("audiodownload", "")')
  && jamendo.includes("isSupportedLicense")
  && jamendo.includes("secureLicenseUrl")
  && !jamendo.includes('optString("audio", "")')
  && jamendo.includes('"jamendo"'),
  "Jamendo must require a configured client ID and full-track download permission; preview URLs are never used.");
assert.ok(ccmixter.includes("https://ccmixter.org/api/query")
  && ccmixter.includes("?f=js")
  && ccmixter.includes("search_type=all")
  && ccmixter.includes("&lic=open")
  && ccmixter.includes("file_format_info")
  && ccmixter.includes("media-type")
  && ccmixter.includes("download_url")
  && ccmixter.includes("isSupportedLicenseUrl")
  && ccmixter.includes("secureCcMixterUrl")
  && ccmixter.includes("secureCreativeCommonsUrl")
  && ccmixter.includes('"ccmixter"'),
  "ccMixter must use its public JSON API, filter explicit open licences, upgrade its HTTP file links to HTTPS and select actual audio files.");
assert.ok(audioVerifier.includes('setRequestProperty("Range", "bytes=0-"')
  && audioVerifier.includes("getResponseCode()")
  && audioVerifier.includes("HTTP_PARTIAL")
  && audioVerifier.includes("isAudioResponse")
  && audioVerifier.includes("isSupportedAudioMime")
  && audioVerifier.includes('endsWith(".m3u8")')
  && audioVerifier.includes("looksLikeAudioBytes")
  && audioVerifier.includes("looksLikeTextError")
  && audioVerifier.includes("BATCH_TIMEOUT_MS")
  && audioVerifier.includes("filterVerified")
  && audioVerifier.includes('setRequestProperty("Referer", "https://ccmixter.org/")'),
  "Playable search rows must pass a bounded HTTP range probe that rejects HTTP errors and HTML/JSON responses before display.");
assert.ok(service.includes("ResolvingDataSource.Factory")
  && service.includes('headers.put("Referer", "https://ccmixter.org/")')
  && service.includes('path.startsWith("/content/")'),
  "The ccMixter Referer header must be scoped only to ccMixter audio file requests.");
assert.ok(main.includes("MusicAudioUrlVerifier.filterVerified(incoming)")
  && main.includes("MusicAudioUrlVerifier.filterVerified(tracks)")
  && (main.match(/MusicAudioUrlVerifier.isAccessible\(match\)/g) || []).length >= 7,
  "Search, trending, DJ/remix shelves and chart-to-track resolution must verify the actual audio endpoint before presenting or starting a result.");
assert.ok(!main.includes("private String httpGet("),
  "Provider HTTP transport must not remain embedded in MainActivity.");
assert.ok(main.includes("completedSources[0] >= 10"));
assert.ok(main.includes("completedSources[0] >= 10 && searchResults.isEmpty()"));
assert.ok(main.includes("Audio yang bisa diputar di Auralys"));
assert.ok(main.includes("addSearchGenreChips(view)"));
assert.ok(main.includes('{"Pop Indonesia", "pop Indonesia"}')
  && main.includes('{"Lagu Viral Indonesia", "lagu Indonesia viral"}')
  && main.includes('{"Dangdut Koplo", "dangdut koplo"}')
  && main.includes('{"Campursari", "campursari Indonesia"}')
  && main.includes('{"DJ Minang", "DJ Minang remix"}')
  && main.includes('{"Pop Sunda", "pop Sunda"}')
  && main.includes('{"Tarling", "tarling Cirebon"}')
  && main.includes('{"Keroncong", "keroncong Indonesia"}')
  && main.includes('{"DJ Sholawat", "DJ sholawat remix"}')
  && main.includes('"gamelan Jawa"')
  && main.includes('"sholawat viral remix"')
  && main.includes('"DJ TikTok viral Indonesia"'),
  "Search presets and trending discovery must include Indonesian pop, regional genres, viral songs and local DJ/remix variants.");
assert.ok(main.includes('{"DJ Remix", "DJ remix"}'));
assert.ok(main.includes('{"DJ Set", "DJ set"}'));
assert.ok(main.includes('{"DJ Mashup", "DJ mashup"}'));
assert.ok(main.includes('{"DJ Indonesia", "DJ Indonesia remix"}'));
assert.ok(main.includes('{"Dangdut", "dangdut Indonesia"}'));
assert.ok(main.includes('{"Dangdut Koplo", "dangdut koplo"}'));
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
assert.ok(main.includes("private LinearLayout buildHomePage()")
  && main.includes('serifText("Selamat datang kembali", 27, TEXT, false)')
  && main.includes('text("Musik pilihan untuk menemani harimu", 12, MUTED, false)'),
  "Home must use the refreshed welcome header and subtitle.");
assert.ok(main.includes('if (searchQuery.isEmpty()) {'));
assert.ok(main.includes('Pilih genre di atas atau cari judul lagu, artis, DJ, atau remix.'));
assert.ok(main.includes('searchGeneration++;'));
assert.ok(main.includes("private void loadTrending()"));
assert.ok(main.includes("/tracks/trending?limit=30"));
assert.ok(main.includes('"DJ TikTok viral Indonesia"') && main.includes('"DJ jedag jedug"'));
assert.ok(main.includes('"DJ Jawa remix"') && main.includes('"DJ Minang remix"')
  && main.includes('"DJ Batak remix"') && main.includes('"DJ Sunda remix"'));
assert.ok(main.includes('"sholawat Indonesia"') && main.includes('"campursari"')
  && main.includes('"lagu TikTok Indonesia"'));
assert.ok(main.includes('"pop Indonesia remix"') && main.includes('"lagu TikTok viral remix"'));
assert.ok(main.includes('Uri.encode(query)') && main.includes('&limit=40&sort_method=relevant'));
assert.ok(main.includes('OpenverseSource.search(query, 20)'));
assert.ok(main.includes('ArchiveSource.search("DJ remix", 10)'));
assert.ok(main.includes('if (!exists && djMixes.size() < 300) djMixes.add(track)'));
assert.ok(main.includes('completedSources.incrementAndGet() >= 5) djMixesLoadComplete = true'));
assert.ok(main.includes("new ArrayList<>(djMixes.subList(0, Math.min(20, djMixes.size())))"),
  "The DJ & Remix home shelf must stay bounded to 20 tracks.");
assert.ok(main.includes('Math.min(120, collectionTracks.size())'));
assert.ok(main.includes("djMore.setOnClickListener(v -> {")
  && main.includes("collectionTracks.addAll(djMixes)")
  && main.includes('selectedCollectionTitle = "DJ & Remix · " + djMixes.size() + " track"'),
  "The DJ & Remix see-all action must expose the complete collection.");
assert.ok(main.includes("private void publishDjMixes"));
assert.ok(main.includes('addSection(pageView, "Lagu populer", "Charts", this::loadShazamCharts)')
  && main.includes("new ArrayList<>(trending.subList(0, Math.min(16, trending.size())))"),
  "The popular shelf must use the chart loader and a bounded trending list.");
assert.ok(main.includes('TextView djHeading = serifText("DJ & Remix", 22, TEXT, false);'));
assert.ok(main.includes("private void addTrackShelf"));
assert.ok(main.includes("if (isNativePlayableTrack(track)) cards.addView(horizontalTrackCard(track, queue)"));

assert.ok(main.includes("private boolean isDisplayableTrack(MusicTrack track)"));
assert.ok(main.includes("return isNativePlayableTrack(track)"));
assert.ok(main.includes("completedSources.incrementAndGet() >= 3"));
assert.ok(!main.includes("YouTubeMusicSource.trending()"));
assert.ok(!main.includes('serifText("Album & playlist"'));
assert.ok(main.includes("Mencari audio, katalog, album, artis, dan playlist…"));
assert.ok(main.includes("Mencari stream audio yang cocok di dalam Auralys"));
assert.ok(main.includes("Stream audio yang sah untuk lagu ini belum ditemukan di sumber Auralys."));
assert.ok(!main.includes("InAppOfficialPlayerActivity"));
assert.ok(main.includes("MusicArtwork.create(track, 384)"));
assert.ok(main.includes("private void loadArtwork(ImageView target, MusicTrack track)"));
assert.ok(main.includes('final String generatedKey = "generated:" + track.key()'));
assert.ok(main.includes("loadArtwork(target, track.artworkUrl, generated, requestToken, track)"));
assert.ok(main.includes("private Bitmap decodeArtwork(InputStream input)"));
assert.ok(main.includes("MAX_ARTWORK_BYTES = 6 * 1024 * 1024"));
assert.ok(main.includes("MAX_ARTWORK_DIMENSION = 12000"));
assert.ok(main.includes("contentType.toLowerCase(Locale.ROOT).startsWith(\"image/\")"));
assert.ok(main.includes("resolveMissingArtwork(target, sourceTrack, fallback, requestToken)"));
assert.ok(main.includes("artworkSampleSize(bounds.outWidth, bounds.outHeight)"));
assert.ok(openverse.includes("secureUrl(item.optString(\"thumbnail\", \"\"))"));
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
assert.ok(recognition.includes("/api/music/recognize")
  && recognition.includes("multipart/form-data; boundary=")
  && recognition.includes("SAMPLE_SECONDS = 12")
  && recognition.includes("lastSecondsWav"),
  "Native playback recognition must send a bounded 12-second fingerprint sample to the server-side AudD route.");
assert.ok(privacyPolicy.includes("AudD")
  && privacyPolicy.includes("cuplikan 15 detik")
  && privacyPolicy.includes("persetujuan terpisah")
  && privacyPolicy.includes("Pengaturan → Privasi")
  && privacyPolicy.includes("maksimum 12 detik")
  && privacyPolicy.includes("RECORD_AUDIO")
  && privacyPolicy.includes("tidak direkam terus-menerus"),
  "The Music privacy policy must disclose playback fingerprinting and bounded, opt-in microphone recognition.");
assert.ok(main.includes("ActivityResultContracts.RequestPermission()")
  && main.includes("Manifest.permission.RECORD_AUDIO")
  && main.includes("music_microphone_recognition_consent")
  && main.includes("MusicMicrophoneCapture.capture")
  && main.includes("MusicRecognitionSource.recognize(sampleWav)")
  && main.includes("cancelMicrophoneCapture()")
  && main.includes("showMicrophonePrivacyDialog"),
  "Ambient recognition must use explicit consent, Android runtime permission, bounded capture, cancellation and revocation.");
assert.ok(microphoneCapture.includes("new AudioRecord(")
  && microphoneCapture.includes("MediaRecorder.AudioSource.MIC")
  && microphoneCapture.includes("SAMPLE_RATE = 16000")
  && microphoneCapture.includes("SAMPLE_SECONDS = 12")
  && microphoneCapture.includes("MIN_SAMPLE_SECONDS = 6")
  && microphoneCapture.includes("new byte[]{'R', 'I', 'F', 'F'}")
  && microphoneCapture.includes("new byte[]{'W', 'A', 'V', 'E'}")
  && microphoneCapture.includes("cancelled.get()"),
  "Microphone capture must be a bounded 16 kHz mono WAV sample with cancellation and no persistent file.");
assert.ok(!main.includes("Intent.ACTION_VIEW")
  && !main.includes("openExternalUrl")
  && main.includes("tidak ada pengalihan ke aplikasi atau website lain"),
  "Song playback and metadata selection must never hand off to another app or website.");
assert.ok(main.includes("MusicRecognitionSource.recognize(audioWav)")
  && main.includes("aiSongRecognitionAttempts < 3")
  && main.includes("applyRecognizedSong")
  && main.includes("isMultiTrackAiLyricsTrack")
  && main.includes("typed.statusCode == 404")
  && main.includes("typed.statusCode == 422")
  && main.includes("String recognitionStep;")
  && main.includes("recognitionAllowed && !aiSongFingerprintMatched")
  && !main.includes("mengenali lagu jika layanan tersedia"),
  "AI Lyrics must retry fingerprint recognition after catalogue misses and retry a new vocal sample after a failed match, without assigning one song to a full DJ set.");
assert.ok(recognition.includes("READ_TIMEOUT_MS = 35000"),
  "The AudD client timeout must exceed the Worker's 30-second provider timeout.");
assert.ok(main.includes("AI sedang mengumpulkan audio yang sedang diputar"));
assert.ok(main.includes("AI_LYRICS_SESSION_MS = 5L * 60L * 1000L"));
assert.ok(main.includes("startCaptureSession(AI_LYRICS_SESSION_MS)"));
assert.ok(main.includes("nextAiAnalysisAt") && main.includes("mergeAiSnippetAlignment"));
assert.ok(main.includes("fingerprintMatchedForAlignment")
  && main.includes("LyricsSource.findWithAi("),
  "Incremental remix lyric alignment must retain the verified audio fingerprint context.");
assert.ok(main.includes("checkForMusicUpdate(true)") && main.includes("MusicUpdateManager.checkForUpdate()"));
assert.ok(main.includes("if (activityDestroyed || isFinishing() || isDestroyed() || io.isShutdown()) return;")
  && main.includes("catch (RejectedExecutionException rejected)")
  && main.includes("if (!activityDestroyed && !isFinishing() && !isDestroyed())"),
  "A delayed update callback must not submit work after Activity teardown or crash on executor shutdown.");
assert.ok(main.includes("musicUpdateCheckPending = true") && main.includes("musicUpdateCheckPending = false"));
assert.ok(main.includes('preferences.edit().putLong("music_update_last_check", System.currentTimeMillis()).apply();'));
assert.ok(main.includes("downloadAndInstallMusicUpdate"));
assert.ok(main.includes("pendingMusicUpdateApk"));
assert.ok(!main.includes("addOpenverseSourceFilters(view)"));
assert.ok(!main.includes('serifText("Di perangkat"'));
assert.ok(main.includes('TextView lyrics = pill("LIRIK", PANEL, accentColor);')
  && main.includes("lyrics.setOnClickListener(v -> showLyrics());"),
  "Now Playing must expose the synchronized lyrics action.");
assert.ok(main.includes("clearLegacyImportedLyrics"));
assert.ok(main.includes("ai_lyrics_audio_consent"));
assert.ok(main.includes("music_recognition_consent_decided")
  && main.includes("music_recognition_audio_consent")
  && main.includes("Lanjut tanpa AudD")
  && main.includes("Izinkan AudD")
  && main.includes("Cabut izin AudD"),
  "AudD song recognition must require a separate, revocable opt-in from the existing AI Lyrics audio consent.");
assert.ok(main.includes("final boolean identifySong = recognitionAllowed && !alreadyFingerprintMatched")
  && main.includes("if (typed.statusCode == 404 && recognitionAllowed"),
  "Audio must never be sent to AudD without the separate recognition consent, and AudD retries must stop when declined.");
assert.ok(main.includes("dialogInterface.dismiss();")
  && main.includes("main.post(() -> continueAiLyricsAfterConsent(track));")
  && main.includes("music_recognition_consent_decided"),
  "The next consent prompt or playback session must start only after the previous consent dialog is dismissed.");
assert.ok(main.includes('addProfileAction(view, "♫", "Lirik", "AI Lyrics · sinkronisasi dan lirik manual", this::showLyrics);'));
assert.ok(main.includes("lyricsImportLauncher")
  && main.includes("importLyricsFromUri")
  && main.includes('new String[]{"text/plain", "application/x-subrip"}')
  && main.includes("manualLyrics.put(trackKey, imported)")
  && main.includes("imported.indexOf(0) >= 0"),
  "Manual lyrics must import bounded UTF-8 LRC/TXT files, preserve real LRC timestamps and keep TXT unsynchronized.");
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
  && lyrics.includes("findWithAi"));
assert.ok(lyrics.includes("sampleEndMs"));
assert.ok(lyrics.includes("findWithProviders")
  && lyrics.includes("findBetterLyrics")
  && lyrics.includes("findKuGouLyrics")
  && lyrics.includes("findLyricsPlus")
  && lyrics.includes("findPaxsenixLyrics")
  && lyrics.includes("findZemerLyrics")
  && lyrics.includes("ZemerLyricsPageParser.parseJyrics")
  && lyrics.includes("ZemerLyricsPageParser.parseShironet")
  && lyrics.includes("ZemerLyricsPageParser.parseTab4u")
  && lyrics.includes("ZemerLyricsPageParser.parseZemirotDb")
  && lyrics.includes("ZemerLyricsPageParser.parseLyricsTranslate")
  && lyrics.includes("https://search.zemer.io/lyrics/resolve")
  && lyrics.includes("X-Zemer-Lyrics-Client")
  && lyrics.includes("zemerJkaraokeResult")
  && lyrics.includes("zemerAppleResult")
  && lyrics.includes("zemerSimpMusicResult")
  && lyrics.includes("zemerKugouResult")
  && lyrics.includes("applyZemerLineTimes")
  && lyrics.includes("zemerLineKey")
  && lyrics.includes("findMatchingYouTubeVideoId(track)")
  && lyrics.includes("https://api-lyrics.simpmusic.org/v1/")
  && lyrics.includes("https://krcs.kugou.com/search")
  && lyrics.includes('if ("None".equalsIgnoreCase(replyType))')
  && lyrics.includes("findYouTubeMusicLyrics")
  && lyrics.includes("findYouTubeSubtitleLyrics")
  && lyrics.includes("findLyricsBrowseId")
  && lyrics.includes("timedLyricsData")
  && lyrics.includes("https://lyrics-api.boidu.dev/getLyrics")
  && lyrics.includes("https://lyrics.kugou.com/search")
  && lyrics.includes("https://lyrics.kugou.com/download")
  && lyrics.includes("https://lyricsplus.prjktla.my.id")
  && lyrics.includes("https://lyricsplus.binimum.org")
  && lyrics.includes("https://lyrics.paxsenix.org/apple-music/lyrics"),
  "The lyrics engine must support ordered Better Lyrics, LRCLIB, LyricsPlus, KuGou, Paxsenix, Zemer and YouTube Music/subtitle providers.");
assert.ok(zemerPageParser.includes("parseJyrics")
  && zemerPageParser.includes("parseShironet")
  && zemerPageParser.includes("parseTab4u")
  && zemerPageParser.includes("parseZemirotDb")
  && zemerPageParser.includes("parseLyricsTranslate")
  && zemerPageParser.includes("FROM_HTML_MODE_LEGACY"),
  "Zemer's public HTML sources must use dedicated bounded page parsers.");
assert.ok(lyrics.includes("parseTtmlLyrics")
  && lyrics.includes("new TimedWord")
  && lyrics.includes("final List<TimedLine> timedLines")
  && lyrics.includes("OFFSET")
  && lyrics.includes("offsetMs"),
  "Better Lyrics TTML must retain available word timing, and imported LRC offsets must be applied.");
assert.ok(lyrics.includes("WORD_TIMESTAMP")
  && lyrics.includes("parseTimedWords")
  && lyrics.includes("ttmlContent")
  && lyrics.includes("elrcMultiPerson")
  && lyrics.includes("parsePaxsenixContent"),
  "Enhanced LRC, LyricsPlus syllables and Paxsenix word timing must map to the same synchronized line/word model.");
assert.ok(main.includes("lyricsLyricsPlusEnabled")
  && main.includes("lyricsPaxsenixEnabled")
  && main.includes("lyricsZemerEnabled")
  && main.includes("lyricsYouTubeMusicEnabled")
  && main.includes("lyricsYouTubeSubtitleEnabled")
  && main.includes('"LyricsPlus"')
  && main.includes('"Paxsenix"')
  && main.includes('"Zemer"')
  && main.includes('"YouTubeMusic"')
  && main.includes('"YouTubeSubtitle"'),
  "LyricsPlus, Paxsenix and both YouTube lyrics sources must be independently enabled and included in saved provider priority.");
assert.ok(youtube.includes("getNextResponse")
  && youtube.includes("getLyricsBrowseResponse")
  && youtube.includes("/youtubei/v1/next?alt=json")
  && youtube.includes("/youtubei/v1/browse?alt=json"),
  "YouTube Music lyrics discovery must use metadata/browse endpoints only.");
assert.ok(main.includes("lyricsWordHighlightEnabled")
  && main.includes("findActiveLyricsWord")
  && main.includes("buildWordHighlightedLine")
  && main.includes("new ForegroundColorSpan(color)")
  && main.includes("Sorot kata per kata jika timestamp tersedia"),
  "Word-synchronized TTML lyrics must highlight the active word only when provider timestamps exist.");
assert.ok(lyricsTransform.includes('Transliterator.getInstance("Any-Latin")')
  && lyricsTransform.includes('"/api/i18n/translate"')
  && lyricsTransform.includes("MAX_BATCH_LINES = 24")
  && lyricsTransform.includes("MAX_LINE_CHARS = 400")
  && lyricsTransform.includes("translateBatch")
  && lyricsTransform.includes("isSupportedLanguage"),
  "Romanization must run locally and translation must use bounded, line-preserving requests.");
assert.ok(main.includes("showLyricsTranslationLanguageDialog")
  && main.includes("requestLyricsRomanization")
  && main.includes("TERJEMAHKAN")
  && main.includes("ROMANISASI")
  && main.includes("lyrics_translation_language"),
  "The lyrics player must expose translation-language selection and romanization actions.");
assert.ok(main.includes("showLyricsShareStudioDialog")
  && main.includes("LyricsShareCardRenderer.render")
  && main.includes("FileProvider.getUriForFile")
  && main.includes("KARTU LIRIK")
  && fileProviderPaths.includes('path="lyrics-share/"')
  && lyricsShare.includes("THEME_MIDNIGHT")
  && lyricsShare.includes("THEME_AMBER")
  && lyricsShare.includes("THEME_PAPER")
  && lyricsShare.includes("Bitmap.CompressFormat.PNG"),
  "The lyrics screen must render and securely share themed PNG lyric cards through FileProvider.");
assert.ok(main.includes("applyLyricsKaraokeMode")
  && main.includes("KARAOKE AKTIF")
  && main.includes("karaokeMode[0]")
  && main.includes("Math.abs(i - focus) <= 1")
  && main.includes("Mode karaoke memerlukan lirik bertimestamp"),
  "Karaoke mode must focus the active timestamped line and its adjacent lines without inventing timing.");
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
assert.ok(audioEffects.includes("new Equalizer"));
assert.ok(main.includes("setShuffleModeEnabled"));
assert.ok(main.includes("REPEAT_MODE_ALL"));
assert.ok(queueStore.includes("playback_queue_snapshot_v1")
  && queueStore.includes("schemaVersion")
  && queueStore.includes("currentIndex")
  && queueStore.includes("positionMs")
  && queueStore.includes("shuffleEnabled")
  && queueStore.includes("shuffleOrder")
  && queueStore.includes("isValidPermutation")
  && queueStore.includes("MAX_QUEUE_ITEMS")
  && main.includes("captureShuffleOrder")
  && main.includes("getFirstWindowIndex(true)")
  && main.includes("getNextWindowIndex")
  && main.includes("remapShuffleOrder")
  && main.includes("ACTION_SET_SHUFFLE_ORDER")
  && service.includes("new ShuffleOrder.DefaultShuffleOrder(order, seed)")
  && service.includes("isValidShuffleOrder"),
  "Queue snapshots must preserve the exact Media3 shuffle permutation, validate/remap it across filtered tracks, and restore it in the playback service.");
assert.ok(main.includes("restorePlaybackQueueIfEmpty()")
  && main.includes("persistPlaybackQueue()")
  && main.includes("controller.getMediaItemCount() > 0")
  && main.includes("onTimelineChanged")
  && main.includes("onShuffleModeEnabledChanged")
  && main.includes("onRepeatModeChanged")
  && main.includes("queuePersistenceTick")
  && main.includes("main.postDelayed(this, 10000L)")
  && main.includes("controller.pause();")
  && main.includes("reason != Player.MEDIA_ITEM_TRANSITION_REASON_PLAYLIST_CHANGED")
  && main.includes("!restoredKeys.add(track.key())"),
  "The app must restore the previous queue only when the Media3 service has no live queue and persist queue changes while backgrounded.");
assert.ok(main.includes('"Putar berikutnya"')
  && main.includes('"Tambahkan ke antrean"')
  && main.includes("private void addTrackToQueue(MusicTrack track, boolean playNext)")
  && main.includes("controller.addMediaItem(insertionIndex, track.toMediaItem())")
  && main.includes("Lagu sudah ada di antrean.")
  && main.includes("if (!isNativePlayableTrack(track))"),
  "Playable track actions must support play-next and enqueue while rejecting catalogue-only metadata and duplicate queue entries.");
assert.ok(main.includes("private void moveQueueItem(int fromIndex, int toIndex, AlertDialog dialog)")
  && main.includes("controller.moveMediaItem(fromIndex, toIndex)")
  && main.includes("controller.isCommandAvailable(Player.COMMAND_CHANGE_MEDIA_ITEMS)")
  && main.includes("Pindahkan ")
  && main.includes("currentMarker + (index + 1)")
  && main.includes("persistPlaybackQueue();"),
  "The queue must support reorder up/down controls, identify the current track and persist removals/reordering.");
assert.ok(main.includes("createPlaylist"));
assert.ok(main.includes("favorites"));
assert.ok(main.includes("showQueueDialog"));
assert.ok(main.includes("showPlaybackSpeedDialog"));
assert.ok(main.includes("showSleepTimerDialog"));
assert.ok(main.includes('{"◈", "Jelajahi", "browse"}')
  && main.includes('case "browse": pageHost.addView(buildBrowsePage()); break;')
  && main.includes("private LinearLayout buildBrowsePage()")
  && main.includes('String[] pages = {"home", "browse", "library", "search"};'),
  "Auralys bottom navigation must expose Home, Browse, Library and Search.");
assert.ok(main.includes("Top 50 Indonesia")
  && main.includes("Rilisan Baru")
  && main.includes("private void addBrowseTile")
  && main.includes('{"Nostalgia", "nostalgia hits"}')
  && main.includes("Katalog chart; sebagian entri hanya metadata"),
  "Auralys Browse must expose charts, new-release discovery, moods and safe metadata-only chart messaging.");
assert.ok((main.match(/if \("home"\.equals\(page\) \|\| "browse"\.equals\(page\)\) refreshCurrentPagePreservingScroll\(\);/g) || []).length >= 4,
  "Browse must refresh when trending, charts, DJ mixes and recommendations finish loading.");
assert.ok(main.includes("showSkipSilenceDialog")
  && main.includes("Lewati keheningan")
  && main.includes('prefs.getBoolean("skip_silence", false)'),
  "Auralys must expose a persistent skip-silence setting in Settings and player controls.");
assert.ok(service.includes("ACTION_SET_SKIP_SILENCE")
  && service.includes("player.setSkipSilenceEnabled(skipSilenceEnabled)")
  && service.includes("EXTRA_SKIP_SILENCE_ENABLED"),
  "Skip silence must be applied by the native Media3 ExoPlayer service.");
assert.ok(main.includes("Setelah lagu ini selesai")
  && main.includes("fade-out 30 detik")
  && main.includes("EXTRA_SLEEP_TIMER_END_OF_TRACK")
  && main.includes("EXTRA_SLEEP_TIMER_FADE_OUT_MS"),
  "Auralys sleep timer must expose end-of-track stop and timed fade-out modes.");
assert.ok(service.includes("MEDIA_ITEM_TRANSITION_REASON_AUTO")
  && service.includes("startSleepFadeOut")
  && service.includes("sleepFadeStartVolume * (1f - progress)")
  && service.includes("finishSleepTimer"),
  "Auralys sleep timer must stop after the current track and fade audio before pausing.");
assert.ok(libraryOptions.includes('{"Lagu", "all"}')
  && libraryOptions.includes('{"Album", "albums"}')
  && libraryOptions.includes('{"Artis", "artists"}')
  && main.includes("addLibraryGroupRows")
  && main.includes('libraryFilter = (albums ? "album:" : "artist:") + entry.getKey()')
  && main.includes('private String libraryGroupParentFilter = "albums";'),
  "Auralys Library must group local tracks by album and artist and open a filtered collection view.");
assert.ok(read("app/src/main/res/values/strings.xml").includes("<string name=\"app_name\">Auralys</string>"));
assert.ok(!main.includes("ARYANZZ MUSIC") && !main.includes("ARYANZZ Music"),
  "Android user-facing brand text must use Auralys; legacy package and preference identifiers remain compatible.");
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
assert.ok(openverse.includes("isCommerciallyUsableLicense(licenseCode, licenseUrl)")
  && openverse.includes('"cc0".equals(normalized)')
  && openverse.includes('"by-sa".equals(normalized)')
  && openverse.includes('normalizedUrl.contains("/by-nc")')
  && openverse.includes('normalizedUrl.contains("/by-nd")')
  && openverse.includes('isCreativeCommonsLicenseUrl(normalizedUrl)'),
  "Openverse discovery must match each allowed license code to its HTTPS Creative Commons URL and reject NC/ND terms.");
assert.ok(archive.includes("https://archive.org/advancedsearch.php"));
assert.ok(archive.includes("licenseurl:http*") && archive.includes("archive.org/download/"));
assert.ok(archive.includes("isSpokenWordItem") && archive.includes("collection:librivox*")
  && archive.includes("audio_book*"), "Internet Archive audiobooks and spoken-word collections must not be shown as music.");
assert.ok(archiveLive.includes("isSpokenWordItem") && archiveLive.includes("archive-track-meta.json"));
assert.ok(wikimedia.includes("commons.wikimedia.org/w/api.php"));
assert.ok(wikimedia.includes("iiprop=url%7Cextmetadata"));
assert.ok(track.includes("/stream?app_name=Auralys"));
assert.ok(track.includes("return streamUrl;"));
assert.ok(!track.includes("aryanzz-ytmusic://"));
assert.ok(main.includes("private final ExecutorService searchIo = Executors.newFixedThreadPool(6)"));
assert.ok(main.includes("private final ExecutorService artworkIo = Executors.newFixedThreadPool(4)"));
assert.ok(main.includes("cancelSearchTasks()"));
assert.ok(main.includes("searchResultsAutoScrolled"));
assert.ok(main.includes("safeArtworkHost(address)"));
assert.ok(openverse.includes('String artwork = secureUrl(item.optString("thumbnail", ""))')
  && openverse.includes("private static String secureUrl(String value)")
  && openverse.includes('"https".equalsIgnoreCase(parsed.getProtocol())'),
  "Openverse cover URLs must be normalized and HTTPS-only before they reach the artwork loader.");
assert.ok(main.includes("metadata saja · ketuk untuk mencari stream")
  && main.includes("resolveCatalogTrack(track)")
  && !main.includes("Intent.ACTION_VIEW"),
  "Shazam chart discovery may remain metadata-only, but selection resolves only to native audio inside Auralys.");
assert.ok(main.includes("getResponseCode()"));
assert.ok(main.includes("Track row tapped source=")
  && main.includes("playTrack invoked source=")
  && main.includes("Playback controller connected; pendingTrack=")
  && main.includes("Playback controller is not ready; retaining selected track as pending."),
  "Playback diagnostics must distinguish a dropped row tap from an unavailable MediaController.");
assert.ok(main.includes("image/webp,image/png,image/jpeg"));
assert.ok(main.includes("if (activityDestroyed || isFinishing() || isDestroyed()) return;"));
assert.ok(main.includes("RejectedExecutionException"));
assert.ok(playbackSmoke.includes("uiautomator"));
assert.ok(playbackSmoke.includes("recover_launcher_anr()")
  && playbackSmoke.includes("# First-boot Pixel Launcher")
  && playbackSmoke.includes('tap_bottom_tab("Cari")')
  && playbackSmoke.includes('exact_description=label, package_name=APP_PACKAGE')
  && playbackSmoke.includes('assert_library_filters()'),
  "The emulator test must dismiss a Pixel Launcher ANR overlay before querying the Music app.");
assert.ok(playbackSmoke.includes('if find_node(last_root, text_fragment="Pixel Launcher isn\'t responding") is not None:')
  && playbackSmoke.includes("recover_launcher_anr()"),
  "The emulator UI wait loop must recover from a launcher ANR whenever it appears.");
assert.ok(playbackSmoke.includes("wait_for_media_playing"));
assert.ok(playbackSmoke.includes("wait_for_audius_result(TRACK_TITLE, TRACK_ARTIST)"));
assert.ok(playbackSmoke.includes('"toybox", "nc", "-z", "-w", "4", "api.audius.co", "443"')
  && playbackSmoke.includes('"tcp_audius_443": tcp_ok')
  && playbackSmoke.includes("and tcp_ok")
  && playbackSmoke.includes("for attempt in range(12)")
  && playbackSmoke.includes("GITHUB_STEP_SUMMARY"),
  "The emulator must wait for real Audius TCP reachability and preserve detailed network diagnostics.");
assert.ok(playbackSmoke.includes("Retry once only if the result row is still on screen")
  && playbackSmoke.includes("remaining_result is not None"),
  "The playback test must retry a dropped track-row tap once without double-tapping after navigation.");
assert.ok(workflow.includes("Upload Android emulator diagnostics\n        if: always()"),
  "Android emulator network and playback diagnostics must be uploaded even when the live playback test is skipped.");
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
assert.ok(playbackSmoke.includes("expected_title=TRACK_TITLE")
  && playbackSmoke.includes("PASS Auralys Music in-app Audius catalogue search")
  && !playbackSmoke.includes("expected_title=qa_title"),
  "The emulator must verify the exact live catalogue track, not an obsolete manually injected URL.");
assert.ok(playbackSmoke.includes('STATUS_FILE = ARTIFACTS / "emulator-playback-status.txt"')
  && playbackSmoke.includes("STATUS_FILE.write_text"),
  "The playback smoke test must leave an explicit pass/skip result for CI.");
assert.ok(playbackSmoke.includes('"--compressed"')
  && playbackSmoke.includes('"/sdcard/window.xml"')
  && playbackSmoke.includes("for attempt in range(3)")
  && playbackSmoke.includes("UIAutomator did not create a readable hierarchy"),
  "The emulator must retry accessibility-tree capture and fall back to Android's default hierarchy path.");
assert.ok(workflow.includes("Publish installable APK artifact before emulator QA"));
assert.ok(workflow.includes('echo "ARYANZZ_EXPECTED_VERSION_CODE=$VERSION_CODE" >> "$GITHUB_ENV"')
  && workflow.includes('INSTALLED_VERSION_CODE="$(adb shell dumpsys package app.aryanzz.tube')
  && workflow.includes("grep -oE 'versionCode=[0-9]+' | head -n 1 | cut -d= -f2")
  && workflow.includes("adb shell am start -W -n app.aryanzz.tube/.MainActivity")
  && !workflow.includes("app.aryanzz.tube/app.aryanzz.music.MainActivity")
  && workflow.includes('if [ -z "$INSTALLED_VERSION_CODE" ] || [ "$INSTALLED_VERSION_CODE" != "$ARYANZZ_EXPECTED_VERSION_CODE" ]; then')
  && workflow.includes('if [ "$BASE_VERSION_CODE" != "1109" ]; then echo "::error::Expected')
  && workflow.includes('if [ -z "$INSTALLED_VERSION_CODE" ] || [ "$INSTALLED_VERSION_CODE" != "$ARYANZZ_EXPECTED_VERSION_CODE" ]; then echo "::error::Installed')
  && !workflow.includes('grep -m1 "versionCode=200"'),
  "The emulator must compare the installed package versionCode exactly with the APK built in this workflow, including run numbers above 999.");
assert.ok(workflow.includes("android-emulator-runner"));
assert.ok(workflow.includes("aryanzz-music-playing.png"));
assert.ok(workflow.includes("if [ -s build-artifacts/aryanzz-music-playing.png ]; then grep -q '^PASS ' build-artifacts/emulator-playback-status.txt; elif grep -q '^SKIP live Audius playback QA:'")
  && workflow.includes("Main branch release QA requires a network-validated live Audius playback run.")
  && workflow.includes("Public release remains blocked."),
  "CI must keep the emulator result gate on one shell line and require live playback before main-branch release.");
assert.ok(workflow.includes("ARYANZZ_MUSIC_PUBLIC_RELEASE"));
assert.ok(workflow.includes("Publish verified Auralys Music release\n        if: false")
  && workflow.includes("aryanzz-music-qa-"),
  "The Music workflow must never publish a public release and must label APK artifacts as QA builds.");
assert.ok(worker.includes("aryanzz-music-update.json"));
assert.ok(wrangler.includes('ARYANZZ_MUSIC_PUBLIC_RELEASE = "false"'));
assert.ok(wrangler.includes("[previews.ai]") && wrangler.includes('binding = "AI"')
  && wrangler.includes('ARYANZZ_BUILD_VERSION = "__ARYANZZ_VERSION__"'),
  "The private Music Preview must expose Workers AI for AI Lyrics without inheriting production D1 or paid-provider bindings.");
assert.ok(wrangler.includes('ARYANZZ_MUSIC_PROVIDER_AUTH_ENABLED = "false"'));
assert.ok(worker.includes('import { handleAppleMusicDeveloperToken } from "./music-provider-auth.js";'));
assert.ok(worker.includes('if(url.pathname==="/api/music/apple/developer-token")return handleAppleMusicDeveloperToken(request,env);'));
assert.ok(backup.includes('"aryanzz-music-backup"'));
assert.ok(backup.includes("MAX_BACKUP_BYTES"));
assert.ok(backup.includes("schemaVersion"));
assert.ok(backup.includes("string_set"));
assert.ok(backup.includes("isSensitiveKey"));
assert.ok(backup.includes('value.contains("pin")')
  && pinManager.includes("PBKDF2WithHmacSHA256")
  && pinManager.includes("PBKDF2WithHmacSHA1")
  && pinManager.includes("MessageDigest.isEqual")
  && pinManager.includes("SecureRandom"),
  "PIN hashes must be salted, iterated, constant-time verified and excluded from backups.");
assert.ok(main.includes("private void showPinUnlockIfRequired()")
  && main.includes("private void showPinSettingsDialog()")
  && main.includes("app_pin_hash")
  && main.includes("if (isPinEnabled()) pinUnlocked = false")
  && main.includes("isPinEnabled() && !pinUnlocked"),
  "The optional app PIN must lock on launch and when the app returns from background.");
assert.ok(backup.includes("editor.commit()"));
assert.ok(main.includes("backupExportLauncher"));
assert.ok(main.includes("backupImportLauncher"));
assert.ok(main.includes("MusicBackupManager.exportBackup"));
assert.ok(main.includes("MusicBackupManager.importBackup"));
assert.ok(main.includes("Cadangan & Pemulihan"));
assert.ok(main.includes("Pulihkan cadangan?"));
assert.ok(main.includes("restoreBackup(selectedBackup)"));
assert.ok(main.includes("searchHistory.clear()") && main.includes("manualLyrics.clear()"));
assert.ok(main.includes("Intent.ACTION_CREATE_DOCUMENT"));
assert.ok(main.includes("Intent.ACTION_OPEN_DOCUMENT"));
assert.ok(playlistInterchange.includes("#EXTM3U"));
assert.ok(playlistInterchange.includes("parseCsv"));
assert.ok(playlistInterchange.includes("exportM3u"));
assert.ok(playlistInterchange.includes("exportCsv"));
assert.ok(playlistInterchange.includes("MAX_INPUT_CHARS"));
assert.ok(playlistInterchange.includes("artist_name"));
assert.ok(main.includes("playlistImportLauncher"));
assert.ok(main.includes("playlistExportLauncher"));
assert.ok(main.includes("PlaylistInterchange.parse"));
assert.ok(main.includes("PlaylistInterchange.exportM3u"));
assert.ok(main.includes("PlaylistInterchange.exportCsv"));
assert.ok(main.includes("Impor playlist CSV / M3U"));
assert.ok(statsStore.includes("recordPlayStarted"));
assert.ok(statsStore.includes("getRecentlyPlayed")
  && statsStore.includes("lastPlayedAt")
  && statsStore.includes("mediaId"),
  "Played must expose a stable media key, play count and recency for a full in-app played list.");
assert.ok(main.includes('addHeaderAction(headerActions, "◷", "Played", () -> showPage("history"))')
  && main.includes('"Recently Played"')
  && main.includes('private LinearLayout buildHistoryPage()')
  && main.includes("MusicStatsStore.getRecentlyPlayed(this, 500)")
  && main.includes("500) history.remove"),
  "Played must remain reachable from Home and the profile header, and playback history must retain up to 500 unique tracks.");
assert.ok(main.includes('"× Played"')
  && main.includes('addTrackRows(view, visible, visible.size(), playedStats)')
  && main.includes("MusicStatsStore.TrackStat playedStat"),
  "Played must display per-track play counts alongside the native playable history list.");
assert.ok(main.includes("if (isPlaying) {")
  && main.includes("addHistory(currentTrack)")
  && !main.includes("controller.play();\n        addHistory(track);"),
  "History should be recorded only after Media3 confirms playback, not when a stream merely gets queued.");
assert.ok(!main.includes("Intent.ACTION_VIEW")
  && !main.includes("Intent.parseUri(")
  && !main.includes("new WebView")
  && main.includes('TextView lyrics = pill("LIRIK", PANEL, accentColor)')
  && main.includes("miniLyrics.setOnClickListener(v -> showLyrics())")
  && main.includes("private void showLyricsDialog(MusicTrack track, LyricsSource.LyricsResult result)"),
  "Full-track playback and synchronized lyrics must be accessible inside Auralys Music without website or external-app handoff.");
assert.ok(main.includes('details += " · " + formatListeningTime(playedStat.listenedMs) + " didengar"')
  && main.includes("MusicStatsStore.getRecentlyPlayed(this, 500)"),
  "Played rows must show both play counts and accumulated listening time.");
assert.ok(statsStore.includes("recordListeningTime"));
assert.ok(statsStore.includes("last30DaysMs"));
assert.ok(statsStore.includes("topArtists"));
assert.ok(statsStore.includes("topAlbums"));
assert.ok(service.includes("MusicStatsStore.recordPlayStarted"));
assert.ok(service.includes("MEDIA_ITEM_TRANSITION_REASON_REPEAT")
  && service.includes("beginStatsFor(mediaItem, repeatedPlay)"),
  "Played counts must include repeated and auto-advanced plays even when the queue repeats the same media ID.");
assert.ok(service.includes("MusicStatsStore.recordListeningTime"));
assert.ok(service.includes("postDelayed(statsTick, 5000L)"));
assert.ok(main.includes("buildStatsPage"));
assert.ok(main.includes("shareMusicRecap"));
assert.ok(main.includes("Statistik & Recap"));
assert.ok(manifest.includes(".PodcastActivity")
  && main.includes("new Intent(this, PodcastActivity.class)"),
  "Podcast RSS must be reachable from Home and Library.");
assert.ok(main.includes("PodcastStore.loadTracks(this)")
  && main.includes("PodcastStore.findTrack(MainActivity.this, item.mediaId)")
  && main.includes('"podcast".equals(source)')
  && main.includes('"podcast".equals(track.source)'),
  "Podcast tracks must be recognized by the shared Media3 queue and excluded from automatic music lyrics.");
assert.ok(podcastParser.includes("MAX_EPISODES = 100")
  && podcastParser.includes("disallow-doctype-decl")
  && podcastParser.includes("isAudioUrl")
  && podcastParser.includes("parseDurationMs"),
  "Podcast parsing must be bounded, reject XML entities and accept supported audio enclosures only.");
assert.ok(podcastSource.includes("MAX_FEED_BYTES = 2 * 1024 * 1024")
  && podcastSource.includes("MAX_REDIRECTS = 5")
  && podcastSource.includes("requireHttps(current.resolve(location).toString())")
  && podcastSource.includes("new MusicTrack("),
  "Podcast retrieval must cap feed payloads, validate HTTPS redirects and create native Media3 tracks.");
assert.ok(podcastStore.includes('"podcast_feeds_v1"')
  && podcastStore.includes('"podcast_recent_tracks_v1"')
  && podcastStore.includes("MAX_FEEDS = 100")
  && podcastStore.includes("MAX_TRACKS = 500"),
  "Podcast subscriptions and recent episode metadata must be bounded and stored in app-private backup preferences.");
assert.ok(podcastActivity.includes("new MediaController.Builder")
  && podcastActivity.includes("controller.setMediaItem(track.toMediaItem())")
  && podcastActivity.includes("controller.addMediaItem")
  && podcastActivity.includes("PodcastStore.rememberTrack")
  && podcastActivity.includes("PodcastStore.remove"),
  "Podcast episodes must play and queue through the existing Media3 session, with subscription removal.");
assert.ok(podcastParserTest.includes("RSS, Atom")
  && podcastParserTest.includes("file:///etc/passwd")
  && podcastParserTest.includes("video/mp4"),
  "Podcast parser contract tests must cover RSS, Atom, unsafe XML and non-audio enclosures.");
assert.ok(privacyPolicy.includes("Better Lyrics")
  && privacyPolicy.includes("YouTube Subtitle")
  && privacyPolicy.includes("Podcast RSS/Atom"),
  "Privacy policy must disclose lyrics provider metadata requests and podcast feed access.");
assert.ok(workflow.includes("Podcast RSS and Atom parser contract tests")
  && workflow.includes("PodcastFeedParserTest.java"),
  "Android QA must run the RSS/Atom parser contract tests.");

const nativePlaybackGate = main.slice(
  main.indexOf("private boolean isNativePlayableTrack("),
  main.indexOf("private boolean isDisplayableTrack(")
);
assert.ok(nativePlaybackGate.includes('"funkwhale"')
  && nativePlaybackGate.includes('"jamendo"')
  && nativePlaybackGate.includes('"ccmixter"')
  && providerRegistry.includes('"Funkwhale"')
  && providerRegistry.includes('"Jamendo"')
  && providerRegistry.includes('"ccmixter"'),
  "Funkwhale, Jamendo and ccMixter must be registered and accepted by the native Media3 playback gate.");
const nativePlayFlow = main.slice(
  main.indexOf("private void playTrack("),
  main.indexOf("private void handlePlaybackFallback(")
);
const chartResolveFlow = main.slice(
  main.indexOf("private void resolveCatalogTrack("),
  main.indexOf("private void loadShazamCharts(")
);
const lyricsLookupFlow = main.slice(
  main.indexOf("private void lookupCatalogLyrics("),
  main.indexOf("private void launchLyricsImport(")
);
assert.ok(nativePlaybackGate.includes('"audius"')
  && nativePlaybackGate.includes('"openverse"')
  && nativePlaybackGate.includes('"internet_archive"')
  && nativePlaybackGate.includes('"wikimedia_commons"')
  && nativePlaybackGate.includes('return "https".equals(scheme) && uri.getHost() != null;'),
  "Online tracks must have a direct HTTPS stream and an explicitly supported native provider.");
assert.ok(nativePlayFlow.includes("controller.setMediaItems(mediaItems, selected, 0L)")
  && nativePlayFlow.includes("controller.prepare();")
  && nativePlayFlow.includes("controller.play();")
  && nativePlayFlow.includes('showPage("now")'),
  "Tapping a playable song must start Media3 and open Now Playing inside Auralys.");
assert.ok(chartResolveFlow.includes("playTrack(playable, Collections.singletonList(playable))")
  && chartResolveFlow.includes("tidak ada pengalihan ke aplikasi atau website lain")
  && !chartResolveFlow.includes("startActivity("),
  "Metadata-only chart results may only resolve to native streams and must never launch an external player.");
assert.ok(lyricsLookupFlow.includes("LyricsSource.findWithProviders(track, getEnabledLyricsProviders())")
  && lyricsLookupFlow.includes("showLyricsDialog(track, finalResult)")
  && lyricsLookupFlow.includes("requestAiLyricsFallback(track, true)"),
  "Playing a track must offer in-app synchronized catalogue lyrics with opt-in AI fallback.");

const discoveryGate = main.slice(
  main.indexOf("private boolean isDiscoveryMetadataTrack("),
  main.indexOf("private void handleTrackTap(")
);
const searchResultsUi = main.slice(
  main.indexOf('TextView onlineHeading = serifText("Audio yang bisa diputar di Auralys"'),
  main.indexOf("return view;", main.indexOf('TextView onlineHeading = serifText("Audio yang bisa diputar di Auralys"'))
);
const metadataRouting = main.slice(
  main.indexOf("private void publishSearchResults("),
  main.indexOf("private void publishCatalogResults(")
);
const miniPlayerFlow = main.slice(
  main.indexOf("private void updateMiniPlayer("),
  main.indexOf("private void updateNavigation(")
);
assert.ok(discoveryGate.includes('"apple_catalog"')
  && discoveryGate.includes('"shazam_chart"')
  && discoveryGate.includes("return isNativePlayableTrack(track);"),
  "Apple/Shazam metadata must never be considered playable search results.");
assert.ok(metadataRouting.includes("if (!isDisplayableTrack(track)) continue;")
  && !metadataRouting.includes("catalogResults")
  && !metadataRouting.includes("isDiscoveryMetadataTrack(track)"),
  "Ordinary search must publish only direct-play audio and discard metadata-only provider results.");
assert.ok(!searchResultsUi.includes("Lihat metadata katalog")
  && !searchResultsUi.includes("Katalog metadata · bukan audio")
  && searchResultsUi.includes("addTrackRows(view, displayResults, displayResults.size())")
  && searchResultsUi.includes("addTrackRows(view, searchMetadataResults, Math.min(80, searchMetadataResults.size()), null, true)")
  && searchResultsUi.includes("Katalog metadata · Apple Music & YouTube Music"),
  "The search page must keep direct-play audio and metadata-only catalogue results in separate sections.");
assert.ok(main.includes("artist.setMaxLines(isDiscoveryMetadataTrack(track) ? 2 : 1)"),
  "Discovery metadata rows must not truncate their source state on narrow screens.");
assert.ok(miniPlayerFlow.includes("activeItem != null && currentTrack != null")
  && miniPlayerFlow.includes("controller.getMediaItemCount() == 0"),
  "The mini-player must represent the active Media3 item and hide stale selections.");
assert.ok(chartResolveFlow.includes("queries.add(titleOnly)")
  && chartResolveFlow.includes("findSameTitleAudiusTrack(chartTrack, candidates)")
  && chartResolveFlow.includes("Stream audio yang sah")
  && !chartResolveFlow.includes("startActivity("),
  "Chart resolution must retry a title-only search while retaining exact title/artist matching and native-only playback.");
assert.ok(lyrics.includes("if (status >= 400 && status < 500) {")
  && lyrics.includes("Non-retryable provider authorization failures are treated as a miss.")
  && lyrics.includes("application/ttml+xml")
  && lyrics.includes("Provider lirik sementara tidak dapat diakses."),
  "Lyrics provider 401/403 and other non-retryable 4xx responses must not abort the provider chain or leak a raw HTTP error.");
assert.ok(statsStore.includes("PERSIST_EXECUTOR")
  && statsStore.includes("PERSIST_SCHEDULED")
  && statsStore.includes("MAX_TRACKS = 2000")
  && statsStore.includes("MAX_DAYS = 400")
  && statsStore.includes(".commit()"),
  "Played statistics must be bounded and persisted off the playback/main thread.");
assert.ok(queueStore.includes("tracks.size() > MAX_QUEUE_ITEMS")
  && queueStore.includes("currentOrderPosition")
  && queueStore.includes("playbackIndices")
  && queueStore.includes("savedCurrentIndex = 0;")
  && queueStore.includes("restoredCurrentIndex"),
  "A queue longer than the snapshot cap must retain the actual current song and the next tracks in playback order.");
const pushTrigger = workflow.slice(workflow.indexOf("  push:"), workflow.indexOf("  pull_request:"));
assert.ok(pushTrigger.includes("branches: [main]")
  && !pushTrigger.includes("feat/aryanzz-auralys-visual-refresh-20261208"),
  "Feature branches must be validated once by pull_request, not duplicated by push and PR events.");
console.log("PASS Auralys Music: native Media3 streams, provider readiness safeguards, reference-style Now Playing UI, EQ presets, bass boost, reverb, pitch lock, Shazam charts, DJ/remix discovery, artwork, lyrics, queue, privacy and private-release guards.");
