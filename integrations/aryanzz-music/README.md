# ARYANZZ Music

ARYANZZ Music replaces the former ARYANZZ Tube product direction with an original music-listening app. The app UI is built specifically for ARYANZZ; it does not copy Auralyst/Auralys source code, logos, artwork, or other protected assets.

## Product direction

- Original premium charcoal-and-terracotta interface matching the ARYANZZ Music preview: warm brown hero card, serif headlines, rounded track rows, a three-destination bottom bar, a persistent mini-player, and a full now-playing screen.
- Online discovery and streaming through the read-only Audius Open Music API.
- Import personal audio with Android's system document picker; no broad storage permission is requested.
- Save tracks to a local library, create private playlists, mark favorites, and review listening history.
- Background playback through Android MediaSessionService, including system media controls and lock-screen/notification integration.
- Android system equalizer controls where supported by the device.
- Lyrics lookup through LRCLIB; lyrics are fetched by title/artist and the audio file is never uploaded.
- Add a direct HTTPS audio stream URL that the user is authorized to play.

## Music-source and rights boundaries

Audius is the first online catalogue. Track metadata, artist identity, artwork, source permalink, and streamability are taken from the API response and retained in the UI. Track availability and rights remain controlled by each creator and Audius. ARYANZZ does not remove attribution, bypass DRM, scrape Spotify/YouTube, or claim that every commercial recording is freely streamable or downloadable. Direct URL playback is only for URLs the user is entitled to access.

The Audius read API documents that most read-only endpoints work without credentials; API credentials can be added later for higher rate limits. See https://docs.audius.co/api/.

## Local privacy

- No account or Google login is required for the initial app.
- Imported audio is selected by the user through Android's Storage Access Framework and its URI permission.
- Local library, favorites, playlists, and history are stored on-device in app-private preferences.
- No camera, microphone, contacts, location, or broad media-storage permission is requested.
- The app requests no runtime permission for notifications; Android may still show its system media/foreground-service notification while playback is active.

## Build and release status

Local preview build:

    gradle -p integrations/aryanzz-music --no-daemon :app:assembleDebug

The GitHub Actions QA workflow builds a release APK when the existing ARYANZZ Android keystore secrets are available; otherwise it builds a debug preview. It verifies the package, signing certificate, versionCode, Audius live catalogue/stream, emulator launch, MediaSession, and an in-place upgrade from the last Tube APK (versionCode 1109). The Music versionCode starts above that release to prevent Android downgrade rejection.

The workflow uploads an APK artifact but does not publish a public GitHub Release automatically. The application ID remains `app.aryanzz.tube` so the signed Music APK replaces the existing Tube installation instead of creating a second app.
