# ARYANZZ Music

ARYANZZ Music is an Android-first music player with a native Media3 playback engine, an in-app official-provider player, private library, playlists, favorites, synchronized lyrics, and per-track artwork.

## Discovery and playback

- Home includes popular direct-stream audio, YouTube Music trending catalogue entries, and a dedicated DJ & Remix shelf with genre shortcuts.
- Search queries Audius, Openverse, Internet Archive, Wikimedia Commons, YouTube Music catalogue, and Apple Music catalogue. Album, artist, and playlist results from YouTube Music can be opened inside ARYANZZ.
- YouTube Music results use the visible official YouTube embedded player inside ARYANZZ. The app does not extract YouTube audio or turn catalogue metadata into an unofficial Media3 stream.
- Apple Music catalogue entries open Apple's official music page inside ARYANZZ. Full-track access depends on Apple's account, subscription, region, and playback restrictions; catalogue metadata alone does not grant full playback rights.
- Shazam Charts Indonesia uses the Shazam chart feed with Apple Music Indonesia chart fallback. Selecting a chart item resolves a matching official Apple Music or YouTube Music entry before opening its official player.
- Provider search shortcuts open supported provider pages inside ARYANZZ rather than handing the user to an external browser.
- Native Media3 playback accepts only local files and direct HTTPS audio URLs from supported sources. Catalogue-only YouTube/Apple entries are never inserted into the native queue.
- Audius tracks use the Audius stream endpoint. Openverse results are limited to CC0, Public Domain, CC-BY and CC-BY-SA; Internet Archive and Wikimedia results retain source and license attribution.
- DJ & Remix discovery searches DJ remix, DJ set, electronic dance, and related terms across direct-stream catalogues. Quick genres include DJ Remix, DJ Set, Dangdut Remix, Koplo, EDM, House, Techno, Trance, Breakbeat, Funkot, Bass Boosted, Nightcore, Slowed + Reverb, and Mashup.
- Every track card and the Now Playing screen uses source artwork when available. When a source has no artwork, ARYANZZ creates a unique local cover from the track title and artist; generated covers are not represented as official label artwork.

## Player features

- Background playback for native Media3 streams through MediaSessionService and lock-screen controls.
- Queue management, shuffle, repeat, playback speed, volume, sleep timer, equalizer, local files, favorites, playlists, and listening history.
- LRCLIB exact-match lyrics lookup uses title, artist, and duration when available. Synchronized LRC lines follow the currently playing native track.
- The official embedded provider player follows each provider's own playback, login, region, subscription, advertising, and background-playback restrictions. Native background playback controls do not override those provider restrictions.

## Copyright and provider restrictions

A public catalogue listing, artwork, preview URL, or chart entry does not grant ARYANZZ the right to stream the complete copyrighted recording. Full-length native playback of commercial catalogues requires a direct license or an authorized streaming API that permits full playback inside a third-party app, including required account, territory, and subscription checks. The app must not extract streams, bypass DRM, or disguise metadata-only results as native-playable audio.

## Android project

- Application ID: `app.aryanzz.tube` (preserved to support in-place updates from the existing ARYANZZ Tube installation).
- Namespace: `app.aryanzz.music`.
- Native playback engine: AndroidX Media3 ExoPlayer and MediaSessionService.
- Official provider activity: `app/src/main/java/app/aryanzz/music/InAppOfficialPlayerActivity.java`.
- Main screen: `app/src/main/java/app/aryanzz/music/MainActivity.java`.
- Android QA workflow: `.github/workflows/aryanzz-music-android.yml`.
