# ARYANZZ Music

ARYANZZ Music is an Android-first music player with one native Media3 playback engine for local and supported direct-stream audio, a private library, playlists, favorites, synchronized lyrics, and per-track artwork.

## Visual direction

- The Android interface follows an Auralys-inspired charcoal-black visual direction: warm burnt-orange controls, muted cream typography, elegant serif headings and centered synchronized lyrics. It keeps the ARYANZZ Music name and identity and does not use Auralys source code, logos or protected artwork.
- Home uses Liked Music, Speed dial, trending shelves and colorful mood/genre tiles. The shell has a page-specific serif header, quick actions, a persistent capsule mini-player and a floating three-destination bottom bar.
- The full-screen lyrics view highlights the current line in cream, dims surrounding lines, follows playback with smooth scrolling, and supports tapping timestamped lines to seek. Plain lyrics remain readable without pretending they are synchronized.

## Discovery and playback

- The Home **Populer · Bisa diputar langsung** and **DJ & Remix** shelves contain only tracks with a direct HTTPS audio stream that ARYANZZ can load in its native Media3 player.
- Native direct-stream sources currently include Audius, Openverse results with permitted licenses, Internet Archive audio with source/license metadata, and Wikimedia Commons audio with source/license metadata.
- YouTube and YouTube Music are not full-track playback sources in the ARYANZZ Music player. Apple Music search results appear in a separate official-catalogue section; when Apple supplies a preview URL, users can play the clearly labelled 30-second preview or open the full track in Apple Music. A preview is never represented as a full-length stream. SoundCloud, TIDAL, and Deezer catalogue-only metadata is likewise never mislabeled as a full-length native stream.
- Shazam chart entries are discovery metadata. Selecting one searches for an exact title/artist match in supported direct-stream sources; if no match exists, ARYANZZ reports that no direct stream is available.
- Openverse results are limited to CC0, Public Domain, CC-BY and CC-BY-SA. Internet Archive and Wikimedia results retain source and license attribution.
- DJ & Remix discovery now fans out across multiple Audius query batches for DJ remix, DJ set, mashup, Indonesian DJ, dangdut remix, koplo, funkot, breakbeat, bass boosted, nightcore, slowed/reverb, sped-up, phonk, EDM, house, techno, trance, hardstyle, drum & bass and dubstep. Openverse, Internet Archive and Wikimedia Commons add further openly licensed candidates. Up to 300 unique playable results are retained in the session; the home shelf previews 20 and **Lihat semua** opens the first 120. Actual results depend on provider availability, search indexing, license and region; this is not a claim of a fixed or billion-track catalogue.
- Every track card and the Now Playing screen uses source artwork when available. If the source omits artwork, ARYANZZ searches the Apple/iTunes catalogue for an exact title-and-artist cover before using a generated local fallback. Generated covers are not represented as official label artwork.
- The Now Playing page uses a wide rounded artwork panel, centered title/artist, emerald visualizer, seek bar, elapsed/total time, shuffle, previous, play/pause, next, repeat, and quick actions. Album artwork stays still; only the visualizer animates during playback.
- Lyrics first checks LRCLIB using exact title, artist and (when available) duration metadata; synchronized LRC is displayed automatically when found, with an optional auto-open setting. If the catalogue has no safe match, the user can explicitly start AI Lyrics. AI Lyrics requires an active audio stream and recent audible vocals. The first AI use shows a consent notice because a short playback sample is sent to Cloudflare Workers AI for transcription. A ten-second result is a target, not a latency guarantee; model capacity, network, and provider response time vary.
- Every playable track exposes **AI Lyrics**. Media3 keeps a 12-second rolling PCM buffer in memory (no microphone permission and no permanent audio file); tapping AI Lyrics sends the latest ~10 seconds to the ARYANZZ Worker, where Workers AI Whisper large-v3-turbo transcribes the sung vocal. The transcript is used only to verify the candidate against LRCLIB; the app does not display guessed ASR text as official lyrics. Exact recordings use provider-synchronized LRC only after the audio match passes. A remix can fall back to the base-title lyrics only after the sung audio confirms the match; when its timing differs, AI aligns the lines heard in each ten-second excerpt and keeps analyzing the next excerpt about every ten seconds while the lyrics panel remains open. Lines that have not been heard and verified are not given fabricated timestamps. Multi-song DJ sets and mashups are not assigned one song's lyrics. There is no manual LRC/TXT import flow.

## Provider integration readiness

| Provider | Playback route | Current status |
|---|---|---|
| Audius | Native Media3 direct stream | Active |
| Openverse | Native Media3 direct stream | Active for permitted licenses |
| Internet Archive | Native Media3 direct stream | Active when rights and file access allow |
| Wikimedia Commons | Native Media3 direct stream | Active for files whose license permits use |
| YouTube / YouTube Music | No playback integration in ARYANZZ Music | Not a playback source |
| Apple Music | MusicKit provider playback | Developer token, user authorization, eligible subscription, and territory support required |
| SoundCloud | No native full-track route integrated | Discovery-only until an authorized native playback route exists |
| TIDAL | Authorized partner playback SDK | Partner access required |
| Deezer | Authorized app/SDK playback | App registration and full-playback entitlement required |

All supported tracks use the ARYANZZ Now Playing interface. Playback is enabled only through native audio streams or an approved provider SDK/API that permits the app's playback flow. Catalogue results, artwork, and previews alone are never treated as playable audio.

## Copyright and provider restrictions

A public catalogue listing, artwork, preview URL, chart entry, or webpage does not grant ARYANZZ the right to stream the complete copyrighted recording. Full-length native playback of commercial catalogues requires a direct license or an authorized streaming API/SDK that permits full playback inside a third-party app, including required account, territory, and subscription checks. The app must not extract streams, bypass DRM, or disguise metadata-only results as native-playable audio.

## Android project

- Application ID: `app.aryanzz.tube` (preserved to support in-place updates from the existing ARYANZZ Tube installation).
- Namespace: `app.aryanzz.music`.
- Native playback engine: AndroidX Media3 ExoPlayer and MediaSessionService.
- Provider catalogue metadata is discovery-only unless a provider grants an authorized full-playback integration.
- Main screen: `app/src/main/java/app/aryanzz/music/MainActivity.java`.
- Android QA workflow: `.github/workflows/aryanzz-music-android.yml`.

## Private QA backend

- The APK defaults to the production ARYANZZ Worker origin for normal release builds.
- A private QA build can target a branch Preview by passing `-PmusicApiBaseUrl=https://<preview-host>` to Gradle, or by using the optional `music_api_base_url` input on the manual Android QA workflow.
- Only use a Preview origin after its access is restricted and its D1 binding points to a separate staging database. Do not point a QA build at a public, unprotected AI endpoint.
