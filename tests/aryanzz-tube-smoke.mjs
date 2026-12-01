import fs from "node:fs";
import assert from "node:assert/strict";

const root = "integrations/aryanzz-tube/";
const manifest = fs.readFileSync(root + "app/src/main/AndroidManifest.xml", "utf8");
const gradle = fs.readFileSync(root + "app/build.gradle", "utf8");
const app = fs.readFileSync(root + "app/src/main/java/app/aryanzz/tube/MainActivity.java", "utf8");
const homePlayer = fs.readFileSync(root + "app/src/main/assets/tube-home-player.html", "utf8");
const appIcon = fs.readFileSync(root + "app/src/main/res/drawable/ic_launcher_foreground.xml", "utf8");
const notificationIcon = fs.readFileSync(root + "app/src/main/res/drawable/ic_notification.xml", "utf8");
const player = fs.readFileSync(root + "app/src/main/java/app/aryanzz/tube/PlayerActivity.java", "utf8");
const animePlayer = fs.readFileSync(root + "app/src/main/java/app/aryanzz/tube/AnimePlayerActivity.java", "utf8");
const donghua = fs.readFileSync(root + "app/src/main/java/app/aryanzz/tube/DonghuaActivity.java", "utf8");
const donghuaEpisodes = fs.readFileSync(root + "app/src/main/java/app/aryanzz/tube/DonghuaEpisodesActivity.java", "utf8");
const donghuaSchedule = fs.readFileSync(root + "app/src/main/java/app/aryanzz/tube/DonghuaScheduleActivity.java", "utf8");
const watchPartyActivity = fs.readFileSync(root + "app/src/main/java/app/aryanzz/tube/WatchPartyActivity.java", "utf8");
const membershipStore = fs.readFileSync("src/membership-store.js", "utf8");
const channelActivity = fs.readFileSync(root + "app/src/main/java/app/aryanzz/tube/ChannelActivity.java", "utf8");
const donghuaApi = fs.readFileSync("src/donghua-catalog.js", "utf8");
const readme = fs.readFileSync(root + "README.md", "utf8");
const workflow = fs.readFileSync(".github/workflows/aryanzz-tube-android.yml", "utf8");
const emulatorSmoke = fs.readFileSync(root + "scripts/emulator-smoke.py", "utf8");
const privacy = fs.readFileSync("public/aryanzz-tube-privacy.html", "utf8");
const worker = fs.readFileSync("src/index.js", "utf8");

const permissionTags = manifest.split("<uses-permission").slice(1).map(part => part.split(">")[0]);
const activePermissions = permissionTags
  .filter(attrs => !attrs.includes('tools:node="remove"'))
  .map(attrs => attrs.match(/android:name="([^"]+)"/)?.[1])
  .filter(Boolean);
assert.deepEqual(activePermissions, ["android.permission.INTERNET", "android.permission.POST_NOTIFICATIONS", "android.permission.REQUEST_INSTALL_PACKAGES"], "Only internet and user-approved sideload-update permissions may remain in the app manifest");

for (const expected of [
  'applicationId "app.aryanzz.tube"',
  "YOUTUBE_API_KEY",
  'play-services-auth:22.0.0',
  'androidx.activity:activity:1.10.1',
  'androidx.media3:media3-exoplayer:1.5.1',
  'androidx.media3:media3-exoplayer-hls:1.5.1',
  'androidx.media3:media3-exoplayer-dash:1.5.1',
  'androidx.media3:media3-ui:1.5.1'
]) assert.ok(gradle.includes(expected), "Missing Gradle setting: " + expected);

for (const expected of [
  "https://www.googleapis.com/youtube/v3/search",
  "https://www.googleapis.com/youtube/v3/videos",
  "https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true",
  "youtube.readonly",
  "youtube.readonly",
  "AuthorizationClient",
  "RevokeAccessRequest",
  "ACTION_OPEN_DOCUMENT",
  "saved_videos",
  "editPrivateNote",
  "Catatan pribadi",
  "loadVideoStatuses",
  "madeForKids",
  
  
  "status.has(\"madeForKids\") && status.has(\"embeddable\")",
  
 
]) assert.ok(app.includes(expected), "Missing app feature: " + expected);

for (const setting of ["theme", "background", "accent", "avatar_frame", "avatar_uri",
  "accent_hex", "background_hex", "surface_hex", "design_border_style", "design_border_color",
  "design_border_width", "design_radius", "design_bg_style", "design_bg_a", "design_bg_b",
  "design_effect", "design_speed_tenths", "design_intensity", "motion_enabled", "design_enabled"]) {
  assert.ok(app.includes('"' + setting + '"'), "Missing personalization setting: " + setting);
}
assert.ok(!manifest.includes(".ShiroActivity") && !app.includes("ShiroActivity") && !app.includes("Shiro AI"),
  "ARYANZZ Tube must contain no Shiro AI screen, menu, or integration");
assert.ok(app.includes("hideKeyboard(donghuaSearchInput)") && app.includes("mainScroll.post(() -> mainScroll.scrollTo(0, 0))"), "Donghua search must close its own IME and changed tabs must reset scroll position for reliable Back navigation.");
assert.ok(emulatorSmoke.includes('if has_visible_text(value) or home_screen_ready():')
  && emulatorSmoke.includes('if value == "Daftar Putar" and has_visible_text("Beranda"):')
  && emulatorSmoke.includes("deadline = time.time() + 15")
  && emulatorSmoke.includes('repr(visible_texts()[:80])'), "Emulator Back checks must verify visible content and use the Home control before returning from secondary tabs.");
assert.ok(!privacy.includes("Shiro AI") && privacy.includes("Ketentuan Layanan YouTube"),
  "Tube privacy policy must not describe a removed Shiro integration and must retain official YouTube terms.");
assert.ok(manifest.includes("REQUEST_INSTALL_PACKAGES"));
assert.ok(manifest.includes("androidx.core.content.FileProvider") && manifest.includes("@xml/file_paths"));
assert.ok(gradle.includes("GITHUB_RUN_NUMBER"), "CI builds must have increasing version codes");
assert.ok(readme.toLowerCase().includes("does not remove/block"));
assert.ok(readme.toLowerCase().includes("no google password is collected or stored"));
assert.ok(readme.includes("any key embedded in an APK can be extracted"));
assert.ok(!workflow.includes("secrets.YOUTUBE_DATA_API_KEY"), "CI must not embed the YouTube API key in a distributed APK");
assert.ok(!workflow.includes("YOUTUBE_API_KEY:"), "CI must not pass a secret API key into BuildConfig");
assert.ok(workflow.includes("ARYANZZ_ANDROID_KEYSTORE_BASE64") && workflow.includes("assembleRelease") && workflow.includes("assembleDebug"), "CI must support stable release signing with a debug fallback");
assert.ok(gradle.includes('storeType "JKS"'), "Release signing must explicitly use the JKS upload keystore format");
assert.ok(!workflow.includes("ANDROID_I_WANT_MY_TCG") && workflow.includes("disable-linux-hw-accel: false") && workflow.includes("emulator-boot-timeout: 360"), "CI emulator must use host hardware acceleration and a longer boot window");
assert.ok(workflow.includes("continue-on-error: true") && workflow.includes("Record emulator QA fallback"), "CI records emulator diagnostics without claiming a public release");
assert.ok(workflow.includes("Require successful emulator QA before approval") && workflow.includes("APK is not release-ready."), "Emulator failures must cause the final approval gate to fail");
assert.ok(workflow.includes("if: github.event_name == 'pull_request' && !cancelled()"), "Preview checks must not be skipped solely because emulator QA failed");
assert.ok(workflow.indexOf("Install and launch on Android emulator") < workflow.indexOf("Publish signed APK for in-app updates"), "A production APK must pass emulator launch QA before it is published");
assert.ok(workflow.includes("build-artifacts/aryanzz-tube.apk"), "CI must stage the selected APK at a stable artifact path");
assert.ok(workflow.indexOf("actions/upload-artifact@v4") < workflow.indexOf("Install and launch on Android emulator"), "Private-repository APK artifacts are staged before emulator QA");
assert.ok(workflow.includes("if: github.event.repository.private == true"), "APK artifacts must not be uploaded from a public repository");
assert.ok(workflow.includes("Publish signed APK for in-app updates") && workflow.includes("contents: write"), "Signed APK publishing remains available only behind explicit release gates");
assert.ok(workflow.includes("confirm_public_release") && workflow.includes("inputs.confirm_public_release == true"), "Public APK release requires an explicit manual confirmation");
assert.ok(workflow.includes("pull_request:") && workflow.includes("branches: [main]"), "Tube Android checks must run for pull requests to main");
assert.ok(workflow.includes("Require stable signing for main branch"), "Main-branch production builds must refuse ephemeral debug signing");
assert.ok(workflow.includes("steps.emulator_qa.outcome == 'success'"), "Production APK publication must wait for successful emulator QA");
assert.ok(readme.includes("ARYANZZ_ANDROID_KEYSTORE_PASSWORD") && readme.includes("fallback CI debug key"), "Signing instructions must explain stable OAuth fingerprints");
assert.ok(workflow.includes("ARYANZZ_ANDROID_KEYSTORE_BASE64") && workflow.includes("assembleRelease") && workflow.includes("assembleDebug"), "CI must support stable release signing with a debug fallback");
assert.ok(workflow.includes("build-artifacts/aryanzz-tube.apk"), "CI must stage the selected APK at a stable artifact path");
assert.ok(readme.includes("ARYANZZ_ANDROID_KEYSTORE_PASSWORD") && readme.includes("fallback CI debug key"), "Signing instructions must explain stable OAuth fingerprints");
assert.ok(privacy.includes("youtube.readonly"), "Privacy policy must disclose the requested YouTube OAuth scope");
assert.ok(privacy.includes("Foto avatar dan catatan pribadi tidak diunggah ke server ARYANZZ"));
for (const feature of [
  'private void showTopMenu()',
  'private void showSettingsHub()',
  'case "hub": showSettingsHub(); break;',
  'private void showStudio()',
  'Studio Personalisasi',
  'Advanced Design Studio',
  'studioPresetButton("Midnight"',
  'studioPresetButton("Ocean"',
  'studioPresetButton("Violet"',
  'studioPresetButton("Emerald"',
  'private void chooseStudioColor',
  'private void applyStudioAppearance()',
  'StudioBackgroundDrawable',
  'design_border_style',
  'design_bg_style',
  'design_effect',
  'putBoolean("design_enabled", true)'
]) assert.ok(app.includes(feature), "Missing native personalization studio feature: " + feature);
assert.ok(!app.includes("loadUrl(\"https://aryanzz-donwloader.aryanz.workers.dev/youtube-app.html"), "The native personalization studio must not be a website wrapper");
assert.ok(app.includes("UPDATE_MANIFEST_URL") && app.includes("checkForUpdates(false)"), "App must automatically check for updates on launch");
assert.ok(app.includes("private void checkForUpdates(boolean manual)") && app.includes("FileProvider.getUriForFile"), "App must download and hand updates to Android package installer");
assert.ok(app.includes('!expected.matches("[a-f0-9]{64}")') && app.includes("!expected.equals(sha256(temporary))"), "APK updates must require and verify the full SHA-256 digest before installation");
assert.ok(app.includes('update.optString("downloadUrl", update.optString("apkUrl", ""))')
  && app.includes('"/api/tube/apk".equals(updateUri.getPath())')
  && app.includes("boolean legacyRelease"),
  "In-app updates must prefer the official ARYANZZ download proxy while retaining a legacy release fallback");
assert.ok(app.includes("canRequestPackageInstalls()") && app.includes("REQUEST_UPDATE_INSTALL_PERMISSION"), "App must request Android install approval before updating");
assert.ok(worker.includes('const isTubeLandingAlias=url.pathname==="/youtube-app"||url.pathname==="/youtube-app/"')
  && worker.includes('Response.redirect(new URL("/youtube-app.html",url),302)')
  && worker.includes('if(url.pathname==="/api/tube/apk"&&(request.method==="GET"||request.method==="HEAD")&&!tubePublic)')
  && worker.includes('if(url.pathname==="/api/tube/update"&&(request.method==="GET"||request.method==="HEAD")&&!tubePublic)')
  && worker.includes('reason:"private_development"'),
  "Worker must serve the maintenance page and keep APK/update endpoints private");
assert.ok(worker.includes('accept:"text/html"') && worker.includes('releases/download/aryanzz-tube-') && worker.includes('pageResponse.url') && worker.includes('method:"HEAD"') && worker.includes("assetResponse.ok"), "Update manifest must resolve and verify the latest published APK from GitHub release pages when the REST API is rate-limited");
assert.ok(!worker.includes('if(releaseResponse.status===404)return json({ok:true,available:false,reason:"no_stable_release"'), "A transient GitHub API 404 must not incorrectly tell installed apps that no stable APK exists");
assert.ok(app.includes("requestJson(url, token)"), "OAuth token must be used for YouTube API requests when no API key is configured");
assert.ok(app.includes('PUBLIC_SEARCH_URL = "https://aryanzz-donwloader.aryanz.workers.dev/api/search"'), "Native Tube must use the existing public YouTube search backend");
assert.ok(app.includes("private JSONObject postJson(") && app.includes("private List<Video> parsePublicSearchVideos("), "Native Tube must POST to the public search API and parse its results");
assert.ok(app.includes('searchPublicVideosPage(query, "")') && app.includes("parsedVideos = parsePublicSearchVideos(response);"), "Unified search must query paginated public YouTube results without requiring a Google login or embedded API key");
assert.ok(app.includes('searchPublicVideos("video populer Indonesia")'), "Home must load public video recommendations without requiring login");
assert.ok(app.includes("final int requestToken = ++searchRequestToken;")
  && (app.match(/requestToken != searchRequestToken \|\| !query.equals\(activeSearchQuery\)/g) || []).length === 2
  && app.includes("else if (!searchPaginationFailed) loadMoreSearchResults();")
  && app.includes("Coba muat hasil lagi"), "Search requests must reject stale generations and stop automatic retries after pagination errors");
assert.ok(app.includes("final int requestToken = ++shortsRequestToken;")
  && app.includes("if (requestToken != shortsRequestToken) return;")
  && app.includes("if (requestToken != shortsRequestToken || !pageToken.equals(shortsContinuation)) return;"),
  "Shorts refresh and performance settings must invalidate old first-page and continuation responses");
assert.ok(app.includes("final String requestedType = donghuaType;")
  && app.includes("final String requestedSort = donghuaSort;")
  && app.includes("for (DonghuaItem item : parsed) if (seen.add(item.id)) donghuaItems.add(item);")
  && app.includes("donghuaError.isEmpty() ? \"Muat lainnya\" : \"Coba muat lagi\""),
  "Catalogue requests must snapshot filters, deduplicate items and expose retry after page errors");
const nativeSearchStart = app.indexOf("private void runSearch(String query)");
const nativeSearchEnd = app.indexOf("private void loadPopular()", nativeSearchStart);
assert.ok(nativeSearchStart >= 0 && nativeSearchEnd > nativeSearchStart, "Native search flow must exist");
assert.ok(!app.slice(nativeSearchStart, nativeSearchEnd).includes("if (API_KEY.trim().isEmpty() && accessToken == null)"), "Native search must not be blocked when the user is signed out");
assert.ok(app.includes("authorizationError(Throwable error)") && app.includes("code == 10"), "OAuth diagnostics must identify Android OAuth configuration errors");
assert.ok(app.includes("access_denied") && app.includes("Google Auth Platform") && app.includes("Test users"), "OAuth 403 access_denied must explain the consent-screen testing-mode allowlist");
assert.ok(app.includes("final int batchSize = 15") && app.includes("start += batchSize"), "YouTube duration metadata requests must be chunked to the API's 15-ID limit");
assert.ok(app.includes('item.opt("durationSeconds")') && app.includes('item.opt("lengthSeconds")'), "Public search duration parsing must accept alternate seconds fields");
assert.ok(app.includes('"null".equalsIgnoreCase(storedDuration)') && app.includes('"undefined".equalsIgnoreCase(storedDuration)'), "Saved video cards must never display literal null or undefined duration labels");
assert.ok(app.includes("seconds <= 86400") && app.includes("parseDurationSeconds(item.optString(\"duration\", \"\"))"), "Metadata fallback must validate and normalize seconds before formatting");
assert.ok(app.includes('sectionTitle("Hasil pencarian", activeSearchQuery)')
  && app.includes("SwipeRefreshLayout") && app.includes("refreshHomeFeed()")
  && app.includes("homeRequestToken") && app.includes("scrollY + view.getHeight()")
  && app.includes("loadHomeFeedPage(true)") && app.includes("homeFallbackVideosJson()")
  && !app.includes('action("Muat ulang beranda"'),
  "Home must retain its long-form feed and refresh/pagination pipeline while displaying the temporary player-first layout");
assert.ok(app.includes("private void addVideoGrid(List<Video> list)") && app.includes("private void addHomeVideoList(List<Video> list)")
  && app.includes("private void addFeaturedVideo(Video video)") && !app.includes("PILIHAN ARYANZZ")
  && !app.includes("durationBadge"), "Home videos must use clean full-width thumbnails without ARYANZZ badges or overlay clutter");
const homeCardMetadataStart = app.indexOf("private void addHomeVideoList(List<Video> list)");
const homeCardMetadataEnd = app.indexOf("private void addVideoGrid(List<Video> list)", homeCardMetadataStart);
assert.ok(homeCardMetadataStart >= 0 && homeCardMetadataEnd > homeCardMetadataStart
  && app.slice(homeCardMetadataStart, homeCardMetadataEnd).includes("String metaText = video.duration")
  && app.slice(homeCardMetadataStart, homeCardMetadataEnd).includes("if (!metaText.endsWith(\"tayangan\")) metaText += \" tayangan\";"),
  "Home cards must show verified duration and view metadata when available.");
assert.ok(app.includes("history_videos") && app.includes("private void rememberHistory(Video video)") && app.includes("libraryMode"), "Local watch history must persist and appear in the library");
assert.ok(app.includes('private void showProfile()') && app.includes("TONTONAN") && app.includes("TERSIMPAN") && app.includes('label("Hadiah harian"') && app.includes("private void claimDailyCheckin()"), "Profile must use the premium account workspace, activity stats and working daily reward");
assert.ok(!app.includes('addHubTile(third, "✦", "Studio"')
  && !app.includes('addHubTile(fourth, "▦", "Jadwal"')
  && app.includes('startActivity(new Intent(this, DonghuaScheduleActivity.class))'),
  "Studio and the standalone schedule tile must be removed; schedule belongs inside Anime & Donghua");
assert.ok(!app.includes("Satu tempat untuk menjelajah, menyimpan, dan mengatur tontonanmu."), "Remove redundant home hero copy");
assert.ok(!app.includes("Foto avatar dipilih dari pemilih file Android"), "Remove redundant profile helper copy");
assert.ok(worker.includes('url.pathname==="/api/search"&&request.method==="POST"'), "The public search route must exist on the Worker");
assert.ok(app.includes("homeVideos") && app.includes("searchLoading") && app.includes("homeLoading"), "Home feed and search state must remain independent");
assert.ok(app.includes('response.optBoolean("fallbackUsed", false)') && app.includes("HOME_FALLBACK_QUERIES[homeFallbackQueryIndex % HOME_FALLBACK_QUERIES.length]") && !app.includes("homeFallbackQueryIndex >= HOME_FALLBACK_QUERIES.length"), "Home feed must keep cycling fallback categories and avoid a fixed end to the feed");
const tubePrimaryNavStart = app.indexOf("private void buildNav()");
const tubePrimaryNavEnd = app.indexOf("private void showTopMenu()", tubePrimaryNavStart);
const tubePrimaryNavCode = app.slice(tubePrimaryNavStart, tubePrimaryNavEnd);
const tubeSettingsMenuStart = app.indexOf("private void showSettings()");
const tubeSettingsMenuEnd = app.indexOf("private void showModePreview", tubeSettingsMenuStart);
const tubeSettingsMenuCode = app.slice(tubeSettingsMenuStart, tubeSettingsMenuEnd);
assert.ok(tubePrimaryNavCode.includes('action("⌂  Beranda", CARD_ALT, accent(), () -> nav.performClick())')
  && tubePrimaryNavCode.includes('nav.setContentDescription("Beranda")')
  && tubePrimaryNavCode.includes('nav.setOnClickListener(v -> openHome())')
  && tubePrimaryNavCode.includes('homeButton.setContentDescription("Beranda")')
  && !tubePrimaryNavCode.includes("addNavItem(")
  && app.includes('settingsMenuButton.setContentDescription("Pengaturan")')
  && tubeSettingsMenuCode.includes('addHubTile(menuRowOne, "▣", "Shorts"')
  && tubeSettingsMenuCode.includes('addHubTile(menuRowOne, "◈", "Katalog"')
  && tubeSettingsMenuCode.includes('addHubTile(menuRowTwo, "▤", "Koleksi"')
  && tubeSettingsMenuCode.includes('addHubTile(menuRowTwo, "⇩", "Unduh"')
  && tubeSettingsMenuCode.includes('addHubTile(menuRowThree, "◉", "Profil"')
  && tubeSettingsMenuCode.includes('addHubTile(menuRowThree, "◌", "Nobar"'),
  "Only Beranda must remain in primary navigation; secondary destinations must be reachable from Settings");
assert.ok(!app.includes("searchDonghuaItems") && !app.includes("parsedAnime.add(new DonghuaItem(item))") && app.includes("activeSearchQuery"), "YouTube search must not mix Donghua catalogue results");
assert.ok(app.includes('searchInput.setHint("Cari video, Shorts, atau channel YouTube…")') && app.includes('boolean showSearch = "home".equals(tab)') && app.includes('searchRow.setVisibility(showSearch ? View.VISIBLE : View.GONE)'), "The only global search bar must live on Home and stay hidden on Profile and Donghua");
assert.ok(app.includes("private void bindSearchInput(EditText input, Runnable submit)") && app.includes("input.setOnKeyListener") &&
  (app.match(/bindSearchInput\(/g) || []).length >= 3,
  "Home and Donghua search fields must support both IME Search and Enter key submission");
assert.ok(app.includes('searchIcon.setContentDescription("Jalankan pencarian YouTube")') && app.includes("searchIcon.setOnClickListener(v -> submitSearch())"), "The Home search icon must submit the query without a separate Cari button");
assert.ok(app.includes('searchRow.getVisibility() == View.VISIBLE') && app.includes('hideSoftInputFromWindow(searchInput.getWindowToken(), 0)')
  && app.includes('searchRow.setVisibility(View.GONE)'),
  "Back must close the optional Home title-search field and keyboard before exiting the app");
assert.ok(!app.includes("channelHub") && !app.includes("channelhub") && app.includes("searchPublicChannelsPage(query") && app.includes("addChannelList(channelResults)"), "Channel discovery must exist only inside the unified Home search, not a separate Channel menu");
assert.ok(app.includes('donghuaSearchIcon.setContentDescription("Jalankan pencarian katalog")') && app.includes("donghuaSearchIcon.setOnClickListener(v -> submitDonghuaSearch())"), "The Donghua search icon must submit the query without a separate Cari button");
assert.ok(app.includes('private String donghuaSort = "POPULARITY_DESC"')
  && app.includes('{"Populer", "POPULARITY_DESC"}')
  && app.includes('{"Trending", "TRENDING_DESC"}')
  && app.includes('{"Terbaru", "START_DATE_DESC"}')
  && app.includes('{"Update", "UPDATED_AT_DESC"}')
  && app.includes('endpoint += "&sort=" + URLEncoder.encode(requestedSort, "UTF-8")'),
  "Anime and Donghua catalogs must expose source-backed popularity, trending, newest and update sorting");

const homeStart = app.indexOf("private void showHome()");
const homeEnd = app.indexOf("private void showShorts()", homeStart);
const homeCode = app.slice(homeStart, homeEnd);
const searchStart = app.indexOf("private void runSearch(String query)");
const searchEnd = app.indexOf("private void loadPopular()", searchStart);
const searchCode = app.slice(searchStart, searchEnd);
assert.ok(homeStart >= 0 && homeEnd > homeStart && !homeCode.includes("donghuaItems") && !homeCode.includes("loadDonghuaCatalog"), "Home feed must not display or fetch Donghua catalogue cards");
assert.ok(homeCode.includes("addHomeFallbackWebView()") && !homeCode.includes("addFeaturedVideo(")
  && !homeCode.includes("addHomeVideoList(") && !homeCode.includes("shortsVideos")
  && !homeCode.includes("addShortsCarousel"),
  "During the update, Home must use the simple inline player and playlist as its primary surface");
assert.ok(app.includes("private void addHomeFallbackWebView()") && app.includes("readHomePlayerAsset()")
  && app.includes("loadDataWithBaseURL(") && app.includes("clearHomeFallbackWebView()")
  && app.includes("homeFallbackVideosJson()") && app.includes("private void syncHomeFallbackVideos()")
  && app.includes("homeFallbackWebView.evaluateJavascript(script, null)")
  && app.includes("syncHomeFallbackVideos();"),
  "The fallback HTML must load as a local app asset, receive native feed updates without rebuilding the playing WebView, and be cleaned up when leaving Home");
assert.ok(app.includes('"aryanzztube".equalsIgnoreCase(uri.getScheme())')
  && app.includes('"refresh".equalsIgnoreCase(uri.getHost())') && app.includes("MainActivity.this::refreshHomeFeed")
  && app.includes('"load-more".equalsIgnoreCase(uri.getHost())') && app.includes("MainActivity.this::requestHomeFallbackMore")
  && app.includes('"search".equalsIgnoreCase(uri.getHost())') && app.includes("searchRow.setVisibility(View.VISIBLE)"),
  "The player refresh and infinite-scroll controls must safely route back to the native Home feed");
assert.ok(app.includes("showHomeFallbackFullscreen") && app.includes("hideHomeFallbackFullscreen")
  && app.includes("onShowCustomView(View view, CustomViewCallback callback)")
  && app.includes("if (homeFallbackFullscreenView != null)"),
  "The temporary YouTube player must support the official fullscreen callback and Android Back exit");
assert.ok(app.includes("boolean temporaryPlayerHome = \"home\".equals(tab) && activeSearchQuery.isEmpty()")
  && app.includes("searchRow.setVisibility(View.GONE)") && app.includes("headerDivider.setVisibility(View.GONE)"),
  "The temporary player home must hide the duplicate title-search row while retaining native app navigation");
assert.ok(app.includes('settings.setAllowFileAccess(false)') && app.includes('settings.setAllowContentAccess(false)')
  && app.includes('settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW)')
  && app.includes('"aryanzz-donwloader.aryanz.workers.dev".equalsIgnoreCase(uri.getHost())'),
  "The fallback WebView must block local-file access, mixed content and untrusted top-level navigation");
assert.ok(homePlayer.includes('id="ytUrlInput"') && homePlayer.includes('id="playUrlBtn"')
  && homePlayer.includes('id="playerWrapper"') && homePlayer.includes('id="videoList"')
  && homePlayer.includes('id="refreshBtn"') && homePlayer.includes('id="searchBtn"')
  && homePlayer.includes("https://www.youtube.com/embed/")
  && homePlayer.includes("localStorage") && homePlayer.includes("window.setVideos = function (items)")
  && homePlayer.includes("window.setMoreLoading = function (loading)")
  && homePlayer.includes("aryanzztube://load-more") && homePlayer.includes("requestMoreVideos()")
  && homePlayer.includes("aryanzztube://search"),
  "The private Home fallback must provide pasted-link playback, native-feed handoff, refresh and a persistent playlist");
assert.ok(homePlayer.includes('title.textContent = String(video.title || "Video")')
  && !homePlayer.includes("item.innerHTML"),
  "Playlist titles must be inserted as text to prevent stored-title HTML injection");
assert.ok(app.includes('item.put("channel", video.channel') && app.includes('item.put("duration", parseDurationSeconds(video.duration)'),
  "The native Home bridge must forward real channel and duration metadata");
assert.ok(homePlayer.includes("normalizeVideo(video, customIds.has(video.id))")
  && homePlayer.includes("if (!appVideos.length)") && homePlayer.includes("playingVideo ? [playingVideo] : []")
  && homePlayer.includes("meta.textContent = metadata") && !homePlayer.includes("playerWrapper.innerHTML"),
  "Home feed refresh must preserve cached recommendations, active playback, custom video identity, and safe metadata");
assert.ok(emulatorSmoke.includes('wait_for_visible_text("Menu aplikasi", 15)'),
  "Back from Settings-launched Shorts must verify the originating menu before returning Home");
assert.ok(!homePlayer.includes("player-clean-mask") && !homePlayer.includes("removeBranding")
  && !homePlayer.includes("controls=0"),
  "The fallback must preserve official YouTube player controls and branding");
const categoryStart = app.indexOf("private void addCategoryChips()");
const categoryEnd = app.indexOf("\\n    private ", categoryStart);
const categoryCode = app.slice(categoryStart, categoryEnd);
assert.ok(categoryCode.indexOf('{"Shorts", "#shorts Indonesia"}') > 0
  && categoryCode.indexOf('{"Shorts", "#shorts Indonesia"}') < categoryCode.indexOf('{"Musik", "musik Indonesia terbaru"}'),
  "Shorts must be immediately visible as the second Home shortcut");
assert.ok(app.includes("private void loadPopular() {\n        loadHomeFeedPage(false);\n        loadShortsFeed();") && app.includes("hasLongFormVideos(parsed)") && app.includes('searchPublicVideos("video populer Indonesia")')
  && app.includes('case "shorts": showShorts(); break;'), "Shorts must load independently and an empty long-form feed must fall back to YouTube video search");
assert.ok(app.includes("private boolean isVerifiedLongFormVideo(Video video)")
  && app.includes("parseDurationSeconds(video.duration) > 180")
  && app.includes("if (!isVerifiedLongFormVideo(video) || video.id == null || video.id.isEmpty()) continue;")
  && app.includes("if (isVerifiedLongFormVideo(video)) return true;"),
  "Home must render only videos with verified durations over three minutes; Shorts and unknown-duration results must stay out");
assert.ok(searchStart >= 0 && searchEnd > searchStart && !searchCode.includes("DONGHUA_CATALOG_API") && !searchCode.includes("DonghuaItem"), "Global search must search only YouTube videos and channels");
assert.ok(app.includes('sectionTitle("Channel", "Channel publik yang cocok")') && app.includes("addChannelList(channelResults)") && app.includes("private void runSearch(String query)") && !app.includes("channelHub"), "Channel results must be paginated and rendered in the unified YouTube search only");
assert.ok(app.includes("donghuaSearchInput.setHint(") && app.includes('"Cari judul Anime"') && app.includes('"Cari judul Donghua"') && app.includes("submitDonghuaSearch"), "Anime and Donghua must keep separate catalogue search hints and one shared submit action");
assert.ok(app.includes('updateHeaderForTab(tab)') && app.includes('boolean showSearch = "home".equals(tab)'), "Header search visibility must be limited to Home");
assert.ok(workflow.includes('python3 integrations/aryanzz-tube/scripts/emulator-smoke.py')
  && !workflow.includes('python3 - <<\'PY\''),
  "Android emulator QA must execute the checked-in Python smoke script rather than an inline shell heredoc");
assert.ok(fs.existsSync(root + "scripts/emulator-smoke.py"), "Android emulator navigation smoke script must be versioned with the app");
assert.ok(!app.includes('action("Cari"') && app.includes('EditorInfo.IME_ACTION_SEARCH')
  && app.includes('private void submitSearch()') && app.includes('private void submitDonghuaSearch()')
  && app.includes('private void bindSearchInput(EditText input, Runnable submit)')
  && (app.split('bindSearchInput(').length - 1) >= 3
  && app.includes('input.setOnKeyListener(')
  && app.includes('event.getAction() == KeyEvent.ACTION_DOWN'),
  "Visible Cari buttons must stay removed while Home and Donghua searches submit through IME and Enter");
assert.ok(app.includes('searchIcon.setContentDescription("Jalankan pencarian YouTube")')
  && app.includes('searchIcon.setOnClickListener(v -> submitSearch())')
  && app.includes('donghuaSearchIcon.setContentDescription("Jalankan pencarian katalog")')
  && app.includes('donghuaSearchIcon.setOnClickListener(v -> submitDonghuaSearch())'),
  "Home and Donghua search icons must be accessible and actionable without a visible Cari button");
assert.ok(app.includes('private int donghuaRequestToken = 0;')
  && app.includes('if (append && (donghuaLoading || !donghuaHasMore)) return;')
  && app.includes('if (requestToken != donghuaRequestToken) return;'),
  "A fresh Donghua search must supersede an in-flight initial catalogue request");
assert.ok(tubePrimaryNavCode.includes('action("⌂  Beranda", CARD_ALT, accent(), () -> nav.performClick())')
  && tubePrimaryNavCode.includes('nav.setContentDescription("Beranda")')
  && tubePrimaryNavCode.includes('nav.setOnClickListener(v -> openHome())')
  && tubePrimaryNavCode.includes('homeButton.setContentDescription("Beranda")')
  && !tubePrimaryNavCode.includes("addNavItem(")
  && app.includes('settingsMenuButton.setContentDescription("Pengaturan")')
  && tubeSettingsMenuCode.includes('addHubTile(menuRowOne, "▣", "Shorts"')
  && tubeSettingsMenuCode.includes('addHubTile(menuRowOne, "◈", "Katalog"')
  && tubeSettingsMenuCode.includes('addHubTile(menuRowTwo, "▤", "Koleksi"')
  && tubeSettingsMenuCode.includes('addHubTile(menuRowTwo, "⇩", "Unduh"')
  && tubeSettingsMenuCode.includes('addHubTile(menuRowThree, "◉", "Profil"'),
  "Only Beranda stays in the primary bottom navigation; secondary destinations live in Settings");
assert.ok(app.includes("int tileWidth = Math.max(dp(120), (contentWidth - gap) / 2)")
  && app.includes("tileWidth * 16f / 9f") && app.includes("i += 2"),
  "Shorts catalogue must use compact two-column 9:16 cards instead of full-width oversized posters");
assert.ok(app.includes("image.setScaleType(ImageView.ScaleType.FIT_CENTER)"),
  "Home thumbnails must preserve the full image without cropping");
assert.ok(player.includes("controls:1") && player.includes("iv_load_policy:3")
  && player.includes("new FrameLayout.LayoutParams(-1, videoHeight, Gravity.CENTER)")
  && !player.includes('button("⋮", this::showMoreActions')
  && !player.includes("private void showMoreActions()")
  && !player.includes("webView.setOnTouchListener")
  && animePlayer.includes("setControllerShowTimeoutMs(1800)")
  && animePlayer.includes("AspectRatioFrameLayout.RESIZE_MODE_FIT")
  && donghua.includes("toolbar.setVisibility(View.GONE)")
  && donghua.includes("if (playerDetails != null) playerDetails.setVisibility(View.GONE)")
  && donghua.includes("if (ratioRow != null) ratioRow.setVisibility(View.GONE)")
  && donghua.includes("webContainer.setLayoutParams(new LinearLayout.LayoutParams(-1, 0, 1))")
  && donghua.includes("toolbar.setVisibility(View.GONE)"),
  "Playback must use official controls only, center Shorts in a 9:16 viewport, hide custom player overlays and metadata, fit source ratios, and auto-hide native controls quickly");
assert.ok(app.includes('@Override public void onBackPressed()') && app.includes('secondaryReturnTab = "home";')
  && app.includes('private void openHome()') && tubePrimaryNavCode.includes('nav.setOnClickListener(v -> openHome())'),
  "Back navigation must return feature pages to Home and clear active searches");

assert.ok(app.includes("DonghuaScheduleActivity.class"), "Anime and Donghua schedule must open a native calendar rather than the source website");
const appCenter = fs.readFileSync("public/youtube-app.html", "utf8");
assert.ok(appCenter.toLowerCase().includes("aryanzz tube") && appCenter.includes("Rilis APK baru belum tersedia"),"Tube page shows actual release availability");
assert.ok(appCenter.includes('name="robots" content="noindex,nofollow"') && !appCenter.includes('href="/api/tube/apk"') && appCenter.includes('id="downloadApk" hidden') && appCenter.includes('fetch("/api/tube/update"'),"Only show a verified released APK");
assert.ok(!appCenter.includes("Shiro AI") && !appCenter.includes("LibreTube"),
  "Tube App Center must not advertise removed integrations or third-party APKs");
assert.ok(worker.includes('const isTubeLandingAlias=url.pathname==="/youtube-app"||url.pathname==="/youtube-app/"')
  && worker.includes('Response.redirect(new URL("/youtube-app.html",url),302)')
  && worker.includes('url.pathname==="/api/tube/apk"')
  && worker.includes('url.pathname==="/api/tube/update"')
  && worker.includes('reason:"private_development"')
  && worker.includes('Disallow: /youtube-app\\n'),
  "Worker must serve the Tube maintenance page and redirect aliases while keeping APK and update endpoints private");

assert.ok(manifest.includes('android:name=".DonghuaActivity"') && manifest.includes('android:exported="false"'), "Official provider WebView must remain internal to the app");
assert.ok(manifest.includes('android:name=".DonghuaEpisodesActivity"') && manifest.includes('android:exported="false"'), "Native official-episode list must remain internal to the app");
assert.ok(manifest.includes('android:name=".AnimePlayerActivity"') && manifest.includes('android:exported="false"'), "Native Media3 player must remain internal to the app");
assert.ok(manifest.includes('android:name=".DonghuaScheduleActivity"') && donghuaSchedule.includes('API_URL = "https://aryanzz-donwloader.aryanz.workers.dev/api/donghua/schedule"'), "Native schedule screen must use the live AniList schedule API");
assert.ok(app.includes("YOUTUBE_THUMBNAIL_API") && app.includes("thumbnailProxyUrl(") && !app.toLowerCase().includes("anichin"), "Main feed must not use Anichin artwork or URLs");
assert.ok(app.includes("private final ExecutorService thumbnailIo = Executors.newFixedThreadPool(4)") && app.includes("thumbnailIo.execute(() ->"),
  "Home and catalogue artwork must load on a dedicated executor");
assert.ok(donghuaSchedule.includes("fetchImageBitmap(url)") && !donghuaSchedule.includes("IMAGE_API_URL") && !donghuaSchedule.toLowerCase().includes("anichin"),
  "Schedule posters must load from AniList artwork without an Anichin proxy or Referer");
assert.ok(donghuaEpisodes.includes("private final ExecutorService imageIo = Executors.newFixedThreadPool(4)") && donghuaEpisodes.includes("imageIo.execute(() ->")
  && donghuaSchedule.includes("private final ExecutorService imageIo = Executors.newFixedThreadPool(4)") && donghuaSchedule.includes("imageIo.execute(() ->"),
  "Episode and schedule artwork must load off the UI thread");

assert.ok(manifest.includes('android:name=".ChannelActivity"') && channelActivity.includes("private void renderChannel(JSONObject result)"), "Channel search must open a native channel profile screen");
assert.ok(app.includes("searchPublicChannelsPage(query, \"\")") && app.includes("private void addChannelList(") && app.includes("ChannelActivity.class") && app.includes("loadMoreSearchResults"), "Search must display matching channel cards, open selected channels, and paginate results");
assert.ok(worker.includes('/api/youtube/channels/search') && worker.includes("searchYouTubeChannels(request,env)") && worker.includes("youtubeChannelDetail(request,env)"), "Worker must expose public channel search and channel profile metadata");
assert.ok(channelActivity.includes("private void loadChannel(String tab)") && channelActivity.includes("private LinearLayout videoTile(JSONObject video)") && channelActivity.includes("PlayerActivity.class")
  && channelActivity.includes('private String activeTab = "videos"') && channelActivity.includes('new String[]{"Live", "live"}')
  && channelActivity.includes('video.optString("description"') && channelActivity.includes("liveHeadingAdded"),
  "Channel profile must expose videos, live streams, playable cards and each video's description");

assert.ok(donghuaSchedule.includes("private void renderSchedule()") && donghuaSchedule.includes("private void addScheduleCard(")
  && donghuaSchedule.includes('putExtra("media_id"') && donghuaSchedule.includes('putExtra("catalog_type"'),
  "Schedule cards must open the selected Anime or Donghua detail by AniList ID");
const nativeAspectMethod = animePlayer.match(/private void updatePlayerAspectRatio\(float aspectRatio\)\s*\{([\s\S]*?)\n    \}/)?.[1] || "";
assert.ok(animePlayer.includes("onVideoSizeChanged(VideoSize videoSize)")
  && animePlayer.includes("updatePlayerAspectRatio(aspect)")
  && nativeAspectMethod.includes("new LinearLayout.LayoutParams(-1, 0, 1)")
  && !nativeAspectMethod.includes("new LinearLayout.LayoutParams(-1, playerHeight)"),
  "Native Anime/Donghua player must preserve the full-screen container when source aspect metadata arrives");

assert.ok(manifest.includes('android:name=".PlayerActivity"') && manifest.includes('android:supportsPictureInPicture="true"'), "Native YouTube player must support Android Picture-in-Picture");
assert.ok(player.includes("https://www.youtube.com/iframe_api") && player.includes("new YT.Player"), "Official YouTube episodes must use the official YouTube IFrame Player API");
assert.ok(player.includes("CookieManager.getInstance()")
  && player.includes("cookies.setAcceptThirdPartyCookies(webView, true)")
  && player.includes("origin:'\" + origin + \"'"),
  "Official YouTube playback must use its own IFrame origin and support required WebView cookies");
assert.ok(player.includes("if (hasFocus) applyShortsImmersiveMode();")
  && player.includes("View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN")
  && donghua.includes("if (hasFocus && episodePage)")
  && donghua.includes("View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION"),
  "YouTube, Anime and Donghua players must keep Android system bars hidden after fullscreen focus changes and rotation");
assert.ok(player.includes('root.addView(playerFrame, new LinearLayout.LayoutParams(-1, 0, 1)')
  && player.includes('scroll.setVisibility(View.GONE)') && !player.includes("ARYANZZ  /  NOW PLAYING"),
  "Long-form video playback must be immersive and hide app chrome around the official player");
assert.ok(donghua.includes("if (episodePage && !providerInspectionStarted)")
  && donghua.includes("providerInspectionStarted = false;")
  && donghua.includes("media.parentElement||media")
  && donghua.includes("if (probe < 10)")
  && donghua.includes("handleServerFailure(\"Koneksi provider gagal\")"),
  "Anime/Donghua provider pages must be inspected after loading, keep player controls inside the media container, retry delayed embeds, and fail over when a source is unavailable");

assert.ok(animePlayer.includes("setControllerShowTimeoutMs(1800)")
  && animePlayer.includes("setControllerAutoShow(false)")
  && animePlayer.includes("setUseArtwork(false)")
  && animePlayer.includes("playerView.hideController()")
  && animePlayer.includes("setControllerHideOnTouch(true)")
  && animePlayer.includes("setShowSubtitleButton(false)")
  && animePlayer.includes("PlayerView.SHOW_BUFFERING_WHEN_PLAYING")
  && animePlayer.includes("hideOptionalControllerButtons()")
  && animePlayer.includes('"exo_settings"') && animePlayer.includes('"exo_subtitle"')
  && animePlayer.includes("details.setVisibility(View.GONE)")
  && !animePlayer.includes("settingsButton") && !animePlayer.includes("showPlayerActions")
  && !animePlayer.includes("ARYANZZ  /  NOW PLAYING"),
  "Native Anime/Donghua playback must keep only minimal play/pause and seek controls, hide settings/subtitle menus, and auto-hide controls quickly");
assert.ok(!app.includes("openExternalVideo") && !app.includes('setPositiveButton("Buka YouTube"'), "Tube must not redirect to the YouTube app/browser when embedded playback is unavailable");
assert.ok(app.includes("Aplikasi tidak akan mengalihkanmu ke browser atau aplikasi lain.") && app.includes('setPositiveButton("Mengerti", null)'), "Made-for-kids and non-embeddable videos must show an in-app unavailable state");
assert.ok(player.includes("request.isForMainFrame()") && player.includes("webView.reload()") && !player.includes("Intent.ACTION_VIEW"), "Player must block external top-level navigation and retry in-app");
assert.ok(!player.includes('button("Buka YouTube"') && !player.includes("Mini-player tersedia saat video sedang diputar"), "Now-playing page must not show redundant external YouTube actions");
assert.ok(animePlayer.includes("new ExoPlayer.Builder(this)") && animePlayer.includes("PlayerView") && animePlayer.includes("Player.STATE_BUFFERING"), "Native Media3 player must remain available for authorized direct media");
assert.ok(animePlayer.includes("MimeTypes.APPLICATION_M3U8") && animePlayer.includes("MimeTypes.APPLICATION_MPD") && animePlayer.includes("MimeTypes.VIDEO_MP4"), "Native Media3 player must recognize HLS, DASH and MP4");
assert.ok(animePlayer.includes("playerView.setUseController(true)") && animePlayer.includes("toggleFullscreen()") && animePlayer.includes("retryPlayback()"), "Native Media3 player must expose controls, fullscreen and retry");

assert.ok(donghuaEpisodes.includes('API_URL + "?id="') && donghuaEpisodes.includes('&type=') && donghuaEpisodes.includes('getIntent().getStringExtra("media_id")'),
  "Anime and Donghua detail must use the stable AniList media ID and catalogue type");
assert.ok(donghuaEpisodes.includes('new Intent(this, PlayerActivity.class)') && donghuaEpisodes.includes('putExtra("video_id", videoId)')
  && donghuaEpisodes.includes('episode.optBoolean("embeddable", false)'),
  "Only public, embeddable official YouTube episode results may open the in-app player directly");
assert.ok(donghuaEpisodes.includes("addOfficialProviderButtons(") && donghuaEpisodes.includes('putExtra("official_provider_page", true)')
  && donghuaEpisodes.includes('putExtra("video_channel", channel)'),
  "Official provider links must open in the in-app provider view and episode cards must preserve channel attribution");
assert.ok(donghuaEpisodes.includes("episodeFallbackBackground(number, title)") && !donghuaEpisodes.includes("IMAGE_PROXY_URL")
  && !donghuaEpisodes.toLowerCase().includes("anichin"),
  "Episode cards must use their own official thumbnail or a distinct fallback, never a cloned poster or Anichin asset");

assert.ok(app.includes('action("Anime"') && app.includes('action("Donghua"') && app.includes('private String donghuaType = "donghua";')
  && app.includes("private void switchDonghuaType(String type)") && app.includes('"?type=" + URLEncoder.encode(requestedType'),
  "Native catalogue must have separate Anime and Donghua filters backed by the matching country catalogue");
assert.ok(app.includes("private void openDonghuaEpisodes(String mediaId, String title, String catalogType)")
  && app.includes('putExtra("media_id", mediaId)') && app.includes('putExtra("catalog_type", catalogType)'),
  "Selecting a catalogue card must open its AniList detail by media ID and media type");
assert.ok(app.includes('DONGHUA_GENRES_API = "https://aryanzz-donwloader.aryanz.workers.dev/api/donghua/genres"')
  && app.includes("private void loadDonghuaGenres()") && app.includes('response.optJSONArray("genres")'),
  "Anime and Donghua catalogue must load the shared live genre list");

const workerGenreBlock = donghuaApi.match(/const GENRES = \[([\s\S]*?)\];/)?.[1] || "";
const workerGenreNames = [...workerGenreBlock.matchAll(/\{ name:/g)];
assert.equal(workerGenreNames.length, 14, "AniList-backed catalogue must define the supported genre set");
const appGenreBlock = app.match(/String\[\]\[\] genres = new String\[\]\[\]\{([\s\S]*?)\};/)?.[1] || "";
const appGenreRows = [...appGenreBlock.matchAll(/\{"([^"]+)",\s*"([^"]*)"\}/g)];
assert.equal(appGenreRows.length, 15, "Native genre chips must include the 14 supported genres plus the All filter");

assert.ok(donghuaApi.includes("ANILIST_ENDPOINT") && donghuaApi.includes("fetchGraphQL") && donghuaApi.includes("countryOfOrigin")
  && donghuaApi.includes("OFFICIAL_CHANNELS") && donghuaApi.includes("fetchOfficialVideos")
  && donghuaApi.includes("fetchBilibiliJson") && donghuaApi.includes("fetchKitsuJson")
  && donghuaApi.includes("regionAllowsIndonesia") && !donghuaApi.toLowerCase().includes("anichin"),
  "Worker must use verified AniList/Kitsu/Bilibili metadata and official distributor channels, not Anichin HTML or server scraping");
assert.ok(worker.includes('if(url.pathname.startsWith("/api/donghua/"))return handleDonghuaApi(request,env);'),
  "Worker must pass its YouTube API secret into the official-episode discovery route");
assert.ok(donghua.includes('DEFAULT_URL = "https://www.bilibili.com/"') && donghua.includes("isAllowedPage(requested)")
  && donghua.includes('"bilibili.com"') && donghua.includes('"iq.com"') && donghua.includes('"youtube.com"')
  && !donghua.toLowerCase().includes("anichin"),
  "In-app provider viewer must allow official provider domains and never fall back to Anichin");
const interceptBlock = donghua.match(/shouldInterceptRequest\(WebView view, WebResourceRequest request\)\s*\{([\s\S]*?)\n            \}/)?.[1] || "";
assert.ok(interceptBlock.includes("return null;") && !interceptBlock.includes("launchNativeMediaPlayer"),
  "Official provider pages must play in their own player; ARYANZZ must not extract or rewrite protected media URLs");
assert.ok(donghua.includes("toolbar.setVisibility(View.GONE)") && donghua.includes("webContainer.setLayoutParams(new LinearLayout.LayoutParams(-1, 0, 1))"),
  "Official Anime/Donghua episode pages must use a full-screen player-first layout without ARYANZZ chrome");
assert.ok(donghua.includes('getBooleanExtra("official_provider_page", false)') && donghua.includes("playerWebView.loadUrl(target)")
  && donghua.includes('setMediaPlaybackRequiresUserGesture(watchPartyCode.isEmpty())'),
  "Official providers must open in-app with normal user-gesture playback and preserve the Nobar WebView path");
assert.ok(donghua.includes("private void syncRoomTick()") && donghua.includes("readVideoStateScript") && donghua.includes("applyVideoStateScript"),
  "Nobar may synchronize only the HTML5 player state exposed by the official provider page");

assert.ok(tubeSettingsMenuCode.includes('addHubTile(menuRowOne, "◈", "Katalog"') && app.includes('case "donghua": showDonghua(); break;'), "Anime and Donghua must remain accessible from the Katalog tile in Settings");
assert.ok(privacy.includes("4A. Anime & Donghua"), "Privacy policy must disclose the native Anime and Donghua catalogue");
assert.ok(manifest.includes('android:name=".ChannelActivity"') && channelActivity.includes("private void renderChannel(JSONObject result)"), "Channel search must open a native channel profile screen");
assert.ok(app.includes("searchPublicChannelsPage(query, \"\")") && app.includes("private void addChannelList(") && app.includes("ChannelActivity.class") && app.includes("loadMoreSearchResults"), "Search must display matching channel cards, open selected channels, and paginate results");
// Public channel search now receives env for the official Data API fallback; see assertion above.
assert.ok(channelActivity.includes("private void loadChannel(String tab)") && channelActivity.includes("private LinearLayout videoTile(JSONObject video)") && channelActivity.includes("PlayerActivity.class")
  && channelActivity.includes('private String activeTab = "videos"') && channelActivity.includes('new String[]{"Live", "live"}')
  && channelActivity.includes('video.optString("description"') && channelActivity.includes("liveHeadingAdded"),
  "Channel profile must expose videos, live streams, playable cards and each video's description");

assert.ok(donghuaSchedule.includes("private void renderSchedule()") && donghuaSchedule.includes("private void addScheduleCard("), "Native schedule screen must render day filters and series cards");

assert.ok(animePlayer.includes("onVideoSizeChanged(VideoSize videoSize)")
  && animePlayer.includes("updatePlayerAspectRatio(aspect)")
  && nativeAspectMethod.includes("new LinearLayout.LayoutParams(-1, 0, 1)")
  && !nativeAspectMethod.includes("new LinearLayout.LayoutParams(-1, playerHeight)"),
  "Native Anime/Donghua player must preserve the full-screen container when source aspect metadata arrives");

assert.ok(manifest.includes('android:name=".PlayerActivity"') && manifest.includes('android:supportsPictureInPicture="true"'), "Native video player must support Android Picture-in-Picture");
assert.ok(player.includes("https://www.youtube.com/iframe_api") && player.includes("new YT.Player"), "Player must use the official YouTube IFrame Player API");
assert.ok(!player.includes('button("Buka YouTube"') && !player.includes("Mini-player tersedia saat video sedang diputar"), "Now-playing page must not show the redundant external YouTube action or helper paragraph");
assert.ok(animePlayer.includes("new ExoPlayer.Builder(this)") && animePlayer.includes("PlayerView") && animePlayer.includes("Player.STATE_BUFFERING"), "Anime and Donghua direct streams must use a native Media3 player with playback state handling");
assert.ok(animePlayer.includes("MimeTypes.APPLICATION_M3U8") && animePlayer.includes("MimeTypes.APPLICATION_MPD") && animePlayer.includes("MimeTypes.VIDEO_MP4") && animePlayer.includes("setDefaultRequestProperties(requestHeaders)") && animePlayer.includes("validatedReferer()"), "Native player must recognize HLS, DASH, MP4, and send validated source headers");
assert.ok(animePlayer.includes("playerView.setUseController(true)") && animePlayer.includes("toggleFullscreen()") && animePlayer.includes("retryPlayback()"), "Native player must expose functional controls, fullscreen, and retry");
assert.ok(animePlayer.includes('p.endsWith(".m3u8")') && animePlayer.includes('p.endsWith(".mp4")') && animePlayer.includes('"https".equalsIgnoreCase(uri.getScheme())'), "Native player must validate HTTPS media URLs and supported formats");
assert.ok(interceptBlock.includes("return null;") && !interceptBlock.includes("launchNativeMediaPlayer")
  && donghua.includes("playerWebView.loadUrl(target)") && !donghua.toLowerCase().includes("anichin"),
  "Anime and Donghua must keep official provider playback in its own WebView without extracting, proxying, or rewriting protected media streams");
assert.ok(animePlayer.includes('p.endsWith(".m3u8")') && animePlayer.includes('p.endsWith(".mp4")')
  && animePlayer.includes('p.endsWith(".mpd")') && animePlayer.includes('p.endsWith(".webm")')
  && animePlayer.includes('"https".equalsIgnoreCase(uri.getScheme())'),
  "Native Media3 playback must accept only explicitly supplied HTTPS HLS, DASH, MP4, M4V, and WebM media URLs");
assert.ok(interceptBlock.includes("return null;") && !interceptBlock.includes("launchNativeMediaPlayer"),
  "Official provider pages must play in their own player without extracting protected media URLs");
assert.ok(donghuaEpisodes.includes('new Intent(this, PlayerActivity.class)') && donghuaEpisodes.includes('putExtra("video_id", videoId)')
  && donghuaEpisodes.includes('putExtra("video_title", title)'),
  "Official YouTube episode cards must launch the in-app player with the correct video ID and title");
assert.ok(player.includes("autoplay:1") && player.includes("playsinline:1"), "A video selected by the user must start immediately in the immersive player");
assert.ok(player.includes("setMediaPlaybackRequiresUserGesture(false)") && player.includes("setAllowFileAccess(false)") && player.includes("setAllowContentAccess(false)") && player.includes("setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW)"), "Player WebView must keep restricted file/content access and block mixed content while allowing tap-selected playback");
assert.ok(player.includes("onPictureInPictureModeChanged") &&
  player.includes("private void enterMiniPlayer()") &&
  player.includes("enterPictureInPictureMode(params)") &&
  player.includes("setAutoEnterEnabled(false)") &&
  !player.includes("onUserLeaveHint"),
  "Player must keep manual Mini player support without automatically entering PiP when leaving the app or clearing Recents");
assert.ok(player.includes("aryanzzplayer://state?value=") && player.includes("shouldOverrideUrlLoading"), "Player must track playback state without exposing a JavaScript bridge to embedded frames");
assert.ok(!player.includes("addJavascriptInterface") && !player.includes("JavascriptInterface"), "Player must not expose native Java methods to embedded third-party frames");
assert.ok(tubeSettingsMenuCode.includes('addHubTile(menuRowOne, "◈", "Katalog"') && app.includes('case "donghua": showDonghua(); break;'), "Anime and Donghua must be accessible from the Settings menu");
assert.ok(app.includes("private void addHubTile(LinearLayout row, String glyph, String title, Runnable run)")
  && app.includes("private void addHubRow(LinearLayout row, int topMargin)")
  && !app.includes("Anime & episode") && !app.includes("Tersimpan & riwayat"),
  "Compact icon-tile helpers must keep secondary destinations available from Settings");
assert.ok(app.includes('DONGHUA_CATALOG_API = "https://aryanzz-donwloader.aryanz.workers.dev/api/donghua/catalog"')
  && app.includes("private void showDonghua()") && app.includes("private void loadDonghuaCatalog(boolean append)")
  && app.includes("private void addDonghuaGrid(") && app.includes("private LinearLayout donghuaTile("),
  "Native Anime and Donghua tabs must load and render a live poster catalogue");
assert.ok(app.includes('DONGHUA_GENRES_API = "https://aryanzz-donwloader.aryanz.workers.dev/api/donghua/genres"')
  && app.includes("private void loadDonghuaGenres()") && app.includes('response.optJSONArray("genres")') && app.includes("donghuaGenresLoaded"),
  "Anime and Donghua catalogue must load the supported live genre list");
assert.ok(app.includes("private void openDonghuaEpisodes(String mediaId, String title, String catalogType)") && app.includes("DonghuaEpisodesActivity.class"),
  "Selecting a series must open its native detail screen by AniList media ID");
assert.ok(donghuaEpisodes.includes("private void loadEpisodes(boolean append)") && donghuaEpisodes.includes("private void addEpisode(")
  && donghuaEpisodes.includes('API_URL + "?id="') && donghuaEpisodes.includes('getIntent().getStringExtra("media_id")'),
  "Native detail screen must load official episode results by media ID");
assert.ok(donghuaEpisodes.includes("DonghuaActivity.class") && donghuaEpisodes.includes("addOfficialProviderButtons("),
  "Users must be able to open official licensed streaming providers from the detail screen");
assert.ok(donghuaApi.includes("/api/donghua/catalog") && donghuaApi.includes("/api/donghua/episodes")
  && donghuaApi.includes("/api/donghua/genres") && donghuaApi.includes("/api/donghua/schedule"),
  "Worker must expose the AniList catalogue, details, genres and schedule endpoints");
assert.ok(donghuaApi.includes("ANILIST_ENDPOINT") && donghuaApi.includes("fetchGraphQL")
  && donghuaApi.includes("OFFICIAL_CHANNELS") && donghuaApi.includes("fetchOfficialVideos")
  && !donghuaApi.includes("parseCatalogCards") && !donghuaApi.includes("parseEpisodeList"),
  "Worker must use structured AniList metadata and official channel search rather than scraping third-party catalogues");
assert.ok(worker.includes('if(url.pathname.startsWith("/api/donghua/"))return handleDonghuaApi(request,env);'),
  "Worker must pass its server-side YouTube API key to official episode discovery");
for (const feature of [
  'settings.setJavaScriptEnabled(true)',
  'settings.setDomStorageEnabled(true)',
  'playerSettings.setMediaPlaybackRequiresUserGesture(watchPartyCode.isEmpty())',
  'settings.setAllowFileAccess(false)',
  'settings.setAllowContentAccess(false)',
  'settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW)',
  'cookies.setAcceptThirdPartyCookies(webView, true)',
  'onShowCustomView(View view, CustomViewCallback callback)',
  'onHideCustomView()',
  'webView.canGoBack()',
  'webView.reload()',
  'https://www.bilibili.com/'
]) assert.ok(donghua.includes(feature), "Missing in-app donghua playback behavior: " + feature);
assert.ok(donghua.includes('String target = isAllowedPage(requested) ? requested : DEFAULT_URL;') && donghua.includes('webView.loadUrl(target);'), "WebView must validate its initial source URL before loading");
assert.ok(!donghua.includes("setAllowFileAccess(true)") && !donghua.includes("setAllowContentAccess(true)"), "Anime WebView must not grant local file/content access");
assert.ok(readme.includes("Anime & Donghua source portal") && readme.includes("without a new APK build"), "README must explain live episode updates without APK rebuilds");
assert.ok(privacy.includes("4A. Anime & Donghua") && privacy.includes("daftar episode secara native") && privacy.includes("WebView internal ARYANZZ Tube"), "Privacy policy must disclose the native donghua catalogue and in-app episode player");
assert.ok(privacy.includes("Muse Asia") && privacy.includes("Ani-One Asia") && privacy.includes("tidak menghapus watermark") && privacy.includes("tidak melewati DRM"), "Privacy policy must disclose official distributor sources and preserve copyright and DRM protections");

assert.ok(app.includes('YOUTUBE_METADATA_URL') && app.includes("loadVideoDurations") && app.includes("parseDurationLabel"), "YouTube duration metadata must be enriched automatically without exposing null or undefined labels");
assert.ok(app.includes('contentDetails') && app.includes('video.duration'), "YouTube Data API contentDetails must be retained as a video duration");
assert.ok(app.includes("private void launchPlayer(Video video)") && app.includes("launchPlayer(video);"), "Public YouTube embed playback must not require Google OAuth login");
assert.ok(worker.includes('url.pathname==="/api/youtube/metadata"') && worker.includes("youtubePublicMetadata(request,env)"), "Worker must expose a metadata-only YouTube duration endpoint");
assert.ok(worker.includes("durationSeconds") && worker.includes("youtubeIsoDurationSeconds"), "YouTube duration endpoint must normalize metadata and never return a literal null duration");
assert.ok(donghua.includes("isAllowedPage(") && donghua.includes("isFirstPartyHost(")
  && donghua.includes('"crunchyroll.com"') && donghua.includes('"netflix.com"')
  && donghua.includes("playerWebView.loadUrl(target)")
  && donghua.includes("if (!request.isForMainFrame()) return false;")
  && donghua.includes("Tautan ke situs di luar daftar provider resmi diblokir"),
  "Official provider player pages must stay in-app and block external top-level redirects while allowing embedded media frames");
assert.ok(donghua.includes('enterRatioFullscreen(true)') &&
  donghua.includes('enterRatioFullscreen(false)') &&
  donghua.includes('SCREEN_ORIENTATION_LANDSCAPE') &&
  donghua.includes('SCREEN_ORIENTATION_PORTRAIT') &&
  donghua.includes('exitRatioFullscreen()') &&
  donghua.includes('onConfigurationChanged(Configuration newConfig)'),
  "Donghua player ratio controls must lock the phone to landscape 16:9 or portrait 9:16 fullscreen and restore orientation on exit");
assert.ok(donghua.includes('blockedNotice') &&
  donghua.includes('pengumuman domain, bukan halaman episode'),
  "Donghua preview must not present a provider domain-announcement page as a playable episode");
assert.ok(donghua.includes("blockedNotice") && donghua.includes("playerWebView.loadUrl(target)")
  && interceptBlock.includes("return null;") && !interceptBlock.includes("launchNativeMediaPlayer"),
  "Official provider pages must keep their own branding/player and ARYANZZ must not extract their media stream");
const donghuaChromeStart = donghua.indexOf("private String cleanPlayerChromeScript()");
const donghuaChromeEnd = donghua.indexOf("private void handleServerFailure", donghuaChromeStart);
const donghuaChromeScript = donghua.slice(donghuaChromeStart, donghuaChromeEnd);
assert.ok(donghua.includes('providerInspectionStarted')
  && donghua.includes('inspectPlayerPage(view, token, 1)')
  && donghua.includes('cleanPlayerChromeScript()')
  && donghua.includes('sibling.style.setProperty(\'display\',\'none\',\'important\')')
  && donghua.includes('root.style.setProperty(\'width\',\'100vw\',\'important\')')
  && donghuaChromeScript.includes("Keep embedded ownership notices and video pixels intact")
  && !/\.logo|\.watermark|\.ytp/.test(donghuaChromeScript),
  "Direct Anime/Donghua provider pages must be inspected and shown edge-to-edge while preserving provider player controls, logos and watermarks");
assert.ok(donghua.includes('fullscreenExit.setVisibility(View.VISIBLE)') &&
  donghua.includes('updateNormalVideoHeight()') &&
  donghua.includes('playerDetails.setVisibility(View.GONE)'),
  "Donghua fullscreen must fill the device screen, hide only app chrome, preserve episode details outside fullscreen, and recalculate preview size");
assert.ok(donghua.includes('getBooleanExtra("official_provider_page", false)')
  && !donghua.includes('loadServerOptionsFromApi(target)')
  && interceptBlock.includes("return null;"),
  "Legacy third-party server selection and media extraction must not be used for Anime or Donghua playback");
assert.ok(animePlayer.includes('enterRatioFullscreen(true)') &&
  animePlayer.includes('enterRatioFullscreen(false)') &&
  animePlayer.includes('SCREEN_ORIENTATION_LANDSCAPE') &&
  animePlayer.includes('SCREEN_ORIENTATION_PORTRAIT') &&
  animePlayer.includes('exitFullscreen()'),
  "Direct video player must use the same orientation-aware 16:9 and 9:16 fullscreen behavior");
assert.ok(donghua.includes('webView.setVisibility(View.INVISIBLE)') && donghua.includes('playerWebView.loadUrl(target)')
  && donghua.includes("webContainer") && donghua.includes("Halaman pemutar resmi dimuat")
  && !donghua.includes("loadServerOptionsFromApi(target)"),
  "Official provider playback must load its own player in-app without the old third-party server failover flow");


for (const feature of [
  'private String tubeTodayKey()',
  'private void claimDailyCheckin()',
  'private void addTubeQuestCard(',
  'private void claimTubeQuest(',
  'private void addTubeAchievement(',
  'private void showStyleShop()',
  'private void showTubeSettings()',
  'private void showSettings()',
  'private void addSettingsToggle(',
  'private void addSettingsActionCard(',
  'case "settings": showSettings(); break;',
  'renderTab("settings")',
  'setTubeTheme("amoled")',
  'Privasi',
  'tube_profile_exp',
  'tube_profile_coins',
  'tube_checkin_streak',
  'tube_lite_mode',
  'tube_battery_saver',
  'Hadiah harian',
  'Style Shop',
  'showAccountBackgroundPicker()',
  'showModePreview(boolean batterySaver)',
  'applyPerformanceSettings()',
  'Periksa pembaruan',
  'Privasi'
]) assert.ok(app.includes(feature), "Missing native profile/settings feature: " + feature);
const profileView = app.slice(app.indexOf("private void showProfile()"),
  app.indexOf("private void showAchievementsDialog()"));
assert.ok(app.includes("private void addProfileMenuGroup(") &&
  app.includes("private void addProfileSectionTitle(") &&
  profileView.includes("Akun, koleksi, dan preferensi pribadimu.") &&
  profileView.includes("Google / YouTube") &&
  profileView.includes("Koleksi & aktivitas") &&
  profileView.includes("Personalisasi") &&
  profileView.includes("Aplikasi & keamanan") &&
  profileView.includes("addProfileMenuGroup("),
  "Profile must use a compact premium account layout with grouped navigation and account status");
assert.ok(!profileView.includes("addTubeAchievement(") &&
  app.includes("private void showAchievementsDialog()") &&
  profileView.includes("ARYANZZ Tube  ·  "),
  "Achievements move to a separate detail view and the profile keeps a clean version footer");
assert.ok(profileView.includes("this::showStyleShop") &&
  profileView.includes("this::showAccountBackgroundPicker") &&
  profileView.includes("this::chooseAvatar") &&
  profileView.includes("this::showTubeSettings") &&
  profileView.includes("this::openPrivacyPage") &&
  profileView.includes("this::disconnectYoutube"),
  "All profile personalization, settings, privacy, and account actions remain accessible");
assert.ok(app.includes('addHubTile(first, "⚙", "Pengaturan", () -> renderTab("settings"))') &&
  app.includes('addHubTile(first, "◉", "Nobar"') &&
  app.includes('case "settings": showSettings(); break;') &&
  app.includes('private void showTopMenu()') && app.includes('renderTab("settings")'),
  "The top-right gear must open Settings directly while the secondary hub remains minimal");
assert.ok(!app.includes('.setTitle("Pengaturan ARYANZZ Tube")') &&
  app.includes('private void showSettings()'),
  "Settings must no longer open as a visually separate native alert dialog");
assert.ok(app.includes('if (prefs.getBoolean("tube_lite_mode", false) || prefs.getBoolean("tube_battery_saver", false)) return;'),
  "Lite mode and battery saver must actually suppress UI motion");
assert.ok(app.includes('putBoolean("tube_style_owned_" + which, true)') && app.includes('putInt("tube_profile_coins", coins - costs[which])'),
  "Style Shop purchases must deduct locally earned coins and persist ownership");
assert.ok(app.includes('putString("tube_checkin_date", today)') && app.includes('putInt("tube_profile_exp", exp)'),
  "Daily check-in must persist its claim date and EXP reward");



const profileAuth = app.slice(app.indexOf("private void showProfile()"),
  app.indexOf("private void showAchievementsDialog()"));
assert.ok(profileAuth.includes('youtubeConnected ? "Keluar" : "Masuk"')
  && profileAuth.includes("this::startYoutubeAuthorization")
  && app.includes("Identity.getAuthorizationClient(this).authorize(request)")
  && !app.includes("openAccountActivity(")
  && !manifest.includes('android:name=".AccountActivity"'),
  "Profile must expose one clear Google sign-in action and use native Google authorization");
assert.ok(donghuaEpisodes.includes("addOfficialProviderButtons(finalResult.optJSONArray(\"watchProviders\"))")
  && !donghuaEpisodes.includes('optString("searchUrl"')
  && donghuaEpisodes.includes("new Intent(this, DonghuaActivity.class)")
  && donghuaEpisodes.includes('putExtra("official_provider_page", true)')
  && donghua.includes("public static boolean isAllowedPageUrl(String raw)"),
  "Official provider pages must open in the restricted in-app provider WebView, never the external browser");
assert.ok(app.includes("postUpdateNotification(update)")
  && app.includes("NotificationCompat.Builder")
  && app.includes('setContentTitle("Pembaruan ARYANZZ Tube tersedia")')
  && manifest.includes("android.permission.POST_NOTIFICATIONS")
  && notificationIcon.includes("<vector"),
  "New APK versions must trigger a real Android notification with an app-owned icon");
assert.ok(app.includes("showModePreview(boolean batterySaver)")
  && app.includes("applyPerformanceSettings()")
  && animePlayer.includes("setPlayWhenReady(!batterySaver)")
  && app.includes("animateEntrance(")
  && app.includes("texture_style"),
  "Lite and battery modes, motion, and background textures must affect real app behavior");
assert.ok(profileView.includes('youtubeConnected ? "Keluar" : "Masuk"')
  && profileView.includes("this::startYoutubeAuthorization")
  && profileView.includes("this::openPrivacyPage")
  && profileView.includes("() -> checkForUpdates(true)")
  && !app.includes('addSettingsActionCard("Studio Personalisasi"'),
  "Settings must stay compact while Google account, privacy and update actions remain available in Profile");
assert.ok(app.includes('homeSwipeRefresh.setOnRefreshListener(this::refreshHomeFeed)')
  && app.includes('homeSwipeRefresh.setEnabled(canRefresh)')
  && app.includes('homeContinuation = ""'),
  "YouTube-style pull-to-refresh must reset the feed cursor while preserving existing content until fresh data arrives");
assert.ok(donghuaEpisodes.includes("episodeFallbackBackground(number, title)")
  && donghuaEpisodes.includes('episode.optString("thumbnail", "")')
  && !donghuaEpisodes.includes("IMAGE_PROXY_URL"),
  "Episode cards must use unique official YouTube thumbnails or a generated fallback rather than duplicating series artwork");
assert.ok(donghuaApi.includes("OFFICIAL_CHANNELS") && donghuaApi.includes("videoEmbeddable")
  && donghuaApi.includes("regionRestriction") && donghuaApi.includes("status?.embeddable !== true"),
  "The live Anime and Donghua API must filter to official channels, embeddable public videos and Indonesia region rights");
assert.ok(channelActivity.includes("autoFillPages < 2")
  && channelActivity.includes('Color.rgb(45, 139, 255)')
  && worker.includes('JSON.stringify(pageHeader).includes("VERIFIED")'),
  "Channel pages must show a grounded blue verification badge and automatically fill short video/playlist/live pages");
assert.ok(appIcon.includes("#45D5E6") && appIcon.includes("#8D75FF"),
  "The adaptive app icon must use the new ARYANZZ play mark and palette");

assert.ok(manifest.includes('android:name=".WatchPartyActivity"'), "Nobar activity must be registered");
assert.ok(app.includes('addHubTile(first, "◉", "Nobar"') && app.includes('new Intent(this, WatchPartyActivity.class)'),
  "The central hub must expose the Nobar room list");
assert.ok(donghua.includes('new Intent(DonghuaActivity.this, WatchPartyActivity.class)') && donghua.includes('putExtra("episode_url", initialTarget)'),
  "Episode player must open a Nobar room for the current episode");
assert.ok(donghua.includes("syncRoomTick") && donghua.includes("readVideoStateScript") &&
  donghua.includes("applyVideoStateScript") && donghua.includes('setMediaPlaybackRequiresUserGesture(watchPartyCode.isEmpty())'),
  "Nobar player should attempt best-effort HTML5 playback synchronization without bypassing cross-origin restrictions");
assert.ok(donghua.includes("if(p&&p.catch)p.catch(function(){});return false;"),
  "Nobar viewer status must wait for the next player tick before reporting that play() succeeded");
assert.ok(watchPartyActivity.includes('optBoolean("isHost", false)') &&
  watchPartyActivity.includes('main.postDelayed(pollTask, 6000)'),
  "Nobar room controls must use server-authorized host status and refresh room presence");
for (const endpoint of [
  '/api/tube/nobar/rooms',
  '/api/tube/nobar/join',
  '/api/tube/nobar/leave',
  '/api/tube/nobar/heartbeat',
  '/api/tube/nobar/state',
  '/api/tube/nobar/chat',
  '/api/tube/nobar/close'
]) assert.ok(membershipStore.includes(endpoint), "Missing Nobar API endpoint: " + endpoint);
for (const behavior of [
  'safeEpisodeUrl',
  'room.hostId !== session.id',
  'room.hostId === session.id',
  'lastSeenAt',
  'maxParticipants',
  'messages'
]) assert.ok(membershipStore.includes(behavior), "Missing Nobar room safety/behavior: " + behavior);
assert.ok(membershipStore.includes("currentParticipant.lastSeenAt = now"),
  "Player room-state polling must keep the current participant presence alive");
assert.ok(worker.includes('/api/tube/nobar/') && worker.includes('aryanzz-tube-nobar-global-v1'),
  "Nobar requests must route to the isolated persistent room store");
assert.ok(watchPartyActivity.includes('aryanzz_device_lock=') &&
  watchPartyActivity.includes('heartbeatAndRefresh') &&
  watchPartyActivity.includes('Bagikan undangan') && watchPartyActivity.includes('Intent.ACTION_SEND') &&
  watchPartyActivity.includes('Buka episode'),
  "Native Nobar must persist device identity, refresh presence, share room codes and open the selected episode");
assert.ok(watchPartyActivity.includes("else loadRooms();") &&
  !watchPartyActivity.includes("else if (!episodeUrl.isEmpty()) createRoom();"),
  "Opening Nobar from an episode must show the room directory before creating a new room");
assert.ok(watchPartyActivity.includes('setPositiveButton("Tutup room"') &&
  watchPartyActivity.includes('Gagal keluar dari room') &&
  watchPartyActivity.includes('Room gagal ditutup') &&
  watchPartyActivity.includes('Tandai sedang tayang') &&
  watchPartyActivity.includes('Tandai dijeda'),
  "Nobar must confirm room closure, preserve room state after failed actions, and label manual playback status honestly");
assert.ok(watchPartyActivity.includes('currentRoom.optLong("positionMs", 0)'),
  "Manual host status changes must preserve the current shared playback position");
assert.ok(workflow.includes('node tests/tube-watch-party-smoke.mjs'),
  "Android CI must execute the Nobar backend regression test");
for (const disclosure of [
  "4B. Nobar dan room bersama",
  "token perangkat acak",
  "maksimal 4 jam",
  "60 detik",
  "40 pesan",
  "Daftar room aktif dapat dilihat",
  "hanya dapat dibaca oleh perangkat yang sudah bergabung"
]) assert.ok(privacy.includes(disclosure), "Privacy policy must disclose Nobar data handling: " + disclosure);
assert.ok(membershipStore.includes("const roomSummary = room =>") &&
  membershipStore.includes("Gabung ke room untuk melihat peserta dan chat."),
  "Nobar public discovery must be minimized and room details must be participant-only");

console.log("ARYANZZ Tube source, privacy, API, playback, login, native studio, and in-app update smoke checks passed.");

assert.ok(donghuaEpisodes.includes("launchEpisode(selectedEpisode)") && donghuaEpisodes.includes('putExtra("episode_queue"'), "Native series detail must offer one-click playback and pass verified episodes to the player");
assert.ok(player.includes("openQueuedEpisode(index + 1)") && player.includes("addEpisodeNavigation()") && player.includes("onError:function(e)"), "Episode player must support episode switching and explicit playback error recovery");
assert.ok(animePlayer.includes("setPlaybackSpeed") && animePlayer.includes("setOverrideForType"), "Licensed direct media player must expose playback speed and source quality limits");

assert.ok(app.includes('texture_strength') && app.includes('{"Polos","solid"}') && app.includes('slider.setOnSeekBarChangeListener'), "Texture settings must show actual previews, a plain option and real intensity controls");
assert.ok(!app.includes('if ("light".equals(theme) || "amoled".equals(theme)') && app.includes('Mode ringan aktif · tekstur dijeda'), "Textures must work with AMOLED and light themes unless performance mode disables them");
assert.ok(watchPartyActivity.includes("Salin kode") && watchPartyActivity.includes("NOBAR SPACE") && !watchPartyActivity.includes("anichin.ro"), "Nobar must expose real invite controls and remove obsolete source guidance");

assert.ok(animePlayer.includes("showSubtitles") && animePlayer.includes("C.TRACK_TYPE_TEXT") && animePlayer.includes("getCurrentTracks()"), "Native media must expose actual available subtitle and video tracks");
assert.ok(player.includes("saveYoutubePosition") && animePlayer.includes("savePosition()") && donghuaEpisodes.includes("Lanjut menonton"), "Playback position must survive reopening an episode");

assert.ok(app.includes("shortResults") && app.includes("if (video != null && video.shorts) filtered.add(video);") && app.includes('tile.addView(media, lp(118, 210))')
  && player.includes('getBooleanExtra("is_shorts"') && player.includes("applyShortsImmersiveMode()")
  && player.includes("setRequestedOrientation(isShorts") && player.includes("SCREEN_ORIENTATION_SENSOR_PORTRAIT")
  && player.includes("SCREEN_ORIENTATION_SENSOR_LANDSCAPE") && player.includes("onConfigurationChanged(Configuration newConfig)")
  && player.includes("toolbar.setVisibility(View.GONE)") && player.includes("root.addView(playerFrame, new LinearLayout.LayoutParams(-1, 0, 1))")
  && player.includes("scroll.setVisibility(View.GONE)"),
  "Shorts must lock to portrait and long videos must rotate to landscape with a 16:9 player");
assert.ok(app.includes("tubeImageCache") && app.includes("missing.add(video)") && app.includes("addShortsCarousel(shortResults)"), "Thumbnail caching, duration refresh and scoped search must remain active");
assert.ok(app.includes('"null".equalsIgnoreCase(thumbnail.trim())') && app.includes('"undefined".equalsIgnoreCase(thumbnail.trim())') && app.includes('/hqdefault.jpg'), "Null Shorts thumbnails must fall back to a video-ID thumbnail");
assert.ok(app.includes('durationSeconds > 0 && durationSeconds <= 180'), "Videos up to three minutes must be classified into the dedicated Shorts feed");
assert.ok(app.includes('if (seconds <= 180) video.shorts = true;'), "Metadata lookup must reclassify short clips when search results omit their duration");
assert.ok(app.includes('"podcast Indonesia full episode"') && !app.includes('"shorts Indonesia"'), "Home pagination fallback must search long-form topics only");

assert.ok(worker.includes("youtubeChannelApiPage") && worker.includes('api("playlistItems"') && worker.includes('api("playlists"'), "Channel browsing must support official paginated uploads and playlists");

assert.ok(app.includes("widthPixels - dp(46)") && app.includes("tileWidth * 9f / 16f") && channelActivity.includes('"shorts".equals(activeTab)') && channelActivity.includes("tileWidth * 16f / 9f"), "Long-form video cards must use 16:9 and Shorts cards must use 9:16 proportions");
assert.ok(channelActivity.includes("appendVideoTiles(longVideos, \"Video\", false)") && channelActivity.includes("appendVideoTiles(shortVideos, \"Shorts\", true)") && channelActivity.includes("shortsHeadingAdded"), "Channel home must show long videos and Shorts in separate sections");
const homeViewStart = app.indexOf("private void showHome()");
const homeViewEnd = app.indexOf("\n    private void showShorts()", homeViewStart);
assert.ok(homeViewStart >= 0 && homeViewEnd > homeViewStart, "Home and Shorts screens must remain separate methods");
const homeView = app.slice(homeViewStart, homeViewEnd);
assert.ok(!homeView.includes("addShortsCarousel") && !homeView.includes("addShortsGrid"),
  "The Home page must contain long-form videos only; Shorts belong to their dedicated page");
assert.ok(app.includes('case "shorts": showShorts(); break;') && app.includes("private void loadMoreShortsFeed()")
  && app.includes('searchPublicVideosPage("#shorts Indonesia", "")')
  && app.includes('searchPublicVideosPage("#shorts Indonesia", pageToken)'),
  "Shorts must have a dedicated page with independent first-page and continuation loading");
assert.ok(app.includes("private void openSecondaryTab(String tab)")
  && app.includes('secondaryReturnTab = ("settings".equals(origin) || "home".equals(origin) || "hub".equals(origin))')
  && app.includes('? origin : "home";')
  && app.includes('if ("shorts".equals(currentTab) || "donghua".equals(currentTab)')
  && app.includes("String destination = secondaryReturnTab;")
  && app.includes('if ("settings".equals(destination)) renderTab("settings");')
  && app.includes("else openHome();")
  && tubeSettingsMenuCode.includes('openSecondaryTab("shorts")')
  && tubeSettingsMenuCode.includes('openSecondaryTab("donghua")'),
  "Back from Shorts and Donghua must return to the originating Home or Settings screen");
assert.ok(emulatorSmoke.includes('wait_for_visible_text_containing("Video pendek vertikal", 20)')
  && emulatorSmoke.includes('wait_for_visible_text("Daftar Putar")')
  && emulatorSmoke.includes('if value == "Daftar Putar" and has_visible_text("Beranda"):')
  && emulatorSmoke.includes('tap_text("Beranda")')
  && !emulatorSmoke.includes("Tarik ke bawah untuk memperbarui"),
  "Emulator smoke must test the separate Shorts page and the current Home label");
assert.ok(app.includes('String moreLabel = shortsError.isEmpty() ? "Muat Shorts berikutnya" : "Coba muat Shorts lagi"')
  && app.includes("shortsContinuation = finalError.isEmpty()"),
  "Shorts pagination must retain its cursor and offer retry when a continuation request fails");
const homeLoaderStart = app.indexOf("private void loadHomeFeedPage(boolean append)");
const homeLoaderEnd = app.indexOf("\n    private boolean hasLongFormVideos", homeLoaderStart);
const homeLoader = app.slice(homeLoaderStart, homeLoaderEnd);
assert.ok(homeLoader.indexOf("loadVideoDurations(parsed)") >= 0
  && homeLoader.indexOf("if (!append && !hasLongFormVideos(parsed))") > homeLoader.indexOf("loadVideoDurations(parsed)")
  && homeLoader.includes("loadVideoDurations(fallbackVideos)"),
  "Home must verify duration metadata before deciding whether a result page contains long-form videos");
assert.ok(app.includes("scrollX, int scrollY, int oldScrollX, int oldScrollY")
  && app.includes('else if ("shorts".equals(currentTab))'),
  "Home and Shorts infinite scrolling must use the vertical scroll offset");
assert.ok(channelActivity.includes("setOnScrollChangeListener") && channelActivity.includes("autoLoadRequestedToken")
  && channelActivity.includes("scrollY + view.getHeight()"),
  "Channel tabs must load subsequent pages automatically when the user scrolls near the bottom");
assert.ok(channelActivity.includes('} else if (!"shorts".equals(activeTab) && !"live".equals(activeTab)) {'),
  "Shorts and Live items must not leak into the channel Videos tab");



// User-reported visual and player regressions: never crop source thumbnails,
// keep Shorts in a compact two-column portrait catalogue, and expose real player actions.
assert.ok(app.includes("ImageView.ScaleType.FIT_CENTER") && app.includes("private void addShortsGrid(List<Video> list)"),
  "Home and Shorts thumbnails must preserve the complete source frame");
assert.ok(app.includes("youtubeThumbnailCandidates") && app.includes("maxresdefault") && app.includes("hq720")
  && app.includes("private void addHomeVideoList(List<Video> list)"),
  "Home thumbnails must try the highest available YouTube image variants before lower-resolution fallbacks");
const homeListStart=app.indexOf("private void addHomeVideoList(List<Video> list)");
const homeListEnd=app.indexOf("private void addVideoGrid(List<Video> list)",homeListStart);
assert.ok(homeListStart>=0&&homeListEnd>homeListStart
  && app.slice(homeListStart,homeListEnd).includes("ImageView.ScaleType.FIT_CENTER"),
  "Every home-feed video card must fit the complete 16:9 thumbnail without center-cropping");
const shortsGridStart = app.indexOf("private void addShortsGrid(List<Video> list)");
const shortsGridEnd = app.indexOf("private LinearLayout shortsTile(", shortsGridStart);
const shortsGrid = app.slice(shortsGridStart, shortsGridEnd);
assert.ok(shortsGridStart >= 0 && shortsGridEnd > shortsGridStart
  && shortsGrid.includes("for (int i = 0; i < list.size(); i += 2)")
  && shortsGrid.includes("(contentWidth - gap) / 2")
  && shortsGrid.includes("tileWidth * 16f / 9f"),
  "Shorts must render as compact two-column portrait cards with a preserved 9:16 ratio");
assert.ok(channelActivity.includes("if (shorts)") && channelActivity.includes("ImageView.ScaleType.FIT_CENTER")
  && channelActivity.includes("shortTile ? availableWidth : availableWidth / 2"),
  "Channel Shorts must use full-width vertical cards and preserve thumbnails");
assert.ok(app.includes('"avatar_size_dp"') && app.includes("Ukuran foto profil"),
  "Personalization Studio must let users size their profile avatar");
assert.ok(player.includes("showComments()") && player.includes("/api/youtube/comments?videoId=")
  && player.includes("showQualityPicker()") && player.includes("getAvailableQualityLevels")
  && player.includes("vq:'hd1080'") && player.includes("setPlaybackQuality(q[0])")
  && player.includes("8K · 4320p") && player.includes("4K · 2160p")
  && player.includes("showReportDialog()") && player.includes("showOfflineDownloadInfo()"),
  "Player must request HD, select the highest available quality, and expose useful video actions");
const episodeLoaderStart = donghuaEpisodes.indexOf("private void loadEpisodes(boolean append)");
const episodeLoaderEnd = donghuaEpisodes.indexOf("private void renderSeriesHeader(", episodeLoaderStart);
const episodeLoader = donghuaEpisodes.slice(episodeLoaderStart, episodeLoaderEnd);
assert.ok(episodeLoaderStart >= 0 && episodeLoaderEnd > episodeLoaderStart
  && !episodeLoader.includes('!episode.optBoolean("embeddable", false)'),
  "Episode catalog must not silently hide region-limited or premium entries");

assert.ok(donghuaApi.includes("function completeEpisodeCatalog") &&
  donghuaApi.includes("Sumber resmi belum ditemukan") &&
  donghuaApi.includes('availability: "source_not_found"'),
  "Anime and Donghua detail must retain the declared episode count and mark missing official sources honestly");

assert.ok(app.includes('homeSearchButton.setContentDescription("Cari judul YouTube")') && app.includes('this::showHomeSearch') && app.includes('main.post(MainActivity.this::showHomeSearch)'), "Native header search must remain accessible independently of WebView scrolling or network content");
assert.ok(emulatorSmoke.includes('wait_for_visible_text("Cari judul YouTube", 15)') && emulatorSmoke.includes('wait_for_visible_text("Pencarian YouTube", 15)'), "Emulator must exercise the accessible search entry and verify the native input appears");
assert.ok(worker.includes('const noticeUrl=new URL("/youtube-app",url)') && worker.includes('env.ASSETS.fetch(new Request(noticeUrl') && worker.includes('headers.set("x-robots-tag","noindex, nofollow")'), "Tube notice must serve the canonical asset through the binding rather than loop through public aliases");
assert.ok(fs.readFileSync("wrangler.toml","utf8").includes('"/youtube-app", "/youtube-app/", "/youtube-app.html"'), "Tube aliases and notice must reach the Worker before static asset redirects");

assert.ok(workflow.includes("assembleReleaseAndroidTest") && workflow.includes("am instrument -w") && workflow.includes("ARYANZZ_PLAYER_QA_PASS"),"Internal player QA uses a separate signed instrumentation APK");
assert.ok(!emulatorSmoke.includes("app.aryanzz.tube/.AnimePlayerActivity") && !emulatorSmoke.includes("app.aryanzz.tube/.PlayerActivity"),"Do not launch non-exported players externally");
assert.ok(workflow.includes("[TUBE-PUBLIC-RELEASE]") && worker.includes("verifiedTubeRelease") && worker.includes("versionCode<tubeMinVersion"),"Owner-approved main releases require a new tag and digest proof");
