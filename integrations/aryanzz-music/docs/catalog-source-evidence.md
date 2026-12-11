# Catalog source evidence

This is an offline maintainer checklist, not an app provider registry or a source of playback URLs. For the exact signed Velora Preview Katalog 2.0.3 APK, Android 13 QA found and started one licensed recording from each of four direct sources without asking the listener to sign in or supply a key. A passing sample is not permission or proof for every track in a catalog. Sources may change or go offline. Exact jobs, APK identity and limits are in `catalog-source-evidence.json`.

```sh
node integrations/aryanzz-music/scripts/velora-source-evidence.mjs
node --test integrations/aryanzz-music/scripts/velora-source-evidence.test.mjs
```

Openverse is discovery only. Examples reviewed via [GitHub’s music-app topic](https://github.com/topics/music-app) illustrate client, plugin, self-hosted, and account-based designs. They are references, not six more tested providers. Some have copyleft or conflicting license declarations; no third-party code or executable plugin is imported. An app code license never grants standalone rights to the audio it can play. Do not add login-dependent clients, video-audio extraction, or arbitrary addon downloads to meet a provider target. An independently reviewed catalog needs first-party evidence for account/key requirements and a real authorized recording passing in-app playback.

## In-app streaming architecture review — 2026-12-11

- [Audius skill](https://github.com/AudiusProject/apps/blob/main/packages/web/public/skill.md) and [examples](https://github.com/AudiusProject/apps/tree/main/packages/web/examples): separate catalog lookup from resolving a playable track ID. Honor the per-track availability controls and terms. Audius is already counted above; these resources are not another catalog.
- [Cadence provider interface](https://github.com/dCataliNN/cadence/blob/main/src/providers/types.ts), [registry](https://github.com/dCataliNN/cadence/blob/main/src/providers/registry.ts) and [player](https://github.com/dCataliNN/cadence/blob/main/src/lib/playback/engine.ts): useful boundaries between provider capabilities, provider errors, the queue, and playback. The direct provider is Audius, not a second catalog. No Cadence code or data was copied.
- [Finamp](https://github.com/finamp-app/finamp#is-finamp-legal) and [OpenSubsonic stream endpoint](https://opensubsonic.github.io/docs/endpoints/stream/): owner-supplied media architecture, not a provider of recordings or licenses. Not an account-free public playback source.

The [original Tabola Bale](https://music.apple.com/us/album/tabola-bale-single/6767536021) and [DJ Papa release](https://music.apple.com/us/album/tabola-bale-feat-jacson-zeran-juan-reza-diva-aurel/6783803030) are distinct commercial recordings credited to Silet Open Up. [Teh Hijau](https://music.apple.com/us/album/teh-hijau-single/6784585100) is credited to TulusCompany. These links establish identity only. For these three exact recordings no audio source was verified that licenses free, account-free, native playback in Velora. Do not add those releases as playable results, substitute a same-title recording, extract audio from a video player, or treat an API key as a license. Admission requires the exact recording and rights evidence for the intended territories and playback model, then a real native Android playback test of the approved audio. A user-supplied lawfully obtained local file remains separate from catalog availability.
