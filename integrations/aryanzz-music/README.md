# ARYANZZ Music

ARYANZZ Music is a native Android music player with a charcoal-and-terracotta interface, local library, playlists, favorites, lyrics, and background playback.

## Playback rule

Search and discovery are playback-first. An online result is shown only when ARYANZZ has a direct audio stream URL that can be sent to its native Media3 player.

Supported online sources:
- Audius public track streams.
- Openverse audio files with source and license attribution.
- Internet Archive audio files whose metadata declares a supported Creative Commons or Public Domain license.
- Wikimedia Commons audio files with a supported open license.

YouTube, YouTube Music, Apple Music, Shazam, Spotify, and other catalogue or website pages are not playback sources in this app. Catalogue-only entries, video pages, provider embeds, and external-app handoffs are not shown. There is no WebView music player or browser fallback.

If a direct stream fails during playback, ARYANZZ searches the other supported direct-stream sources for a close title and artist match. If no playable stream is found, playback stops and the failed result is removed. A result is never kept as playable merely because a catalogue page exists.

Local audio is selected through Android's Storage Access Framework. User-added URLs must be HTTPS links to audio files (MP3, M4A, AAC, OGG, OPUS, FLAC, WAV, AIFF, AMR, or MKA); music-service and web-page URLs are rejected.

## Rights and attribution

Openverse, Internet Archive, and Wikimedia Commons results retain the provider, creator, license, license URL, and attribution supplied by their APIs. A catalogue listing is not proof that every recording is licensed for every use; users should follow the license attached to each recording. ARYANZZ does not extract, proxy, download, or bypass access controls for protected music.

## Lyrics and playback

- Lyrics are looked up through LRCLIB using title, artist, album, and duration where available.
- Synchronized LRC lyrics follow the native Media3 playback position.
- Missing or uncertain lyrics are reported as unavailable rather than guessed.
- Background playback uses Android MediaSessionService with lock-screen and notification controls.
- Local library, favorites, playlists, and history are stored on-device.

## Build

Run a debug build from the repository root:

    gradle -p integrations/aryanzz-music --no-daemon :app:assembleDebug

The package name remains `app.aryanzz.tube`. CI assigns an increasing version code above the previous Tube build and signs preview APKs with Android's automatic debug key. A debug-signed APK may require uninstalling an app signed with a different certificate; local app data is removed when uninstalling.

## QA

The **ARYANZZ Music Android QA** workflow runs source/privacy regression tests, live source probes, APK build and signing checks, Android emulator playback, MediaSession verification, and Android 13 compatibility checks.

A successful source probe confirms that a provider returned a candidate stream; the emulator playback test separately verifies that a real Audius stream reaches PLAYING and its playback position advances. A feature-branch artifact is a QA preview, not a public release.
