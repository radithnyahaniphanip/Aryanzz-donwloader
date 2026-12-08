# ARYANZZ Music

ARYANZZ Music replaces the former ARYANZZ Tube product direction with an original music-listening app. The app UI is built specifically for ARYANZZ; it does not copy Auralyst/Auralys source code, logos, artwork, or other protected assets.

## Product direction

- Original premium charcoal-and-terracotta interface matching the ARYANZZ Music preview: warm brown hero card, serif headlines, rounded track rows, a three-destination bottom bar, a persistent mini-player, and a full now-playing screen.
- Search the mixed YouTube Music catalogue for songs, music videos, albums, artists, and playlists; open album/playlist pages and queue their tracks.
- Discover YouTube Music charts and open selected catalogue entries in the official YouTube Music player. ARYANZZ does not extract audio streams from YouTube.
- Search Apple's public iTunes song catalogue by title or artist. Apple results are catalogue metadata only: ARYANZZ does not use Apple's short preview URL as the main player. When a user selects an Apple-only result, ARYANZZ first searches for an exact title/artist full-length stream from Audius, Openverse, Internet Archive, or Wikimedia Commons; if no authorized match is available, it opens the official Apple Music track page and full-length playback follows the user's access, region, and subscription.
- Browse Shazam's Indonesia Top 200 chart (with a global-chart fallback); if Shazam is blocked or unavailable, fall back to Apple's official Indonesia Top 50 chart. Selecting a Shazam row searches YouTube Music for an exact title-and-artist match, then opens the official provider page; Apple chart rows open the official Apple Music page.
- Discover and stream independent releases through the read-only Audius Open Music API.
- Search Openverse's openly licensed music index, which aggregates Jamendo, Freesound, and Wikimedia audio entries; filter by provider or search all indexed sources together, and stream direct media URLs when available.
- Search Internet Archive audio items that declare a Creative Commons license compatible with reuse or a Public Domain license, inspect the item file list, and stream a public MP3/M4A/OGG/Opus/FLAC/WAV file while retaining the item page and license attribution.
- Search Wikimedia Commons audio files through its public MediaWiki API, filter for CC BY, CC BY-SA, CC0/Public Domain metadata, and retain the original file page, creator and license attribution.
- Open official search pages across YouTube, YouTube Music, TikTok, Spotify, Apple Music, SoundCloud, Deezer, Bandcamp, Audiomack, Mixcloud, Audius, JOOX, Genius, Last.fm, Amazon Music, TIDAL, Shazam, Internet Archive, Jamendo, Pixabay Music, Free Music Archive, Wikimedia Commons and Openverse. These are search links, not claims of direct streaming access.
- Preserve creator attribution, provider, license name, license URL, and original landing-page link for Openverse results; show the license details before opening the original source.
- Import personal audio with Android's system document picker; no broad storage permission is requested.
- Save tracks to a local library, create private playlists, mark favorites, and review listening history.
- Background playback through Android MediaSessionService, including system media controls and lock-screen/notification integration.
- Android system equalizer controls where supported by the device.
- Exact-match lyrics lookup through LRCLIB using title, artist, album and duration when available; synchronized LRC lines highlight and scroll with playback, with plain-lyrics fallback. Audio files are never uploaded.
- Add a direct HTTPS audio stream URL that the user is authorized to play.
- Offline playback for audio files selected from the device. YouTube Music streams are not downloaded or cached as files.

## Playback-first and lyrics accuracy update

The search experience is explicitly playback-first for non-YouTube providers:
- Audius is a first-class in-app streaming source through its documented `GET /tracks/{track_id}/stream` endpoint. It is not a YouTube handoff.
- Openverse, Internet Archive and Wikimedia Commons can provide direct in-app audio when an individual result exposes a live media URL and its license/attribution metadata is retained.
- Apple Music and YouTube Music catalogue entries are not treated as playable merely because metadata exists. Apple preview URLs are deliberately excluded from in-app playback; both catalogue sources first try an exact full-length match from a supported direct-stream provider, then offer an explicit official-provider handoff.
- If an online provider fails, the player may search other direct-play providers. Cross-provider fallback requires an exact normalized title and a matching artist credit; it must not silently substitute a same-title recording by another artist.
- LRCLIB lyric selection ranks candidates and requires an exact normalized title, a matching artist credit, and a duration within six seconds when duration is available. If artist metadata is unknown, a close duration match is also required. Synchronized lyrics are preferred over plain text. A missing lyrics result never blocks audio playback.
- Lyrics accuracy cannot be guaranteed for every track: source metadata and lyric catalog coverage vary. When no confident match exists, the app reports that lyrics are unavailable rather than showing potentially incorrect words.

## Music-source and rights boundaries

The online catalogue combines YouTube Music discovery, Audius, Openverse, licensed Internet Archive audio, Wikimedia Commons audio, Apple Music catalogue search, and Shazam chart discovery. Apple Music search uses Apple's public iTunes Search API. Apple preview URLs are not used for in-app playback and are never extended, downloaded, or repackaged. ARYANZZ first looks for an exact title/artist full-length stream from supported direct-stream providers; if none is available, full-length playback is handed to the official Apple Music page and follows the user's access and subscription. Shazam chart discovery uses Shazam's public CSV chart endpoint, which is undocumented and may change or become unavailable. If it cannot be reached, ARYANZZ uses Apple's official RSS chart feed for Indonesia instead. A chart row is not an audio file; Shazam chart rows are matched against YouTube Music before attempting playback, while Apple chart rows open their official Apple Music store link. Search and browse use YouTube Music's undocumented InnerTube web interface (the same public web interface reverse-engineered by projects such as ytmusicapi); it is not an official Google API, may stop working when Google changes its clients, and may conflict with YouTube's Terms of Service. Availability can vary by country and track. ARYANZZ opens the official YouTube Music page for playback and does not extract audio, bypass DRM, or offer YouTube Music downloads. Audius metadata, artist identity, artwork, source permalink, and streamability are taken from its API response; availability and rights remain controlled by each creator and Audius. Openverse is a search index for openly licensed media, not a blanket license for all recordings. ARYANZZ retains the provider, creator, original landing page, license URL, and attribution returned for each Openverse result; the license for an individual recording must be followed. Internet Archive discovery is restricted to items whose indexed metadata declares a Creative Commons license compatible with reuse (CC BY or CC BY-SA variants without NC or ND) or a Public Domain license URL and whose file list contains a public audio file. The app retains the item page, license URL, and attribution; because license metadata is supplied by uploaders, listeners should verify the terms on the original item page. Wikimedia Commons results are restricted to CC BY, CC BY-SA, CC0 or Public Domain declarations; non-commercial and no-derivatives variants are excluded. ARYANZZ does not claim that every recording on the internet is available or freely streamable. Direct URL playback is only for URLs the user is entitled to access.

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

Feature-branch workflows upload a preview/QA artifact only. A verified main-branch run publishes the signed APK and versioned GitHub Release after the stable-signing, emulator playback, Android 13 compatibility, and release checks pass. The application ID remains `app.aryanzz.tube` so the signed Music APK replaces the existing Tube installation instead of creating a second app.


### Playback availability

Every playable online track in the search results is routed through ARYANZZ's in-app player. Audius, Openverse, Internet Archive and Wikimedia Commons direct audio URLs use the native Media3 player; common audio MIME types are inferred and provider CDN redirects are supported. The app does not turn catalogue pages or arbitrary web pages into fake audio streams.

YouTube Music, Apple Music and Shazam are discovery/catalogue sources, not direct audio-file APIs. When a user selects one of these results, ARYANZZ first searches Audius, Openverse, Internet Archive and Wikimedia Commons for an exact title/artist match and plays a valid match natively. If no direct match is available, YouTube Music or Apple Music uses its official player inside ARYANZZ.

Users can also add HTTPS links from Spotify, SoundCloud, Deezer, Tidal, Mixcloud, Audiomack, Bandcamp, Amazon Music, JOOX, TikTok and other supported music services. ARYANZZ routes recognized provider links to their official embedded player or official in-app page, with provider-specific embed URLs for Spotify, SoundCloud, Deezer, Tidal, Mixcloud, Audiomack, YouTube and Apple Music. Direct audio URLs continue to use Media3. The search page also provides official in-app search entry points for major providers; these are clearly discovery pages, not falsely labeled direct-audio tracks. If a native stream fails, ARYANZZ searches other supported sources for a close title/artist/duration match before reporting that no playable version was found. Provider login, subscription, region, autoplay, DRM and embed support remain controlled by the provider; ARYANZZ does not extract, proxy or download protected provider audio. No provider page is opened in an external browser.

Internet Archive entries must have a declared compatible Creative Commons or Public Domain license and a public audio file. Openverse and Wikimedia Commons retain the supplied license and attribution metadata. Local audio uses Android's document picker and the native player.

### Artwork and lyrics

Apple Music RSS chart artwork is read from its nested `artwork.url` template. Shazam CSV chart rows are enriched only when an exact title-and-artist match exists in the Apple Music chart feed; unmatched rows may still use the app's branded fallback cover because Shazam's CSV does not include artwork.

The Now Playing screen looks up lyrics automatically through LRCLIB. LRC timestamps are highlighted against ARYANZZ's native Media3 playback position. When a song plays through an official provider WebView, ARYANZZ can show matching lyrics but cannot read the provider's playback clock, so those lyrics are displayed without automatic time synchronization. Lyrics availability depends on exact title, artist, duration, and provider coverage.


### Production signing

The CI workflow produces a debug-signed preview when no release keystore is configured. A production release requires these GitHub Actions secrets: `ARYANZZ_ANDROID_KEYSTORE_BASE64`, `ARYANZZ_ANDROID_KEYSTORE_PASSWORD`, `ARYANZZ_ANDROID_KEY_ALIAS`, and `ARYANZZ_ANDROID_KEY_PASSWORD`. Configure them in the repository's Settings → Secrets and variables → Actions; never commit the keystore or paste its passwords into source code. To replace the existing `app.aryanzz.tube` installation without uninstalling it, the production keystore must match the signing certificate of the installed app. If that original key cannot be recovered, publish ARYANZZ Music with a new application ID instead of attempting an in-place replacement.

## Final QA procedure

The workflow is available from GitHub Actions as **ARYANZZ Music Android QA**. For a manual validation of a feature branch, open the workflow, select **Run workflow**, choose the branch under test (currently `feature/aryanzz-music-fix-playback-lyrics-artwork-20261208`), and start the run. The workflow checks source/privacy assertions, live catalogue probes, APK build and signing identity, upgrade installation over Tube versionCode 1109, app launch, MediaSession, and Android 13 launch compatibility.

A green catalogue probe verifies discovery or metadata availability only; it does not mean every result can be played. YouTube Music playback is handled by its official player rather than an extracted audio URL. Do not mark the product release-ready until the full Android emulator and Android 13 jobs have completed successfully and the resulting APK has been reviewed.

## Release gate

The Android release workflow is the source of truth for public APK distribution. A preview/feature-branch build is never published. The main-branch release must pass stable signing verification, in-place upgrade over the previous `app.aryanzz.tube` installation, real Audius playback with advancing position, and Android 13 launch/MediaSession checks before the immutable GitHub release tag and SHA-256 metadata are published.

The website's `/api/tube/update` endpoint accepts only a published `aryanzz-music-{versionCode}` release with the expected APK asset and GitHub SHA-256 digest. A green source-validation run or an APK build artifact alone does not mean the public release is available.
