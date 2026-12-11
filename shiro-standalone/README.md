# Shiro Aryanzz standalone
Run `node build.cjs && node test.mjs`. The output is `worker.mjs`, deployed only to the Shiro Worker, not Downloader.

Bindings: SHIRO_AI (Workers AI), SHIRO_CHAT_ENABLED (true to enable the limited trial), SHIRO_TASK_DB (D1 with schema.sql), SHIRO_TASK_SESSION_KEY (server secret, never checked in), SHIRO_CHECK_LIMITER (rate limit), ARYANZZ_DOWNLOADER (same-account Service Binding, used only for the public health endpoint). Worker Cron `*/5 * * * *` retries stuck fixed checks and cleans up 24-hour history. D1 imposes a hard finite trial chat budget and fixed task caps. Do not reset usage without review.

Chat sends bounded text to Cloudflare and does not have tools, credentials, shell, or file access. Tugas only runs the two fixed public read checks. Browser capability cookies isolate short-lived task status, not accounts. No private records, project edits, deployments, or arbitrary network requests are supported. Do not commit credentials or live build secrets.
