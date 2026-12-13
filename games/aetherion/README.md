# AETHERION — Android MOBA

Aetherion is a separate Godot Android MOBA project. It is isolated from the Aryanzz Downloader application and does not alter the downloader app's entry points, dependencies or runtime.

## Source milestone

- Version: v0.9.0
- Engine: Godot 4.x / GDScript
- Orientation: landscape
- Android ABIs: arm64-v8a and armeabi-v7a
- Heroes: 890 records with 4,450 named ability records
- Match: offline 5v5 with local bots, three lanes, towers, jungle objectives, minions, gold, XP and minimap
- Other systems: draft bans, role builds, emblems, talents, equipment shop, mastery, practice queue, bot difficulty, graphics presets, left-handed controls and HUD scaling

## Current integration status

- Android debug APK workflow: `.github/workflows/aetherion-android.yml`.
- `restore-source.sh` reconstructs the source project from numbered archive parts under `games/aetherion/source/`.
- The restore script verifies the reconstructed archive with SHA-256 before extraction.
- The required upload path is `games/aetherion/source/aetherion-source.tar.xz`. The expected source archive SHA-256 is `c556787b35a3c13363012e0faa5952ce394845f2c8f0fae31d308c034109cf3f`.
- The source archive has **not yet been committed to this repository**. The workflow is configured to run automatically when the single archive file arrives, or manually through workflow dispatch.
- A successful source restore and six static validators were reproduced locally. Godot import, Android export, APK signature verification and device installation remain unverified.
- No installable APK is currently available.

## Important limitations

This is an offline source prototype, not a production MOBA and not equivalent to Mobile Legends. Live human matchmaking, authoritative online 5v5 servers, ranked, reconnect, anti-cheat, cloud accounts, production character models/animation/VFX/SFX and Play Store release are not complete. The local practice queue fills matches with bots; it is not online matchmaking. The lobby cosmetic shop is a preview and does not process real-money purchases.

The 890 hero profiles are generated starter content with individual stats and ability records, but the runtime uses shared mechanic resolvers. They are not 890 individually authored, professionally balanced hero kits.

## Android build pipeline

After the source archive parts are committed, GitHub Actions will:
1. Reconstruct and checksum-verify the Godot project.
2. Run roster, loadout, integration, v0.8, v0.9 and release metadata validators.
3. Install Godot 4.8, matching export templates, Java 17 and Android SDK components.
4. Import the project headlessly and export a debug APK.
5. Verify the APK signature and publish the APK as a 14-day workflow artifact.

A debug APK is for testing only. A Play Store release requires a publisher-controlled signing key and a separate signed AAB release pipeline.
