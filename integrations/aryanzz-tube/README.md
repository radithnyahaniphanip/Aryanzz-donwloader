# ARYANZZ Tube

An original Android video-workspace app built around the official YouTube Data API and YouTube embedded player.

## Current prototype scope
- Original ARYANZZ visual identity and native Android screens.
- Online YouTube video search through the official YouTube Data API v3.
- Google/YouTube account authorization through Google Play services AuthorizationClient, requesting only `youtube.readonly`.
- Personal local library with private notes; saved items remain on this device.
- Official YouTube embedded player for playback.
- Only the Android `INTERNET` permission is requested. No contacts, camera, microphone, location, or shared-storage permission.

## Required Google Cloud setup
1. Create/select a Google Cloud project and enable **YouTube Data API v3**.
2. Create an API key for public search and restrict it to YouTube Data API v3.
3. Register an Android OAuth client for package `app.aryanzz.tube` using the SHA-1 signing-certificate fingerprint printed by the Android build workflow.
4. Keep the OAuth consent screen and privacy-policy information accurate. Request only the YouTube read-only scope used by this prototype.
5. Add the API key as the GitHub Actions secret `YOUTUBE_DATA_API_KEY` (or provide it as Gradle property `YOUTUBE_API_KEY` for a local build).

The app can still be compiled without the API key, but unauthenticated search will show a setup message. Account authorization requires the Android OAuth client to be registered for the app's signing certificate.

## Build
```bash
gradle -p integrations/aryanzz-tube --no-daemon :app:assembleDebug
```

## YouTube platform limitations
Playback is rendered by the official YouTube embedded player. The app does not remove or block YouTube ads, download/cache YouTube audiovisual content, provide offline playback, or play YouTube audio in the background. Those behaviours are restricted by YouTube API policies. The app adds independent value through local video boards, private notes, and a focused personal video workspace.

This is an independent ARYANZZ project, not an official YouTube application. It does not request or store the user's Google password.
