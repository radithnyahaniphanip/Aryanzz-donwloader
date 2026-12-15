# Shiro Universal Agent — GitHub-first implementation plan

Status: this draft branch wires read-only public research, deterministic CSV analysis and public GitHub repository inspection into its AI Studio chat. Its portable SQLite runner is verified in tests and is not deployed. The standalone Shiro service has separate, fixed background diagnostics; it does not run this branch's agent plans, private repository work or browser sessions.

## Audit findings from the current repository

The existing codebase already contains substantial Shiro/ARYANZZ functionality:

- src/ai-models.js: 12 internal execution profiles and 7 reasoning-effort settings behind one public Shiro identity.
- src/aryanzz-provider-router.js: server-side adapters for configured Workers AI, OpenAI, Anthropic, Gemini, Groq, xAI and OpenRouter providers. A provider is usable only when its server configuration and account entitlement permit it.
- src/ai-capability-registry.js: 37 capability entries. The catalogue correctly marks repository coding, Agentic Work, Computer Use, Automations, Always-on Agent and Plugins as planned rather than implemented.
- src/ai-tool-brain.js: first-party tool discovery and UI recommendations. Its own contract explicitly says recommendations are not executable plugins.
- src/ai-unified-core.js: a bounded perceive/plan/generate/verify/finalize response pipeline. It does not yet provide a persistent plan/execute loop.
- src/ai-studio.js: account-scoped chat, credit reservation/refund, provider routing, conversation storage, media routes, and file handling. Public research now runs through the bounded Agent Core adapter.
- src/ai-agent-adapters.js: server-owned read-only public search/page-reading, deterministic CSV statistics and public GitHub inspection workflows. It returns a sanitized execution trace; it does not register write or external tools.
- src/ai-github-reader.js: strict `github.com` URL parser and bounded unauthenticated GitHub API reader. It rejects private repositories, unsafe paths and non-text/oversized file content.
- migrations/0018_shiro_agent_tasks.sql: account- and thread-scoped task/step history, with cascade deletion and owner-checked read APIs. Records are written after synchronous chat work completes; this is not a background job queue.
- public/ai-plugin-hub.js: Discover, Connectors and Skills sections. The server catalogue currently reports connectors as not configured.
- src/shiro-native-planning.js: text-only planning hints for creative requests; it intentionally does not execute tools.
- src/ai-creative-engine.js: deterministic creative-intent routing, environment-derived capability status, production-plan steps and final image/audio/video artifact validation. It does not synthesize media itself or claim that a configured provider has been live-tested.
- Existing tests cover model routing, prompt security, capability truthfulness, file handling, animation, media, and mobile UI.

The primary gap is therefore not a missing chat prompt. It is a secure execution layer that can plan work, invoke real tools, preserve task state, request approval for side effects, and verify the result.

## Why GitHub is the first execution workspace

Use GitHub as the source-control and code-execution workspace:

1. Repository files and history are the source of truth for code changes.
2. Shiro proposes changes on a dedicated branch, never by directly rewriting main.
3. A pull request provides a reviewable diff and an explicit merge decision.
4. GitHub Actions runs tests/builds in an ephemeral runner and returns real logs and artifacts.
5. Shiro reads the checks and can prepare a follow-up patch when a check fails.

GitHub Actions is an event-driven job runner, not a permanent chat server or an always-on computer. The existing website still needs its current hosting/runtime for interactive chat. This plan avoids introducing a new paid Cloudflare execution product.

## Phase 1 — safe orchestration foundation

Implemented in this branch:

- src/ai-agent-core.js registers only server-owned tool adapters.
- Plans are bounded to eight steps and validated against the registered tool list.
- Tool IDs, input shape, nested data, and payload size are validated.
- The model cannot set its own risk level or disable approval.
- Read-only tools may run without approval; write and external actions require explicit approval before any step starts.
- Dry-run, cancellation, sequential execution, progress events, timeout metadata, and fail-closed error handling are provided.
- Progress events do not include tool outputs or credentials.
- Completed research task/step metadata is persisted in D1 and exposed through account-owned list/detail routes. Raw page content and tool outputs are not copied into the task ledger.
- tests/ai-agent-core-smoke.mjs and tests/ai-agent-chat-integration-smoke.mjs cover the security, execution and chat-adapter contract.

The first adapter is connected to AI Studio public search and public page reads on this branch. It is synchronous, read-only and server-owned. Completed execution metadata is stored as task history, not as a background queue. The portable runner is separate: it can checkpoint an independent read step and recover an expired lease, but is not connected to chat, a network service or a timer. Neither path grants new account permissions or bypasses chat credit, membership, moderation or provider checks.

## Phase 2A — Creative Intelligence router

Implemented as a first, bounded slice in this branch:

- `src/ai-creative-engine.js` classifies explicit creation requests into image, video, voice, music, SFX, VFX, 3D, website/code, document, spreadsheet, presentation and audio-edit routes. Questions, quoted requests and negated requests remain ordinary chat.
- The authenticated `POST /api/ai/creative/plan` route returns a bounded plan without reserving credits or starting a render. `GET /api/ai/creative/capabilities` and the main capabilities response expose the same runtime-aware capability catalogue.
- The composer performs a preflight after any required media price confirmation. Existing image/video/voice/music endpoints remain the actual execution adapters; the planner does not call models or provider APIs.
- Generated image bytes are checked against PNG/JPEG/WebP signatures before a successful response. Audio/video URLs must pass the existing HTTPS media-response probe before success; the manifest states that this is a response probe, not a full codec/signature audit.
- SFX has a local procedural browser engine: layered noise/oscillator presets create and validate PCM 16-bit stereo 44.1 kHz WAV files without a provider or Shiro credits. It is synthetic sound design, not recorded Foley or neural audio.
- VFX has a local procedural canvas renderer: hologram, lightning, glitch, sparks, smoke, magic-circle, neon and particle layers can be combined into short silent clips. The browser records WebM or MP4 only when its MediaRecorder codec supports it; the result is container-signature checked and downloaded locally without Credits. This is 2D procedural compositing, not AI-generated footage, object tracking, rotoscoping or a film-grade VFX pipeline.
- AI Studio loads both local engines before the composer and routes explicit SFX/VFX creation requests to them. The composer shows zero-credit pricing, renders the result, and exposes a native player plus a direct download link. The local result is not a persistent server-side media job or an account-history artifact.
- The FFmpeg bridge now probes each clip before assembly, preserves source audio (adding a silent track only when a segment has none), supports all seven aspect ratios offered by the video options, pads a slightly short final frame and caps the final MP4 at the exact requested duration. It preserves the highest source long-edge resolution up to 1080p, normalizes all inputs to a common timebase and yuv420p before concatenation, encodes H.264 CRF 23 with AAC 192 kbps, and validates output size, audio presence and exact duration before marking the job ready. The source fetcher is restricted to HTTPS AI-media host allowlists and rejects private, reserved, documentation and non-global IPv4/IPv6 destinations, including unsafe redirects.
- 3D still produces technical plans/code only; no production 3D render service is connected. Browser animation remains limited to its existing local patterns.
- Long videos up to 120 seconds are split into 1–15 second provider clips (up to eight), each saved to the caller's own conversation with its exact duration and ratio. Owner accounts use Grok Imagine Video when the xAI key and feature are configured; otherwise the existing Pruna P-Video renderer is used. The authenticated Worker stitch proxy accepts only those saved message IDs from that same account/thread, verifies segment count, total duration, aspect ratio and HTTPS source URLs, then submits the clips to the independent Railway FFmpeg bridge. The browser polls the account-scoped job and receives a same-origin MP4 preview/download URL. When rendering succeeds, the Worker also inserts the final MP4 as an assistant media message in that same conversation, so the result reappears after a chat reload; the underlying file link remains private and expires after seven days. Completed MP4 files and the job index are stored in a private S3-compatible object bucket (Tigris recommended); Railway local disk holds only temporary FFmpeg work files. A hard 5 GB default storage cap, 9,000 Class A / 90,000 Class B monthly request caps and one-job workspace reserve block new paid generation before Credits are used when capacity is low. The production preflight requires the S3 bucket and credentials to be configured. No extra stitch Credits are charged; provider clip generation remains subject to the existing per-clip Credit charge and refund rules. Before any provider clip is requested, the browser calls an authenticated FFmpeg health preflight; the Worker checks the Railway bridge token and the presence of both FFmpeg and FFprobe. If the service is asleep, the preflight wakes it; if authentication/runtime checks fail, no clips are generated and no Credits are used. Requests above 120 seconds are rejected before generation. The bridge runs one FFmpeg job at a time and keeps up to two additional jobs in a bounded queue; the authenticated health preflight blocks new paid generation when that queue is full. If capacity fills after preflight, Shiro retries only the stitch submission (the already-generated clips remain saved), then shows the real queue position while waiting. Job status and MP4 downloads are retained for up to seven days.
- Tests cover intent classification, bridge-aware long-video planning, account-scoped FFmpeg stitch submission/status/file proxy, exact clip metadata, reserved-IP rejection, FFmpeg audio/ratio assembly arguments, and a real FFmpeg integration render that verifies source resolution, audible original audio, silence insertion, live progress, H.264/AAC output, exact duration and decode validity, alongside image signatures, media URL validation, SFX WAV synthesis, VFX MediaRecorder output/container signatures, and the chat/browser route contract.

This is a routing and verification layer, not yet a general autonomous creative renderer. Production image/video/audio execution remains subject to provider configuration, account access, quota and credit checks.

## Background diagnostics: staging integration contract

### Service boundary

- This repository's `wrangler.toml` deploys the **Aryanzz Downloader** Worker. Its `0018_shiro_agent_tasks.sql` migration records AI Studio chat history; do not apply it to the standalone Shiro database or use it as a production queue.
- The **standalone Shiro** Worker already has a separate persistent queue for fixed, read-only GitHub and Cloudflare diagnostics. Live smoke verified that `GET /api/status` advertises background tasks, `POST /api/tasks` accepts the fixed `cloudflare` check with HTTP 202, and a later `GET /api/tasks/<id>` on a separate connection returns `succeeded` using the same signed guest session. This verifies one completed diagnostic, not the scheduled trigger in isolation.
- Standalone configuration has a five-minute scheduled sweep capped at four jobs per batch. A schedule does not establish a completion-time guarantee. The portable Node 22+ SQLite runner is a test/reference implementation; do not import `node:sqlite` into the Worker.
- These are different runtimes. Preserve the standalone Worker as the only owner of its background queue. No new service, provider, secret, database migration or billing scope is required for the staging checks below.

### Allowed surface

Use an explicit user-started task with the existing server-selected kind, `github` or `cloudflare`, and a derived account/session owner. Both kinds must resolve to a fixed public diagnostic and fixed destination chosen by the server. A requester cannot provide a target URL, repository, credentials, steps, executable text, or a registry. Reject unknown kinds and unsupported payloads before enqueueing. Do not attach conversational history, files, model-authored plans, shell, browser, remote execution, account mutations, vulnerability testing, or outbound notifications to this surface.

Retain only the minimum task metadata needed to report queued/running/terminal status and a compact safe result. Derive ownership from the verified request context, not a supplied owner field. Do not include cookies, session proofs, credentials, raw provider bodies, or other owners' task metadata in results or logs. Preserve the existing signed-guest compatibility for diagnostics without granting authenticated repository privileges.

### Staging acceptance checks (mock dependencies, staging storage only)

| Case | Procedure | Evidence required |
| --- | --- | --- |
| Actual background progress | Enqueue a fixed diagnostic; close the requesting connection; advance a controlled scheduler tick without polling. | Reopen with the same session, query task, and observe a successful terminal result plus one stub invocation. |
| Owner isolation | Enqueue as session A; attempt detail/read and any supported cancel operation as independent session B. | B receives no status, result, owner data, or ability to change the job; A can still open it. |
| Fixed execution | Submit an unsupported kind and try URL/tool/step fields with a supported kind. Use recording stubs for provider calls. | Invalid requests cannot write queue rows or trigger a provider; valid kinds use only their fixed destinations and public diagnostics. |
| Batch bounds | Queue five eligible fixtures and fire one staged sweep; that sweep gets no more than four jobs. | At least one fixture stays queued for the next sweep; a claimed task cannot begin arbitrary follow-up work. |
| Overlap and restart | Trigger overlapping sweeps, then simulate a worker stopping after a claim. Advance the staging clock past its lease and sweep again. | A current lease prevents competing claims; only a fresh lease can commit; stale claims cannot overwrite another worker's result. A read may be repeated after a lost lease, but a terminal result is recorded only once. |
| Terminal states | Exercise a retryable stub error, retry exhaustion, timeout, and the supported cancellation path. | Work does not loop forever. Terminal tasks cannot restart invisibly, and a cancelled task cannot be marked succeeded by a stale claim. |
| No regression | Verify the existing chat/credit indicators and current settings while the staging test runs. | No changes to token quotas, public settings, login, production jobs, or production services. |

A live smoke test does not waive staging. Do not turn a missing acceptance case into a production experiment. For any later implementation, record the standalone source revision and staging run, then obtain separate rollout approval. If the standalone source cannot be tied to a checked-in revision, stop at the contract rather than shipping this repository's Worker to the standalone site.

## Phase 2 — GitHub App connection

The live website needs its own GitHub authorization. The ChatGPT GitHub connector used during development does not transfer its credentials to Shiro.

Preferred setup: a GitHub App installed only on repositories the user selects. Avoid a broad personal access token.

Minimum app permissions for the first coding-agent milestone:

- Metadata: read-only.
- Contents: read/write, to inspect files and create a patch branch.
- Pull requests: read/write, to open a reviewable pull request.
- Actions: read-only, to inspect workflow results.

The owner must register the GitHub App and configure its client ID, client secret, callback URL, and signing credentials as server-side secrets. Shiro must store user tokens encrypted, bind OAuth state to the logged-in account, support disconnect/revocation, and never expose credentials to browser JavaScript or model prompts.

No GitHub App credentials are present in this repository audit, so live OAuth cannot be verified yet.

## Phase 3 — repository coding agent

After the GitHub App is installed:

1. List only repositories the signed-in user and installed app can access.
2. Inspect the default branch, tree, README, package scripts, and relevant source files.
3. Ask the model for a structured patch plan, not arbitrary tool instructions.
4. Validate every path, file size, file count, and allowed operation.
5. Create a feature branch and commit the patch there.
6. Open a pull request; never push directly to the default branch.
7. Run the repository's relevant GitHub Actions checks.
8. Read actual check logs and artifacts; prepare a follow-up patch if needed.
9. Merge or deploy only after explicit user approval and passing required checks.

Generated code must run in an isolated GitHub Actions job with minimal permissions. Untrusted pull-request code must never receive deployment secrets or a write-capable token.

## Phase 4 — broader Universal Agent

Once repository work is verified, add other tools through the same registered-adapter contract:

- Research: search, fetch, cite and synthesize public sources.
- Files: inspect, transform and export supported documents.
- Website Studio: generate files, build, preview, test and return artifacts.
- Browser: navigate only to approved sites and request approval before submitting forms or changing account data.
- Automations: scheduled tasks with explicit ownership, cancellation, audit history and notification controls.
- Memory: account-scoped notes with retention, deletion and source tracking.

Every capability must report implemented, configured, partial, or planned based on real runtime evidence. A prompt, catalogue entry, or UI button is not proof that a tool works.

## Free-first operating rules

- Prefer the existing configured/free-eligible model providers and local deterministic tools.
- Use GitHub Actions for repository tests and builds where the repository's included usage allows it.
- Do not introduce paid inference, paid runners, paid containers, or paid media providers without owner approval.
- Free provider quotas and GitHub Actions usage limits are separate from Shiro's internal credit counter.
- Keep provider keys and GitHub credentials in server-side secrets only.
- Do not promise unlimited execution, unlimited model calls, or zero-cost third-party APIs.

## Release gates

- No direct writes to main.
- No model-supplied shell command or arbitrary URL is executed.
- Every write/external tool has an approval gate.
- Every task has an account owner, task ID, step status, timestamps, and audit record before production rollout.
- Retries are bounded and idempotent; failed side effects are not blindly repeated.
- Tests must pass on the branch/PR before merge.
- Production deployment remains a separate, explicit approval.


## Cloudflare failover

The verified current dependencies and phased migration required for a genuine non-Cloudflare Shiro API are documented in [SHIRO-CLOUDFLARE-FAILOVER-MIGRATION.md](./SHIRO-CLOUDFLARE-FAILOVER-MIGRATION.md). Railway media processing and Tigris object storage are independent components; the production Worker still owns D1 accounts/credits, Durable Object membership state and Workers AI until the alternate API/database migration passes its release gates.
