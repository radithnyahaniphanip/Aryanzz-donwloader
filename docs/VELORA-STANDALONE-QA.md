# Velora standalone QA

This is an isolated build of the repository's own player, not a repack of the Auralys reference APK. No third-party DEX, native library, resource archive, credentials, signing certificate, or provider code was imported. The reference's documented screens and interactions can guide independent implementation; this build does not establish feature parity.

- Build: `gradle :app:assembleDebug -PveloraStandalone=true` in `integrations/aryanzz-music`.
- The QA package is `app.aryanzz.velora`, separate from `app.aryanzz.tube`. Neither app's Android storage is deleted or overwritten.
- The standalone variant cannot assemble a release yet. Legacy automatic updating and its unknown-sources installation permission are disabled. Do not advertise upgrades, public release, data migration, or commercial catalogue access from this QA build.
- APK address, provider authorization, import/migration, and release validation need their own review before public distribution.

## Cross-provider playback routing

- Velora keeps a single native Media3 playback engine. Catalogue-only metadata never becomes a playable queue item.
- Automatic recovery checks Audius, Funkwhale, ccMixter, Jamendo (only when configured), Openverse, Internet Archive and Wikimedia Commons concurrently within a 25-second budget, while retaining playback-priority order when choosing among verified matches.
- A replacement must come from a different provider, match the normalized title and artist exactly, and stay within 12 seconds of the original duration when both durations are known.
- A candidate is accepted only after the existing bounded HTTPS byte-range verifier confirms that the endpoint returns media bytes. No preview, metadata-only row, fuzzy artist substring, different remix/edit, DRM route or external-app handoff is accepted.
- Apple Music and Shazam rows remain discovery metadata; YouTube Music, SoundCloud, TIDAL and Deezer are not native full-track sources in this build.

## Mochy compatibility boundary

Mochy Music is a separate GPL-3.0 Android application, not a hosted provider API. Velora does not load Mochy APK code or Mochy pack modules. The provider router and identity checks here are independently implemented using Velora's existing adapters and public provider contracts. Copying or linking Mochy implementation code would require a separate GPL-3.0 compatibility and distribution decision.
