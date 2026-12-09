# Auralys — APK 4.3.1 feature parity

## Reference and method

Reference artifact: `Auralys-4.3.1.apk` supplied for this task.

The APK is a compiled binary, not the original editable project or its backend. The inventory below is derived from its DEX/resource strings and the existing implementation source. A resource key proves that a UI string or code path exists in the APK; it does not, by itself, prove that every feature works in every region or that its external service is available.

The goal is to rebrand the existing ARYANZZ Music implementation as Auralys and match the supplied Auralys 4.3.1 APK's user-visible behavior. Keep the existing application ID and signing identity only for in-place upgrades and preserve legacy local-data keys. Implement equivalent behavior from the APK inventory; do not assume static APK evidence proves runtime behavior or private backend availability.

See [Auralys 4.3.1 APK Static Inventory](AURALYS-4.3.1-APK-STATIC-INVENTORY.md) for the expanded package/manifest inventory, screen and menu class map, UI components, settings keys, data model, acceptance criteria and verification gaps.

## Existing implementation foundation

- Native Media3 playback and Android MediaSession background controls.
- Offline downloads for explicitly eligible Audius/Openverse/Internet Archive/Wikimedia tracks, stored in app-private files with HTTPS redirect checks and a 150 MB per-track cap.
- Local audio import through Android's document picker.
- Home, Browse, catalogue search, library, favorites, playlists, history, queue, and Now Playing.
- Audius, Openverse, Internet Archive, and Wikimedia direct-stream sources with source/license attribution.
- Apple/Shazam discovery metadata with in-app matching rules.
- LRCLIB catalogue-first lyrics lookup, per-track manual lyrics, opt-in AI audio recognition/verification, and optional ambient microphone recognition.
- Equalizer presets, saved band levels, bass boost, environmental reverb, playback speed, and pitch lock.
- Minute presets, end-of-track stop and fade-out sleep timer, theme/accent selection, font selection, display settings, mini-player, resilient sampled artwork loading, optional salted-PBKDF2 app PIN, optional search history, and JSON backup/restore for app-private preferences.
- GitHub Actions Android build/emulator QA; Cloudflare Worker handles the existing music recognition/lyrics APIs.

## Auralys 4.3.1 feature inventory

Status meanings: **Present** = implemented in the current Auralys branch; **Partial** = a simpler or narrower equivalent exists; **Missing** = not implemented yet; **Restricted** = only an approved/authorized equivalent may be implemented.

| Feature group | Auralys capability detected in APK | Auralys implementation status | Notes |
|---|---|---|---|
| Main navigation | Home, Browse, Library, Search, Search Discovery, Charts, Mood/Genres, New Releases, Account/Login | Partial | Home/Browse/Library/Search destinations and local discovery are present; full provider Browse/Search Discovery feed and Account/Login remain |
| Core player | Background playback, queue, shuffle/repeat, seek, volume, playback speed | Partial | Native playback, queue snapshots, exact shuffle-order restoration and repeat mode are present; advanced queue rules remain |
| Audio processing | Equalizer, AutoEQ database, crossfade, gapless albums, skip silence, varispeed | Partial | EQ, bass/reverb, speed and native Media3 skip-silence toggle exist; crossfade, AutoEQ and album gapless behavior remain |
| Sleep timer | End-of-track, fade-out, daily/repeating schedules, weekday/weekend schedules | Partial | Minute presets, stop-after-current-track and fade-out are implemented; scheduled alarms, repeat/custom-day rules and timezone-safe rescheduling remain |
| Library | Songs, albums, artists, playlists, downloaded/cached collections, podcasts | Partial | Local library now groups imported tracks by album and artist and supports filtered group views, favorites, downloads and playlists; provider-backed album/artist catalogues and richer cached collections remain |
| Playlist tools | CSV/M3U import/export, share, artwork editing, YouTube Music sync, auto playlists | Partial | CSV/M3U import/export works for direct streams and exact metadata matches; playlist sharing, sync and artwork editor remain |
| Playlist migration | Spotify link parsing and YouTube Music playlist sync; Apple Music-related API strings | Missing | Spotify/YouTube Music paths are indicated; a complete Apple Music playlist-import flow is not proven by the static APK scan. Metadata import must not imply playback rights |
| Offline | Downloads, download service, auto-download-on-like setting, song cache and cleanup controls | Partial | Auralys already has MusicOfflineDownloadManager for eligible Audius/Openverse/Internet Archive/Wikimedia sources; broader queue/cache behavior remains. Keep license and provider restrictions |
| Podcasts | Subscribe/unsubscribe, episode library, downloads, playback | Partial | RSS 2.0/Atom subscriptions, episode metadata, and HTTPS enclosure playback use the native Media3 session; offline episode downloads and richer library controls remain |
| Lyrics | LRCLIB, Better Lyrics, LyricsPlus, KuGou, Paxsenix, Zemer, YouTube Lyrics and YouTube Subtitle providers; synced/plain lyrics | Partial | Auralys now has ordered Zemer, Better Lyrics, LRCLIB, LyricsPlus, KuGou, Paxsenix, YouTube Music Lyrics and YouTube Subtitle adapters with enable/priority settings. Zemer resolves exact YouTube video IDs (other sources require exact title/artist and, when available, duration within 12 seconds) and supports all resolver source types: inline Zemer/manual text, LRCLIB, YouTube Music, Apple LRC/TTML, jkaraoke, SimpMusic, hash/KRC-ID KuGou, ZingMusic, Jyrics, Shironet, Tab4u, ZemirotDB and LyricsTranslate. Resolver-measured line-time alignment is applied only to matching SHA-1 line keys with at least 85% coverage. TTML/enhanced-LRC line and available word timestamps are parsed, and LRC offsets are retained. Provider availability and exact matching still require live contract tests; AI audio verification remains opt-in |
| Lyrics tools | Translation, romanization, word-timestamp structures, Lyrics Share Studio and card renderer | Partial | Auralys supports optional word highlighting when provider timestamps exist, a timestamp-driven karaoke focus mode that displays the active line and adjacent lines, line-aligned translation to a selected language through its existing language Worker, on-device ICU romanization, manual lyrics editing, LRC/TXT import, and a basic Lyrics Share Studio that exports 4:5 PNG cards in Midnight, Amber and Paper themes through FileProvider. Translation depends on Google's public unofficial endpoint and may be rate-limited. Advanced karaoke visuals, advanced card layouts, artwork placement, typography controls, multi-page full-lyrics export and richer manual editing/export remain |
| Recognition | Ambient music recognition, recognition history, quick-settings tile and widget | Partial | Opt-in ambient recognition and playback fingerprinting exist; dedicated recognition history/tile/widget remain |
| Listening analytics | Play counts, listening time, top songs/artists/albums, Recap stories and share cards | Partial | Background play events, all-time/30-day totals, top-five lists and text sharing are implemented; visual story cards remain |
| Social listening | Listen Together rooms, join requests, suggestions, block list, synchronized volume | Missing | Current settings item is informational only; a dedicated backend is required |
| Discord | OAuth activity, Rich Presence manager and activity configuration | Missing | Auralys packages OAuth/RPC classes. Auralys should use a supported OAuth flow and avoid user-token automation |
| Last.fm | Scrobbling, delay and minimum-duration settings | Missing | Requires Last.fm API credentials and user authorization |
| Android Auto | MediaLibraryService and automotive application metadata | Missing | Requires Auralys MediaLibraryService, browse/search/queue mapping and automotive QA |
| Widgets | Player, playlist, turntable, glass and recognition widgets | Missing | Requires Android AppWidget providers, update handling and widget-specific navigation targets |
| Dynamic Island | Overlay, artwork/equalizer layouts, gestures, progress, controls and configurable pill | Partial | Current capsule is an in-app mini-player; system overlay requires explicit special permission and background/foreground lifecycle handling |
| Appearance | Dynamic themes, color palette, fonts, player/mini-player styles, animated artwork and album-art presentation | Partial | Basic accent/font controls and bounded HTTPS artwork loading with exact-title fallback exist; full customization and motion settings remain |
| Data portability | Full app backup and restore | Present (basic) | JSON backup/restore includes app-private preferences, library, favorites, playlists, history, manual lyrics, search history and stats; credentials, PIN hashes and consent flags are excluded |
| Search/discovery | Songs, albums, artists, playlists, podcasts, charts, mood/genre, radio and content filters | Partial | Indonesia pop/viral/TikTok, dangdut/koplo, campursari, sholawat, regional DJ/remix searches and Indonesia chart metadata are included; broader content types, radio and explicit/video/Shorts filters remain |

| Alarm | Exact alarms, playlist/random-song selection and boot/time-change rescheduling | Missing | Requires AlarmManager, receiver/store, permission flow and reboot/timezone tests |
| Casting | Google Cast integration | Missing | Requires an authorized Cast SDK route and device testing |
| Content controls | Explicit-content, video-song and YouTube Shorts filters; country/language preferences | Partial | Auralys discovery has provider/source filters but not the full preference/filter set |

## Incremental refactor progress

- **Completed:** extracted app-private JSON library persistence into `MusicLibraryStore`. `MainActivity` now delegates loading and saving of library tracks, favorites, listening history, search history, manual lyrics and playlists.
- **Completed:** extracted Audius discovery host fallback, HTTP response handling and track metadata parsing into `AudiusSource`. Existing search, chart matching, trending and DJ discovery call sites retain their `fetchAudius` wrapper, so their behavior is unchanged.
- **Completed:** extracted Android Equalizer, Bass Boost and Environmental Reverb lifecycle and DSP controls into `MusicAudioEffectsController`. The existing presets, frequency interpolation, custom band persistence and preference keys remain intact; `MainActivity` now owns only the settings UI and delegates effect operations.
- **Completed:** extracted the six-way catalogue search provider calls and related Indonesian DJ/remix matching into `MusicCatalogRepository`. The existing UI generation guard, independent executor tasks, result merge, catalogue-only Apple metadata handling and playback eligibility checks remain in `MainActivity`.
- **Completed:** added saved enable/priority settings and adapters for Zemer, Better Lyrics, LRCLIB, LyricsPlus, KuGou, Paxsenix, YouTube Music Lyrics and YouTube Subtitle. Zemer uses an exact-video resolver and parses every current resolver source type: inline Zemer/manual text, LRCLIB, YouTube Music, Apple LRC/TTML, jkaraoke, SimpMusic, hash/KRC-ID KuGou, ZingMusic, Jyrics, Shironet, Tab4u, ZemirotDB and LyricsTranslate. Resolver-measured line times are applied only when SHA-1 line keys match at least 85% of the fetched body. TTML, enhanced LRC, LyricsPlus syllables and supported YouTube caption/lyrics structures map into line/word timing; LRC `[offset]` metadata is applied. Manual lyrics import accepts UTF-8 LRC/TXT files up to 1 MB; LRC stays synchronized and TXT is never assigned fabricated timestamps. The player optionally highlights active words only when provider word timestamps exist. The lyrics view also supports line-preserving translation through the existing language Worker and local ICU romanization.
- **Still outstanding in lyrics:** draggable arbitrary provider ordering (current UI offers priority presets); advanced karaoke backgrounds, timing controls and visual effects; advanced share-card layouts, artwork placement and typography controls; multi-page full-lyrics export; and richer manual editor/export. Live provider contract and exact-match tests remain required.
- **Completed:** added user-managed RSS 2.0 and Atom podcast subscriptions. Feed retrieval is HTTPS-only, redirect-limited and capped at 2 MB; XML DTD/external entities are rejected; each feed exposes at most 100 supported episodes. HTTPS audio enclosures play and queue through the existing Media3 session. Subscription URLs and the latest 500 episode metadata records are stored in app-private preferences and included in the existing JSON backup/restore; podcast episodes do not trigger automatic music-lyrics lookup. Episode audio is streamed, not automatically downloaded.
- **Completed:** added a dedicated **Played** navigation destination, a Home **Recently Played** shelf, and a persistent 500-track unique play history. Play history is written after Media3 confirms playback, not when a stream is merely queued; Played rows show per-track play counts and accumulated listening time, with local/online filters and a link to full listening statistics.
- **Completed:** added versioned `MusicQueueStore` snapshots for playable queue entries, current item index, playback position and repeat mode. `MainActivity` restores the snapshot only when the Media3 service has no live queue, validates every track before restoration, and refreshes the snapshot on queue/timeline changes, mode changes, lifecycle stops and a background-safe 10-second interval. Existing library JSON remains unchanged. Playable track menus now expose **Putar berikutnya** and **Tambahkan ke antrean**; both reject metadata-only entries and avoid duplicate queue items. The queue dialog also supports moving tracks up/down and removing entries while preserving the current Media3 item.
- **Completed:** queue snapshots now persist Media3's full shuffle permutation, validate it before storage/restoration, remap it when unavailable or duplicate tracks are filtered, and reapply the exact order to the native ExoPlayer service. Oversized queues retain the current track plus up to 499 following tracks in playback order. Restored queues remain prepared but paused to avoid unexpected audio on app launch.
- **Compatibility:** the existing JSON keys and value shapes are preserved; this refactor does not require a user-data migration.
- **Regression coverage:** the Android source smoke test checks queue snapshot schema, shuffle permutation validation/remapping, service-side order restoration, the delegation boundary, preserved JSON fields and the ten-query search-history cap.
- **Still outstanding:** screen navigation/rendering, result merging, queue UI actions and lyrics presentation remain in `MainActivity`. The extraction is intentionally incremental; no claim of a complete architectural rewrite is made.

## Implementation order

1. **Architecture and local data foundations:** app-private library persistence, provider search, audio effects and versioned playback-queue snapshots are now separate components. Next, extract queue UI/actions and navigation state from MainActivity; then continue with deeper library metadata and visual recap stories.
2. **Playback parity:** exact shuffle-order persistence, duplicate handling, auto-radio, crossfade, gapless albums, instant-skip behavior and silence-detector tuning, scheduled alarms and repeat/custom-day sleep schedules.
3. **Content:** podcast offline downloads and richer episode-library controls; broadened offline/cache management for authorized sources; multi-provider lyrics, translation/romanization, word timing and lyrics sharing.
4. **Integrations and Android surfaces:** Last.fm, supported Discord OAuth/RPC, a first-party Listen Together backend, Android Auto, Google Cast, home-screen widgets, recognition tile and optional Dynamic Island-style overlay.
5. **Provider imports:** Spotify/Apple playlist import and YouTube Music playlist sync only through supported access and without implying commercial playback or offline rights.

## Non-negotiable provider and privacy boundaries

- No DRM bypass, paywall circumvention, or extraction of YouTube/YouTube Music full-track audio.
- Offline downloads are limited to local files and streams whose terms/license permit copying.
- Discord user-token automation is not reproduced. A supported OAuth flow is required; otherwise the feature stays unavailable.
- Listen Together needs Auralys-owned room/session infrastructure; the APK does not provide Auralys's private server implementation.
- Microphone recognition and playback analysis remain opt-in, bounded, and disclosed. Do not persist raw recordings.
- Provider keys, signing keys, and user tokens must not be committed to GitHub or included as plaintext in the APK.

## In-app playback and Played acceptance contract

This is a non-negotiable product boundary for Auralys:

- Tapping a playable track must pass through the native Media3 queue in the Auralys APK and open its own Now Playing screen.
- Music playback must never launch a browser, YouTube, Spotify, Apple Music, another APK, or a third-party embedded player.
- Apple/Shazam/YouTube catalogue metadata is discovery data only. A metadata result must first resolve to a supported, direct HTTPS stream with an allowed playback path; otherwise Auralys shows an unavailable message and stays in the app.
- Lyrics lookup runs inside Auralys against enabled providers. Exact-match synced lyrics are displayed in the app and follow Media3 position when timestamps exist. Plain text is not assigned fabricated timestamps. AI audio verification is a separate opt-in fallback.
- Played counts are recorded only after Media3 confirms playback. Listening time is accumulated by the playback service and shown with per-track history.
- Queue snapshots resume from the actual current item and retain that item plus up to the next 499 queued tracks. Previously played items before the current item are intentionally not needed for resume.

The statistics ledger keeps lifetime aggregate counters while bounding detailed per-track records to 2,000 and daily buckets to 400. Statistics writes are coalesced and committed on a dedicated worker so the playback/main thread does not serialize and write the JSON ledger every five seconds.

## Device QA feedback — 2026-12-09

The first owner-device screenshots exposed three regressions that were not caught by the previous emulator run:

- **Lyrics HTTP 401/403:** non-retryable provider authorization/region responses are now treated as a miss for that provider, not as a fatal lookup error. The ordered provider chain continues; only transient 429/5xx failures are retained as retryable errors. The HTTP Accept header also advertises JSON, TTML, plain text and HTML for the adapters that consume those formats.
- **Catalogue results shown as playable:** only local/offline/direct-stream providers now qualify for the main playable-results list. Apple Music and Shazam chart rows are routed into a collapsed **Katalog metadata** section; the Indonesia chart collection is explicitly labelled metadata-only. Tapping a metadata row searches the exact title/artist first and title-only second across the supported direct-stream sources, while preserving exact candidate matching.
- **Stale mini-player state:** the mini-player is now visible only when Media3 has an active media item. A failed metadata-only discovery attempt cannot leave a previous selection looking like the newly selected song.

The device report also reinforces a provider boundary: a commercial track absent from the authorized direct-stream sources cannot be made playable by changing the UI or retrying catalogue metadata. Auralys must keep that track unavailable until an authorized playback route is integrated.

## Current release gate

The parity branch remains a draft until each feature has implementation-specific tests, Android build/signing checks, emulator validation, and privacy/permission review. The owner-device fixes above must pass a new QA APK and be retested on the user's Android device. A successful build of the existing player is not evidence that the remaining Auralys features are complete.
