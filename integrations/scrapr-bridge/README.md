# Legacy Scrapr bridge — disabled by default

This directory is retained only for compatibility tests and historical reference. It is **not part of the active ARYANZZ Downloader V2 production path**.

Do not deploy this service to Railway and do not configure a Railway origin for the downloader. The Cloudflare Worker requires `SCRAPR_BRIDGE_ENABLED=true` before any legacy bridge request can run; without that explicit opt-in, the bridge is disabled even if old URL/token bindings still exist.

## Active V2 downloader architecture

- Browser title search and paste-link analysis call only ARYANZZ same-origin Worker endpoints.
- Public provider fallbacks run inside the Worker; media bytes are validated before they are offered.
- YouTube metadata uses the public Piped/Invidious hybrid path when no self-hosted backend is configured.
- Reliable MP4/MP3 extraction uses the self-hosted yt-dlp + FFmpeg service defined by `render.yaml` and `Dockerfile`.
- The Worker authenticates to that service with `PLATFORM_API_ORIGIN` and `PLATFORM_API_TOKEN`.
- Chrome downloads the resulting file through the same-origin `GET /api/download` stream after a format preflight.

## Legacy module

`src/scrapr-bridge.js` and `src/scrapr-youtube.js` remain only so existing unit fixtures can be maintained during migration. They are opt-in, are not called by the public V2 UI, and are not a supported production dependency.

Never put backend tokens in HTML, browser JavaScript, public documentation, GitHub commits, or screenshots.
