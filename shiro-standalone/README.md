# Shiro Aryanzz standalone

Owner's separate Cloudflare Worker: `https://shiro-aryanzz.aryanz.workers.dev/`. The Downloader preview links here; the historical `/shiro` path remains for bookmarks.

Run `node build.cjs && node test.mjs`. Upload the resulting module `worker.mjs` as the main module of the existing separate Worker, not the Downloader. Use these named bindings: `SHIRO_CHECK_LIMITER` (rate limiting; 12 requests per 60 seconds), and `ARYANZZ_DOWNLOADER` (a same-account service binding to `aryanzz-donwloader`, used only for its public health route). No API keys or account credentials are used or expected here.

Tugas performs only two allowed read-only checks, shows a time and a source link, and keeps the last result in the current browser tab. It is not a model or autonomous coding agent. Obrolan is not yet connected to a provider. Do not add write credentials, model billing, open URLs, arbitrary shell, automatic edits, or deployments to this public preview. A private signed-in workspace and narrowly scoped approvals are prerequisites for private repository access or changes.
