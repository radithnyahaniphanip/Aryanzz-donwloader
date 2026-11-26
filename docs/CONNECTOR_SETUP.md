# ARYANZZ AI — Connector Runtime Setup

This release adds an account-scoped connector runtime for Google Workspace and GitHub. The plugin directory may display more providers, but only Gmail, Google Drive, Google Calendar, Google Sheets, and GitHub have executable adapters in this version. Other directory entries remain visibly unavailable; they are not simulated connections.

## Required Cloudflare Worker secrets

Set these in the production Worker environment. Do not paste credentials into chat, source files, commits, or client-side JavaScript.

- ARYANZZ_CONNECTOR_ENCRYPTION_KEY — a random 32-byte key, Base64 encoded. Generate one with: openssl rand -base64 32. The release workflow creates one directly in Cloudflare if absent and never rotates an existing key.
- GOOGLE_CLIENT_ID
- GOOGLE_CLIENT_SECRET
- GITHUB_OAUTH_CLIENT_ID
- GITHUB_OAUTH_CLIENT_SECRET

For automated releases, add the five values as GitHub Actions repository secrets with these exact names. The workflow synchronizes supplied values to the primary Worker without printing them; if the OAuth client credentials are omitted, the corresponding connector remains unavailable. You may also set the secrets directly in the Cloudflare Worker dashboard.

The runtime refuses to start an OAuth flow unless the provider client credentials and a valid 32-byte encryption key are present. OAuth access and refresh tokens are encrypted with AES-256-GCM before being stored in D1. Rotating the encryption key makes existing stored tokens unreadable; users must disconnect/reconnect after a planned key rotation.

## Read-only Cloudflare Workers Build diagnostics

The release workflow can inspect Cloudflare Workers Build metadata and logs without deploying or changing the Worker. Keep this permission separate from the deployment token:

- Create a **user-scoped** Cloudflare API token for the account that owns `aryanzz-donwloader`.
- Grant **Workers CI Read** at the account scope. This is the read permission accepted by the Workers Builds metadata/log endpoints.
- Add the token as a GitHub Actions repository secret named `CLOUDFLARE_BUILDS_API_TOKEN`.
- Keep `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` as their existing deployment/account secrets. Do not broaden the deployment token just to read build logs.

The workflow prefers `CLOUDFLARE_BUILDS_API_TOKEN` for build diagnostics and falls back to the existing deployment token only when the dedicated read token is absent. If you need to change build settings or manage previews, that is a separate write capability and should not be added to this read-only token.

## Google Cloud OAuth application

Create a Web application OAuth client. Register the exact callback URI for the canonical site host users will sign in on. The examples below use the current workers.dev host; if the site is moved to a custom domain, update the OAuth callback to that host and keep one canonical host for the GitHub OAuth App.

https://aryanzz-donwloader.aryanz.workers.dev/api/ai/connectors/google/callback

Enable the Gmail API, Google Drive API, Google Calendar API, and Google Sheets API. The app requests only the scopes for the connector the user chooses, with incremental consent enabled:

- Gmail: openid, email, profile, gmail.readonly, gmail.send
- Google Drive: openid, email, profile, drive.readonly, drive.file
- Google Calendar: openid, email, profile, calendar.readonly, calendar.events
- Google Sheets: openid, email, profile, spreadsheets.readonly, spreadsheets

Google may require OAuth consent-screen configuration, test-user registration, or verification for sensitive/restricted scopes. Until the OAuth client is configured and consent is granted, the connector remains unavailable.

## GitHub OAuth application

Create a GitHub OAuth App and register this callback:

https://aryanzz-donwloader.aryanz.workers.dev/api/ai/connectors/github/callback

The runtime requests read:user, user:email, and public_repo. This supports public repository search and issue creation on public repositories. It does not provide private-repository access in this version. GitHub's public_repo permission includes write access to public repositories, so issue creation is always held for an explicit in-chat confirmation.

## Supported actions in this version

- Gmail: search messages, read a message, send an email after confirmation.
- Google Drive: search files by name, create a text file after confirmation.
- Google Calendar: list events, create an event after confirmation.
- Google Sheets: read a range, update up to 200 cells after confirmation.
- GitHub: search public repositories, create an issue after confirmation.

There are no delete, payment, permission-management, or arbitrary-URL actions. All calls use fixed provider API hosts and server-side allowlisted action names. Connector data is treated as untrusted content by the chat model.

## User flow and safeguards

1. The user signs into ARYANZZ AI and opens Tools & Plugins → Connectors.
2. The user chooses a supported connector and is redirected to the provider's official consent screen.
3. The OAuth callback is bound to the signed-in ARYANZZ account using a one-time hashed state value. Google also uses PKCE.
4. Expiring Google and GitHub access tokens are refreshed server-side when a refresh token is available; GitHub's rotated refresh-token pair is encrypted and persisted before the API action continues.
5. Tokens are encrypted in D1. The connector appears as connected only when the provider returns the granted scope list and every required scope is present; missing scope metadata is rejected rather than inferred. Pending write confirmations are claimed with one atomic, account-scoped database operation, so concurrent confirmation clicks can execute at most one external write.
6. The chat planner can use only the actions enabled by the user's connected scopes.
7. Read actions may execute when the user's request clearly asks for them. Write actions create a short-lived pending proposal; nothing is written until the user presses the confirmation button.
8. Pending actions are account-scoped, encrypted, expire after ten minutes, and can be used only once.

## Deployment checklist

- Add the Worker secrets listed above.
- Register both callback URLs exactly as written.
- Run the release validation workflow.
- Deploy only after the validation workflow passes.
- Open the live ARYANZZ site, connect a test account, verify one read action per provider, then verify each write action only after clicking its confirmation button.
- Confirm that disconnecting a Google connector revokes the shared Google token and disconnects all Google Workspace entries for that ARYANZZ account.
- Confirm that disconnecting GitHub revokes the OAuth grant at GitHub and deletes the encrypted local token. If provider revocation cannot be confirmed, the UI must tell the user to revoke ARYANZZ from GitHub account settings.

The remaining catalog providers need their own official OAuth/API adapter, scoped permission model, action allowlist, tests, and production credentials before they can be marked available.
