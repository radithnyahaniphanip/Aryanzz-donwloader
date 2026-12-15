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
const openverseLiveSmoke = readFileSync(new URL("../tests/openverse-live-smoke.mjs", import.meta.url), "utf8");
const apple = read("app/src/main/java/app/aryanzz/music/AppleMusicSource.java");
const shazam = read("app/src/main/java/app/aryanzz/music/ShazamSource.java");
const archive = read("app/src/main/java/app/aryanzz/music/ArchiveSource.java");
const wikimedia = read("app/src/main/java/app/aryanzz/music/WikimediaSource.java");
const deezer = read("app/src/main/java/app/aryanzz/music/DeezerSource.java");
const musicbrainz = read("app/src/main/java/app/aryanzz/music/MusicBrainzSource.java");
const lyrics = read("app/src/main/java/app/aryanzz/music/LyricsSource.java");
const catalogueExpansionSmoke = readFileSync(new URL("../tests/catalog-expansion-live-smoke.mjs", import.meta.url), "utf8");
const collection = read("app/src/main/java/app/aryanzz/music/MusicCollection.java");
const strings = read("app/src/main/res/values/strings.xml");
const workflow = readFileSync(new URL("../.github/workflows/aryanzz-music-android.yml", import.meta.url), "utf8");
const worker = readFileSync(new URL("../src/index.js", import.meta.url), "utf8");
const wrangler = readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8");
const liveSmoke = readFileSync(new URL("../tests/aryanzz-music-live-smoke.mjs", import.meta.url), "utf8");
const playbackSmoke = read("scripts/emulator-playback-smoke.py");
const musicLanding = readFileSync(new URL("../public/youtube-app.html", import.meta.url), "utf8");
const musicPrivacy = readFileSync(new URL("../public/aryanzz-music-privacy.html", import.meta.url), "utf8");
const glassCss = readFileSync(new URL("../public/arya-glass-bento.css", import.meta.url), "utf8");
const glassJs = readFileSync(new URL("../public/arya-glass-bento.js", import.meta.url), "utf8");

assert.ok(strings.includes("ARYANZZ Music"));
const searchPage = main.slice(main.indexOf("private LinearLayout buildSearchPage"), main.indexOf("private LinearLayout buildLibraryPage"));
assert.ok(musicLanding.includes('href="/arya-glass-bento.css?v=__ARYANZZ_VERSION__"')
  && musicLanding.includes('src="/arya-glass-bento.js?v=__ARYANZZ_VERSION__"'),
  "The Music landing page must load the shared glass, grain and motion system.");
assert.ok(glassCss.includes("feTurbulence") && glassCss.includes("@keyframes aryaGlassSweep"),
  "The shared visual layer must retain its fine-grain texture and restrained glass sweep.");
assert.ok(glassJs.includes('".music-hero-copy"') && glassJs.includes('".music-source-card"')
  && glassJs.includes('".music-install"'),
  "The Music hero, source cards and install panel must receive the shared reveal animation.");
assert.ok(musicLanding.includes('<meta name="robots" content="noindex,nofollow">')
  && musicLanding.includes("Lagi dalam tahap perbaikan dan penyempurnaan.")
  && !musicLanding.includes("downloadButton")
  && !musicLanding.includes("30 detik"),
  "The Music landing must remain a minimal private-development notice, not a public marketing or download page.");
assert.ok(main.includes("Color.rgb(7, 10, 18)"));
assert.ok(main.includes("Color.rgb(96, 222, 216)"));
assert.ok(main.includes("Color.argb(48, 210, 230, 255)") && main.includes("GradientDrawable.Orientation.TL_BR"), "Native surfaces must use the midnight glass gradient system.");
assert.ok(!read("README.md").includes("visible official embedded player")
  && !read("README.md").includes("open Apple's official player")
  && !musicPrivacy.includes("pemutar YouTube resmi yang disematkan"),
  "Product and privacy documentation must not claim catalogue-only results open embedded provider players.");
assert.ok(!manifest.includes(".InAppOfficialPlayerActivity"),
  "The app manifest must not register a provider website player.");
assert.ok(main.includes("Musik untuk harimu")
  && main.includes("Cari musik")
  && main.includes("Hasil pencarian")
  && main.includes("Pustaka")
  && main.includes("Pengaturan"));
assert.ok(main.includes("private void showAppearanceSettings")
  && main.includes("private void showStorageSettings")
  && main.includes("private void showPrivacySettings")
  && main.includes("private void showAbout")
  && main.includes("amoled_theme")
  && main.includes("animations_enabled"),
  "Every settings category must open a working settings action and persist its relevant preferences.");
assert.ok(main.includes('text("ARYANZZ MUSIC", 18, TEXT, true)'));
assert.ok(!main.includes("WELCOME TO YOUR MUSIC SPACE"));
assert.ok(!main.includes("YOUR SOUND, YOUR SPACE"));
assert.ok(main.includes('{"⌂", "Beranda", "home"}'));
assert.ok(main.includes('{"⌕", "Cari", "search"}'));
assert.ok(main.includes('{"▤", "Pustaka", "library"}'));
assert.ok(playbackSmoke.includes('wait_for_node(text_fragment="Cari", class_name="android.widget.LinearLayout"')
  &&playbackSmoke.includes('["adb", "shell", "input", "keyevent", "KEYCODE_BACK"]')
  &&playbackSmoke.includes('wait_for_node(text_fragment="Pustaka", class_name="android.widget.LinearLayout"')
  &&!playbackSmoke.includes('wait_for_node(text_fragment="Beranda", class_name="android.widget.LinearLayout"'),
  "Android emulator smoke must use Android Back to leave the full player before opening Pustaka.");
assert.ok(main.includes("screenHeightDp < 720f ? 190 : 250") && main.includes("dp(artworkSize + 28)"),
  "Now Playing artwork must scale down on shorter phone screens to keep transport controls visible.");
assert.ok(main.includes('bottomNav.setVisibility("now".equals(target) ? View.GONE : View.VISIBLE)'),
  "The Now Playing screen must hide bottom navigation so transport controls are not obscured on phone screens.");
assert.ok(main.includes("cell.setContentDescription(item[1])") && main.includes("cell.setFocusable(true)"),
  "Bottom navigation items must expose stable accessibility descriptions for TalkBack and emulator automation.");
assert.ok(!main.includes("PURPLE"));
assert.ok(!main.includes('case "profile"'));
assert.ok(gradle.includes('namespace "app.aryanzz.music"'));
assert.ok(gradle.includes('applicationId "app.aryanzz.tube"'));
assert.ok(gradle.includes("media3-session"));
assert.ok(gradle.includes("ARYANZZ_ANDROID_KEYSTORE_PATH"));
assert.ok(gradle.includes("200000 + ciRunNumber"));
assert.ok(gradle.includes('signingConfig signingConfigs.release'));
assert.ok(manifest.includes("FOREGROUND_SERVICE_MEDIA_PLAYBACK"));
assert.ok(manifest.includes("MODIFY_AUDIO_SETTINGS"));
assert.ok(!manifest.includes("POST_NOTIFICATIONS"));
assert.ok(manifest.includes(".MusicPlaybackService"));
assert.ok(service.includes("extends MediaSessionService"));
assert.ok(service.includes("new MediaSession.Builder"));
assert.ok(service.includes("DefaultHttpDataSource.Factory"));
assert.ok(service.includes("setAudioAttributes(new AudioAttributes.Builder()") && service.includes("C.USAGE_MEDIA") && service.includes("C.AUDIO_CONTENT_TYPE_MUSIC"), "Playback must request media audio focus through Media3.");
assert.ok(service.includes(".setHandleAudioBecomingNoisy(true)"), "Playback must pause safely when headphones or the audio route disconnect.");
assert.ok(service.includes('setUserAgent("ARYANZZMusic/1.0 (Android music player)")'));
assert.ok(main.includes("ACTION_OPEN_DOCUMENT"));
assert.ok(main.includes("takePersistableUriPermission"));
assert.ok(main.includes("https://api.audius.co/v1"));
assert.ok(main.includes("durationSeconds <= 30L"), "Audius must reject preview-length results before they enter the app catalogue.");
assert.ok(main.includes("rejectPreviewLengthTrack()")
  && main.includes("duration > 30000L")
  && main.includes("shortPreviewRejected")
  && main.includes("boolean firstRejection = shortPreviewRejected.add(mediaId)")
  && main.includes('resolveOnlinePlaybackFallback("preview-length", null)')
  && main.includes('!"local".equals(track.source)')
  && main.includes("Audio ini hanya preview 30 detik"),
  "The Media3 player must reject a stream if its actual decoded duration is 30 seconds or less.");
assert.ok(openverse.includes("Math.round(item.optDouble(\"duration\", 0.0))")
  && openverse.includes("Openverse's API defines duration in milliseconds")
  && openverse.includes("durationMs <= 30000L"),
  "Openverse duration must be interpreted as milliseconds so 30-second previews are rejected.");
assert.ok(archive.includes("durationMs <= 30000L")
  && archive.includes('name.contains("preview")')
  && archive.includes("declaredDurationMs <= 30000L"),
  "Internet Archive must skip preview-named or preview-length files and choose a full-length alternative when available.");
assert.ok(main.includes("https://discoveryprovider.audius.co/v1") && main.includes("Audius catalogue ") && main.includes("streamable tracks"), "Audius catalogue search must retry the documented discovery provider when the primary host returns no playable results.");
assert.ok(main.includes('search.setContentDescription("Jalankan pencarian musik")'), "The Android search action must have a unique accessible label for QA and TalkBack.");
assert.ok(main.includes("YouTubeMusicSource.searchCatalog"));
assert.ok(main.includes("YouTubeMusicSource.searchSongs(query.trim(), 50)"),
  "Unified search must also query the song-only YouTube Music catalogue to improve exact track coverage.");
assert.ok(main.includes("&limit=50&sort_method=relevant"),
  "Audius discovery should request a wider first-page result set for full-track matches.");
assert.ok(main.includes('audioQueries.add(cleanQuery + " DJ remix")')
  && main.includes('audioQueries.add(cleanQuery + " remix")')
  && main.includes('searchSongs(query.trim() + " DJ remix", 25)'),
  "Unified discovery must explicitly search DJ and remix variants as well as original song queries.");
assert.ok(main.includes("OpenverseSource.search"));
assert.ok(main.includes('OpenverseSource.search(query.trim(), 10, openSource)')
  && main.includes('new String[]{"jamendo", "freesound"}'),
  "Unified search and exact playback fallback must query Jamendo and Freesound's open-license collections through Openverse.");
assert.ok(main.includes("ArchiveSource.search"));
assert.ok(main.includes("WikimediaSource.search"));
assert.ok(main.includes("DeezerSource.search(cleanQuery, 50)")
  && main.includes('DeezerSource.search(cleanQuery + " DJ remix", 25)')
  && main.includes("MusicBrainzSource.search(cleanQuery, 35)")
  && main.includes('MusicBrainzSource.search(cleanQuery + " remix", 15)'),
  "Unified search must add broad Deezer and MusicBrainz catalogue discovery plus DJ/remix variants.");
assert.ok(deezer.includes("https://api.deezer.com/")
  && deezer.includes('"deezer_catalog"')
  && deezer.includes('new MusicTrack(id, title, artist, album, artwork, "",')
  && deezer.includes("item.preview")
  && !deezer.includes('optString("preview"'),
  "Deezer catalogue metadata must never treat its short preview URL as a full-track stream.");
assert.ok(musicbrainz.includes("https://musicbrainz.org/ws/2/recording/")
  && musicbrainz.includes('"musicbrainz_catalog"')
  && musicbrainz.includes('new MusicTrack(id, title, artist, album, artwork, "",')
  && musicbrainz.includes("waitForRateLimit")
  && musicbrainz.includes("coverartarchive.org"),
  "MusicBrainz must provide rate-limited recording metadata and artwork without inventing an audio stream.");
assert.ok(main.includes("DeezerSource.topCharts(30)")
  && main.includes("completedSources.incrementAndGet() >= 7")
  && main.includes("expectedSources, boolean morePage") 
  && main.includes("publishSearchResults(requestId, tracks, collections, completedSources, 8, false)"),
  "Home charts and unified search completion counts must include the added catalogues.");
assert.ok(catalogueExpansionSmoke.includes("api.deezer.com/search")
  && catalogueExpansionSmoke.includes("musicbrainz.org/ws/2/recording/")
  && catalogueExpansionSmoke.includes("Daft Punk"),
  "The live catalogue QA must probe both newly integrated public metadata APIs.");
assert.ok(!searchPage.includes("addExternalProviderSearch")
  && !searchPage.includes("addOpenverseSourceFilters")
  && !searchPage.includes("Sumber terbuka")
  && !searchPage.includes("Platform"),
  "Search must present one unified music catalogue instead of source and platform selectors.");
assert.ok(main.includes("loadMoreSearchResults")
  && main.includes("searchMoreLoading")
  && main.includes("sameCatalogRecording")
  && main.includes("Katalog saja · audio belum tersedia"),
  "Unified search must page through more catalogue results, deduplicate equivalent recordings and distinguish metadata-only results.");
assert.ok(apple.includes("search(String query, int limit, int offset)")
  && apple.includes("&offset=")
  && deezer.includes("search(String query, int limit, int offset)")
  && deezer.includes("&index=")
  && musicbrainz.includes("search(String query, int limit, int offset)")
  && musicbrainz.includes("&offset=")
  && openverse.includes("search(String query, int limit, String sourceFilter, int page)")
  && openverse.includes("&page=")
  && archive.includes("search(String query, int limit, int page)")
  && archive.includes('.append("&page=")'),
  "The expanded catalogues must support provider pagination.");
assert.ok(track.includes("releaseYear")
  && track.includes("yearFromDate")
  && track.includes('o.put("releaseYear", releaseYear)')
  && apple.includes('item.optString("releaseDate", "")')
  && deezer.includes('item.optString("release_date", "")')
  && musicbrainz.includes('item.optString("first-release-date", "")'),
  "The music catalogue must preserve release year when a provider supplies it.");
assert.ok(main.includes("LyricsSource.find"));
assert.ok(main.includes("if (finalResult == null || !finalResult.hasLyrics())")
  && main.includes("Musik tetap dapat diputar"),
  "A missing lyrics result must never block audio playback and must be reported as unavailable.");
assert.ok(main.includes("prefetchLyrics(match)")
  && main.includes("lyricsCache")
  && main.includes("lyricsLookupsInProgress")
  && main.includes("pendingLyricsTrackKey"),
  "Lyrics should be prefetched once per selected track, cached, and reused by the in-player lyrics action.");
assert.ok(main.includes("parseSyncedLyrics"));
assert.ok(main.includes("findSameTitleCommonsTrack"));
assert.ok(main.includes('"wikimedia_commons"'));
assert.ok(main.includes("completedSources.incrementAndGet() >= 7")
  && main.includes("ShazamSource.discoverCharts(20)"),
  "The home popular section must include the Indonesia music charts and wait for all seven discovery tasks.");
assert.ok(main.includes("completedSources[0] >= expectedSources"));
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
assert.ok(lyrics.includes("matchScore(track, item, title, versionAlias)")
  && lyrics.includes("titleSearchVariants(track.title)")
  && lyrics.includes("DJ/remix edits")
  && lyrics.includes("allowVersionDurationDifference")
  && lyrics.includes("AppleMusicSource.search(baseTitle, 10)")
  && lyrics.includes("boolean ambiguous = false")
  && lyrics.includes("lyrics_metadata"),
  "Lyrics lookup must support safe DJ/remix aliases, resolve one unambiguous original artist from catalogue metadata, and reject ambiguous matches.");
assert.ok(lyrics.includes("candidateArtist.isEmpty()"));
assert.ok(lyrics.includes("difference > 6L"));
assert.ok(lyrics.includes("artistUnknown"), "Lyrics matching must reject ambiguous title-only matches.");
assert.ok(main.includes("Integer.compare(playbackPriority(left), playbackPriority(right))"));
assert.ok(main.includes("private void handleTrackTap")
  && main.includes("resolvePlayableAlternative(track)")
  && main.includes("private MusicTrack findPlayableAlternativeInCatalogues")
  && !main.includes("openOfficialPlayer(")
  && !manifest.includes(".InAppOfficialPlayerActivity"),
  "Catalogue-only tracks must resolve through the native stream pipeline, not a provider website.");
assert.ok(main.includes("Audio belum tersedia")
  && main.includes("Lagu berhak cipta memerlukan akses pemutaran resmi"));
assert.ok(archive.includes('!normalized.contains("/by-nd")'));
assert.ok(main.includes("findSameTitleArchiveTrack"));
assert.ok(main.includes("findSameTitleCommonsTrack"));
assert.ok(main.includes("WikimediaSource.search(query, 10)")
  && main.includes("ArchiveSource.search(query, 10)"),
  "Native playback fallback must search openly licensed catalogues for an exact title and artist match.");
assert.ok(main.includes("ViewCompat.setOnApplyWindowInsetsListener(root"));
assert.ok(main.includes("WindowCompat.setDecorFitsSystemWindows(getWindow(), false)"));
assert.ok(main.includes("WindowInsetsCompat.Type.systemBars()"));
assert.ok(main.includes("Cari lagi")
  && main.includes("Audio belum tersedia"));
assert.ok(main.includes('"internet_archive"'));
assert.ok(archive.includes("https://archive.org/advancedsearch.php"));
assert.ok(archive.includes("https://archive.org/metadata/"));
assert.ok(archive.includes("licenseurl:http*"));
assert.ok(archive.includes("creativecommons.org"));
assert.ok(archive.includes('!normalized.contains("/by-nc")'));
assert.ok(archive.includes("archive.org/download/"));
assert.ok(archive.includes("choosePlayableFile"));
assert.ok(main.includes("AppleMusicSource.search"));
assert.ok(!apple.includes("previewUrl") && !apple.includes("30 detik")
  && apple.includes('artwork, "", "apple_catalog", storeUrl')
  && apple.includes('"Apple Music"'),
  "Apple catalogue metadata must not be treated as a playable preview or as a direct audio stream.");
assert.ok(apple.includes('item.optLong("trackTimeMillis", 0L)')&&!apple.includes("previewUrl.isEmpty() ? item.optLong"),
 "Lyrics matching must use the full Apple track duration, not the 30-second preview length.");
assert.ok(main.includes("resolvePlayableAlternative(track)")
  && !main.includes("openOfficialPlayer(")
  && !main.includes("openExternalUrl("),
  "Tapping a catalogue-only commercial track must try native playable matches and never open a website.");
assert.ok(main.includes("ShazamSource.discoverCharts"));
assert.ok(main.includes("resolveShazamChartTrack"));
assert.ok(main.includes("activityDestroyed"));
assert.ok(main.includes("RejectedExecutionException"));
assert.ok(main.includes("if (activityDestroyed || isFinishing() || isDestroyed() || pageHost == null) return;"));
assert.ok(!main.includes('return "Apple Music";')
  && !main.includes('return "Shazam Charts";'),
  "Provider names must not be rendered as user-facing track metadata.");
assert.ok(!main.includes('"Shazam Charts"')
  && !main.includes('"Audius artist"')
  && main.includes('selectedCollectionTitle = "Lagu teratas Indonesia"'),
  "Chart collections and missing-artist fallbacks must not reveal the catalogue provider.");
assert.ok(!youtube.includes('meaningful.isEmpty() ? "YouTube Music"')
  && !wikimedia.includes('"Kontributor Wikimedia Commons"'),
  "Missing artist metadata must use a neutral label rather than a provider name.");
assert.ok(youtube.includes("isGenericMetadataLabel(item)")
  && youtube.includes('normalized.equals("song")')
  && !youtube.includes("visible official embedded player"),
  "YouTube catalogue metadata must filter generic media-type labels and stay metadata-only.");
assert.ok(apple.includes("https://itunes.apple.com/search"));
assert.ok(apple.includes("&entity=song&country="));
assert.ok(apple.includes('"apple_catalog"'));
assert.ok(apple.includes("trackViewUrl"));
assert.ok(shazam.includes("https://www.shazam.com/services/charts/csv/top-200/indonesia/"));
assert.ok(shazam.includes("https://www.shazam.com/services/charts/csv/top-200/world/"));
assert.ok(shazam.includes("parseCsv"));
assert.ok(shazam.includes("AppleMusicSource.topCharts"));
assert.ok(shazam.includes("X-Shazam-Platform"));
assert.ok(apple.includes("https://rss.marketingtools.apple.com/api/v2/")
  && apple.includes('new String[]{"id", "us"}')
  && apple.includes("Apple Music Top 50 Indonesia")
  && apple.includes("Apple Music Top 50 US"));
assert.ok(apple.includes("Apple Music Top 50 Indonesia"));
assert.ok(!searchPage.includes("Sumber terbuka")
  && !searchPage.includes("Jamendo")
  && !searchPage.includes("Freesound")
  && !searchPage.includes("Platform"),
  "Search must merge available catalogues into one list without source or platform chips.");
assert.ok(openverse.includes("&source="));
assert.ok(main.includes("findSameTitleOpenverseTrack"));
assert.ok(openverse.includes("https://api.openverse.org/v1/audio/"));
assert.ok(openverse.includes("&category=music"));
assert.ok(openverse.includes("foreign_landing_url"));
assert.ok(openverse.includes("license_url"));
assert.ok(openverse.includes("attribution"));
assert.ok(openverse.includes('normalizedLicenseCode.contains("by-nc")')
  && openverse.includes('normalizedLicenseCode.contains("by-nd")')
  && openverse.includes('normalizedLicenseUrl.contains("/by-nc/")')
  && openverse.includes('boolean reusableLicenseCode')
  && openverse.includes('boolean reusableLicenseUrl'),
  "Openverse must exclude non-commercial and no-derivatives recordings from the monetizable catalogue.");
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
assert.ok(main.includes("Sedang populer"));
assert.ok(main.includes('addSection(pageView, "Sedang populer", "Muat ulang"'));
assert.ok(main.includes("Musik populer belum tersedia."));
assert.ok(main.includes("Musik populer"));
assert.ok(main.includes("publishTrending"));
assert.ok(main.includes("publishSearchResults"));
assert.ok(main.includes("lagu populer Indonesia"));
assert.ok(main.includes("handleOnlinePlaybackFallback"));
assert.ok(main.includes("private int playbackGeneration = 0;")
  && main.includes("requestGeneration != playbackGeneration")
  && main.includes("playbackGeneration != failedGeneration"),
  "New song selections must invalidate stale asynchronous catalogue resolutions and playback fallbacks.");
assert.ok(main.includes("findAudiusHostAlternative")
  && main.includes("https://discoveryprovider.audius.co/v1")
  && main.includes("playbackFallbackAttempted.contains(playbackAttemptKey(candidate))"),
  "Audius playback failure must try the alternate discovery host and avoid cycling through failed streams.");
assert.ok(main.includes("candidate.key().equals(original.key())")
  && main.includes("shortPreviewRejected.contains(candidate.key())"),
  "Cross-provider fallback must not retry a failed or preview-only recording.");
assert.ok(main.includes("private MusicTrack findPlayableAlternativeForQuery")
  && main.includes("findPlayableAlternativeForQuery(requested, titleOnly)")
  && main.includes("ConcurrentHashMap.newKeySet()"),
  "Native fallback must retry title-only catalogue searches with thread-safe preview and failed-stream tracking.");
const fallbackHandler = main.slice(main.indexOf("private void handleOnlinePlaybackFallback"), main.indexOf("private MusicTrack findSameTitleAudiusTrack"));
assert.ok(fallbackHandler.includes("activityDestroyed || isFinishing() || isDestroyed()"), "Playback fallback must not update a destroyed Activity.");
assert.ok(fallbackHandler.includes("RejectedExecutionException"), "Playback fallback must handle executor shutdown races without crashing.");
assert.ok(main.includes("findSameTitleAudiusTrack"));
assert.ok(main.includes("private final ExecutorService searchIo = Executors.newFixedThreadPool(6)"), "Interactive catalogue searches need their own bounded executor so they are not queued behind trending requests.");
assert.ok(main.includes("private final List<Future<?>> searchTasks = new ArrayList<>()"), "Search requests must be tracked so stale work can be cancelled.");
assert.ok(main.includes("cancelSearchTasks();") && main.includes("searchTasks.add(searchIo.submit("), "Starting a new search must cancel previous provider requests.");
assert.ok(!main.includes("openverseSourceFilter")
  && !main.includes("sourceFilter"),
  "The unified search must not expose provider-specific source filters.");
assert.ok(main.includes("refreshCurrentPagePreservingScroll()"), "Incremental provider results must not reset the user's scroll position.");
assert.ok(main.includes("if (activityDestroyed || isFinishing() || isDestroyed()) return;"), "Asynchronous UI callbacks must not update a destroyed Activity.");
assert.ok(main.includes("clearPlaybackFallbackAttempts(track)")
  && main.includes('String prefix = track.key() + "|"')
  && main.includes("playbackAttemptKey(failedTrack)"),
  "A deliberate manual retry must clear previous per-stream fallback attempts.");
assert.ok(main.includes("searchIo.shutdownNow()"), "Search executor must stop with the Activity lifecycle.");
assert.ok(main.includes("normalizeTrackTitle"));
assert.ok(!main.includes("sourceLabel(")
  && !main.includes("Memutar versi yang cocok dari ")
  && !main.includes("Info sumber katalog"),
  "Provider names must not appear in playback toasts or song actions.");
assert.ok(main.includes('details.append("\\nLisensi: ").append(track.license)')
  && main.includes('details.append("\\n\\nAtribusi:\\n").append(track.attribution)')
  && main.includes('details.append("\\n\\nLisensi: ").append(track.licenseUrl)'),
  "Open-license tracks must retain creator, license and attribution details.");
assert.ok(main.includes("Audio belum tersedia")
  && main.includes("ARYANZZ tidak akan membuka situs lain")
  && !main.includes("Tautan sumber:")
  && !main.includes("Sumber katalog:"),
  "Unplayable catalogue entries must explain the limitation without exposing provider names or opening websites.");
assert.ok(main.includes("showUnavailablePlaybackDialog"));
assert.ok(!main.includes('pill("ⓘ", PANEL, TEXT)')
  && main.includes('pill("⋯", PANEL, TEXT)')
  && main.includes("showPlayerMoreDialog")
  && main.includes('setTitle("Kontrol pemutar")'),
  "Now Playing keeps only useful actions and groups advanced playback controls.");
assert.ok(!main.includes("Intent.ACTION_VIEW")
  && !main.includes("source.setOnClickListener")
  && !main.includes("Info sumber"),
  "Track playback controls must not expose a provider-info or website handoff action.");
assert.ok(!main.includes("openOfficialPlayer(")
  && !main.includes("youtube-nocookie.com/embed/"),
  "Commercial tracks must not route to an embedded provider website when tapped.");
assert.ok(!main.includes("Pemutar resmi tersedia di dalam ARYANZZ.")
  && !main.includes("Pemutaran penuh mengikuti akses akun, wilayah, dan ketentuan Apple Music."),
  "The app must not claim a commercial catalogue page is a native full-track stream.");
assert.ok(youtube.includes("/youtubei/v1/search"));
assert.ok(youtube.includes("/youtubei/v1/browse"));
assert.ok(!youtube.includes("/youtubei/v1/player")&&!youtube.includes("googlevideo.com")
  &&!youtube.includes("racyCheckOk")&&!youtube.includes("signatureCipher"),
  "YouTube Music integration must not extract audio streams or bypass provider playback controls.");
assert.ok(track.includes("return streamUrl;")&&!track.includes("aryanzz-ytmusic://"),
  "The native player may only receive an explicit playable stream URL.");
assert.ok(!service.includes("ResolvingDataSource")&&!service.includes("resolveStream"));
assert.ok(youtube.includes("?alt=json"));
assert.ok(youtube.includes("currentWebVersion"));
assert.ok(youtube.includes("musicResponsiveListItemRenderer"));
assert.ok(!track.includes("aryanzz-ytmusic://")&&!service.includes("aryanzz-ytmusic"),
  "No custom YouTube audio scheme may enter the Media3 playback service.");
assert.ok(main.includes("showUnavailablePlaybackDialog(failedTrack)")
  && main.includes("Online playback failed")
  && main.includes("ARYANZZ tidak akan membuka situs lain"),
  "If a stream fails and no exact alternative matches, show an in-app notice rather than opening another website.");
assert.ok(main.includes("private final ExecutorService artworkIo = Executors.newFixedThreadPool(4)") && main.includes("LruCache<String, Bitmap>") && main.includes("artworkCache.put(address, result)"), "Artwork downloads must not queue behind catalogue requests and should use an in-memory cache.");
assert.ok(main.includes("safeArtworkHost(address)") && main.includes("getResponseCode()") && main.includes("image/webp,image/png,image/jpeg"), "Artwork requests must use provider-friendly image headers and report failed hosts.");
assert.ok(main.includes("artworkIo.shutdownNow()"), "Artwork requests must stop with the Activity lifecycle.");
assert.ok(main.includes("artworkIo = Executors.newFixedThreadPool(4)") && main.includes("LruCache<String, Bitmap>") && main.includes("artworkCache.put(address, result)"));
assert.ok(main.includes("safeArtworkHost(address)") && main.includes("getResponseCode()") && main.includes("image/webp,image/png,image/jpeg"));
assert.ok(main.includes("artworkIo.shutdownNow()"), "Artwork requests must be stopped with the Activity lifecycle.");
assert.ok(service.includes("DefaultDataSource.Factory")&&!service.includes("ResolvingDataSource")
  &&!service.includes("resolveStream"), "The Media3 service must play only explicit, authorized stream URLs.");
assert.ok(!service.includes("aryanzz-ytmusic")&&!track.includes("aryanzz-ytmusic://"),
  "No custom YouTube extraction scheme may enter the playback pipeline.");
assert.ok(gradle.includes("media3-exoplayer")&&gradle.includes("media3-session"));
assert.ok(workflow.includes('if [ "$ARYANZZ_BUILD_VARIANT" = "release" ]; then')&&workflow.includes("adb uninstall app.aryanzz.tube"),
  "Debug preview builds must clean-install rather than attempt an upgrade across a different signing certificate.");
assert.ok(main.includes("/tracks/trending?limit="));
assert.ok(main.includes("/tracks/search?query="));
assert.ok(lyrics.includes('BASE_URL + "search?q="'));
assert.ok(main.includes("new Equalizer"));
assert.ok(main.includes("setShuffleModeEnabled"));
assert.ok(main.includes("REPEAT_MODE_ALL"));
assert.ok(main.includes("createPlaylist"));
assert.ok(main.includes("favorites"));
assert.ok(track.includes("/stream?app_name=ARYANZZMusic"));
assert.ok(track.includes('if (streamUrl.startsWith("https://")) return streamUrl;')
  && main.includes('String streamUrl = host + "/tracks/" + Uri.encode(id)')
  && main.includes('"/stream?app_name=ARYANZZMusic"'),
  "Audius playback must use the same healthy discovery host that returned the track, not force the primary API host.");
assert.ok(workflow.includes("assembleDebug"));
assert.ok(workflow.includes("ARYANZZ_MUSIC_PUBLIC_RELEASE")
  && workflow.includes("public release is disabled; keep the verified build private."),
  "A signed main-branch APK must not be published unless the explicit Music release gate is enabled.");
assert.ok(workflow.includes("aryanzz-music-live-smoke.mjs"));
assert.ok(workflow.includes("apple-music-live-smoke.mjs"));
assert.ok(workflow.includes("shazam-chart-live-smoke.mjs"));
assert.ok(workflow.includes("catalog-expansion-live-smoke.mjs"));
assert.ok(workflow.includes('test "$VERSION_CODE" -gt 1109'));
assert.ok(workflow.includes("ARYANZZ_ANDROID_KEYSTORE_BASE64"));
assert.ok(workflow.includes("ARYANZZ_BUILD_VARIANT"));
assert.ok(workflow.includes("android-emulator-runner"));
assert.ok(workflow.includes("build-artifacts/logcat.txt"));
assert.ok(workflow.includes("app.aryanzz.music.MainActivity"));
assert.ok(workflow.includes("adb shell pidof app.aryanzz.tube > build-artifacts/app-pid.txt"));
assert.ok(workflow.includes("aryanzz-tube-1109.apk"));
assert.ok(workflow.includes('METADATA="build-artifacts/aryanzz-music-update.json"')
  &&workflow.includes('product: "music"')
  &&workflow.includes('apkUrl: process.env.APK_URL')
  &&workflow.includes('sha256: process.env.SHA256')
  &&workflow.includes('gh release upload "$TAG" "$APK" "$METADATA" --clobber')
  &&workflow.includes('aryanzz-music-update.json'),
  "Every verified Music APK release must publish its SHA-256 update manifest asset for the Worker updater.");
assert.ok(workflow.includes("versionCode=1109"));
assert.ok(workflow.includes("versionCode=200"));
assert.ok(workflow.includes("! grep -E 'FATAL EXCEPTION"));
assert.ok(workflow.includes("aryanzz-music-home.png"));
assert.ok(liveSmoke.includes('writeFileSync("build-artifacts/audius-stream-url.txt"')
  && liveSmoke.includes('writeFileSync("build-artifacts/audius-track-meta.json"')
  && liveSmoke.includes('searchQuery: selectedQuery')
  && liveSmoke.includes('tracks/search'),
  "The live Audius probe must hand the emulator a verified stream and a track already confirmed searchable by title/artist.");
assert.ok(playbackSmoke.includes("uiautomator") && playbackSmoke.includes("KEYCODE_BACK")
  &&playbackSmoke.includes("hint_fragment=\"Tambah streaming URL\"")
  &&playbackSmoke.includes("text_fragment=\"Pustaka\"")&&playbackSmoke.includes("ARYANZZ_QA_SAMPLE")
  &&main.includes('addUrl.setContentDescription("Tambah streaming URL")'),
  "Android playback QA must navigate through the accessible Pustaka stream-URL control.");
assert.ok(playbackSmoke.includes("search_button = wait_for_node") && playbackSmoke.includes("tap_node(search_button)") && playbackSmoke.includes("wait_for_exact_track_result(TRACK_TITLE, TRACK_ARTIST)")
  && !playbackSmoke.includes('"audius" in normalized'), "Android QA must search and select a real catalogue result by exact title and artist without relying on a visible provider label.");
assert.ok(playbackSmoke.includes("if class_name and text_fragment is None and hint_fragment is None")
  && playbackSmoke.includes('class_name="android.widget.EditText"'),
  "Android UI discovery must support stable class-only selectors for redesigned search fields.");
assert.ok(playbackSmoke.includes("wait_for_media_playing") && playbackSmoke.includes("catalogue-playback-media-session.txt"), "Android QA must verify the selected catalogue result advances the MediaSession.");
assert.ok(playbackSmoke.includes("KEYCODE_HOME")
  && playbackSmoke.includes("media_session_position(search_session)")
  && playbackSmoke.includes("background-playback-media-session.txt")
  && playbackSmoke.includes("PASS ARYANZZ Music background playback"),
  "Android QA must verify full-track playback continues after the Activity is sent to Home.");
assert.ok(playbackSmoke.includes("recover_launcher_anr")&&playbackSmoke.includes("Pixel Launcher isn't responding")&&playbackSmoke.includes('text_fragment="Wait"'),
 "The emulator playback test must recover a launcher ANR overlay without masking ARYANZZ app crashes.");
const launcherRecoveryIndex = playbackSmoke.indexOf("recover_launcher_anr()", playbackSmoke.indexOf("# Live Audius search"));
const catalogueSearchIndex = playbackSmoke.indexOf('search_tab = wait_for_node(text_fragment="Cari"');
assert.ok(launcherRecoveryIndex >= 0 && launcherRecoveryIndex < catalogueSearchIndex,
 "Android QA must dismiss a Pixel Launcher ANR overlay before searching for the ARYANZZ Cari tab.");
assert.ok(playbackSmoke.includes("PLAYING\\(3\\)") && playbackSmoke.includes("position=") && playbackSmoke.includes("media_session"));
assert.ok(openverseLiveSmoke.includes("openverse-stream-url.txt")
  && openverseLiveSmoke.includes("Number(track.duration) > 30000")
  && openverseLiveSmoke.includes("durationSeconds: Number(track.duration) / 1000")
  && openverseLiveSmoke.includes("openverse-track-meta.json"),
  "Openverse live QA must export a verified declared full-length stream for Android playback.");
assert.ok(playbackSmoke.includes("OPENVERSE_STREAM_URL")
  && playbackSmoke.includes("direct_track_title")
  && workflow.includes("build-artifacts/openverse-stream-url.txt"));
assert.ok(workflow.includes("emulator-playback-smoke.py")
  && workflow.includes("build-artifacts/audius-stream-url.txt")
  && workflow.includes("aryanzz-music-playing.png"));
for (const forbidden of ["READ_MEDIA_AUDIO","READ_MEDIA_VIDEO","READ_MEDIA_IMAGES","READ_EXTERNAL_STORAGE","WRITE_EXTERNAL_STORAGE","CAMERA","RECORD_AUDIO","READ_CONTACTS","ACCESS_FINE_LOCATION"]) {
  assert.ok(!manifest.includes(forbidden), "Unexpected permission: " + forbidden);
}
assert.ok(!main.includes('"Spotify", "https://open.spotify.com/search/"')
  && !main.includes("Intent.ACTION_VIEW")
  && !main.includes("openExternalUrl("),
  "The native Music search and track-tap flow must not show platform shortcuts or launch external websites.");
assert.ok(workflow.includes("internet-archive-live-smoke.mjs"));
assert.ok(workflow.includes("wikimedia-live-smoke.mjs"));
assert.ok(workflow.includes("lyrics-live-smoke.mjs"));
const lyricsLiveSmoke = readFileSync(new URL("../tests/lyrics-live-smoke.mjs", import.meta.url), "utf8");
assert.ok(lyricsLiveSmoke.includes("Blinding Lights")
  && lyricsLiveSmoke.includes("Shape of You")
  && lyricsLiveSmoke.includes("Flowers")
  && lyricsLiveSmoke.includes("DJ Remix")
  && lyricsLiveSmoke.includes("multiple different tracks"),
  "Live lyrics QA must test multiple tracks and a DJ/remix title alias, not one fixed song.");
assert.ok(liveSmoke.includes("Number(item.duration) > 30")
  && liveSmoke.includes("durationMs > 30000")
  && liveSmoke.includes("duration > 30;")
  && liveSmoke.includes("Number(item.duration) > 30")
  && liveSmoke.includes("Audius QA must select a full-length track")
  && playbackSmoke.includes("TRACK_DURATION_SECONDS <= 30")
  && playbackSmoke.includes("full-track playback"),
  "Live catalogue and Android playback QA must reject 30-second previews.");
assert.ok(workflow.includes("openverse-live-smoke.mjs")
  && workflow.includes("internet-archive-live-smoke.mjs"));
assert.ok(!main.includes("youtube-nocookie.com/embed/")
  && !main.includes("setMediaPlaybackRequiresUserGesture(true)")
  && !main.includes("openOfficialPlayer("),
  "YouTube Music catalogue metadata must not be converted into a hidden or embedded website player.");
assert.ok(workflow.includes("adb reconnect device"));
assert.ok(workflow.includes("adb shell pidof app.aryanzz.tube > build-artifacts/app-pid.txt"));
assert.ok(workflow.includes("push:\n    branches: [main]") && workflow.includes("pull_request:\n    branches: [main]"),
  "Music QA must validate production pushes and feature pull requests without duplicate feature-branch push runs.");
assert.ok(workflow.includes("group: aryanzz-music-${{ github.ref_name }}-${{ github.event_name }}"),
  "Push, pull-request and manual Music QA jobs must use distinct concurrency groups.");
assert.ok(worker.includes("aryanzz-(music|tube)-") && worker.includes("aryanzz-music.apk") && worker.includes("aryanzz-music-update.json") && worker.includes("product,downloadUrl:pinned.href"), "Worker update manifest must resolve Music and legacy Tube tags to their correct signed APK assets.");
assert.ok(worker.includes('method:isHead?"GET":request.method') && worker.includes('range="bytes=0-0"') && worker.includes("content-range"), "APK HEAD checks must safely probe GitHub release assets with a one-byte GET and validate the full file size.");
assert.ok(worker.includes("ARYANZZ_MUSIC_PUBLIC_RELEASE") && worker.includes("ARYANZZ_MUSIC_MIN_PUBLIC_VERSION") && worker.includes("taggedResponse.ok") && worker.includes("asset?.digest"), "Music public downloads require a product-specific release gate and SHA-256 metadata.");
assert.ok(wrangler.includes('ARYANZZ_MUSIC_PUBLIC_RELEASE = "false"') && wrangler.includes('ARYANZZ_MUSIC_MIN_PUBLIC_VERSION = "200000"'), "Music must remain private until explicit release approval.");
const localImportStart = main.indexOf("private void addLocalAudio(");
const localImportEnd = main.indexOf("private void showAddStreamDialog(", localImportStart);
const localImport = main.slice(localImportStart, localImportEnd);
assert.ok(main.includes("private final ExecutorService localAudioIo = Executors.newFixedThreadPool(2)"),
  "Local audio metadata extraction must use a bounded background executor.");
assert.ok(localImport.includes("localAudioIo.execute(() -> {")
  && localImport.includes("retriever.setDataSource(appContext, uri)")
  && !localImport.includes("retriever.setDataSource(this, uri)"),
  "Local audio metadata and artwork extraction must stay off the Android main thread.");
assert.ok(localImport.includes("picture.length <= 5 * 1024 * 1024"),
  "Imported cover art must have a size limit.");
assert.ok(main.includes("localAudioIo.shutdownNow()"),
  "The local import executor must stop with the Activity lifecycle.");
assert.ok(main.includes('item.setContentDescription("Putar " + track.title + " oleh " + track.artist)'),
  "Track rows must expose title and artist to accessibility services without showing provider names.");
assert.ok(main.includes("searchResultsAutoScrolled")
  && main.includes("scroll.offsetDescendantRectToMyCoords(searchResultsAnchor, targetRect)"),
  "The first online search results should scroll into view without losing the user's scroll position on later updates.");

assert.ok(shazam.includes("mergeAppleArtwork") && shazam.includes("findAppleMatch"),
  "Shazam chart rows must be enriched with matching Apple Music cover art and official track links.");
assert.ok(main.includes("resolvePlayableAlternative")
  && main.includes("findPlayableAlternativeInCatalogues")
  && main.includes("AppleMusicSource.search(query.trim(), 25)"),
  "Commercial catalogue metadata must be kept separate from playable streams while Apple Music remains searchable.");
assert.ok(main.includes("art.setBackground(rounded(PANEL, 22))")
  && main.includes("artworkRotation.setDuration(24000L)"),
  "Now Playing must use rounded album artwork and a restrained rotation while audio is playing.");
assert.ok(main.includes("visualizerAnimations.add(pulse)") && main.includes("updatePlaybackAnimations()")
  && main.includes("stopPlaybackAnimations()"),
  "Now Playing must animate its audio visualizer and clean up animations on pause or navigation.");

assert.ok(main.includes('if ("shazam_chart".equals(track.source))')
  && main.includes("resolveShazamChartTrack(track)")
  && main.includes("resolvePlayableAlternative(chartTrack)")
  && !main.includes("openOfficialPlayer("),
  "Chart selections must resolve to an available native audio stream without opening a provider page.");
assert.ok(!main.includes("NOW PLAYING") && !main.includes("rightsText"),
  "Now Playing must keep provider and license details out of the main player chrome.");


assert.ok(!manifest.includes(".InAppOfficialPlayerActivity"),
  "The old provider WebView activity must not be registered in the Android app.");
assert.ok(!manifest.includes(".InAppOfficialPlayerActivity")
  && !main.includes("openOfficialPlayer(")
  && !main.includes("openProviderInApp("),
  "Song taps must stay in the native player; no provider WebView or website handoff is registered.");
assert.ok(main.includes("addPersonalRecommendations") && main.includes("recommendationSeedArtist")
  &&main.includes("loadRecommendations") &&main.includes("Rekomendasi berdasarkan riwayat dan favorit"),
  "Home must show personalized recommendations derived from local listening history and favorites.");
assert.ok(main.includes("Player.REPEAT_MODE_ONE") && main.includes('"↻1"'),
  "Repeat controls must cycle through off, repeat-all and repeat-one.");
assert.ok(main.includes("showQueueDialog")&&main.includes("controller.removeMediaItem(index)")
  &&main.includes("controller.clearMediaItems()"),
  "The full player must expose a working queue with track selection and removal.");
assert.ok(main.includes("playbackSpeedLabel") && main.includes("nowSpeedButton.setText(playbackSpeedLabel(speeds[which]))"),
  "The full-player speed control must display the selected speed immediately, including fractional values.");
assert.ok(service.includes("ACTION_SET_SLEEP_TIMER") && service.includes("timerHandler.postDelayed")
  && service.includes("player.pause()") && service.includes("ACTION_CANCEL_SLEEP_TIMER"),
  "The sleep timer must live in the playback service so Activity recreation does not cancel it.");
assert.ok(main.includes("MusicPlaybackService.ACTION_SET_SLEEP_TIMER")
  && !main.slice(main.indexOf("protected void onDestroy()"), main.indexOf("protected void onDestroy()") + 900).includes("cancelSleepTimer()"),
  "Destroying the Activity must not cancel the service-owned sleep timer.");
assert.ok(main.includes("showPlaybackSpeedDialog")&&main.includes("new PlaybackParameters(speeds[which])")
  &&main.includes("showSleepTimerDialog")&&main.includes("startSleepTimer")
  &&main.includes("showVolumeDialog")&&main.includes("controller.setVolume(progress / 100f)"),
  "The full player must expose speed, sleep timer and volume controls.");
assert.ok(main.includes("private GradientDrawable glassCard")
  && main.includes("Color.argb(225, 53, 83, 117)")
  && main.includes("Color.argb(224, 12, 21, 38)")
  && main.includes("showPlayerMoreDialog")
  &&main.includes('setTitle("Kontrol pemutar")'),
  "The native player should use the glass-card visual layer and group advanced playback controls in a compact menu.");


assert.ok(service.includes("super.onStartCommand(intent, flags, startId)")
  && service.includes("Math.min(delayMs, 24L * 60L * 60L * 1000L)")
  && service.includes("cancelSleepTimer();\n        timerHandler.removeCallbacksAndMessages(null);"),
  "The service must safely process timer commands, cap the delay, and clean up its Handler.");
assert.ok(main.includes("startService(command)") && main.includes("ACTION_CANCEL_SLEEP_TIMER"),
  "The Activity must send explicit start/cancel commands to the playback service.");
assert.ok(workflow.includes("push:\n    branches: [main]")
  && workflow.includes("pull_request:\n    branches: [main]"),
  "Music Android QA must run on production pushes and pull requests.");
assert.ok(workflow.includes("group: aryanzz-music-${{ github.ref_name }}-${{ github.event_name }}"),
  "Push and pull-request Android QA jobs must use distinct concurrency groups.");

assert.equal((workflow.match(/^  pull_request:/gm) || []).length, 1,
  "Android QA workflow must contain exactly one pull_request event declaration.");

console.log("PASS ARYANZZ Music: unified search, full-track duration guards, native-only playable streams, DJ/remix lyrics aliases, synchronized lyrics, MediaSession, playlists, favorites, artwork cache, equalizer and privacy checks");
