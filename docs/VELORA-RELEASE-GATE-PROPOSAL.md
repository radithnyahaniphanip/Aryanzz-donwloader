# Velora: Release candidate gate (proposal, disabled)

This is a read-only design note, not a release workflow or signing setup. All current QA variants remain debug-only. No release channel, key, distribution record, permission or deployment is created by this proposal.

## Current repository state

- `integrations/aryanzz-music/app/build.gradle` disables release builds with `veloraStandalone`. The standalone QA and Preview IDs are `app.aryanzz.velora` and `app.aryanzz.velora.preview`; the alternate Preview uses `app.aryanzz.velora.preview.next`. The current QA workflow builds and tests them without publishing.
- `.github/workflows/aryanzz-music-android.yml` is the legacy Tube/Auralys track (`app.aryanzz.tube`); its public release step is hard disabled and the Worker Music public-release flag is false. Neither controls a Velora release and neither should be repurposed.
- Two ephemeral CI debug APKs may have different certificates. Never clear or uninstall an existing app to bypass an upgrade-signature mismatch.

## Proposed separate build-only workflow

1. Agree a permanent, unused ID distinct from all above packages (candidate `app.aryanzz.velora.music`); verify it in the selected distribution account before committing. Keep the existing Android namespace, package-private data boundaries and provider behavior. Default Gradle invocations and all ordinary pull requests continue to have no Velora release variant. Require a new explicitly enabled release flag and a distinct configuration guard; fail closed if there is no owner-approved build.
2. Add a separate manual workflow on the protected release ref, with a protected owner-reviewed environment, read-only repository permissions, no change to current publication flags, no auto trigger and no upload to a public host. First iteration only generates an internal release candidate; public publishing would be a separately reviewed future action.
3. The owner chooses Play App Signing or direct signed distribution before signing is configured. Use the corresponding owner-controlled secure signing route, a stable pinned public signer certificate fingerprint, and one-time ephemeral worker materialization if that signing service requires it. No debug/legacy/Preview fallback, no private key in chat, Git or CI logs, and no creation or access to secrets in this design. Unexpected fingerprint or missing signer fails the build. If the intended Play distribution and direct APK channels use different app-signing certs, do not present them as interchangeable updates.
4. Validate exact app ID, label, signer, monotonically increasing version, absence of debug/legacy install permission, and APK SHA-256. Use an approved authenticated artifact workflow for the review candidate, never a public release step. Verify the actual signed artifact in Android, including install beside each QA package, first install, same-signer upgrade from a previous test release when one exists, and preservation of on-device user data. No default cross-package import or migration.
5. Keep release approval blocked until the supported scope passes the real Android matrix (native playback, lyrics sync, browsing, navigation, privacy, offline, lifecycle) and real authorized source tests. Local/synthetic fixtures prove app behavior only. Commercial provider publishing requires provider developer authorization, policy-compliant playback, eligible account or subscription where required, territory testing and accurate availability labels. Catalog presence, demos and previews are not full recordings. Do not claim exact Auralys parity or billions of tracks without separately verified evidence.

## Rollback and distribution 

Before any publication, record the last validated version and signing identity, document the distribution-specific rollback/roll-forward method, retain user data, and ensure the owner approved the channel and release scope. Do not flip the live legacy Worker flag or adapt its URL as a shortcut. The proposed PR can be reverted without affecting the published website or any installed Android app.


## Manual preflight available for review

`.github/workflows/velora-release-preflight.yml` is proposed as read-only, manually triggered metadata validation. Its inputs are the proposed durable app ID, distribution channel, candidate and previous Android version codes, and a **public certificate SHA-256 fingerprint**. Never provide a private key. Passing this audit checks format and consistency only: it does not establish package availability, certificate ownership, actual signing, provider entitlements or successful release QA. It never invokes Gradle, emits an APK, creates an Android installation, or uploads/publishes an artifact.

Run the pure regression suite with `node integrations/aryanzz-music/scripts/velora-release-preflight-test.mjs`. Existing Preview builds and legacy QA remain unchanged. The protected signing/build-only workflow must be reviewed separately after the owner confirms the durable ID, authorized destination, and secure signing path; until then the release variant stays off.
