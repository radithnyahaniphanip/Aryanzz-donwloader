# Shiro Cloudflare failover migration — verified scope and execution plan

## Current verified architecture

The production Worker is still the primary Shiro/API runtime. Its Wrangler configuration binds:
- `AUTH_DB`: Cloudflare D1 database `aryanzz-auth-db`, used for account/session/credits/conversation records.
- `MEMBERSHIP_STORE`: a Cloudflare Durable Object class.
- `AI`: Cloudflare Workers AI inference binding.
- `ASSETS`: static files from `public/`.

The existing Railway Worker Workspace project is not a replacement runtime. Its `aryanzz-worker-workspace` service is an admin interface that calls the Cloudflare API to inspect/manage Worker source. Its `aryanzz-next-staging-api` service is a Bun-based staging proxy that forwards requests to an upstream API; it does not own the production D1 database or membership state. The three services in that project were observed sleeping, with no database service, volumes or buckets attached.

The separate Railway Scrapr bridge is an independent Node/FFmpeg media processor. The video pipeline now supports a private S3-compatible object store (Tigris recommended) for MP4 files and job state. This removes Cloudflare R2 and the 500 MB Railway volume from the media-storage path, but it does **not** make account authentication, credits, chat orchestration or AI inference independent of the Cloudflare Worker.

## Target architecture

- Railway Node/Bun API: self-hosted HTTP runtime for Shiro routes.
- External SQL database: PostgreSQL (preferred for a public multi-user service) or a SQLite-compatible hosted database after a compatibility audit.
- Durable membership/coordination: database-backed records or a dedicated Redis-compatible service, replacing Durable Object assumptions.
- AI providers: explicit server-side adapters for xAI/OpenAI/Anthropic/Gemini and any separately licensed providers. Workers AI is optional, not required by the new runtime.
- Static web assets: Railway or Render hosting with an independent custom domain/CDN.
- Media processing: Railway FFmpeg with S3-compatible object storage; Tigris is the current starter implementation.
- GitHub: source of truth, CI and release artifacts; GitHub Actions is not used as an always-on API server.

## Migration phases

1. **Database compatibility audit** — inventory every D1 table, index, migration and SQL statement; identify SQLite-specific functions, transaction boundaries, uniqueness constraints and data-retention rules. Back up D1 before any schema change.
2. **Repository abstraction** — move D1 access behind a small repository interface for accounts, sessions, wallets/credits, memberships, conversations, messages, media jobs and rate limits. Keep the Worker adapter as the current implementation.
3. **Independent database adapter** — implement and test the PostgreSQL/libSQL adapter, including atomic credit reservation/refund, session rotation, account ownership checks and idempotency. Do not copy production data until schema parity and rollback are verified.
4. **Runtime adapter** — make the shared request handlers run under Node/Bun using native Fetch Request/Response and explicit environment bindings. Replace Durable Object membership coordination with a tested database/Redis implementation.
5. **Shadow migration** — replicate or dual-write a controlled subset of non-sensitive staging data, compare reads and transaction outcomes, and run account/credit/chat regression tests. Production remains on D1 during this phase.
6. **Staging failover** — deploy the independent API to a separate Railway/Render service and test signup/login, session renewal, credits, AI calls, chat history, media, rate limits, admin operations, and failure recovery without routing through Cloudflare.
7. **Controlled cutover** — only after parity, backup/restore and load tests pass: enable canary traffic, monitor errors/latency/credit consistency, then move traffic gradually with an immediate rollback path.

## Release gates

Do not describe Shiro as Cloudflare-independent until:
- a Railway/Render API can serve the required public routes while Cloudflare Worker traffic is disabled;
- user accounts, sessions, credits, membership, messages and media jobs are served from the alternate database;
- atomic credit charging/refunds and account/thread ownership pass regression tests;
- AI providers work without the Workers AI binding;
- file upload/download and video generation work with the S3 store;
- load, restart, database-backup and rollback tests pass;
- no secret or provider key is present in browser assets or GitHub source.

## Current blocker

No independent production database or complete Node/Bun Shiro API exists in the connected Railway environment. A full failover cannot be honestly enabled by pointing the current staging proxy at itself or by deploying the downloader-only `server/index.js`. The next safe implementation step is the D1 schema/SQL audit and repository abstraction; the existing Worker remains primary until the alternate runtime passes the release gates.
