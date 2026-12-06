# ARYANZZ Music

ARYANZZ Music is an Android-first music player with its own native Media3 playback engine, private library, playlists, favorites, synchronized lyrics, and per-track artwork.

## Playback-first product rules

- The Home popular shelf and DJ & Remix shelf show only tracks that have a real, direct audio stream accepted by the ARYANZZ native player.
- Search queries Audius, Openverse, Internet Archive and Wikimedia Commons audio sources. Results without a usable direct audio URL are excluded before display.
- The app does not present YouTube Music, Apple Music, Spotify, Shazam or other catalogue-only metadata as if it were a native full-track stream. External provider search handoffs are not part of the native Search experience.
- Audius tracks use the Audius stream endpoint. Openverse results are limited to CC0, Public Domain, CC-BY and CC-BY-SA; Internet Archive and Wikimedia results retain their source and license attribution. These sources play through Media3 when their direct media URL is available.
- DJ & Remix discovery searches DJ remix, DJ set, electronic dance, and related terms across the direct-stream catalogues. The search screen also provides quick genre searches for DJ Remix, DJ Set, Dangdut Remix, Koplo, EDM, House, Techno and Trance.
- Every track card and the Now Playing screen uses the source artwork when available. When a source has no artwork, ARYANZZ creates a unique local cover from the track title and artist; the generated cover is not represented as official label artwork.
- The player supports background playback through MediaSessionService, lock-screen controls, queue management, shuffle, repeat, playback speed, volume, sleep timer, equalizer, local files, favorites, playlists and listening history.
- LRCLIB exact-match lyrics lookup uses title, artist and duration when available. Synchronized LRC lines follow the currently playing track.
- Audio from files selected by the user remains on-device. The app does not request broad storage, contacts, camera, microphone or location permissions.

## Commercial music and copyright

A public catalogue listing, artwork, preview URL or chart entry does not grant ARYANZZ the right to stream the complete copyrighted recording. Full-length native playback of commercial label and artist catalogues requires a direct license, an authorized streaming API that permits full playback inside a third-party app, and any required account, territory and subscription checks. The app must not extract streams, bypass DRM, or disguise metadata-only results as playable audio.

Until those rights and provider contracts are in place, ARYANZZ keeps commercial catalogue-only entries out of its native playable Home and Search results. This is intentional: a visible Play button must always correspond to a real stream that ARYANZZ is authorized to play.

## Android project

- Application ID: `app.aryanzz.tube` (preserved to support in-place updates from the existing ARYANZZ Tube installation).
- Namespace: `app.aryanzz.music`.
- Playback engine: AndroidX Media3 ExoPlayer and MediaSessionService.
- Main screen implementation: `app/src/main/java/app/aryanzz/music/MainActivity.java`.
- Track model: `app/src/main/java/app/aryanzz/music/MusicTrack.java`.
- Generated artwork: `app/src/main/java/app/aryanzz/music/MusicArtwork.java`.
- Android QA workflow: `.github/workflows/aryanzz-music-android.yml`.
