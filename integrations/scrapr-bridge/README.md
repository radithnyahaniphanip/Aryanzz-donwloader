# ARYANZZ V2 — Scrapr Hub (Node.js bridge)

This is the Node.js provider bridge connected to the ARYANZZ Worker. Cloudflare Workers cannot directly run all Axios, Cheerio, Node crypto and browser-automation modules from the complete @coflyn/scrapr library. The Worker uses it as a bounded fallback for platforms with a matching exported method; dedicated YouTube and Spotify routes remain separate.

## Attribution and source

- Upstream: https://github.com/coflyn/scrapr
- npm dependency: @coflyn/scrapr version 1.4.0 (entire published library, including nested comic/anime methods)
- Copyright © 2026 coflyn, MIT License. Full notice: THIRD_PARTY_LICENSE.md
- Do not present provider-generated URLs as verified media or bypass private posts, login or DRM.

## Deploy Node bridge

Use a Node.js 20+ web service (Render, another container host or VPS). Set its root directory to integrations/scrapr-bridge.

1. Install packages: npm install --omit=dev
2. Keep internal authentication enabled. Set a 24+ character SCRAPR_BRIDGE_TOKEN on Railway and as a Cloudflare Worker Secret with the same value. The bridge keeps rate limits, URL allowlists, disabled unsafe shortlink redirect, and max 3 concurrent provider calls.
3. Start the service: node server.cjs. Expose the Node host through HTTPS. GET /health returns ok:true and a count of actual callable methods.
4. Configure SCRAPR_BRIDGE_URL as the public Railway HTTPS origin and SCRAPR_BRIDGE_TOKEN as a Cloudflare Worker Secret. The token must match the Railway service variable. Do not put secrets in HTML, JavaScript, GitHub files or screenshots.
5. Deploy ARYANZZ Worker as usual. The existing deployment uses --keep-vars.
6. Check the bridge from the Worker with GET /api/scrapr/status. GET /api/scrapr/catalog lists the authenticated methods; pasted-link extraction uses the bridge automatically as a fallback when a dedicated provider cannot resolve the platform.

No working Railway Node host = NO WORKING Scrapr extractor. The Worker reports a disconnected bridge instead of inventing results. This change does not deploy a Node server automatically.

## API

Internal Node backend:
- GET /health (public readiness only)
- GET /catalog with Authorization: Bearer <SCRAPR_BRIDGE_TOKEN>
- POST /resolve with same authorization; JSON example: {"method":"tiktok.snaptik","input":"https://www.tiktok.com/@example/video/1234567890123456789","format":"mp4"}

Cloudflare same-origin proxy endpoints:
- GET /api/scrapr/status (health + catalog readiness)
- GET /api/scrapr/catalog (authenticated method catalogue)
- POST /api/scrapr/resolve with {"url":"public platform URL"} (automatic method selection and same-origin media proxy URLs)

Security: allowlisted methods + platform domains, token authentication, max 3 simultaneous provider calls, limited requests per minute, 35-second response limit. Host the Node service with restricted outbound networking because third-party scraping methods may redirect, or require a browser/extra runtime packages.

## Limitations

- Most scrapr methods accept a public POST URL, not a search title. Only methods named .search accept queries (anime, manga etc). This library does not implement general TikTok title search.
- YouTube may reject file streams with HTTP 403. Scrapr cannot guarantee otherwise.
- Only methods present in the live catalogue and matching a platform's allowlisted group are attempted. Some upstream provider functions can be broken, rate-limited or require optional dependencies; 200 catalogue entries do not mean 200 fully verified downloaders.
- resolver.unshorten is deliberately disabled by default: upstream can follow arbitrary shortlink redirects and would need per-hop SSRF protection and restricted egress before exposing to public users.
- This provider is an automatic fallback for platform links that the primary ARYANZZ extractors cannot handle. YouTube and Spotify remain on their dedicated routes. It does NOT replace original ARYANZZ /api/youtube, accounts, membership or checkout.

Run regression tests at repository root with: node tests/scrapr-bridge-smoke.mjs
