# ARYANZZ AI: Groq + Gemini + OpenRouter + optional OpenAI

## Status
- Backend adapters for Groq, Gemini, OpenRouter, OpenAI and Anthropic; an ARYANZZ Workers AI model is the local fallback.
- Auto mode uses one configured model and can recover from HTTP 429 by trying another eligible provider. The `Gabungan AI` option cross-checks two external model answers and attempts to synthesize them into one response. This does **not** combine model weights or expose hidden reasoning.
- Public/free accounts may call only Groq, Gemini and `openrouter/free` when keys exist and `ARYANZZ_FREE_EXTERNAL_CHAT_ENABLED=true`; free users have a server-side allowance of 20 external-chat requests/day. OpenAI and Anthropic require Owner or paid ARYANZZ membership and their own API billing.
- Requests deduct ARYANZZ credits or a free message; failed requests trigger the pre-existing refund flow. Server logs never print keys. Third-party providers receive relevant chat context and public website excerpts; apply privacy disclosures and data minimization.
- The website reader retrieves accessible public HTML/text and YouTube oEmbed **metadata only**, not entire video contents or transcripts. In-chat official embeds may play when platforms support it. The `Periksa MP4 di Downloader` button sends the URL to the downloader; it does **not** guarantee a downloadable MP4 or bypass DRM/login/platform restrictions.

## Activation (required; code alone is not an API account)
1. Create free API accounts at https://console.groq.com/keys, https://aistudio.google.com/apikey, https://openrouter.ai/settings/keys.
2. In GitHub repository Settings → Secrets and variables → Actions → New repository secret, add **GROQ_API_KEY**, **GEMINI_API_KEY**, and **OPENROUTER_API_KEY**. Never paste key values in chats, HTML, JavaScript bundles, D1, or a public commit.
3. The deployment workflow `.github/workflows/deploy-cloudflare.yml` syncs only nonempty secrets via `wrangler secret put`; existing secrets remain unchanged when a GitHub secret is absent. You may alternatively set the same secrets privately on the Worker via Cloudflare Dashboard.
4. Deploy the main branch, then verify `/api/ai/status` reports configured providers and log in to see allowed providers in AI Settings. Test actual inference, not just the configured flags.
5. To use ChatGPT as an upstream model, provision a **separately billed OPENAI_API_KEY**, which is not included in a ChatGPT subscription; **never** put it on the free-model router. Default model for Groq is `openai/gpt-oss-20b`, Gemini `gemini-3.1-flash-lite`, and OpenRouter `openrouter/free`. Verify provider-specific eligibility, geographical restrictions, current rate limits and billing separately.
6. Set provider-side budgets and alerts: “free” is limited and does not guarantee zero expense on a billing-enabled key. The Worker configuration enables routing only when an actual secret is present.

## Tests
Run `node tests/federated-free-ai-smoke.mjs` for mocked provider error handling and security. Real API responses require configured secrets and live production probes, and should not be marked successful until verified. The separate browser regression suites still cover account restoration, membership, and media download.
