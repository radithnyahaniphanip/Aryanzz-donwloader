# Velora Lirava Preview

Feature reference: [Lirava](https://github.com/Evan1238/Lirava), MIT, copyright (c) 2026 vanxx. This preview is an independent Java/Media3 implementation inspired by Lirava's documented ten-band DSP and stereo width, not a fork of its Kotlin/Compose application. No upstream source, branding assets, credentials, playback resolvers or APK were copied.

## Changes

- Dark neutral surfaces, red accent and sans-serif defaults for the Lirava preview only.
- Opt-in software PCM equalizer: 31, 62, 125, 250, 500, 1000, 2000, 4000, 8000 and 16000 Hz, +/-12 dB. Stereo width 0–200%, only on two-channel PCM.
- Estimated cascade headroom, output clamp and short transition ramp. Flat or disabled DSP passes PCM unchanged through this processor. Existing lyrics capture precedes DSP.
- Controls appear in the existing Audio settings, no new top-level tab. Legacy device effects and preferences are retained outside this preview.
- Existing source authorization, provider routing, local library, queue, lyrics and playback recovery remain unchanged.

## Build and verification

```sh
cd integrations/aryanzz-music
gradle --no-daemon :app:testDebugUnitTest :app:assembleDebug -PveloraStandalone=true -PveloraPreview=true -PveloraPreviewLirava=true
```

Package: `app.aryanzz.velora.preview.lirava`. Debug QA only. Separate application storage; no replacement or migration of existing Velora or Tube installations. The build workflow verifies package, label, APK signature and absence of legacy installer permission.

The DSP tests cover bounded/immutable settings, exact neutral bypass, stereo mono fold-down, channel isolation, finite boosted output, a 1 kHz cut and low-sample-rate stability. Actual device playback, latency, audio quality and UI screenshots still require verification.

## Additional preview capabilities

- Software processing accepts PCM 16/24/32-bit and float; this is not a guarantee of bit-perfect output or DAC negotiation.
- Optional RMS leveler with channel-linked transient limiting, and stereo vocal focus from -100 to +100 (centre suppression/emphasis, not isolated vocal stems).
- Four fixed Radio Paradise FLAC stations, with downloads disabled. Lyrics matching and timestamp validation are covered by fixtures.
- Story Poster Studio supports a 1080 x 1920 PNG, three themes, selection of one to four lyric lines in original order, image preview, and Android sharing. On-device preview and export validation remain outstanding.

## Release blockers

Desktop application and Link Sync, USB DAC routing, full Compose redesign, full online catalogue resolver parity, and bit-perfect guarantees remain outside the verified preview. No provider restrictions or DRM are bypassed. PCM passthrough/offload paths may skip DSP. Actual device playback, live lyrics, poster sharing, audio routing and UI behavior require device verification before production release. The isolated debug APK is not a production-signed release. No Cloudflare or Railway configuration changes.

## Playback and online lyrics consolidation

The Lirava preview uses LyricsPlus (four mirrors), BetterLyrics and LRCLIB concurrently with a 17-second overall provider deadline and a 20-second UI deadline. Word-timed results outrank line-timed and plain text. Old online manual/AI/legacy-catalogue overrides are bypassed; local LRC/TXT and embedded user files remain available and are not deleted. PCM audio capture is excluded from the preview sink. Other variants retain their existing behavior. Authorized search candidates are ranked before URL probing; transient streaming failures retry the same resource with bounded backoff, terminal HTTP errors stop. No silent alternate-recording substitution, no authorization bypass. Device/live-provider validation remains required.

## Auralys public streaming compatibility

Lirava now also accepts Audius records explicitly marked publicly streamable by the provider, even without a reusable Creative Commons license or verified uploader badge. These are stream-only, not downloadable, and excluded from the open-license filter. Gated, private, unlisted, restricted API-key, cover and non-streamable records remain excluded. The official Audius streaming route is probed before displaying results. No commercial catalogue entitlement or exact availability of a particular song is implied. Lyrics validation is applied in the Lirava parser, not the legacy adapter.

## Catalogue-assisted search

The existing Auralys Apple catalogue adapter supplies separate reference-only results for ordinary Lirava searches. Reference entries are never enqueued. The highest-ranked reference can refine the public Audius query; title, full artist credit and duration within 12 seconds must match before a candidate goes through the existing authorized audio gate and URL probe. A reference can also launch a more specific search at the user's request. No Apple preview audio is used. The Tabola Bale regression fixture uses synthetic artist/duration values and does not prove availability of the real recording.

## Signed in-app update channel and Auralys lyrics parity

Lirava adds all eight Auralys catalogue lyrics adapters to its concurrent engine (LyricsPlus four mirrors, BetterLyrics, LRCLIB, KuGou, Paxsenix, Zemer, YouTube Music Lyrics and YouTube Subtitle). No AI PCM capture or old online manual overrides are restored. Provider availability is not guaranteed.

The separate signed release variant retains package app.aryanzz.velora.preview.lirava, with a separate update product/tag/assets. It checks on startup/resume at most every 12 hours, also via Settings, and downloads/verifies APK SHA-256, package/version and same signing certificate before Android install confirmation. Existing debug APKs cannot upgrade to a different signing key; one-time migration is required. Debug builds retain their no-install permission boundary. The signed workflow requires four dedicated VELORA_ANDROID_KEYSTORE_* / VELORA_ANDROID_KEY_* secrets and never falls back to Auralys or debug signing. Publication is disabled until VELORA_PUBLIC_UPDATE_CHANNEL=true and VELORA_SIGNER_SHA256 is set to the dedicated signing certificate SHA-256. Repository releases are public; enable only with explicit distribution approval. Signed builds use version codes 300000+run number. No production streaming parity or on-device update test is claimed.

The signed Velora settings page exposes the updater, including optional automatic downloads (off until the user enables it). Android installation confirmation is always required. CI additionally records a live Tabola Bale Apple catalogue / public Audius probe; the probe is diagnostic, not a claim of full playback and not a release gate yet.

## Tap-to-play catalogue resolution

A catalogue row can now resolve and play directly in Velora. Six native sources (plus configured Jamendo) race under a 25-second overall deadline using title/artist and title-only queries. Exact normalized title, artist and duration, existing permission gate, and live audio probe are required. Successful resolution calls the existing Media3 playback path, with no external intent. Cancellation/new selection prevents stale results from starting playback. No commercial entitlement is created by this change. The live Tabola Bale probe on run 48959609535 found its Apple catalogue entry (274381 ms) but zero matching public Audius recordings.

## Multi-artist recording lookup

Resolver queries use title-only, primary credit and complete billing for collaborations, but acceptance requires identical normalized full credits (order and punctuation may vary), matching title and duration, authorized source and successful audio probe. A partial credit is not accepted as an original. The live Audius probe now reports each query separately. Android QA has a longer job deadline and explicit KVM setup.

## Release signing continuity and publication

The owner requested full Velora distribution. The signed workflow uses a complete dedicated key set if configured, otherwise a complete existing ARYANZZ release key set. It never creates disposable keys or mixes credentials. Before publishing, the signing certificate must match the prior Velora APK, the explicitly pinned first Velora signer, or (for existing-key bootstrap only) the already published ARYANZZ Music 200355 APK. The signed build is tested for actual native playback on an emulator and upgrade installation over the previous signed APK when available. Automatic publication is scoped to Velora tags only and may be disabled with VELORA_PUBLIC_UPDATE_CHANNEL=false; it never changes the latest release pointer. Existing debug APKs still require one-time migration. If neither key set is available, publication fails closed. This does not grant commercial playback rights.
