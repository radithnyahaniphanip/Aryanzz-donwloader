# ARYANZZ Music

ARYANZZ Music replaces the former ARYANZZ Tube product direction with an original music-listening app. The app UI is built specifically for ARYANZZ; it does not copy Auralyst/Auralys source code, logos, artwork, or other protected assets.

## Product direction

- Original midnight-glass interface with a deep navy base, cyan/violet accents, translucent gradient surfaces, fine luminous borders, restrained grain on the web landing, bento-inspired discovery cards, rounded track rows, a three-destination bottom bar, persistent mini-player, and full now-playing screen.
- Search the mixed YouTube Music catalogue for songs, music videos, albums, artists, and playlists; open album/playlist pages and queue their tracks.
- Discover YouTube Music charts and load selected catalogue entries in a visible official YouTube embedded player inside ARYANZZ. No external YouTube app or browser is launched for track playback; ARYANZZ does not extract or download YouTube audio.
- Search Apple's public iTunes song catalogue by title or artist. Commercial catalogue entries open Apple's official player inside ARYANZZ; full-length playback depends on the user's Apple Music access, region, and subscription. Apple preview URLs are not presented as full songs or treated as full-length streams.
- Browse Shazam's Indonesia Top 200 chart (with a global-chart fallback); if Shazam is blocked or unavailable, fall back to Apple's official Indonesia Top 50 chart. Selecting a Shazam row resolves the exact title-and-artist match against Apple's catalogue first; any official provider page is loaded inside ARYANZZ rather than launched externally.
- Discover and stream independent releases through the read-only Audius Open Music API.
- Search Openverse's openly licensed music index, which aggregates Jamendo, Freesound, and Wikimedia audio entries; filter by provider or search all indexed sources together, and stream direct media URLs when available.
- Search Internet Archive audio items that declare a Creative Commons license compatible with reuse or a Public Domain license, inspect the item file list, and stream a public MP3/M4A/OGG/Opus/FLAC/WAV file while retaining the item page and license attribution.
- Search Wikimedia Commons audio files through its public MediaWiki API, filter for CC BY, CC BY-SA, CC0/Public Domain metadata, and retain the original file page, creator and license attribution.
- Open official provider search pages for YouTube Music, TikTok, Spotify, Apple Music, SoundCloud, Deezer, Bandcamp, Audiomack, Mixcloud, Audius, JOOX, Genius, Last.fm, Amazon Music, TIDAL, Shazam, Internet Archive, Jamendo, Pixabay Music, Free Music Archive, Wikimedia Commons and Openverse inside ARYANZZ's allowlisted in-app browser. These search pages do not imply that every result has direct streaming rights.
- Preserve creator attribution, provider, license name, license URL, and original landing-page link for Openverse results; show the license details before opening the original source.
- Import personal audio with Android's system document picker; no broad storage permission is requested.
- Save tracks to a local library, create private playlists, mark favorites, and review listening history.
- Build personalized recommendations from the user's local favorites and listening history, prioritizing playable Audius and openly licensed results. Recommendations are generated on demand and are not uploaded as a listening profile.
- Background playback for authorized native audio streams and local files through Android MediaSessionService, including system media controls and lock-screen/notification integration. Official embedded provider pages remain subject to each provider's background-playback restrictions and are not represented as native background streams.
- Full now-playing controls include queue inspection/removal, playback speed (0.5×–2×), app volume, sleep timer, equalizer, shuffle, repeat-one/repeat-all, synced lyrics, favorite and playlist actions.
- The Android now-playing screen, mini-player, navigation and hero cards use layered glass gradients, subtle borders and restrained motion; no additional streaming-provider SDK is added for embedded official playback.
- Android system equalizer controls where supported by the device.
- Exact-match lyrics lookup through LRCLIB using title, artist, album and duration when available; synchronized LRC lines highlight and scroll with playback, with plain-lyrics fallback. Audio files are never uploaded.
- Add a direct HTTPS audio stream URL that the user is authorized to play.
- Offline playback for audio files selected from the device. YouTube Music streams are not downloaded or cached as files.

## Playback-first and lyrics accuracy update

The search experience is explicitly playback-first for non-YouTube providers:
- Audius is a first-class in-app streaming source through its documented `GET /tracks/{track_id}/stream` endpoint. It is not a YouTube handoff.
- Openverse, Internet Archive and Wikimedia Commons can provide direct in-app audio when an individual result exposes a live media URL and its license/attribution metadata is retained.
- Apple Music and YouTube Music catalogue entries are not treated as native full-length audio streams merely because metadata exists. Apple tracks open Apple's official player inside ARYANZZ; YouTube watch links use the visible official embedded player. Provider access, subscription, region restrictions and background behavior remain in force.
- If an online provider fails, the player may search other direct-play providers. Cross-provider fallback requires an exact normalized title and a matching artist credit; it must not silently substitute a same-title recording by another artist.
- LRCLIB lyric selection ranks candidates and requires an exact normalized title, a matching artist credit, and a duration within six seconds when duration is available. If artist metadata is unknown, a close duration match is also required. Synchronized lyrics are preferred over plain text. A missing lyrics result never blocks audio playback.
- Lyrics accuracy cannot be guaranteed for every track: source metadata and lyric catalog coverage vary. When no confident match exists, the app reports that lyrics are unavailable rather than showing potentially incorrect words.

## Music-source and rights boundaries

The online catalogue combines YouTube Music discovery, Audius, Openverse, licensed Internet Archive audio, Wikimedia Commons audio, Apple Music catalogue search, and Shazam chart discovery. Commercial catalogue entries are routed to visible official provider players inside ARYANZZ; no YouTube track action launches an external YouTube app or browser. Apple Music search uses Apple's public iTunes Search API. Apple catalogue preview URLs are deliberately not used as playable tracks; full-length playback is attempted only through Apple's official player inside ARYANZZ and follows the user's access and subscription. Shazam chart discovery uses Shazam's public CSV chart endpoint, which is undocumented and may change or become unavailable. If it cannot be reached, ARYANZZ uses Apple's official RSS chart feed for Indonesia instead. A chart row is not an audio file; Shazam chart rows are matched against YouTube Music before attempting playback, while Apple chart rows load their official Apple Music page inside ARYANZZ. Search and browse use YouTube Music's undocumented InnerTube web interface (the same public web interface reverse-engineered by projects such as ytmusicapi); it is not an official Google API, may stop working when Google changes its clients, and may conflict with YouTube's Terms of Service. Availability can vary by country and track. ARYANZZ loads YouTube tracks in a visible official embedded player inside the app and does not extract audio, bypass DRM, or offer YouTube Music downloads. Embedded provider playback may not support background playback or all account flows; provider restrictions remain in force. Audius metadata, artist identity, artwork, source permalink, and streamability are taken from its API response; availability and rights remain controlled by each creator and Audius. Openverse is a search index for openly licensed media, not a blanket license for all recordings. ARYANZZ retains the provider, creator, original landing page, license URL, and attribution returned for each Openverse result; the license for an individual recording must be followed. Internet Archive discovery is restricted to items whose indexed metadata declares a Creative Commons license compatible with reuse (CC BY or CC BY-SA variants without NC or ND) or a Public Domain license URL and whose file list contains a public audio file. The app retains the item page, license URL, and attribution; because license metadata is supplied by uploaders, listeners should verify the terms on the original item page. Wikimedia Commons results are restricted to CC BY, CC BY-SA, CC0 or Public Domain declarations; non-commercial and no-derivatives variants are excluded. ARYANZZ does not claim that every recording on the internet is available or freely streamable. Direct URL playback is only for URLs the user is entitled to access.

Apple iTunes Search API documentation and usage restrictions: https://performance-partners.apple.com/search-api. Apple Music RSS chart feed reference: https://rss.applemarketingtools.com/. Shazam chart endpoint implementation reference: https://github.com/shazamio/ShazamIO/blob/master/shazamio/misc.py. Audius read API documentation: https://docs.audius.co/api/. Openverse audio search documentation: https://api.openverse.org/v1/ (audio_search and audio_detail). Internet Archive advanced search and item metadata documentation: https://archive.org/developers/advancedsearch.php and https://archive.org/developers/md-read.html. Wikimedia Commons MediaWiki API documentation: https://www.mediawiki.org/wiki/API:Search and https://www.mediawiki.org/wiki/API:Imageinfo. Jamendo entries are available through Openverse's indexed provider results; direct Jamendo API use requires its own registered application and compliance with Jamendo's API terms. The community-maintained ytmusicapi reference documents the available YouTube Music search filters and browse operations: https://ytmusicapi.readthedocs.io/en/stable/reference/search.html and https://ytmusicapi.readthedocs.io/en/stable/reference/browsing.html. These are reverse-engineered, unofficial interfaces and can change without notice.

## Local privacy

- No account or Google login is required for the initial app or for the basic YouTube Music catalogue search.
- Imported audio is selected by the user through Android's Storage Access Framework and its URI permission.
- Local library, favorites, playlists, and history are stored on-device in app-private preferences.
- No camera, microphone, contacts, location, or broad media-storage permission is requested.
- The app requests no runtime permission for notifications; Android may still show its system media/foreground-service notification while playback is active.

## Build and release status

Local preview build:

    gradle -p integrations/aryanzz-music --no-daemon :app:assembleDebug

The GitHub Actions QA workflow builds a release APK when the existing ARYANZZ Android keystore secrets are available; otherwise it builds a debug preview. It verifies the package, signing certificate, versionCode, Audius live catalogue/stream, Openverse, Internet Archive and Wikimedia Commons catalogue/media probes, LRCLIB lyrics lookup, emulator launch, MediaSession, and an in-place upgrade from the last Tube APK (versionCode 1109). The Music versionCode starts above that release to prevent Android downgrade rejection.

Feature-branch workflows upload a preview/QA artifact only. A verified main-branch run publishes the signed APK and versioned GitHub Release only when `ARYANZZ_MUSIC_PUBLIC_RELEASE = "true"` is explicitly enabled in `wrangler.toml`, and after stable-signing, emulator playback, Android 13 compatibility, and release checks pass. The default is `false`, so the app remains private during development. The application ID remains `app.aryanzz.tube` so the signed Music APK replaces the existing Tube installation instead of creating a second app.


### Playback availability

YouTube Music catalogue search and collection browsing are separate from native audio playback. Direct audio extraction is intentionally disabled. Selecting a catalogue-only result opens the visible official embedded player inside ARYANZZ, not the YouTube app or an external browser. Apple Music full-track pages also load inside ARYANZZ and follow the user's Apple Music access and subscription. Native background playback remains available for local files and authorized direct streams such as supported Audius/open-license audio; provider web players may impose their own background restrictions. For direct native playback, listeners can also select a matching Audius, Openverse, Internet Archive or Wikimedia Commons result from the other source results. Internet Archive entries must have a declared compatible Creative Commons or Public Domain license and a public audio file. Local audio and supported Audius/open-license streams remain playable in ARYANZZ.


### Production signing

The CI workflow produces a debug-signed preview when no release keystore is configured. A production release requires these GitHub Actions secrets: `ARYANZZ_ANDROID_KEYSTORE_BASE64`, `ARYANZZ_ANDROID_KEYSTORE_PASSWORD`, `ARYANZZ_ANDROID_KEY_ALIAS`, and `ARYANZZ_ANDROID_KEY_PASSWORD`. Configure them in the repository's Settings → Secrets and variables → Actions; never commit the keystore or paste its passwords into source code. To replace the existing `app.aryanzz.tube` installation without uninstalling it, the production keystore must match the signing certificate of the installed app. If that original key cannot be recovered, publish ARYANZZ Music with a new application ID instead of attempting an in-place replacement.

## Final QA procedure

The workflow is available from GitHub Actions as **ARYANZZ Music Android QA**. For a manual validation of a feature branch, open the workflow, select **Run workflow**, choose the branch under test (currently `feature/aryanzz-music-full-release-20261204`), and start the run. The workflow checks source/privacy assertions, live catalogue probes, APK build and signing identity, upgrade installation over Tube versionCode 1109, app launch, MediaSession, and Android 13 launch compatibility.

A green catalogue probe verifies discovery or metadata availability only; it does not mean every result can be played. YouTube Music playback is handled by its official player rather than an extracted audio URL. Do not mark the product release-ready until the full Android emulator and Android 13 jobs have completed successfully and the resulting APK has been reviewed.

## Release gate

The Android release workflow is the source of truth for public APK distribution. A preview/feature-branch build is never published. The main-branch release must pass stable signing verification, in-place upgrade over the previous `app.aryanzz.tube` installation, real Audius playback with advancing position, and Android 13 launch/MediaSession checks. Even after those checks pass, the immutable GitHub release tag and SHA-256 metadata are published only when `ARYANZZ_MUSIC_PUBLIC_RELEASE` is explicitly set to `true`; the current development setting is `false`.

The website's `/api/tube/update` endpoint accepts only a published `aryanzz-music-{versionCode}` release with the expected APK asset and GitHub SHA-256 digest. A green source-validation run or an APK build artifact alone does not mean the public release is available.


## QA status — 5 December 2026

- The signed Music APK preview from PR #568 passed source/privacy checks, live Audius/Openverse/Internet Archive/Wikimedia/Apple/Shazam/YouTube Music catalogue probes, exact Audius title-and-artist selection, actual playback with an advancing Android MediaSession, and Android 13 compatibility. The artifact was retained for QA; the PR workflow did not publish a public release.
- The first main-branch emulator rerun exposed two CI-only issues: an outdated search-tab selector (now fixed) and an emulator DNS outage that prevented resolution of api.audius.co and Google connectivity-check hosts. The app process stayed alive, but the live Audius result could not load. The emulator now pins public DNS (8.8.8.8 and 1.1.1.1) and full network speed before the next playback check. If Android reports no validated internet connection, the live catalogue/playback portion is explicitly marked SKIP with network diagnostics; the APK build, launch, crash and compatibility checks still run. A network-validated run remains required before public release. This commit also triggers the full 20-provider production diagnostic matrix.
- ARYANZZ_MUSIC_PUBLIC_RELEASE remains false. The website landing page and APK update endpoint therefore stay private while development continues.
- Commercial YouTube Music and Apple Music playback remains inside their official players. Native full-track playback is limited to authorized direct streams, local files, and openly licensed sources; no DRM or subscription bypass is implemented.
