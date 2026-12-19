# Standalone media backend (no Railway or Scrapr bridge)

The main Aryanzz Worker, hostname and UI stay in place. This is only its backend.
Run it on an already-operating Linux server or VM with Docker Compose. A laptop
is suitable for a pilot, but not an always-on public rollout.

1. Copy `.env.standalone.example` to a private file **outside** the checkout.
   Set its permission to 0600, set your own media hostname, and generate a
   unique token with `openssl rand -hex 32`. Do not commit or paste the token.
2. Point that hostname at the host, allow inbound TCP 80/443 to Caddy only
   (restrict management separately), then run from repo root:
   `docker compose --env-file /secure/aryanzz.env -f deploy/downloader/compose.yaml up -d --build`.
   The Node container is not exposed directly. Health is `GET /api/health`;
   other media routes reject requests without the backend token.
3. In a staging Worker, set Worker secrets `PLATFORM_API_ORIGIN` (the HTTPS
   root of this media hostname), `PLATFORM_API_TOKEN` (same private token), and
   `PLATFORM_STANDALONE_ONLY=true`. This last flag disables legacy Scrapr and
   its YouTube job routes in that Worker. Check for any existing workflows
   that still require them before enabling the flag on production.
4. Verify /api/platform/status has configured=true and youtubeServerBackendConfigured=false.
   Test Tempel Tautan and Cari Judul, with explicitly authorized samples:
   native Chrome save, MP4 resolution and MP3 bitrate, full decode. An entry in
   search or health=200 does not prove a platform supports downloading.
5. Only then switch the existing public Worker. To roll back, deploy its
   previous known-good configuration and code. This guide does not require
   any new paid hosting or changes to Railway.
