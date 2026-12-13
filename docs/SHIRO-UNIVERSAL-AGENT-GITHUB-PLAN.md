# Shiro Universal Agent — GitHub-first implementation plan

Status: Phase 1 safe execution foundation plus read-only public research, deterministic CSV analysis and public GitHub repository inspection connected to Shiro chat. Private repository access, repository writes, browser control, resumable agent jobs and autonomous background work are not connected to the live Shiro website.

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

The first adapter is now connected to the existing Shiro chat route for public search intent and pasted public URLs. It is read-only and server-owned. Completed execution metadata is stored as task history, but no resumable background task runner exists yet. No repository-write, shell, browser-control, external side-effect, or always-on adapter is registered. The integration does not grant new account permissions or bypass chat credit, membership, moderation, or provider checks.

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
