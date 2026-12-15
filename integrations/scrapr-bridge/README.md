# ARYANZZ V2 — Scrapr Hub (Node.js bridge)

This is the Node.js provider bridge connected to the ARYANZZ Worker. Cloudflare Workers cannot directly run all Axios, Cheerio, Node crypto and browser-automation modules from the complete @coflyn/scrapr library. The Worker uses it as a bounded fallback for platforms with a matching exported method; dedicated YouTube and Spotify routes remain separate.

## Attribution and source

- Upstream: https://github.com/coflyn/scrapr
- npm dependency: @coflyn/scrapr version 1.4.0 (entire published library, including nested comic/anime methods)
- Copyright © 2026 coflyn, MIT License. Full notice: THIRD_PARTY_LICENSE.md
- Do not present provider-generated URLs as verified media or bypass private posts, login or DRM.

## Deploy Node bridge

Use a Node.js 20+ web service. The existing production deployment is the Railway service `scrapr-node` in project `aryanzz-scrapr-bridge`, with root directory `integrations/scrapr-bridge`.

1. Install packages: npm install --omit=dev
2. Keep internal authentication enabled. Set a 24+ character SCRAPR_BRIDGE_TOKEN on Railway and as a Cloudflare Worker Secret with the same value. The bridge keeps rate limits, URL allowlists, disabled unsafe shortlink redirect, and max 3 concurrent provider calls.
3. Start the service: node server.cjs. Expose the Node host through HTTPS. GET /health returns ok:true and a count of actual callable methods.
4. Configure SCRAPR_BRIDGE_URL as the public Railway HTTPS origin and SCRAPR_BRIDGE_TOKEN as a Cloudflare Worker Secret. The token must match the Railway service variable. Do not put secrets in HTML, JavaScript, GitHub files or screenshots.
5. Deploy ARYANZZ Worker as usual. The existing deployment uses --keep-vars.
6. Check the bridge from the Worker with GET /api/scrapr/status. GET /api/scrapr/catalog lists the authenticated methods; pasted-link extraction uses the bridge automatically as a fallback when a dedicated provider cannot resolve the platform.

No working Railway Node host = NO WORKING Scrapr extractor. The Worker reports a disconnected bridge instead of inventing results. The existing Railway service is already deployed; merging changes under `integrations/scrapr-bridge/` triggers its configured rebuild. Do not create a duplicate service.

## Durable MP4 storage (S3-compatible)

The video stitch service supports a private S3-compatible bucket for completed MP4 files and its job index. The recommended starter is Tigris Standard storage: its official pricing page lists 5 GB, 10,000 Class A and 100,000 Class B requests per month, with zero egress fees. Check the current provider allowance before public release; the service defaults to a 5 GB storage cap and blocks new paid jobs when less than one maximum-job reserve remains.

Create a private bucket in Tigris (for example, `aryanzz-media`), create an access key with read/write access limited to that bucket, then set these Railway variables on the existing `scrapr-node` service:

- `S3_ENDPOINT=https://t3.storage.dev`
- `S3_REGION=auto`
- `S3_BUCKET=<your-private-bucket-name>`
- `S3_ACCESS_KEY_ID=<Tigris access key ID>`
- `S3_SECRET_ACCESS_KEY=<Tigris secret access key>`
- `S3_MAX_STORAGE_BYTES=5368709120`
- `ARYANZZ_REQUIRE_PERSISTENT_MEDIA_STORAGE=true`

Never commit the access key or secret to GitHub, Worker variables, HTML, or browser JavaScript. The bridge uploads completed MP4 files to `videos/<job-id>.mp4` and stores job state in `jobs/index.json`. It resumes queued/in-progress jobs after a Railway restart, serves downloads through the authenticated Worker proxy, and removes expired objects after seven days. Temporary source clips and FFmpeg work files remain on Railway's local temporary disk and are not retained.

Until the private bucket and both credentials are configured, the production Worker preflight deliberately blocks paid long-video generation before any clip is created or Credits are used. A 500 MB Railway volume is not used as the public media store because it is too small for this workload.

## API

Internal Node backend (all except /health require Authorization: Bearer <SCRAPR_BRIDGE_TOKEN>):
- GET /health (public readiness only)
- POST /ai/video/stitch with `{ "urls": [...], "duration": 30, "ratio": "16:9", "clipDurations": [15, 15] }`; authenticated Worker-only, 2–8 verified HTTPS clip URLs, 1–15 seconds per segment, 16–120 seconds total. Completed MP4 files and the job index are retained in the configured private S3-compatible bucket for up to 7 days; Railway local disk is used only for temporary FFmpeg work. The bridge blocks new paid jobs when object storage, temporary workspace or monthly S3 request headroom is low. Poll GET /ai/video/stitch/:jobId and retrieve GET /ai/video/stitch/:jobId/file. The bridge probes each clip, preserves its audio or inserts a silent track if missing, and exports H.264/AAC MP4 in the requested aspect ratio.
- GET /catalog (authenticated method catalogue)
- POST /resolve with {"method":"tiktok.snaptik","input":"https://www.tiktok.com/@example/video/1234567890123456789","format":"mp4"}
- GET /youtube/mp4/qualities?id=<11-character-video-id>
- POST /youtube/mp4/jobs with {"videoId":"<id>","height":720}; poll GET /youtube/mp4/jobs/:id and retrieve GET /youtube/mp4/jobs/:id/file
- GET /youtube/audio/health
- POST /youtube/audio/jobs with {"videoId":"<id>","bitrate":192}; poll GET /youtube/audio/jobs/:id and retrieve GET /youtube/audio/jobs/:id/file

Cloudflare same-origin proxy endpoints:
- GET /api/scrapr/status (health + catalog readiness)
- GET /api/scrapr/catalog (authenticated method catalogue)
- POST /api/scrapr/resolve with {"url":"public platform URL"} (automatic method selection and same-origin media proxy URLs)
- POST /api/youtube/server/mp4/jobs, GET /api/youtube/server/mp4/jobs/:id, GET /api/youtube/server/mp4/jobs/:id/file
- POST /api/youtube/server/audio/jobs, GET /api/youtube/server/audio/jobs/:id, GET /api/youtube/server/audio/jobs/:id/file
- POST /api/info with {"url":"https://www.youtube.com/watch?v=<id>"} returns available yt-dlp qualities and MP3 readiness

The Worker keeps the Railway token server-side. Browser requests use only ARYANZZ same-origin routes. File responses preserve Range/Content-Range so Chrome can resume large downloads.

Security: allowlisted methods + platform domains, token authentication, max 3 simultaneous provider calls, limited requests per minute, 35-second response limit. Host the Node service with restricted outbound networking because third-party scraping methods may redirect, or require a browser/extra runtime packages.

## Limitations

- Most scrapr methods accept a public POST URL, not a search title. Only methods named .search accept queries (anime, manga etc). This library does not implement general TikTok title search.
- YouTube can still reject a specific video or require verification; the dedicated yt-dlp route returns the provider's bounded error instead of claiming a file was created.
- Only methods present in the live catalogue and matching a platform's allowlisted group are attempted. Some upstream provider functions can be broken, rate-limited or require optional dependencies; 200 catalogue entries do not mean 200 fully verified downloaders.
- resolver.unshorten is deliberately disabled by default: upstream can follow arbitrary shortlink redirects and would need per-hop SSRF protection and restricted egress before exposing to public users.
- This provider is an automatic fallback for platform links that the primary ARYANZZ extractors cannot handle. YouTube MP4/MP3 uses the dedicated yt-dlp + FFmpeg job routes, while Spotify remains on its dedicated routes. The YouTube job service uses yt-dlp-ejs with the Node JavaScript runtime; MP4 is limited to 30 minutes/380 MB and one active job, MP3 to 30 minutes/65 MB. It does NOT replace ARYANZZ accounts, membership or checkout.

Run regression tests at repository root with: node tests/scrapr-bridge-smoke.mjs
