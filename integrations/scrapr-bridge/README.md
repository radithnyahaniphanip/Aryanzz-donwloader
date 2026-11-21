# ARYANZZ V2 — Scrapr Hub (Node.js bridge)

This is an OPTIONAL Node.js service. Cloudflare Workers cannot directly run all Axios, Cheerio, Node crypto and browser-automation modules from the complete @coflyn/scrapr library. Existing ARYANZZ downloaders remain unchanged.

## Attribution and source

- Upstream: https://github.com/coflyn/scrapr
- npm dependency: @coflyn/scrapr version 1.4.0 (entire published library, including nested comic/anime methods)
- Copyright © 2026 coflyn, MIT License. Full notice: THIRD_PARTY_LICENSE.md
- Do not present provider-generated URLs as verified media or bypass private posts, login or DRM.

## Deploy Node bridge

Use a Node.js 20+ web service (Render, another container host or VPS). Set its root directory to integrations/scrapr-bridge.

1. Install packages: npm install --omit=dev
2. Generate and configure a random environment secret SCRAPR_BRIDGE_TOKEN of at least 24 characters.
3. Start the service: node server.cjs. Expose the Node host through HTTPS. GET /health returns ok:true and a count of actual callable methods.
4. Configure these two Cloudflare Worker secrets to connect ARYANZZ:

    npx wrangler secret put SCRAPR_BRIDGE_URL

    npx wrangler secret put SCRAPR_BRIDGE_TOKEN

   The URL value is your Node host HTTPS origin. The token must match the Node service's secret. Do not put secrets in HTML, JavaScript, GitHub files or screenshots.
5. Deploy ARYANZZ Worker as usual. The existing deployment uses --keep-vars.
6. Open Pusat Alat > Scrapr Hub and select Perbarui status.

No Node host = NO WORKING Scrapr extractor. The new menu shows its not-connected state instead of inventing results. This change does not deploy a Node server automatically.

## API

Internal Node backend:
- GET /health (public readiness only)
- GET /catalog with Authorization: Bearer <SCRAPR_BRIDGE_TOKEN>
- POST /resolve with same authorization; JSON example: {"method":"tiktok.snaptik","input":"https://www.tiktok.com/@example/video/1234567890123456789","format":"mp4"}

Cloudflare same-origin proxy endpoints:
- GET /api/scrapr/status
- GET /api/scrapr/catalog
- POST /api/scrapr/resolve

Security: allowlisted methods + platform domains, token authentication, max 3 simultaneous provider calls, limited requests per minute, 35-second response limit. Host the Node service with restricted outbound networking because third-party scraping methods may redirect, or require a browser/extra runtime packages.

## Limitations

- Most scrapr methods accept a public POST URL, not a search title. Only methods named .search accept queries (anime, manga etc). This library does not implement general TikTok title search.
- YouTube may reject file streams with HTTP 403. Scrapr cannot guarantee otherwise.
- All exported library methods become visible to the connected Hub, but some upstream provider functions can be broken, rate-limited or require optional dependencies.
- resolver.unshorten is deliberately disabled by default: upstream can follow arbitrary shortlink redirects and would need per-hop SSRF protection and restricted egress before exposing to public users.
- This is a separate optional provider tool. It does NOT replace original ARYANZZ /api/youtube, /api/platform/info, accounts, membership or checkout.

Run regression tests at repository root with: node tests/scrapr-bridge-smoke.mjs
