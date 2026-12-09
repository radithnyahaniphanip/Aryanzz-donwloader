# Auralys

Auralys is an Android-first music player with one native Media3 playback engine for local and supported direct-stream audio, a private library, playlists, favorites, synchronized lyrics, and per-track artwork.

## Visual direction

- The Android interface follows the supplied Auralys 4.3.1 reference: charcoal-black surfaces, warm burnt-orange controls, muted cream typography, elegant serif headings and centered synchronized lyrics.
- Home uses Liked Music, Recently Played, Speed dial, trending shelves and colorful mood/genre tiles. The shell has a page-specific serif header, quick actions, a persistent capsule mini-player and a four-destination bottom bar for Home, Search, Music and Played.
- The dedicated Played screen lists up to 500 unique tracks, filters local/online history, shows per-track play counts and accumulated listening time, and links to all-time/30-day listening statistics. Home also has a Recently Played shelf. Entries are recorded only after Media3 confirms a track transition or active playback.
- The Now Playing screen and persistent mini-player both open lyrics inside Auralys. The full-screen lyrics view highlights the current line in cream, dims surrounding lines, follows playback with smooth scrolling, and supports tapping timestamped lines to seek. Plain lyrics remain readable without pretending they are synchronized.
- Users can also write or paste plain manual lyrics per track. Manual lyrics are stored locally and included in JSON backups; they are never given invented timestamps. Search history is optional, stored locally, capped at ten queries, and can be cleared.

## Discovery and playback

- The Home **Populer · Bisa diputar langsung** and **DJ & Remix** shelves contain only tracks whose direct HTTPS audio endpoint has passed a live byte-range response check and can be loaded by Auralys's native Media3 player.
- Native direct-stream sources include Audius, ccMixter full-length CC-BY/CC-BY-SA/CC0/Public Domain audio, the public Funkwhale instance open.audio, Jamendo full-track downloads when a client ID is configured and the API marks the track downloadable under a supported CC license, Openverse results with permitted licenses, Internet Archive audio with source/license metadata, and Wikimedia Commons audio with source/license metadata.
- General song search fans out across Audius, ccMixter, Funkwhale, optional Jamendo, Openverse, Internet Archive, Wikimedia Commons and targeted Audius DJ/remix query variants. Generic terms such as “DJ”, “remix”, “viral” and “TikTok” are stripped for a second title-focused search, so “DJ Tabola Bale” also searches “Tabola Bale”. Before a track is shown as playable, Auralys makes a bounded HTTPS range request for the first 64 bytes, follows redirects, checks the final response status and content type / audio signature, and rejects inaccessible URLs plus HTML/JSON error pages. The probe does not download a complete track. Results are deduplicated and only verified direct audio endpoints enter the playable list. Selecting one starts it immediately and queues the other playable results from that search; Apple Music metadata is not mixed into the audio results. Apple Music and Shazam metadata remain limited to artwork/chart discovery and are never treated as full-length audio. YouTube and YouTube Music are not full-track playback sources in Auralys. SoundCloud, TIDAL, and Deezer catalogue-only metadata is likewise never mislabeled as a full-length native stream.
- Podcast RSS/Atom subscriptions are available from Home and Library. Feed URLs and redirects must use HTTPS; each feed is capped at 2 MB and up to 100 supported episodes. HTTPS audio enclosures play and queue through the same native Media3 session. Subscription URLs and up to 500 recent episode metadata records are stored in app-private preferences and included in JSON backup/restore. Episodes are streamed, not automatically downloaded; feed publishers receive the usual request metadata such as IP address.
- Shazam chart entries are discovery metadata. Selecting one searches for an exact title/artist match in supported direct-stream sources; if no match exists, Auralys reports that no direct stream is available and does not redirect to another app or website.
- Openverse results are limited to CC0, Public Domain, CC-BY and CC-BY-SA. Internet Archive and Wikimedia results retain source and license attribution.
- Offline downloads are available only when Audius marks a track downloadable or an Openverse / Internet Archive / Wikimedia item has an approved CC0, Public Domain, CC-BY or CC-BY-SA license. Files are cached in the app-private music-downloads directory, capped at 150 MB per track, and keep their original provider, license and attribution metadata. Catalogue-only and DRM-protected sources are not downloadable.
- Indonesia discovery now searches pop Indonesia, lagu viral/TikTok, dangdut, dangdut koplo, campursari, sholawat, pop Sunda, tarling Cirebon, jaipongan, keroncong, gamelan Jawa and regional terms, alongside the Indonesia Top 50 Shazam/Apple metadata chart. DJ & Remix discovery fans out across Audius batches for DJ remix/set/mashup, DJ TikTok viral, jedag-jedug, DJ Jawa/Minang/Batak/Sunda/Sholawat/Tarling/Melayu, dangdut koplo, funkot, breakbeat, bass boosted, nightcore, slowed/reverb, sped-up, phonk, EDM, house, techno, trance, hardstyle, drum & bass and dubstep. Openverse, Internet Archive and Wikimedia Commons add further openly licensed candidates. Up to 60 verified unique results are retained across the five DJ/remix discovery batches; the home shelf displays 20 and **Lihat semua** opens the currently verified results. Actual results depend on provider availability, search indexing, license and region; this is not a claim of a fixed or billion-track catalogue.
- International discovery presets now cover English and US/UK pop/rock, K-pop, J-pop, C-pop/Mandopop/Cantopop, Bollywood/Hindi, Tamil, Afrobeats, Amapiano, Latin pop, Reggaeton, Brazilian funk, Arabic, Turkish, Thai, Vietnamese, French, German, Spanish, Italian and global electronic styles. Separate DJ/remix presets cover these regions and genres too. These are global search queries sent to the same direct-stream providers; they are not a promise that every commercial recording is licensed or indexed for full-length playback.
- Playback handoff rule: track taps, chart matches, and metadata-only catalogue selections never launch another music app or a provider website. They either resolve to a source that the Auralys native player can play, or clearly report that no authorized in-app stream is available.
- Every track card and the Now Playing screen uses source artwork when available. Broken/HTML cover responses are rejected, image downloads are capped at 6 MB and decoded at a sampled size, and a failed source cover triggers an exact title-and-artist Apple/iTunes artwork lookup before the generated local fallback. Artwork requests are HTTPS-only and stale image callbacks cannot replace a newer track's cover. Generated covers are not represented as official label artwork.
- The Now Playing page uses a wide rounded artwork panel, centered title/artist, emerald visualizer, seek bar, elapsed/total time, shuffle, previous, play/pause, next, repeat, and quick actions. Album artwork stays still; only the visualizer animates during playback.
- Audio controls include device-supported equalizer bands, ten Auralys EQ presets, saved custom band levels, bass boost, adjustable environmental reverb, 0.25×–2× playback speed, pitch lock, and Slowed + Reverb / Nightcore / Slow-mo quick effects. Bass boost and reverb depend on the Android device's available audio effects.
- The Lyrics action checks enabled providers in the saved priority order (default: Zemer → Better Lyrics → LRCLIB → LyricsPlus → KuGou → Paxsenix → YouTube Music → YouTube Subtitle). Better Lyrics TTML retains line and available word timestamps; LyricsPlus and Paxsenix map available word timing into the same line model; LRCLIB requires exact title/artist matching plus duration tolerance; KuGou candidates are duration-matched before LRC download; YouTube Music Lyrics uses its metadata/browse lyrics tab and YouTube Subtitle reads captions for an exact title/artist/duration match. Zemer is keyed by a YouTube video ID: non-YouTube tracks first require an exact title/artist match and, when both durations are available, a difference no greater than 12 seconds. Its resolver adapter supports inline Zemer text, matched LRCLIB entries, YouTube Music lyrics, Apple Music LRC/TTML, measured jkaraoke lines, exact-ID SimpMusic entries, hash/KRC-ID KuGou entries, ZingMusic, Jyrics, Shironet, Tab4u, ZemirotDB and LyricsTranslate page parsing. Plain source bodies are aligned only when the resolver supplies matching SHA-1 line keys and at least 85% of displayed lines match; no line times are estimated. LRC offsets are applied. The player can optionally highlight the active word only when provider word-level timestamps exist and offers a timestamp-driven karaoke focus mode that keeps the active line and adjacent lines visible; it does not fabricate word timing for LRC or plain text. Translation is line-preserving through the existing Auralys language Worker (which uses Google's public, unofficial translation endpoint); romanization uses Android ICU locally on-device. **Buka lirik otomatis saat lagu diputar** uses the same provider chain before the separate, opt-in AI audio path. After audio-analysis consent, Auralys captures playback samples for up to five minutes and can send a 12-second segment to the server-side AudD fingerprint endpoint on up to three early samples when AUDD_API_TOKEN is configured. A successful fingerprint match can correct the playing track's title, artist, album and artwork before lyrics are searched. Workers AI Whisper then verifies sung words against the matching LRCLIB entry. Temporary errors or unclear vocals are retried with fresh samples; the first result is not guaranteed to arrive exactly at 15 seconds because provider, network and inference time vary.
- The fingerprint step identifies a song from its audio; Whisper does not. Whisper transcribes audible vocals, then Auralys verifies that transcription against a title/artist/duration-matched LRCLIB entry. Exact recordings use provider-synchronized LRC only after the sung audio matches; remixes can be aligned incrementally from the lines actually heard. Lines that have not been heard are not assigned fabricated timestamps. If the track has no matching lyrics, the app reports that instead of showing a possibly unrelated song's lyrics. Multi-song DJ sets and mashups are excluded from single-song fingerprint/lyrics matching.
- Recognition dependency: playback fingerprint recognition and ambient microphone recognition use the server-side `/api/music/recognize` route, which requires `AUDD_API_TOKEN` or a configured recognition fallback. Ambient recognition is started only by an explicit user action, after a separate in-app consent and Android `RECORD_AUDIO` permission. It captures at most 12 seconds, sends the short sample over HTTPS to the Auralys Worker and configured recognition provider, stores no permanent audio file, and stops if canceled or the app leaves the foreground. AI Lyrics audio capture remains a separate feature that analyzes only Auralys playback. Third-party processing and retention follow the providers' policies. Manual lyrics can be edited per track and UTF-8 LRC/TXT files up to 1 MB can be imported. LRC timestamps and `[offset]` metadata are retained; TXT remains plain text and receives no invented synchronization. The lyrics view can show a line-aligned translation in a selected target language and local-script romanization. Translation sends lyric lines to the Auralys language Worker, which uses Google's public unofficial endpoint and may be rate-limited; romanization stays on-device. A basic Lyrics Share Studio now exports 4:5 PNG cards in Midnight, Amber and Paper themes through Android's secure share sheet; custom layouts, cover-art placement, typography controls and multi-page full-lyrics cards remain outstanding.

## Provider integration readiness

| Provider | Playback route | Current status |
|---|---|---|
| Audius | Native Media3 direct stream | Active |
| Funkwhale | Native Media3 direct listen URL from open.audio | Active when the public instance returns a playable track |
| ccMixter | Native Media3 direct audio file | Active for supported Creative Commons / Public Domain licenses |
| Jamendo | Native Media3 direct full-track download URL | Requires Jamendo client ID and API download permission |
| Openverse | Native Media3 direct stream | Active for permitted licenses |
| Internet Archive | Native Media3 direct stream | Active when rights and file access allow |
| Wikimedia Commons | Native Media3 direct stream | Active for files whose license permits use |
| YouTube / YouTube Music | No playback integration in Auralys | Not a playback source |
| Apple Music | Metadata lookup only; search for a playable match inside Auralys | No external app or website handoff; full-track playback still requires an authorized Apple MusicKit integration |
| SoundCloud | No native full-track route integrated | Discovery-only until an authorized native playback route exists |
| TIDAL | Authorized partner playback SDK | Partner access required |
| Deezer | Authorized app/SDK playback | App registration and full-playback entitlement required |

All supported tracks use the Auralys Now Playing interface. Playback is enabled only through native audio streams or an approved provider SDK/API that permits the app's playback flow. Catalogue results and artwork alone are never treated as playable audio.

## Copyright and provider restrictions

A public catalogue listing, artwork, chart entry, or webpage does not grant Auralys the right to stream the complete copyrighted recording. Full-length native playback of commercial catalogues requires a direct license or an authorized streaming API/SDK that permits full playback inside a third-party app, including required account, territory, and subscription checks. The app must not extract streams, bypass DRM, or disguise metadata-only results as native-playable audio.

## Application architecture

- `MainActivity` remains the Android UI entry point while feature responsibilities are extracted incrementally.
- `MusicLibraryStore` owns the app-private JSON snapshot for library tracks, favorites, listening history, search history, manual lyrics and playlists. `MainActivity` delegates load/save operations to this class.
- The first extraction intentionally preserves the existing JSON keys and value shapes. It does not migrate or discard existing user data.
- `MusicPlaybackService` owns the Media3 player session and background listening-time tracking.
- `MusicAudioEffectsController` owns device-bound Equalizer, Bass Boost and Environmental Reverb instances, custom band persistence and device-capability fallbacks.
- `MusicCatalogRepository` coordinates Audius, ccMixter, Funkwhale, Jamendo, Openverse, Internet Archive, Wikimedia Commons, Apple Music catalogue metadata and expanded Audius remix searches without owning UI state.
- `MusicAudioUrlVerifier` probes remote stream endpoints before search, trending and DJ/remix rows are published. It checks HTTP reachability and audio response signatures with a short byte-range request; it never downloads the full audio during discovery.
- Jamendo requires an application client ID. Configure it as the `JAMENDO_CLIENT_ID` GitHub Actions repository variable or pass `-PjamendoClientId=...` to Gradle. The client ID is embedded in the APK as a public API identifier, not a private secret. Without it, Jamendo is skipped; the app never falls back to its short preview field.
- `MusicQueueStore` saves a bounded, versioned snapshot of playable queue entries, current index/position, and shuffle/repeat modes. The app validates entries before restoring a queue when the Media3 service has no active queue; restored playback is paused until the user resumes. Track menus also support **Putar berikutnya** and **Tambahkan ke antrean**, with native-stream validation and duplicate prevention. The queue dialog supports moving items up/down and removing them without replacing the currently selected track.
- Provider adapters such as `AudiusSource`, `CcMixterSource`, `FunkwhaleSource`, `JamendoSource`, `OpenverseSource`, `ArchiveSource` and `WikimediaSource` remain responsible for their own provider-specific parsing and rights metadata. ccMixter queries use the public `f=js` API response and the open-license filter; HTTP media and Creative Commons URLs are upgraded only on their known provider hosts. ccMixter audio requests receive a provider-scoped Referer header in the native Media3 data-source resolver.

This is an incremental boundary, not a completed architecture rewrite. Search result merging, queue UI/actions, screen navigation and lyrics presentation are still coordinated by `MainActivity` and are candidates for later extraction. The saved shuffle flag restores the mode, not Media3's exact randomized permutation.

## Android project

- Application ID: `app.aryanzz.tube` (preserved to support in-place updates from the existing ARYANZZ Tube installation).
- Namespace: `app.aryanzz.music`.
- Native playback engine: AndroidX Media3 ExoPlayer, MediaSessionService and the HLS module for compatible audio playlists.
- Search providers are adapters, not embedded catalogues. A provider enters playable results only when its API supplies a real HTTPS audio/listen URL supported by Media3.
- Optional app lock uses a salted PBKDF2 PIN hash and re-locks when the app returns from the background. PIN material is excluded from JSON backups. This is an access lock, not encryption of local music files or library data.
- Provider catalogue metadata is discovery-only unless a provider grants an authorized full-playback integration.
- Main screen: `app/src/main/java/app/aryanzz/music/MainActivity.java`.
- Android QA workflow: `.github/workflows/aryanzz-music-android.yml`.

## Listening statistics

- Background playback records track starts and listened time locally, including while the app is not visible.
- The Recap screen shows all-time and 30-day totals plus top songs, artists and albums, and can share a text summary. Raw audio is never recorded for statistics.

## Local data portability

- Settings → **Cadangan & Pemulihan** exports or restores the app-private library, favorites, playlists, listening history, and supported preferences as a JSON file.
- Playlist pages can import CSV/M3U files and export a selected playlist to CSV or extended M3U. Direct HTTPS stream entries are added as user-provided URLs; metadata-only entries are added only when an exact local track match exists.
- Restore validates the backup format/version and caps input at 16 MB before applying it.
- Credentials, tokens, passwords, and microphone/AI consent flags are excluded; users must authorize sensitive features again on the restored device.

## YouTube Music metadata and native playback boundary

- YouTube Music may be used by the lyrics resolver for metadata/lyrics lookup only. Its catalogue metadata is not a playable audio stream and is not inserted into the search results or Media3 queue.
- Velora does not open YouTube, Spotify, Apple Music, a browser, or an embedded provider website to play a track. Every playable result is a local/offline file or a verified direct HTTPS audio stream that the native AndroidX Media3 player can consume.
- The native MediaSessionService keeps supported playback inside Velora while the app is in the background and exposes Android media controls. The Android emulator QA exercises both app-private WAV playback and a public CC-licensed recording through this same native player.
- YouTube audio extraction, DRM circumvention, and YouTube/Spotify/Apple Music MP3/MP4 downloads are not implemented. Offline downloads remain limited to sources and licenses that explicitly permit them.
- Spotify and Apple Music catalogue metadata must not be treated as playable audio. Playlist import is separate and requires the relevant official API, OAuth/account authorization, and provider terms.

## Release policy

- Public Auralys release publication is disabled. The Android workflow builds and tests an installable QA APK but does not create or update a public GitHub Release or publish to Play Store.
- The repository is currently public, so a QA artifact uploaded to GitHub Actions follows the repository's visibility; it is a test build, not a private download channel.
- Existing historical public releases are not deleted by this change; no new public Music release is produced.

## Private QA backend

- The APK defaults to the production Auralys Worker origin for normal release builds.
- A private QA build can target a branch Preview by passing `-PmusicApiBaseUrl=https://<preview-host>` to Gradle, or by using the optional `music_api_base_url` input on the manual Android QA workflow.
- Only use a Preview origin after its access is restricted and its D1 binding points to a separate staging database. Do not point a QA build at a public, unprotected AI endpoint.
