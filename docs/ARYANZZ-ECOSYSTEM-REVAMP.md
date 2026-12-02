# ARYANZZ Ecosystem Revamp

Status: active implementation branch `revamp/aryanzz-ecosystem-shiro-2026-11`
Base: `main` at the Indonesian homepage translation-protection fix
Production: unchanged by this branch until review and release gates pass

## Product direction

Treat the website, Android app, and assistant as one coherent ARYANZZ ecosystem:

1. **ARYANZZ Downloader** — the primary web workspace for media links, authorized downloads, creative tools, account/membership, Library, and AI.
2. **ARYANZZ Tube** — a native Android video workspace with long-form Home, Shorts, channel and playlist discovery, official playback, Anime/Donghua catalogues, profile, library, and settings.
3. **Shiro ARYANZZ** — the single user-facing assistant identity across the website AI workspace and ARYANZZ API. It uses the existing server-side provider routing, tools, file pipeline, and authorized cross-review rather than pretending to be a newly trained model.

## Design constraints

- Keep the dark midnight-blue visual language with electric blue/cyan and restrained violet accents.
- Make mobile the primary layout; avoid duplicated navigation, oversized blank areas, and unnecessary scrolling.
- Keep the website and app visually related but use native Android interaction patterns in Tube.
- Preserve existing user accounts, D1 data, credits, membership, billing, local library/history, signing identity, and update mechanisms.
- Do not remove working features as part of visual cleanup.
- No dead controls, fake progress, invented media availability, or claims that a feature passed before its test actually ran.

## Shiro ARYANZZ — first implementation tranche

- Establish one shared Shiro persona prompt for the first-party chat and public API gateway.
- Keep existing OpenAI, Gemini, Groq, OpenRouter, Anthropic/Claude and Cloudflare routing behind the server. API keys remain Cloudflare secrets and are never exposed to browser JavaScript or the APK.
- Use automatic task-based routing and configured fallbacks for ordinary chat. Use existing two-provider cross-review only when membership, provider configuration, quota, and cost rules permit it.
- Keep conversation history, file handling, image/media tasks, tool routing, credit reservations/refunds, moderation, and prompt-injection protections intact.
- Add a user-customizable Shiro avatar. Local avatar creation and uploaded images are resized in the browser and stored on that device; AI-generated portraits use the existing paid image pipeline, and only an image explicitly selected by the user is applied locally. Avatar files are not uploaded or synced to the server.
- Treat “700%” as an aspiration, not a measurable performance claim. Do not claim every third-party AI website is integrated: only configured, authorized APIs can be routed.

## ARYANZZ Tube — release scope

- Preserve Home/Shorts separation, 16:9 and 9:16 layouts, in-app playback, channel discovery, playlists, history, saved library, Anime/Donghua catalogues, schedules, and profile/settings.
- YouTube playback remains on the official player. Anime/Donghua episodes must come from public, authorized and embeddable sources. Do not bypass DRM, subscriptions, regional restrictions, or provider branding.
- Downloads are available only for media whose source explicitly permits downloading; metadata or a bookmark is not a downloadable media file.
- Keep the existing Android package identity and stable signing key so future in-place updates remain possible.
- Google OAuth remains an owner-side release gate: confirm the Android OAuth client matches package `app.aryanzz.tube` and the stable signing SHA-1; add test users or complete the consent-screen verification/publishing process.

## Website redesign scope

- Keep ARYANZZ Downloader as the primary public product on the homepage. Remove the former ARYANZZ Tube shortcut while ARYANZZ Music is under development; promote Music only after the public APK, playback, privacy, and release checks are complete. Keep its unlisted landing page noindex until then.
- Standardize card, spacing, typography, button, empty/loading/error, and mobile navigation patterns.
- Keep the existing 200-platform catalogue, download tools, account/membership, Library, creative studio, and support pages.
- Keep Indonesian as the default UI language, preserve explicit language selection, and prevent browser auto-translation from mutating product labels.

## Release gates

1. Run targeted Shiro, AI, language, auth, membership, media, and regression tests.
2. Run the full release suite and Worker dry-run.
3. Run desktop and 360/390px mobile browser checks; fix the existing AI mobile-layout test failure rather than skipping it.
4. Build the Android APK, verify signature/package/permissions, install and launch it in the emulator, then perform physical-device checks.
5. Verify Google OAuth with the owner’s intended account and validate live YouTube/Anime/Donghua playback.
6. Publish the Worker and signed APK only after the relevant gates pass. Keep the current production deployment untouched while the branch is being tested.

## Implementation status in this branch\n\n- Shiro persona is now shared by first-party chat and the public API gateway; the chat header/profile use the Shiro identity, with local avatar upload/reset and an Avatar Studio handoff to the existing image-generation flow. AI results can be explicitly applied as a resized, device-local Shiro profile photo.\n- The website home now gives Shiro ARYANZZ and Tube first-class shortcuts; Tube links to a redesigned APK page that reads the latest official release through `/api/tube/update`.\n- Website bottom navigation now fits all six destinations in one mobile row and uses “Keanggotaan” for the membership destination.\n- Tube now has five native bottom tabs: Beranda, Shorts, Katalog, Koleksi, and Profil. The top-right hub includes Shiro AI, Settings, schedule, and Nobar. Shiro opens in a restricted in-app WebView with first-party cookies only, a system file picker, and a matching website deep link.\n- The AI composer now prioritizes an explicitly selected media mode over automatic task detection; this targets the over-120-second video validation path that blocked the last production deployment.
- Full-site translation now stages visible text before committing it; if the translation provider fails or returns incomplete results, the page rolls back completely to Indonesian and does not leave mixed-language labels.\n\n## Known status at branch start

- The existing unified Tube/AI/Audio work was merged to `main` through PR #466; the old plan document's “not merged” wording is stale.
- The latest checked Worker deployment workflow for main (commit `9b46bb2`) passed its validation job but failed before production deployment at the AI layout test. The earlier mobile checks passed; the over-120-second video prompt assertion timed out. Investigate and repair this test/behavior.
- The latest checked Tube Android workflow on main (27 November 2026) completed successfully. Confirm its artifact/signature and owner OAuth settings before treating it as a public production release.
- The Shiro name/persona was not present in the checked main-branch source before this branch. This branch introduces the first verifiable shared persona and avatar customization tranche.

## Unified AI provider extension — current tranche

- Add xAI Grok as a separate official Responses API chat provider, with native reasoning levels, optional owner-enabled web search/X search/code interpreter, and returned source citations.
- Keep the single Shiro identity. The router selects one authorized provider for ordinary work and uses the existing two-provider cross-review only when the task, membership, provider configuration and budget allow it.
- Dola remains deferred until a verifiable official developer API is available; do not imitate private app endpoints or scrape user sessions.
- The capability registry contains 37 distinct capability modules with dynamic task matching; “19JT tasks” is a scalability ambition, not 19 million individually hard-coded or completed tasks.
- “700%” is a development aspiration, not a measured performance claim.

- Add optional owner-only Grok image generation through the official xAI Responses API `image_generation` tool. Existing ARYANZZ moderation, membership, Credits, and output checks remain in front of delivery.

- Preserve xAI Grok encrypted reasoning across stateless multi-turn conversations with per-thread D1 provider context, `store:false`, key-fingerprint isolation, and invalidation when chat history changes or is deleted.

- Add Owner-only Grok Imagine Video generation for single clips up to 15 seconds, with asynchronous request polling, moderation-result checks, HTTPS MP4 verification, and no automatic resubmission after timeout. Keep long stitched sequences on one renderer.
