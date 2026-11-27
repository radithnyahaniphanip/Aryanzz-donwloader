# ARYANZZ 2.0 — Full Revamp Plan

Status: active development on `revamp/aryanzz-2.0-full-stack`. The production `main` branch remains unchanged until the revamp passes its release checks.

## Product goals

ARYANZZ 2.0 is a single, mobile-first workspace. The website and native ARYANZZ Tube app should keep users inside the product for every operation that the source provider permits. A control is not considered complete because it is visible: it must perform the real operation, report its real state, and have a regression test.

## 1. ARYANZZ Tube

- Keep long-form videos in the 16:9 home feed and Shorts in their own portrait feed and full-screen player.
- Keep search, channel uploads, Shorts, playlists, community posts, saved items, history, and settings consistent and independently testable.
- Play YouTube content only through YouTube's permitted embedded player. If the owner or YouTube blocks embedding, show an in-app unavailable state; do not launch another app or website.
- Use the native Media3 player only for direct media streams the provider or owner is authorized to expose.
- Do not strip provider attribution, copyright notices, DRM, or access restrictions.
- Offer downloads only for user-owned media, public-domain/appropriately licensed media, or sources that explicitly provide a download right. Never infer download permission from the presence of a playable stream.
- Anime/Donghua metadata should come from legitimate catalogue APIs; playback should use official/authorized providers or user-supplied media. No scraper-based extraction of protected streams.

## 2. ARYANZZ AI

- A continuous multi-turn chat with user-owned conversation history, streaming responses, cancel/retry, and clear processing stages.
- Provider routing across configured models (ARYANZZ/Cloudflare AI, OpenAI, Gemini, Anthropic, Groq, OpenRouter) with explicit entitlement and cost checks.
- Tool orchestration for web research, calculations, code, data analysis, and file operations. Tool calls must be server-authorized and visible as real progress events, not simulated percentages.
- Direct in-site file intake and analysis. Preserve the original file; create a separate output artifact; explain when a format or layout cannot be preserved.
- File support should include PDF (including scanned-page OCR when available), DOCX, XLSX, PPTX, ODT, ODS, ODP, CSV, text, and source-code formats, with safe size limits, chunking, and per-file progress.
- Generated documents, spreadsheets, code, and other supported artifacts should be previewable and downloadable without leaving ARYANZZ.
- Never claim a provider, tool, file conversion, web search, or build ran unless its result was verified.

## 3. Audio title search and playback

- Audio search is a separate media type; it must not leak MP4 or image results into audio results.
- Search results must retain the exact source identity, title, artist, version, and provider. Do not substitute a different recording from another service.
- Spotify track/album/playlist playback stays in the page through Spotify's official embed. Spotify does not expose full-track MP3 files through that embed; no Spotify ripping, DRM bypass, or fake MP3 download button.
- Direct MP3 downloads and HTML5 playback are limited to media whose source explicitly allows downloading or to files supplied by the user.
- Keep the player, queue, progress, seeking, metadata, and download state inside ARYANZZ/Chrome wherever the source permits.

## 4. Release gates

1. Static checks and unit/regression tests pass.
2. Android debug/release build succeeds; emulator or device QA covers launch, navigation, feed separation, search, player orientation, retry, and offline/error states.
3. Desktop Chrome and mobile Chrome QA covers in-page playback, audio controls, file upload, file processing, and downloads.
4. Every disabled/unsupported source shows a clear in-app explanation and never a misleading action.
5. The release is merged/deployed only after the relevant gates pass. A green build alone does not prove every external provider works in every region/account.
