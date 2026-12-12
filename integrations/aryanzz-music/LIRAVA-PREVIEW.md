# Velora Lirava Preview

Feature reference: [Lirava](https://github.com/Evan1238/Lirava), MIT, copyright (c) 2026 vanxx. This preview is an independent Java/Media3 implementation inspired by Lirava's documented ten-band DSP and stereo width, not a fork of its Kotlin/Compose application. No upstream source, branding assets, credentials, playback resolvers or APK were copied.

## Changes

- Dark neutral surfaces, red accent and sans-serif defaults for the Lirava preview only.
- Opt-in software PCM equalizer: 31, 62, 125, 250, 500, 1000, 2000, 4000, 8000 and 16000 Hz, +/-12 dB. Stereo width 0–200%, only on two-channel PCM.
- Estimated cascade headroom, output clamp and short transition ramp. Flat or disabled DSP passes PCM unchanged through this processor. Existing lyrics capture precedes DSP.
- Controls appear in the existing Audio settings, no new top-level tab. Legacy device effects and preferences are retained outside this preview.
- Existing source authorization, provider routing, local library, queue, lyrics and playback recovery remain unchanged.

## Build and verification

```sh
cd integrations/aryanzz-music
gradle --no-daemon :app:testDebugUnitTest :app:assembleDebug -PveloraStandalone=true -PveloraPreview=true -PveloraPreviewLirava=true
```

Package: `app.aryanzz.velora.preview.lirava`. Debug QA only. Separate application storage; no replacement or migration of existing Velora or Tube installations. The build workflow verifies package, label, APK signature and absence of legacy installer permission.

The DSP tests cover bounded/immutable settings, exact neutral bypass, stereo mono fold-down, channel isolation, finite boosted output, a 1 kHz cut and low-sample-rate stability. Actual device playback, latency, audio quality and UI screenshots still require verification.

## Not included

Lirava's desktop application, Link Sync, USB DAC routing, 24/32-bit bit-perfect guarantees, SoundCheck normalization, vocal attenuation, story poster exporter, online catalogue resolvers, and full Compose redesign are not implemented. No provider restrictions or DRM are bypassed. PCM passthrough/offload paths may skip DSP. No Cloudflare or Railway configuration changes.
