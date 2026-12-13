# Shiro ARYANZZ — ChatGPT and Dot Capability Parity Roadmap

Status: audited roadmap, not a claim that all features are implemented. Source audit is based on the current main branch capability registry, AI Studio, provider router, unified response pipeline, model catalogue, and tool brain.

## Goal

Make Shiro a unified assistant with practical workflows comparable to the user-facing capabilities of ChatGPT and Dot-style persistent agents, while preserving Shiro's identity, existing accounts, credits, media, membership, and website features.

"Parity" means equivalent user outcomes where supported by real providers and integrations. It does not mean copying proprietary model weights, private source code, hidden prompts, or guaranteeing identical outputs. Provider/API availability, free quotas, latency, and account permissions remain real constraints.

## Existing Shiro capabilities found in source

The capability registry currently has 37 entries. It distinguishes implementation/configuration from live provider success. Important existing capabilities include:

- Chat, language, reasoning, adaptive response style, tutoring and domain knowledge.
- Public web search and limited synchronous research.
- Coding answers, code review guidance and partial software development flows.
- Vision/image input, image generation, partial voice-over and video capabilities.
- Local file/document/PDF/DOCX/XLSX/PPTX/CSV handling and export paths.
- Partial CSV statistics and interactive visualization.
- Conversation history, account preferences and opt-in notes; not autonomous memory.
- Skills, custom assistant/persona settings, streaming and safety controls.
- Existing model profiles and reasoning-effort levels.
- Provider router for ARYANZZ and configured OpenAI, Anthropic, Gemini, Groq, xAI and OpenRouter adapters, subject to secrets, flags and entitlements.

The repository itself marks the following as not implemented: repository coding agent, Agentic Work execution, Computer Use, Automations, Always-on Agent and OAuth-backed plugin execution.

Other explicitly partial areas: Deep Research, real-time feeds, software build/runtime coverage, voice duplex, video generation, Python sandbox/data analysis, advanced spreadsheet formulas/dashboarding, interactive visualizations, automatic memory, and tool orchestration.

## Capability mapping

| ChatGPT / Dot-style outcome | Shiro source-audit status | Required work |
|---|---|---|
| General chat, reasoning, multilingual writing and tutoring | Existing chat profiles and prompts | Improve quality tests, context handling, and model routing |
| Web search and sourced answers | Partial/configuration-dependent | Search/fetch/citation adapters, freshness metadata, source validation |
| Deep Research | Partial; limited synchronous search/page reading | Persistent research jobs, multi-source evidence table, citations, progress and report export |
| File uploads and document understanding | Existing partial/local processors | Robust format coverage, size limits, OCR, safe parsing and provenance |
| Data analysis / Python-like work | CSV summary only; no Python sandbox | Isolated ephemeral runner, resource limits, artifact storage and reproducible outputs |
| Image generation/editing | Existing provider-dependent generator | Verify model/provider availability, reference handling, edit flows and result validation |
| Voice conversation | Voice-over partial; live duplex absent | STT + streaming TTS + turn-taking, consent, interruption and audio session controls |
| Video generation | Partial/provider-dependent | Explicit duration/credit limits, job progress, verified MP4, retries and safe assembly |
| Coding and website creation | Code generation exists; build/deploy execution partial | Workspace, file tree, preview, build/test, artifact export and approval-gated deployment |
| Repository coding agent | Partial: read-only public GitHub repository/file inspection; no private repo access or writes | GitHub App OAuth, private repository allowlist, branch/PR workflow, Actions checks |
| Agentic Work | Planned | Persistent task/step records, registered tools, approvals, retries and verification |
| Computer Use / browser agent | Planned | Sandboxed browser, domain allowlist, session isolation, confirmation before sensitive actions |
| Connectors / plugins | Catalogue only; OAuth/execution absent | OAuth per provider, scoped permissions, revocation and server-side tool adapters |
| Memory | Partial opt-in notes and history | User-visible controls, source tracking, retention, account isolation and reliable retrieval |
| Automations | Planned | Scheduler, triggers, timezone handling, delivery, pause/cancel and audit log |
| Dot-style always-on agent | Planned | Durable background jobs, cloud workspace, connected apps, proactive checks and notifications |
| Skills / custom assistants | Existing partial/local support | Versioned skill packs, explicit permissions and tested workflows |

## Implementation sequence

### Phase 1 — safe execution foundation (current PR #821)

- Tool registry is server-owned; plans are bounded and validated against registered tools.
- Only registered tools can run. Write/external actions require explicit approval before any step starts.
- Dry-run, cancellation, timeout, sequential execution, progress events and sanitized failures are covered by tests.
- Three read-only tools are now registered by the server and connected to the existing Shiro chat route: `web.research` for public search/page reading, `data.inspect_csv` for deterministic statistics on an explicitly attached CSV, and `github.inspect_public_repository` for public repository metadata and bounded text-file inspection.
- Public research runs only for search intent or a pasted public URL; CSV analysis runs only when a CSV is attached and the prompt asks for analysis/statistics; GitHub inspection accepts only supported public github.com repository, tree or blob URLs. Private repositories, branch writes, PR creation and Actions access still require a GitHub App.
- The chat response returns a sanitized execution summary, and the UI shows the work trace. Source text and tool outputs are not placed in progress events.
- Completed task/step metadata is stored in account- and conversation-scoped D1 tables, with owner-checked list/detail endpoints. Conversation or account deletion cascades to task history. Only tool names, status, timestamps and safe event metadata are stored; file contents and page text are not copied into the task ledger.
- Reopening a conversation exposes its owner-checked task ledger, with on-demand step details. Legacy tasks are displayed at conversation level rather than guessed to belong to individual messages.
- Explicit offline requests disable automatic search, direct URL/GitHub reads and the chat provider tool flag. Local CSV processing remains available. Public GitHub response reads enforce a byte budget while streaming.
- This is still a synchronous, bounded first integration. There are no write/external adapters, resumable background jobs, repository writes, or always-on execution.

### Phase 2 — persistent task execution and broader chat integration (in progress)

- Added a separate portable Node 22+ SQLite checkpoint runner in `src/shiro-persistent-runner.js` for independent read-only steps. It provides owner-scoped idempotency, exclusive lease claims, fenced checkpoints, retry limits, cancellation and terminal record deletion. One tick runs one step. It is not connected to the chat route or a scheduler.
- Recovery requires a persistent local database file; ephemeral Railway filesystems do not guarantee recovery across deployments. No Railway service, paid volume, runner or scheduler is provisioned by this change.
- Read steps may repeat if a worker crashes before checkpointing; write/external tools and approval-required reads are rejected. Cancellation prevents additional steps and stale checkpoints, but cannot guarantee interruption of an already-running adapter. Raw outputs are not automatically stored. A job may explicitly opt into bounded server-projected results; checkpoint and evidence insertion are atomic and owner-scoped. Dependent steps that consume earlier results are not yet supported.
- A portable public GitHub evidence workflow now accepts up to four explicit repository/file URLs, schedules one read per job tick, and can recover a bounded evidence report across restarts. It is not a full repository audit, private GitHub integration, code execution, live research service, or Shiro chat endpoint.
- Next: connect trusted account authentication, task ownership/deletion lifecycle, retention limits, credit reservations, bounded scheduling, and artifact storage before exposing this runner to chat users.
- Add a server-side planner that emits a strict JSON plan, with deterministic routing for simple tasks and model planning only behind schema validation.
- Register audited file-processing and read-only repository-inspection adapters.
- Stream real-time step progress to the existing chat UI rather than only a completed execution trace.
- Store outputs as task artifacts and cite them in the final answer.
- Add bounded retries, cancellation, approval records and audit logs.
- Keep existing credit reservation/refund and membership checks authoritative.

### Phase 3 — GitHub coding agent

- Create a GitHub App installed only on selected repositories.
- OAuth state/PKCE, encrypted token storage, disconnect and revocation.
- Read repository tree and relevant files.
- Create branch and pull request; never write directly to main.
- Run tests in GitHub Actions with least privilege.
- Merge and production deployment remain separate approval gates.

### Phase 4 — research, files, data and website studio

- Multi-step web research with source capture and evidence synthesis.
- Sandboxed Python/data analysis and exportable charts.
- File conversion and document workflows with verified artifacts.
- Website generation in isolated workspaces, preview, build and tests.
- External publishing/deployment only after explicit approval.

### Phase 5 — voice, image and video workflows

- Live speech recognition and streaming text-to-speech, subject to provider capability.
- Voice library grouped by language, gender presentation, age/style descriptors and supported languages; never claim a fixed number of voices unless the provider catalog actually returns it.
- Voice cloning only with consent and provider policy compliance.
- Video jobs with user-visible duration, size, credit, provider quota and status limits.
- Validate final audio/video files before reporting completion.

### Phase 6 — connectors, browser, automations and Dot-style agents

- OAuth-backed connectors with narrow scopes.
- Sandboxed browser sessions and approval before purchases, submissions, account changes or publishing.
- Scheduled and event-triggered tasks with owner, timezone, pause/cancel and delivery settings.
- Durable background agents that can make progress between chats only while authorized, with activity history and notification controls.

## Product and cost rules

- Free-first: prefer existing free-eligible providers and local deterministic work.
- Never describe a third-party provider as free or unlimited without checking its current plan and quota.
- Shiro credits are an internal accounting unit; they do not create free provider capacity.
- Separate input tokens, output tokens, tool execution, media generation, research time and provider quota in usage accounting.
- Show estimated and actual cost separately. Refund unused reservations after failure.
- No paid provider, paid runner, paid storage or production deployment without owner approval.
- Do not promise millions/trillions of models or voices. Display only catalog entries the configured provider actually returns.

## Release gates

- Capability status must be implemented, configured, partial, planned, or unavailable, based on code and runtime evidence.
- Every tool has an owner, schema, permission class, timeout and test.
- Every external/write action requires explicit approval.
- No secrets in browser code, prompts, logs or progress events.
- No untrusted model-authored shell command or arbitrary URL execution.
- Existing chat, credits, auth, file, media and membership behavior must pass regression tests.
- New features must be tested on a branch and staging before any production deployment.
