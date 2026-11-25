# ARYANZZ Tube

An original Android video workspace with ARYANZZ branding, the official YouTube Data API v3, Google authorization, and the official YouTube embedded player.

## Prototype features
- Native ARYANZZ home, discovery, saved-library, and profile screens.
- Popular videos for Indonesia and manual video search.
- Google/YouTube authorization using the official Google authorization flow and the read-only `youtube.readonly` scope.
- Fresh `madeForKids` and `embeddable` status checks before every embedded playback session; if status cannot be verified or the video is child-directed, the app offers to open it in the official YouTube app/browser.
- No autoplay; playback begins only through the official YouTube player controls.
- Saved video metadata and private notes stored locally on the device.
- Local profile avatar, avatar frames, dark/AMOLED/light themes, background presets, and accent colors.
- Only `INTERNET` is declared as an app permission. No camera, microphone, contacts, location, or broad shared-storage permission is requested. Avatar selection uses Android's system document picker.
- No Google password is collected or stored.

## Google Cloud configuration
1. Create/select a Google Cloud project and enable **YouTube Data API v3**.
2. The shared CI APK is intentionally built without an embedded API key. Users can search and load popular videos after granting the read-only YouTube scope. For local development only, an API key may be passed with Gradle property `YOUTUBE_API_KEY`; any key embedded in an APK can be extracted, so do not distribute builds containing a personal/unrestricted key. For a public release, use OAuth or a server-side proxy with strict quota and abuse controls.
3. Register an Android OAuth client for package `app.aryanzz.tube` using the SHA-1 signing-certificate fingerprint printed by the Android build workflow.
4. Complete the OAuth consent-screen branding, set the app homepage to `https://aryanzz-donwloader.aryanz.workers.dev/youtube-app.html`, set the privacy policy to `https://aryanzz-donwloader.aryanz.workers.dev/aryanzz-tube-privacy.html`, and complete any required verification steps. The user sees Google's own account/consent screen when connecting YouTube.

## Build
```bash
gradle -p integrations/aryanzz-tube --no-daemon :app:assembleDebug
```

The GitHub Actions workflow builds an installable debug APK and publishes it as a 14-day workflow artifact. Debug builds are for testing, not a permanent Play Store signing identity.

## YouTube platform limitations
Video playback uses the official YouTube embedded player. YouTube may display its own advertising and player controls. This app does not remove/block those ads, download/cache YouTube audiovisual content, provide offline playback, or play YouTube audio in the background. The project adds original ARYANZZ navigation, local saved lists, and device-side personalization rather than copying YouTube's UI.

ARYANZZ Tube is an independent application and is not an official YouTube or Google product.
