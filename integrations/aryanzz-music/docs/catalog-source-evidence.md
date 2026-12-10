# Catalog source evidence

This is an offline maintainer checklist, not an app provider registry or a source of playback URLs. For the exact signed Velora Preview Katalog 2.0.3 APK, Android 13 QA found and started one licensed recording from each of four direct sources without asking the listener to sign in or supply a key. A passing sample is not permission or proof for every track in a catalog. Sources may change or go offline. Exact jobs, APK identity and limits are in `catalog-source-evidence.json`.

```sh
node integrations/aryanzz-music/scripts/velora-source-evidence.mjs
node --test integrations/aryanzz-music/scripts/velora-source-evidence.test.mjs
```

Openverse is discovery only. Examples reviewed via [GitHub’s music-app topic](https://github.com/topics/music-app) illustrate client, plugin, self-hosted, and account-based designs. They are references, not six more tested providers. Some have copyleft or conflicting license declarations; no third-party code or executable plugin is imported. An app code license never grants standalone rights to the audio it can play. Do not add login-dependent clients, video-audio extraction, or arbitrary addon downloads to meet a provider target. An independently reviewed catalog needs first-party evidence for account/key requirements and a real authorized recording passing in-app playback.
