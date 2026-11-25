# ARYANZZ Tube

An original Android video workspace with ARYANZZ branding, the official YouTube Data API v3, Google authorization, and the official YouTube embedded player.

## Prototype features
- Native ARYANZZ home, discovery, saved-library, personalization studio, and profile screens.
- Popular videos for Indonesia and manual video search.
- Google/YouTube authorization using the official Google authorization flow and the read-only `youtube.readonly` scope.
- Fresh `madeForKids` and `embeddable` status checks before every embedded playback session; if status cannot be verified or the video is child-directed, the app offers to open it in the official YouTube app/browser.
- No autoplay; playback begins only through the official YouTube player controls.
- Saved video metadata and private notes stored locally on the device.
- A dedicated native **Studio** tab, not a WebView or static mockup: Color Studio presets (Midnight, Ocean, Violet, Emerald), custom HEX colors for accent/background/panels, and a live preview.
- Native Advanced Design Studio controls for border style/color/width, corner radius, background patterns (gradient, solid, aurora, grid, dots, glass, animated), motion effects, animation speed/intensity, and animation toggle.
- Studio settings persist locally and apply to the actual native app screens. Profile avatar selection and avatar-frame customization are also available inside the Studio.
- The app declares `INTERNET` and `REQUEST_INSTALL_PACKAGES`; the latter is used only to hand a user-approved APK update to Android's installer. No camera, microphone, contacts, location, or broad shared-storage permission is requested. Avatar selection uses Android's system document picker.
- No Google password is collected or stored.

## Google Cloud configuration
1. Create/select a Google Cloud project and enable **YouTube Data API v3**.
2. The shared CI APK is intentionally built without an embedded API key. Users can search and load popular videos after granting the read-only YouTube scope. For local development only, an API key may be passed with Gradle property `YOUTUBE_API_KEY`; any key embedded in an APK can be extracted, so do not distribute builds containing a personal/unrestricted key. For a public release, use OAuth or a server-side proxy with strict quota and abuse controls.
3. For a repeatable release signature, create a private upload keystore outside the repository and add GitHub repository secrets named `ARYANZZ_ANDROID_KEYSTORE_BASE64`, `ARYANZZ_ANDROID_KEYSTORE_PASSWORD`, `ARYANZZ_ANDROID_KEY_ALIAS`, and `ARYANZZ_ANDROID_KEY_PASSWORD`. Example keystore creation: `keytool -genkeypair -v -keystore aryanzz-upload.jks -alias aryanzz-upload -keyalg RSA -keysize 4096 -validity 10000`. Encode the file as Base64 (`base64 -w0 aryanzz-upload.jks`) and store that output in the first secret. Never commit the keystore or passwords. With all four secrets present, CI creates a signed release APK; without them it creates a temporary debug APK.
4. Register an Android OAuth client for package `app.aryanzz.tube` using the SHA-1 signing-certificate fingerprint printed by the Android build workflow. Use the stable release key's SHA-1 for production. The fallback CI debug key is generated on a fresh runner and its fingerprint may change between runs.
5. Complete the OAuth consent-screen branding, set the app homepage to `https://aryanzz-donwloader.aryanz.workers.dev/youtube-app.html`, set the privacy policy to `https://aryanzz-donwloader.aryanz.workers.dev/aryanzz-tube-privacy.html`, and complete any required verification steps. The user sees Google's own account/consent screen when connecting YouTube.

## Build
```bash
gradle -p integrations/aryanzz-tube --no-daemon :app:assembleDebug
```

The GitHub Actions workflow builds an installable APK and publishes it as a 14-day workflow artifact. With stable signing secrets it builds a signed release APK; otherwise it builds a temporary debug APK for testing.

## YouTube platform limitations
Video playback uses the official YouTube embedded player. YouTube may display its own advertising and player controls. This app does not remove/block those ads, download/cache YouTube audiovisual content, provide offline playback, or play YouTube audio in the background. The project adds original ARYANZZ navigation, local saved lists, and device-side personalization rather than copying YouTube's UI.

ARYANZZ Tube is an independent application and is not an official YouTube or Google product.


## In-app updates
- The app checks `/api/tube/update` on launch and offers an update when a newer signed production release exists.
- A user can also check manually from the profile screen. The app downloads the APK privately, verifies the SHA-256 digest when GitHub publishes one, and opens Android's package installer.
- Android still requires the user to allow installation from ARYANZZ Tube and confirm the update. Silent installation is not available to ordinary sideloaded apps.
- Automatic release publishing runs only on `main` and only when all four stable signing secrets are configured. The same private signing key must be used for every release so Android can update the installed app without uninstalling it.
- Builds made with the temporary CI debug key are preview-only; they are not published to the in-app update feed. Configure the four signing secrets before installing the production build if you want future in-place updates.


The public App Center page is intentionally minimal: the Aryanzz Tube title, one short description, and the APK download link. The app is built separately from the production downloader website.
