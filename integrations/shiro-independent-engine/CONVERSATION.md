# Conversation reliability prototype
This is an isolated server-side library, not the live V159 code. No new services,
credentials, paid API calls, or production deployments are made. The existing
Downloader provider router remains untouched.

The owner configures an ordered set of adapters with a real account quotaGroup,
enabled flag, verified cost ("free" or "paid"), supported tasks, maxChars and
async run({messages,maxTokens,kind,signal}). Never classify a metered or unknown
provider as free. The router does not bypass provider usage limits, and no
provider is automatically discovered or connected. Use only legitimate API access.
Adapters must enforce upstream timeouts and cancellation, return visible text
and finish reason, and classify HTTP errors without revealing secrets.

The router keeps the newest complete conversation exchanges within a character
budget; original history stays in the application. Chat output defaults to 900
tokens, coding 6000, reasoning 2200, research 2600 and video planning 4000.
These are upper bounds, not guaranteed output. Task labels do not run tools or
render media. Quota cooldown is shared among models on the same account; fallback
only uses separately authorized configured capacity. No automatic download of
a device model. Unknown failures and timeouts are not replayed. The default
configuration excludes all paid or unknown-cost adapters. The app must still
enforce per-user authorization, admission control and real provider quota.
Cooldown state is in-process, not distributed. Do not use this text-only router
for image inputs or tool actions without separate adapter contracts.

Run: node --test conversation-router.test.mjs admission.test.mjs
Before production integration, verify the standalone Shiro source and actual
provider configuration, test live inference with approved credentials, and map
its chat API responses without weakening existing credit/accounting controls.
