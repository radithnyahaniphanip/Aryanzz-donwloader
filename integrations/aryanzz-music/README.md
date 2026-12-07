# ARYANZZ Music

ARYANZZ Music is an Android-first music player with one native Media3 playback engine for local and supported direct-stream audio, a private library, playlists, favorites, synchronized lyrics, and per-track artwork.

## Discovery and playback

- The Home **Populer · Bisa diputar langsung** and **DJ & Remix** shelves contain only tracks with a direct HTTPS audio stream that ARYANZZ can load in its native Media3 player. Catalogue-only Apple Music or YouTube Music metadata is never inserted into these shelves.
- Search results are limited to sources that provide a direct stream for in-app playback: Audius, Openverse results with permitted licenses, Internet Archive audio with source/license metadata, and Wikimedia Commons audio with source/license metadata.
- The search screen does not show provider website-search chips, Apple Music store pages, YouTube Music catalogue-only tracks, or external album/playlist links as playable results.
- Shazam chart entries are discovery metadata. Selecting one searches for an exact title/artist match in the supported direct-stream sources; if no match exists, ARYANZZ reports that no direct stream is available and does not open another music website.
- Audius tracks use the Audius stream endpoint. Openverse results are limited to CC0, Public Domain, CC-BY and CC-BY-SA; Internet Archive and Wikimedia results retain source and license attribution.
- DJ & Remix discovery searches DJ remix, DJ set, electronic dance, and related terms across direct-stream catalogues. Quick genres include DJ Remix, DJ Set, Dangdut Remix, Koplo, EDM, House, Techno, Trance, Breakbeat, Funkot, Bass Boosted, Nightcore, Slowed + Reverb, and Mashup.
- Every track card and the Now Playing screen uses source artwork when available. When a source has no artwork, ARYANZZ creates a unique local cover from the track title and artist; generated covers are not represented as official label artwork.
- Apple Music and YouTube Music catalogue adapters are not currently connected to a full-playback entitlement inside the native player. Their catalogue metadata is not presented as a playable ARYANZZ track. A future integration must use each provider's authorized playback SDK/API and the user's required account/subscription authorization.

## Player features

- One native Media3 playback engine for local audio and supported direct HTTPS streams.
- Background playback for native Media3 streams through MediaSessionService and lock-screen controls.
- Queue management, shuffle, repeat, playback speed, volume, sleep timer, equalizer, local files, favorites, playlists, and listening history.
- LRCLIB exact-match lyrics lookup uses title, artist, and duration when available. Synchronized LRC lines follow the currently playing native track.

## Copyright and provider restrictions

A public catalogue listing, artwork, preview URL, chart entry, or webpage does not grant ARYANZZ the right to stream the complete copyrighted recording. Full-length native playback of commercial catalogues requires a direct license or an authorized streaming API/SDK that permits full playback inside a third-party app, including required account, territory, and subscription checks. The app must not extract streams, bypass DRM, or disguise metadata-only results as native-playable audio.

## Android project

- Application ID: `app.aryanzz.tube` (preserved to support in-place updates from the existing ARYANZZ Tube installation).
- Namespace: `app.aryanzz.music`.
- Native playback engine: AndroidX Media3 ExoPlayer and MediaSessionService.
- Provider catalogue metadata is discovery-only unless a provider grants an authorized full-playback integration.
- Main screen: `app/src/main/java/app/aryanzz/music/MainActivity.java`.
- Android QA workflow: `.github/workflows/aryanzz-music-android.yml`.
