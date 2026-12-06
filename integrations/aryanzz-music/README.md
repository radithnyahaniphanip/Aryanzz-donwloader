# ARYANZZ Music

ARYANZZ Music replaces the former ARYANZZ Tube product direction with an original music-listening app. The app UI is built specifically for ARYANZZ; it does not copy Auralyst/Auralys source code, logos, artwork, or other protected assets.

## Product direction

- Original midnight-glass interface with a deep navy base, cyan/violet accents, translucent gradient surfaces, fine luminous borders, restrained grain on the web landing, bento-inspired discovery cards, rounded track rows, a three-destination bottom bar, persistent mini-player, and full now-playing screen.
- Search the mixed YouTube Music catalogue for songs, music videos, albums, artists, and playlists; open album/playlist pages and queue their tracks.
- Discover YouTube Music catalogue and charts as metadata only. A catalogue result is never treated as an audio stream; tapping it starts exact-title/artist resolution against native playable catalogues. If no authorized match exists, ARYANZZ reports that the track is unavailable rather than opening a website or extracting audio.
- Search Apple's public iTunes song catalogue by title or artist for discovery, artwork and metadata only. iTunes metadata and preview fields are not treated as full-track streams; native playback requires a separate authorized stream URL.
- Browse Shazam's Indonesia Top 200 chart with a global fallback, then Apple's Indonesia Top 50 and Deezer's public charts. Chart rows are metadata only; selecting a row attempts an exact title-and-artist match against native playable catalogues.
- Search Deezer's public catalogue for track titles, credited artists, album artwork and full-recording duration metadata. Deezer's short preview URL is deliberately ignored; Deezer results remain metadata-only until an authorized full-track player integration is configured.
- Search MusicBrainz's open recording database for historic and recent releases, artist credits, album/release metadata and Cover Art Archive artwork. MusicBrainz does not provide audio streams; requests are rate-limited to respect its public service policy.
- Discover and stream independent releases through the read-only Audius Open Music API.
- Search Openverse's openly licensed music index, which aggregates Jamendo, Freesound, and Wikimedia audio entries; filter by provider or search all indexed sources together, and stream direct media URLs when available.
- Search Internet Archive audio items that declare a Creative Commons license compatible with reuse or a Public Domain license, inspect the item file list, and stream a public MP3/M4A/OGG/Opus/FLAC/WAV file while retaining the item page and license attribution.
- Search Wikimedia Commons audio files through its public MediaWiki API, filter for CC BY, CC BY-SA, CC0/Public Domain metadata, and retain the original file page, creator and license attribution.
- Provider adapters remain internal to the unified catalogue. Provider names and platform/source selectors are not shown in song rows or player controls; required creator and license attribution remains available for openly licensed recordings.
- Preserve creator attribution, provider, license name, license URL, and original landing-page link for Openverse results; show the license details before opening the original source.
- Import personal audio with Android's system document picker; no broad storage permission is requested.
- Save tracks to a local library, create private playlists, mark favorites, and review listening history.
- Build personalized recommendations from the user's local favorites and listening history, prioritizing playable Audius and openly licensed results. Recommendations are generated on demand and are not uploaded as a listening profile.
- Background playback for authorized native audio streams and local files through Android MediaSessionService, including system media controls and lock-screen/notification integration. Metadata-only catalogue results are never passed to the native player.
- Full now-playing controls include queue inspection/removal, playback speed (0.5×–2×), app volume, sleep timer, equalizer, shuffle, repeat-one/repeat-all, synced lyrics, favorite and playlist actions.
- The Android now-playing screen, mini-player, navigation and hero cards use layered glass gradients, subtle borders and restrained motion. Native playback uses Media3/ExoPlayer; no provider website or embedded web player is used as a substitute for a native stream.
- Android system equalizer controls where supported by the device.
- Exact-match lyrics lookup through LRCLIB using title, artist, album and duration when available; synchronized LRC lines highlight and scroll with playback, with plain-lyrics fallback. Lyrics are optional: if a verified lyric is unavailable, the app reports that clearly and audio playback continues normally. Audio files are never uploaded.
- Add a direct HTTPS audio stream URL that the user is authorized to play.
- Offline playback for audio files selected from the device. YouTube Music streams are not downloaded or cached as files.

## Playback-first and lyrics accuracy update

The search experience is explicitly playback-first for non-YouTube providers:
- Audius is a first-class in-app streaming source through its documented `GET /tracks/{track_id}/stream` endpoint. It is not a YouTube handoff.
- Openverse, Internet Archive and Wikimedia Commons can provide direct in-app audio when an individual result exposes a live media URL and its license/attribution metadata is retained.
- Apple Music and YouTube Music catalogue entries are metadata-only. They are not treated as playable audio and do not open an official website, embed or external app. Full-track playback requires a separate authorized native stream.
- If an online provider fails, the player may search other direct-play providers. Cross-provider fallback requires an exact normalized title and a matching artist credit; it must not silently substitute a same-title recording by another artist.
- LRCLIB lyric selection ranks candidates and requires an exact normalized title, a matching artist credit, and a duration within six seconds when duration is available. If artist metadata is unknown, a close duration match is also required. Synchronized lyrics are preferred over plain text. A missing lyrics result never blocks audio playback.
- Lyrics are prefetched after a track starts and cached for the current app session. LRCLIB matching uses exact normalized title, artist and duration checks; synchronized lyrics are preferred. Coverage is not universal, and the app reports missing lyrics rather than displaying an unverified match.

## Music-source and rights boundaries

The online catalogue combines metadata discovery from YouTube Music, Apple iTunes, Shazam, Deezer and MusicBrainz with native audio sources from Audius, Openverse, Internet Archive, Wikimedia Commons and user-imported local files. Metadata-only catalogue rows are never passed to ExoPlayer and never open a provider website, embed or external app. Deezer previews are never promoted to full tracks; MusicBrainz is metadata-only. Tapping a metadata-only row triggers exact title-and-artist matching against the native playable catalogues; if no authorized recording is found, playback is reported unavailable. Audius streams use its documented stream endpoint; Openverse, Internet Archive and Wikimedia results are accepted only when a direct HTTPS media URL and the applicable license/attribution metadata are present. Openverse is a search index, not a blanket license; each recording's individual license must be followed. Internet Archive results are restricted to items declaring a compatible Creative Commons or Public Domain license and a public audio file. Wikimedia results are restricted to CC BY, CC BY-SA, CC0 or Public Domain declarations. ARYANZZ does not extract YouTube audio, bypass DRM, or claim every recording is available. Direct URL playback is only for URLs the user is entitled to access.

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

YouTube Music, Apple iTunes and Shazam provide discovery metadata only. Selecting a metadata-only result attempts exact matching against native playable sources; it never opens a provider website, embedded player or external app. Native background playback is provided by Media3/ExoPlayer for authorized Audius/open-license streams, user-authorized HTTPS streams and local audio. Commercial full-track catalogue playback remains unavailable until an authorized native streaming provider and its credentials/licensing are configured.


### Production signing

The CI workflow produces a debug-signed preview when no release keystore is configured. A production release requires these GitHub Actions secrets: `ARYANZZ_ANDROID_KEYSTORE_BASE64`, `ARYANZZ_ANDROID_KEYSTORE_PASSWORD`, `ARYANZZ_ANDROID_KEY_ALIAS`, and `ARYANZZ_ANDROID_KEY_PASSWORD`. Configure them in the repository's Settings → Secrets and variables → Actions; never commit the keystore or paste its passwords into source code. To replace the existing `app.aryanzz.tube` installation without uninstalling it, the production keystore must match the signing certificate of the installed app. If that original key cannot be recovered, publish ARYANZZ Music with a new application ID instead of attempting an in-place replacement.

## Final QA procedure

The workflow is available from GitHub Actions as **ARYANZZ Music Android QA**. For a manual validation of a feature branch, open the workflow, select **Run workflow**, choose the branch under test (currently `feature/aryanzz-music-full-release-20261204`), and start the run. The workflow checks source/privacy assertions, live catalogue probes, APK build and signing identity, upgrade installation over Tube versionCode 1109, app launch, MediaSession, and Android 13 launch compatibility.

A green catalogue probe verifies discovery or metadata availability only; it does not mean every result can be played. Do not mark the product release-ready until the full Android emulator and Android 13 jobs have completed successfully and the resulting APK has been reviewed.

## Release gate

The Android release workflow is the source of truth for public APK distribution. A preview/feature-branch build is never published. The main-branch release must pass stable signing verification, in-place upgrade over the previous `app.aryanzz.tube` installation, real Audius playback with advancing position, and Android 13 launch/MediaSession checks. Catalogue QA also probes Deezer and MusicBrainz metadata endpoints; a metadata pass does not imply full-track playback entitlement. Even after those checks pass, the immutable GitHub release tag and SHA-256 metadata are published only when `ARYANZZ_MUSIC_PUBLIC_RELEASE` is explicitly set to `true`; the current development setting is `false`.

The website's `/api/tube/update` endpoint accepts only a published `aryanzz-music-{versionCode}` release with the expected APK asset and GitHub SHA-256 digest. A green source-validation run or an APK build artifact alone does not mean the public release is available.


## QA status — 5 December 2026

- The signed Music APK preview from PR #568 passed source/privacy checks, live Audius/Openverse/Internet Archive/Wikimedia/Apple/Shazam/YouTube Music catalogue probes, exact Audius title-and-artist selection, actual playback with an advancing Android MediaSession, and Android 13 compatibility. The artifact was retained for QA; the PR workflow did not publish a public release.
- The first main-branch emulator rerun exposed two CI-only issues: an outdated search-tab selector (now fixed) and an emulator DNS outage that prevented resolution of api.audius.co and Google connectivity-check hosts. The app process stayed alive, but the live Audius result could not load. The emulator now pins public DNS (8.8.8.8 and 1.1.1.1) and full network speed before the next playback check. If Android reports no validated internet connection, the live catalogue/playback portion is explicitly marked SKIP with network diagnostics; the APK build, launch, crash and compatibility checks still run. A network-validated run remains required before public release. This commit also triggers the full 20-provider production diagnostic matrix.
- ARYANZZ_MUSIC_PUBLIC_RELEASE remains false. The website landing page and APK update endpoint therefore stay private while development continues.
- YouTube Music and Apple iTunes currently provide catalogue metadata, not native full-track streams. Native playback is limited to authorized direct streams, local files and openly licensed sources. A licensed commercial catalogue integration still requires a provider contract and API credentials; no DRM or subscription bypass is implemented.


## Catalogue expansion — 6 December 2026

- Unified search now includes Deezer public track metadata and chart discovery, plus MusicBrainz recording metadata with album artwork where available.
- Deezer's 30-second preview URL is intentionally not used. MusicBrainz does not host audio. Both sources improve search coverage across newer and older releases but do not grant commercial streaming rights.
- Search includes DJ/remix query variants. Exact artist/title checks still apply before cross-catalogue playback fallback.
- LRCLIB lyrics remain optional. A missing or unverified lyric never prevents a playable recording from starting.
- Full-length commercial playback from Spotify, Apple Music, Deezer, YouTube Music, Tidal or other subscription catalogues still requires the relevant provider's official SDK/API, user authorization and licensing. ARYANZZ does not bypass DRM, subscriptions, previews or provider restrictions.
