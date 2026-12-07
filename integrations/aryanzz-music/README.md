# ARYANZZ Music

ARYANZZ Music is an Android-first music player with one native Media3 playback engine for local and supported direct-stream audio, a private library, playlists, favorites, synchronized lyrics, and per-track artwork.

## Discovery and playback

- The Home **Populer · Bisa diputar langsung** and **DJ & Remix** shelves contain only tracks with a direct HTTPS audio stream that ARYANZZ can load in its native Media3 player.
- Native direct-stream sources currently include Audius, Openverse results with permitted licenses, Internet Archive audio with source/license metadata, and Wikimedia Commons audio with source/license metadata.
- YouTube video search results play through the visible official YouTube embedded player inside ARYANZZ; they are not extracted into native audio streams. Apple Music, YouTube Music, SoundCloud, TIDAL, and Deezer catalogue-only metadata is never mislabeled as a full-length native stream or inserted into the Media3 queue.
- Shazam chart entries are discovery metadata. Selecting one searches for an exact title/artist match in supported direct-stream sources; if no match exists, ARYANZZ reports that no direct stream is available.
- Openverse results are limited to CC0, Public Domain, CC-BY and CC-BY-SA. Internet Archive and Wikimedia results retain source and license attribution.
- DJ & Remix discovery searches DJ remix, DJ set, electronic dance, and related terms across direct-stream catalogues. Quick genres include DJ Remix, DJ Set, Dangdut Remix, Koplo, EDM, House, Techno, Trance, Breakbeat, Funkot, Bass Boosted, Nightcore, Slowed + Reverb, and Mashup.
- Every track card and the Now Playing screen uses source artwork when available. When a source has no artwork, ARYANZZ creates a unique local cover from the track title and artist; generated covers are not represented as official label artwork.
- The Now Playing page uses a wide rounded artwork panel, centered title/artist, emerald visualizer, seek bar, elapsed/total time, shuffle, previous, play/pause, next, repeat, and quick actions. Album artwork stays still; only the visualizer animates during playback.

## Provider integration readiness

| Provider | Playback route | Current status |
|---|---|---|
| Audius | Native Media3 direct stream | Active |
| Openverse | Native Media3 direct stream | Active for permitted licenses |
| Internet Archive | Native Media3 direct stream | Active when rights and file access allow |
| Wikimedia Commons | Native Media3 direct stream | Active for files whose license permits use |
| YouTube video results | Visible official YouTube embedded player inside ARYANZZ | Active for videos that allow embedding; ads, region, account, and background restrictions apply |\n| YouTube Music catalogue | No full-track third-party route integrated | Discovery-only / not active |
| Apple Music | MusicKit provider playback | Developer token, user authorization, eligible subscription, and territory support required |
| SoundCloud | Official embedded player / approved API | App registration and track-level playback permission required |
| TIDAL | Authorized partner playback SDK | Partner access required |
| Deezer | Authorized app/SDK playback | App registration and full-playback entitlement required |

The shared ARYANZZ Now Playing design is the target shell, not permission to replace a provider's required player UI. Some services require their official player to remain visible. The provider registry is the source of truth for current readiness; a provider is not advertised as playable until its authorized playback route is implemented and verified.

## Copyright and provider restrictions

A public catalogue listing, artwork, preview URL, chart entry, or webpage does not grant ARYANZZ the right to stream the complete copyrighted recording. Full-length native playback of commercial catalogues requires a direct license or an authorized streaming API/SDK that permits full playback inside a third-party app, including required account, territory, and subscription checks. The app must not extract streams, bypass DRM, or disguise metadata-only results as native-playable audio.

## Android project

- Application ID: `app.aryanzz.tube` (preserved to support in-place updates from the existing ARYANZZ Tube installation).
- Namespace: `app.aryanzz.music`.
- Native playback engine: AndroidX Media3 ExoPlayer and MediaSessionService.
- Provider catalogue metadata is discovery-only unless a provider grants an authorized full-playback integration.
- Main screen: `app/src/main/java/app/aryanzz/music/MainActivity.java`.
- Android QA workflow: `.github/workflows/aryanzz-music-android.yml`.
