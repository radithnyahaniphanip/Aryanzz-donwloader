# Auralys 4.3.1 — APK static inventory and parity specification

**Reference APK:** Auralys-4.3.1.apk  
**Purpose:** define an evidence-based feature and behavior target for ARYANZZ Music before implementation changes.  
**Status:** static inventory complete; runtime and pixel-level validation still pending.

## 1. Evidence rules

This document separates three kinds of information:

- **APK evidence:** package metadata, manifest declarations, DEX class names, string constants, database schema strings, and resource inventory found in the supplied APK.
- **ARYANZZ evidence:** source code and project documentation on branch feat/aryanzz-auralys-visual-refresh-20261208.
- **Target requirement:** a requested ARYANZZ behavior that should be implemented even when the APK scan does not prove that Auralys exposes the exact same UI or workflow.

A class, preference key, manifest entry, or endpoint string proves that a component or code path is packaged. It does not prove that the screen is reachable, that the feature works in every region, or that an external provider is currently available. Do not mark a feature complete until its behavior is tested on a device.

The supplied APK has not been launched in an Android emulator in this environment. The current inspection is static. Pixel-level parity therefore remains unverified.

## 2. APK identity and package metadata

| Item | Observed value |
|---|---|
| APK size | 38,891,879 bytes |
| Package/application ID | com.auralys.app |
| Internal application namespace | com.metrolist.music |
| Version name | 4.3.1 |
| Version code | 431 |
| Minimum SDK | 26 / Android 8.0 |
| Target SDK | 36 |
| Compile SDK | 37 |
| Application class | com.metrolist.music.App |
| Main activity | com.metrolist.music.MainActivity |
| UI framework | Jetpack Compose / Material 3 |
| Main language | Kotlin |
| Persistence | Room and DataStore/preferences components |
| Playback | AndroidX Media3 |
| Dependency injection | Hilt |
| DEX files | classes.dex, classes2.dex, classes3.dex |
| Native libraries | QuickJS for arm64-v8a, armeabi-v7a, x86 and x86_64 |
| Build metadata | Android Gradle Plugin 9.4.1 |

The application ID and internal namespace are different. Keep ARYANZZ's existing application ID and upgrade/signing identity; do not copy Auralys's package identifiers.

The internal namespace is consistent with the MetroList code family. The APK scan alone does not establish the exact source commit or the ownership/license of every Auralys-specific change. The public MetrolistGroup/Metrolist repository declares GPL-3.0. If ARYANZZ chooses to reuse code from that repository, review and comply with that license, including source-distribution and notice obligations for conveyed modified works. This is separate from independently implementing equivalent behavior.

## 3. Android manifest and system integration inventory

### Permissions present in Auralys

- INTERNET
- POST_NOTIFICATIONS
- ACCESS_NETWORK_STATE
- RECEIVE_BOOT_COMPLETED
- WAKE_LOCK
- SCHEDULE_EXACT_ALARM
- FOREGROUND_SERVICE
- FOREGROUND_SERVICE_MEDIA_PLAYBACK
- FOREGROUND_SERVICE_DATA_SYNC
- FOREGROUND_SERVICE_MICROPHONE
- RECORD_AUDIO
- SYSTEM_ALERT_WINDOW
- Custom dynamic receiver permission: com.auralys.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION

The manifest also declares the Android audio-effect control-panel action.

### Activities, services, receivers and providers

| Component | APK declaration / purpose |
|---|---|
| MainActivity | Main Compose application |
| CrashActivity | Separate crash process |
| DiscordOAuthActivity | Discord OAuth callback flow |
| RecognitionLaunchActivity | Recognition launch surface |
| MusicService | Media3 MediaSessionService and MediaLibraryService |
| ExoDownloadService | Media3 download service |
| RecognitionForegroundService | Foreground microphone recognition |
| MusicRecognizerTileService | Quick Settings recognition tile |
| MusicAlarmReceiver | Alarm trigger |
| MusicAlarmRescheduleReceiver | Re-schedule after boot, time or timezone changes |
| MusicWidgetReceiver | Player widget |
| PlaylistWidgetReceiver | Playlist widget |
| TurntableWidgetReceiver | Turntable widget |
| GlassWidgetReceiver | Glass-style widget |
| MusicRecognizerWidgetReceiver | Recognition widget |
| MediaButtonReceiver | Hardware/headset media controls |
| FileProvider | Secure file sharing |
| InitializationProvider | AndroidX startup |

Android Auto metadata is present through com.google.android.gms.car.application. Widget providers and a recognition Quick Settings tile are also declared.

## 4. Screen and navigation inventory

The following screens and screen modules are represented by classes in the APK. This is a class inventory, not proof that every route is enabled in every app state.

### Main navigation and discovery

- Home
- Browse / YouTube Browse
- Library
- Search
- Search Discovery
- Charts
- Mood and Genres
- New Releases
- Account
- Login

Home section types detected:

- Speed Dial
- Quick Picks
- Daily Discover
- Keep Listening
- Similar Recommendations
- Mood and Genres
- Forgotten Favorites
- From the Community
- Account Playlists

### Music detail

- Album
- Artist
- Artist Songs
- Artist Albums
- Artist Items

### Library

- Library Overview
- Songs
- Albums
- Artists
- Playlists
- Podcasts
- Mixes

### Playlist and collection views

- Local Playlist
- Online Playlist
- Top Playlist
- Auto Playlist
- Cache Playlist

### Search views

- Search Overview
- Local Search
- Online Search
- Online Search Result
- Search Discovery

### Playback and audio

- Full Player
- Mini Player
- Queue
- Player Volume Row
- Equalizer
- Equalizer Frequency Response Graph
- Equalizer Wizard
- Ambient Mode

### History, recognition and analytics

- Listening History
- Recognition Screen
- Recognition History
- Statistics
- Recap
- Recap Story

### Social and account

- Listen Together
- Account
- Login

### Settings screens

- About
- AI Settings
- Alarm Settings
- Android Auto
- Appearance
- Backup and Restore
- Changelog
- Content
- Dynamic Island
- Font Settings
- Player Settings
- Privacy
- Romanization
- Storage
- Theme
- Updater
- YouTube Music Account
- Integrations
- Discord
- Last.fm
- Listen Together

## 5. Menus and reusable UI components

### Context menus and dialogs detected

- Song Menu and YouTube Song Menu
- Album Menu and YouTube Album Menu
- Artist Menu and YouTube Artist Menu
- Playlist Menu and YouTube Playlist Menu
- Playlist Screen Menus
- Queue Menu
- Player Menu
- Lyrics Menu
- Selection Songs Menu
- Add to Playlist Dialog
- Online Add to Playlist Dialog
- Custom Thumbnail Menu
- CSV Column Mapping Dialog
- Playlist Link Import Dialog
- Sleep Timer Dialog

### Reusable UI and motion components detected

- Auralys Brand component
- App Navigation
- Bottom Sheets and Bottom Sheet Menus
- Glass Components, Glass Menu, Glass Slider and Glass Switch
- Editorial Components
- Dynamic Island Pill
- Lyrics Common, Lyrics Components and Lyrics Line
- Original Lyrics and Experimental Lyrics
- Lyrics Share Studio
- Draggable Lyrics Provider List
- Player Slider, Volume Slider, Squiggly Slider and Wavy Slider
- Styled Top App Bar and Navigation Title
- Sort Header and Library Search Header
- Empty Placeholder and Shimmer components
- Liquid Bottom Tabs
- Gooey Transition and Nav Bar Fold
- Backdrop and inner-shadow components
- Playing Indicator
- Settings Sleep Timer Dialog

The exact dimensions, colors, font scale, animation timing, and component placement require runtime screenshots or recordings. The names above establish component families, not pixel measurements.

## 6. Playback engine and queue behavior

### Core playback

APK evidence includes:

- Media3 MediaSessionService and MediaLibraryService
- Background playback service
- Media button handling
- Queue model and queue types
- YouTube queue and playlist queue
- Local album radio and YouTube album radio
- List queue and empty queue
- Persistent queue preference
- Shuffle and repeat mode preferences
- Remember Shuffle and Repeat
- Persistent Shuffle Across Queues
- Prevent Duplicate Tracks in Queue
- Disable Load More When Repeat All
- Auto Radio Queue
- Auto Skip Next on Error
- Resume on Bluetooth Connect
- Stop Music on Task Clear
- Player Volume
- Playback Speed / Varispeed
- Audio Quality
- Audio Track Playback Parameters

### Audio processing

APK evidence includes:

- Equalizer service
- Custom Equalizer Audio Processor
- Biquad filters
- Parametric EQ
- Saved EQ profiles
- AutoEQ database search through a GitHub tree endpoint
- Crossfade enabled/disabled
- Crossfade duration
- Crossfade gapless option
- Silence Detector Audio Processor
- Skip Silence and Instant Skip Silence settings
- Volume Normalization Audio Processor
- Audio Normalization setting

### Sleep timer and alarms

APK preference/class evidence includes:

- Sleep Timer
- Stop After Current Song
- Fade Out
- Repeat
- Start Time and End Time
- Custom Days
- Per-day times
- Default timer value
- Alarm enabled state
- Alarm entries
- Alarm hour and minute
- Alarm playlist
- Random song
- Next trigger timestamp
- Exact-alarm scheduling and boot/time-change rescheduling

ARYANZZ acceptance target: reproduce the available timer modes, scheduling rules, fade behavior, cancellation, reboot/timezone rescheduling, and end-of-track behavior. Do not substitute a fixed minute-only timer and mark the group complete.

## 7. Lyrics engine

### Provider adapters detected in the APK

- LRCLIB
- Better Lyrics
- LyricsPlus
- KuGou
- Paxsenix
- Zemer
- YouTube Lyrics
- YouTube Subtitle Lyrics

Provider classes, registry, provider-order settings, and enable/disable settings are present. A draggable provider list is also present. Provider availability and returned lyric quality still depend on each external service.

### Lyrics data and parsing structures

- Lyrics Result and Lyrics Entry
- Lyrics Metadata
- Lyrics With Provider
- Lyrics Provider Registry
- Lyric Line
- Lyric Word
- Word Timestamp
- Song Part
- Line Element
- Translation
- Transliteration
- Better Lyrics TTML Parser
- Parsed TTML Line and Word
- Synced LRC and plain lyrics
- Lyrics offset
- Lyrics provider order
- Lyrics translation language and mode
- Romanization settings

These structures support line-level and word-level lyric representations. They do not prove that every provider returns word timestamps for every song.

### Lyrics presentation and tools

- Original Lyrics view
- Experimental Lyrics view
- Inline Lyrics view
- Lyrics animation style
- Lyrics glow effect
- Lyrics line spacing
- Lyrics text size and position
- Lyrics scrolling and click behavior
- Lyrics provider visibility/order
- Lyrics translation helper
- Romanization helper
- Lyrics Share Studio
- Lyrics Card Renderer
- Lyrics card font, background, palette, alignment, ratio, style and weight

### User-requested ARYANZZ lyrics acceptance target

The following are required ARYANZZ targets from the supplied task screenshots. They must be tested individually:

1. LRCLIB, Better Lyrics, LyricsPlus and KuGou adapters, plus additional APK-observed providers where integration is permitted.
2. Synchronized lyrics by line.
3. Word-level synchronization where provider data supports it.
4. Automatic follow/scroll based on playback position.
5. Translation and romanization.
6. Karaoke presentation mode.
7. Customizable Lyrics Studio.
8. Manual lyrics editor.
9. LRC/TXT import.
10. Recognition and correction of track matching.
11. Lyrics image/card export.

Static APK evidence confirms lyrics providers, word-level data structures, translation/romanization components and lyrics share-card components. A standalone karaoke mode and manual LRC/TXT file-import workflow were not conclusively established by the static scan; they remain explicit ARYANZZ target requirements and require runtime verification against Auralys.

## 8. Library, database and playlist inventory

### Database entities and records detected

- Song
- Album
- Artist
- Playlist
- Podcast
- Lyrics
- Recognition History
- Search History
- Play Count
- Speed Dial Item
- Event
- Cached Item
- Cached Song / Album / Artist / Podcast
- Related Song Map
- Song Album Map
- Song Artist Map
- Playlist Song Map
- Album Artist Map
- Set Video ID

This indicates relational library metadata, cache records, playback statistics and playlist mappings.

### Library and playlist behaviors detected

- Songs, albums, artists and playlists
- Podcasts and saved podcast episodes
- Mixes
- Liked songs
- Downloaded and cached collections
- Uploaded songs
- Top playlists
- Auto playlists
- Playlist artwork/custom thumbnail menu
- Playlist CSV import/export
- Playlist M3U import/export
- CSV column mapping
- Playlist link import
- Spotify playlist/album link parsing
- YouTube Music playlist synchronization preference
- Playlist sorting and view preferences
- Album/artist/song filters and sorting
- Local search and search history

Apple Music-related strings and API references exist, but the static scan alone does not prove a complete Apple Music playlist-import flow. Verify it at runtime before claiming parity.

## 9. Discovery, account and content controls

APK evidence includes:

- Home, Browse, Charts, Mood and Genres, New Releases
- Online and local search
- Search suggestions and discovery
- YouTube Music account/login components
- Podcast channels and episodes
- Album radio and artist/playlist navigation
- Search source preference
- Content country and language preferences
- Explicit-content filter
- Video-song filter
- YouTube Shorts filter
- Autoplay and auto-load-more preferences
- Speed Dial

## 10. Integrations and Android surfaces

| Integration / surface | APK evidence |
|---|---|
| YouTube Music | InnerTube client classes, account/login, catalogue, queue and playback-related classes |
| Shazam recognition | Recognition service, signature generator and recognition history |
| Discord | OAuth activity, auth/token classes, Rich Presence manager and activity templates |
| Last.fm | Authentication/session, scrobbling, now-playing and love-status methods |
| Listen Together | Room manager, protocol messages, join approvals/rejections, suggestions, host transfer, sync and buffering messages |
| Google Cast | Cast options provider and enable setting |
| Android Auto | MediaLibraryService and automotive application metadata |
| Widgets | Player, playlist, turntable, glass and recognition widget receivers |
| Quick Settings | Music recognition tile |
| Dynamic Island | Overlay controller, pill component, layout/style/gesture settings |
| Alarm | Exact alarm and rescheduling receivers |
| File sharing | FileProvider |

The APK contains client-side Listen Together protocol structures. It does not provide a complete, reusable server implementation merely by being inspected. ARYANZZ needs its own compatible backend or an authorized server integration.

## 11. Dynamic Island and appearance preferences

APK settings include:

- Dynamic Theme and selected theme color
- Dark Mode and Pure Black
- App Font and Font Weight
- App Language
- UI Style and density scale
- Grid item size
- Glass blur
- High refresh rate
- Landscape scaling
- Player background style
- Mini Player background style
- Player buttons style
- New Player and Mini Player designs
- Animated Artwork
- Album-art crop
- Hide player thumbnail
- Squiggly slider
- Swipe thumbnail and swipe sensitivity
- Hide status bar on fullscreen
- Dynamic Island enabled
- Dynamic Island layout and style
- Compact content
- Size, width, height, opacity, roundness and position
- Cover shape and spin-cover option
- Artwork glow, glow color and intensity
- Equalizer style and color
- Show artist, buttons and progress
- Haptics
- Auto-collapse and hide-after-pause
- Tap and long-press actions
- Animation style

## 12. ARYANZZ implementation baseline

Source reviewed on branch feat/aryanzz-auralys-visual-refresh-20261208.

| Area | Current ARYANZZ evidence | Status against target |
|---|---|---|
| Native playback | Media3 ExoPlayer and MediaSessionService | Partial |
| Background playback | Foreground media playback service | Present |
| Queue | In-app queue and player controls | Partial |
| Equalizer | Device-supported EQ bands and presets | Partial |
| Bass/reverb | Existing audio-effect controls | Partial |
| Playback speed/pitch | Speed range and pitch lock | Partial |
| Crossfade/gapless | No implementation found in reviewed service | Missing |
| Skip silence | No implementation found | Missing |
| AutoEQ | No implementation found | Missing |
| Volume normalization | No implementation found | Missing |
| Sleep timer | Minute presets using a delayed service action | Partial |
| Scheduled alarms | No alarm receiver/store found | Missing |
| Library | Local library, favorites, history and playlists | Partial |
| Offline download | MusicOfflineDownloadManager for eligible licensed sources | Partial; not Missing |
| Playlist import/export | CSV/M3U import and export | Partial |
| Playlist artwork editor | No implementation found | Missing |
| Podcast | No RSS/episode subsystem found | Missing |
| Lyrics | LRCLIB, manual lyrics and opt-in AI verification | Partial |
| Multi-provider lyrics | Only LRCLIB confirmed in reviewed implementation | Missing |
| Word-level lyrics | No word timestamp model in reviewed implementation | Missing |
| Translation/romanization | No lyrics translation/romanization subsystem found | Missing |
| Lyrics Studio/image export | No equivalent found | Missing |
| Recognition | Playback fingerprint and opt-in ambient microphone path | Partial |
| Recognition history/tile/widget | No dedicated surfaces found | Missing |
| Statistics | Background play time, all-time/30-day totals and top lists | Partial |
| Recap story cards | Text recap sharing only | Missing |
| Listen Together | No room/session backend in the Android module | Missing |
| Discord | No supported Discord RPC implementation found | Missing |
| Last.fm | No scrobbling integration found | Missing |
| Android Auto | MediaSession exists, but no MediaLibraryService/Auto browser found | Missing |
| Widgets | No AppWidget receiver found | Missing |
| Dynamic Island overlay | In-app mini-player only | Partial |
| Appearance | Accent, fonts, display settings and artwork handling | Partial |
| Backup/restore | JSON backup/restore of supported local data | Present (basic) |
| Search/discovery | Supported-source search and catalogue shelves | Partial |

The Android app's main UI/controller currently concentrates a large amount of behavior in MainActivity.java (approximately 6,177 lines in the reviewed branch). Before adding all parity features, split it into feature modules/repositories/services. Keep the current Java/Media3 foundation if a full Kotlin/Compose rewrite would add unnecessary risk.

## 13. Implementation sequence

1. **Architecture and state:** extract playback, queue, library, playlist, lyrics, download, recognition, settings and statistics responsibilities from MainActivity. Move relational data to a proper local database where needed.
2. **Playback parity:** persistent queue, duplicate handling, cross-queue shuffle, auto-radio, crossfade, gapless, skip silence, normalization, AutoEQ, full sleep timer and alarm scheduling.
3. **Library parity:** albums/artists/podcasts, cached/downloaded collections, playlist artwork, auto playlists, playlist migration and robust backup/restore.
4. **Lyrics parity:** provider registry, fallback policy, word timestamps, translation, romanization, lyrics settings, Karaoke mode, manual LRC/TXT import and image export.
5. **Recognition and analytics:** recognition history, quick tile/widget, Recap stories and share cards.
6. **Integrations and system UI:** Last.fm, Discord OAuth/RPC, Listen Together, Android Auto, widgets, Google Cast and Dynamic Island overlay.
7. **Visual parity:** compare actual Auralys and ARYANZZ screenshots on the same device resolution, font scale, Android version and theme settings; measure spacing, typography, colors, artwork crops, transitions and animation timing.
8. **Release validation:** feature tests, provider contract tests, Android device tests, background playback, upgrade/signing checks, permission review and data migration tests.

## 14. Acceptance criteria

A feature is not complete because its menu item or class exists. Each feature needs a reproducible test.

- Every visible menu item opens the correct screen and has a working action.
- Settings survive app restart and restore the correct default/state.
- Playback controls remain correct across app backgrounding, process recreation, Bluetooth controls and notification controls.
- Queue order, shuffle, repeat, duplicate prevention and next-track behavior are deterministic under test.
- Crossfade, gapless, silence skipping and normalization are measured with test audio.
- Sleep timers and alarms survive process death/reboot and handle timezone/time changes.
- Lyrics providers are tested for exact-track matching, fallback, rate limits, unavailable responses, plain lyrics, synced lines and word timestamps.
- Translation/romanization preserve line alignment and can be disabled independently.
- Manual LRC/TXT import validates timestamps and does not invent synchronization.
- Offline files are only saved when the source grants that right; metadata-only search results never become playable/downloadable by assumption.
- Widgets, Android Auto, Quick Settings, overlays and notification actions are tested on real Android devices.
- Backup/restore is versioned, bounded, validated and does not restore secrets or consent grants.
- Visual parity is checked using screenshots from the same device configuration, not by memory or class names.

## 15. Known verification gaps

1. The APK has not been launched in an emulator in this environment; runtime navigation and interaction remain unverified.
2. The static scan cannot reveal all backend endpoints, private service logic, provider credentials or server-side restrictions.
3. The exact visual appearance and animation timing cannot be measured from DEX strings.
4. The dedicated karaoke workflow and LRC/TXT file import need runtime confirmation in Auralys; they remain ARYANZZ target requirements.
5. Apple Music playlist import needs runtime confirmation; only related API/link strings were observed.
6. Provider availability, account entitlements and geographic restrictions must be tested independently.

**Next gate:** use this inventory to implement the missing ARYANZZ modules in order. Before claiming pixel-level parity, capture the Auralys screens and interaction states on the target Android device and compare them side by side with ARYANZZ.
