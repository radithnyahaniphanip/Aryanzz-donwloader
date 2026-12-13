# AETHERION — Android MOBA

This is a separate Godot Android MOBA project area inside the Aryanzz Downloader repository. It does not alter the downloader app's source entry points, dependencies or runtime.

## Current integration status
- A dedicated Android debug APK GitHub Actions workflow is installed at `.github/workflows/aetherion-android.yml`.
- `restore-source.sh` reconstructs the project from the compressed source parts under `games/aetherion/source/`.
- The source archive parts have **not yet been uploaded**. Until those parts are present, the workflow cannot restore or build Aetherion.
- No APK is committed to the repository. After source upload, GitHub Actions will export a debug APK and publish it as a downloadable workflow artifact.

## Source milestone to import
The local source package is Aetherion v0.9.0, Godot 4.x, Android landscape, arm64 + armeabi-v7a. It contains the 890-hero roster, hero ability records, lobby, shop, offline bot battle, draft, emblems, loadouts, touch controls, validators and Android export preset.

## Important limitations
This is an offline source prototype, not a production MOBA. Live human matchmaking, authoritative online 5v5 servers, ranked, reconnect, anti-cheat, production character art/animation and Play Store release are not complete. The debug APK workflow is a build path, not proof of a successful APK; a successful Actions run and APK signature verification are required before calling it installable.
