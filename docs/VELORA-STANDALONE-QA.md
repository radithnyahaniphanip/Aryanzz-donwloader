# Velora standalone QA

This is an isolated build of the repository's own player, not a repack of the Auralys reference APK. No third-party DEX, native library, resource archive, credentials, signing certificate, or provider code was imported. The reference's documented screens and interactions can guide independent implementation; this build does not establish feature parity.

- Build: `gradle :app:assembleDebug -PveloraStandalone=true` in `integrations/aryanzz-music`.
- The QA package is `app.aryanzz.velora`, separate from `app.aryanzz.tube`. Neither app's Android storage is deleted or overwritten.
- The standalone variant cannot assemble a release yet. Legacy automatic updating and its unknown-sources installation permission are disabled. Do not advertise upgrades, public release, data migration, or commercial catalogue access from this QA build.
- APK address, provider authorization, import/migration, and release validation need their own review before public distribution.

## Deferred playback and source safeguards

- Velora keeps a single native Media3 engine, and direct authorized sources remain unchanged. Automatic cross-provider replacement and chart playback resolution stay disabled until a separate review approves exact matched recordings and playback rights. An artist/title/duration match or a successful audio-byte probe is not authorization.
- Before a delayed playback action can reach the controller, its request must still be current. Pause, a newer selection, media changes, previous/next and lifecycle teardown invalidate pending work. The fallback callback also checks the failed Media3 ID and whether the user still intends to play.
- The provider-router implementation in this draft remains inactive. No account, provider enablement or external-app handoff is introduced.
- Velora standalone retains its prior exact-only LRCLIB lookup when that source is enabled. Saved manual lyrics remain preferred; enabling other legacy settings does not expand standalone metadata disclosure. Existing legacy provider settings and order are retained for the legacy app.
- Mochy is a separate application and is not a hosted catalogue. No code or packs from it have been used.
