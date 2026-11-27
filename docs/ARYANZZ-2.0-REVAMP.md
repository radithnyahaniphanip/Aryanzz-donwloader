# ARYANZZ 2.0 — Full Revamp Work Plan

Status: foundation implementation in progress
Branch: revamp/aryanzz-2-0-foundation

## Product goals

Rebuild the user experience around two first-class workspaces while preserving working infrastructure and account data:

1. **ARYANZZ Tube** — in-app discovery, channel and playlist browsing, Shorts and long-form playback, authorized Anime/Donghua playback, saved library, playback progress, and clear download states.
2. **ARYANZZ AI** — continuous multi-turn chat, server-side model routing, streaming responses, file understanding, data analysis, artifact creation, and visible task progress.

The audio title-search experience is a separate workstream. It must not alter MP4 or image search behavior.

## Non-negotiable platform and rights constraints

- Do not remove copyright notices, ownership marks, watermarks, creator attribution, or required platform branding.
- Do not bypass DRM, subscription gates, private-content restrictions, regional restrictions, or platform embed restrictions.
- Spotify playback uses the official Spotify embed. Spotify does not expose an unrestricted MP3 download endpoint; never route a Spotify title to a similarly named YouTube/SoundCloud result or claim that Spotify audio can be downloaded as MP3.
- MP3 download is offered only when the original source exposes an authorized downloadable file or a source-specific path verifies the actual audio bytes.
- YouTube playback uses the official IFrame Player API and retains the controls/branding required by YouTube. When embedding is disallowed, show an in-app unavailable state rather than opening another app/site.
- Anime/Donghua playback is limited to public, authorized and embeddable provider sources. Direct streams must be from a source the user is authorized to play.
- Provider API secrets remain server-side. Do not put API keys in HTML, browser JavaScript, APKs, public repository files, or chat.

## Workstreams and acceptance criteria

### A. ARYANZZ Tube

- Separate long-form and Shorts layouts and preserve each aspect ratio.
- Keep channel, playlist, profile, Anime and Donghua navigation inside the app.
- Use the official YouTube embedded player for eligible YouTube videos; use Media3/ExoPlayer for authorized direct HLS, DASH and MP4 streams.
- Keep play, pause, seek, duration, buffering, retry, fullscreen and resume states functional.
- Do not navigate to an external browser/app when a player fails. Explain the limitation in the current screen.
- Do not label a metadata-only item as playable or downloadable.
- Test actual playback on Android, not only button presence or static HTML.
- Keep existing user data, settings, saved videos, watch history and update mechanism intact.

### B. ARYANZZ AI

- Preserve account-scoped conversation history, credit reservations/refunds and membership access checks.
- Preserve server-side provider selection and fallbacks. A branded model profile is a routing/configuration profile, not a separately trained model.
- Keep secrets server-side and report unavailable providers honestly.
- Show real pipeline stages (context, plan, generation, verification, save) without exposing private chain-of-thought or inventing percent completion.
- Keep token streaming when the selected route supports it; buffered routes must still show an honest working state.
- Preserve file attachments, explicit local file editing, export and CSV analysis. Expand document parsing only when the parser can actually extract the format. Keep an attached file available for follow-up turns in the same browser session until the user removes it; do not persist file bytes in D1. Current direct analysis limits remain explicit in the UI.
- Test multi-turn context, file upload, document output, CSV analysis, failure/refund paths and mobile layout.

### C. Audio title search

- Audio results are independent of MP4 and image results.
- Search only the selected platform or the explicitly requested supported-platform set; never substitute a similarly named track from another platform.
- Prefer a verified same-origin audio preview or an official in-page embed.
- Show duration and a working seek/progress control only after real audio metadata is loaded.
- Hide/disable MP3 download when the source does not provide an authorized downloadable file.
- Keep Spotify in the official in-page embed and explicitly state that direct Spotify MP3 download is unavailable.
- When no in-app player or authorized download exists, show a clear in-app status instead of an external redirect.

## Release gates

A feature is not complete merely because its button exists. Before release:

1. Run the targeted unit/smoke tests.
2. Build the Android APK and inspect build output.
3. Run desktop and mobile browser tests at narrow phone widths.
4. Run live playback and actual browser-download checks using a public test file whose download is authorized.
5. Verify that unsupported/blocked sources fail safely in the current screen.
6. Verify no credits are charged on failed AI inference and that refunds are reflected.
7. Deploy only after the relevant gates pass; report any tests that require owner secrets, physical hardware, or a licensed source as pending rather than passed.

## Current foundation slice

- Replace Tube's external YouTube fallback with an in-app unavailable/retry state.
- Prevent top-level WebView navigation away from the ARYANZZ player.
- Remove external handoff links from audio title-search results and Music Finder.
- Keep official Spotify/YouTube/SoundCloud embeds where supported.
- Surface the backend's real AI pipeline stages in the thinking indicator.
