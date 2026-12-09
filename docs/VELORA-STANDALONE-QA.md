# Velora standalone QA

This is an isolated build of the repository's own player, not a repack of the Auralys reference APK. No third-party DEX, native library, resource archive, credentials, signing certificate, or provider code was imported. The reference's documented screens and interactions can guide independent implementation; this build does not establish feature parity.

- Build: `gradle :app:assembleDebug -PveloraStandalone=true` in `integrations/aryanzz-music`.
- The QA package is `app.aryanzz.velora`, separate from `app.aryanzz.tube`. Neither app's Android storage is deleted or overwritten.
- The standalone variant cannot assemble a release yet. Legacy automatic updating and its unknown-sources installation permission are disabled. Do not advertise upgrades, public release, data migration, or commercial catalogue access from this QA build.
- APK address, provider authorization, import/migration, and release validation need their own review before public distribution.
