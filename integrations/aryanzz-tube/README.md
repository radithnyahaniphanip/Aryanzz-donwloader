# ARYANZZ Tube

An original Android video workspace with ARYANZZ branding, the official YouTube Data API v3, Google authorization, and the official YouTube embedded player.

## Prototype features
- Native ARYANZZ home, discovery, saved-library, personalization studio, and profile screens.
- A redesigned native home feed with a featured video, topic chips, a two-column thumbnail grid, and manual search.
- Local saved videos, private notes, and a persistent 50-item watch history.
- A dedicated full-screen player using the official YouTube IFrame Player API, with Android Picture-in-Picture while an eligible embedded video is actively playing.
- Native Donghua catalogue and episode screens, opened from the central settings hub; the bottom navigation contains only Beranda.
- Google/YouTube authorization using the official Google authorization flow and the read-only `youtube.readonly` scope.
- Fresh `madeForKids` and `embeddable` status checks before every embedded playback session; child-directed or non-embeddable videos show an in-app unavailable state, and playback errors never redirect to an external browser/app.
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

## Anime & Donghua source portal

- The bottom navigation contains only **Beranda**. Anime, Donghua, Channel, Profil, Koleksi, Pengaturan, Jadwal, and Nobar remain available from the central settings hub.
- Anime and Donghua are separate catalogue filters. Metadata, title search, synopsis, genres, season year, episode counts, and cover artwork are loaded from the public AniList GraphQL API. Anime entries are filtered to Japan (JP); Donghua entries are filtered to China (CN). Catalogue pages refresh through the Worker without a new APK build.
- Artwork is served from AniList image hosts. Artwork and series characters remain the property of their respective rights holders; ARYANZZ does not remove ownership marks, watermarks, copyright notices, or licensing restrictions.
- Episode discovery is restricted to verified distributor channels configured in the Worker: Muse Asia, Muse Indonesia, Ani-One Asia, Made By Bilibili, YOUKU Animation, iQIYI Animation, and Tencent Video Animation. The Worker uses the server-side YOUTUBE_API_KEY secret to search these channels, then checks that a video is public, embeddable, and not blocked in Indonesia. Trailers, previews, openings, short clips, and member-only titles are excluded from the episode list.
- Official YouTube episodes open directly inside ARYANZZ Tube through the official YouTube IFrame Player API. If a title has no public episode that can be embedded in Indonesia, the app shows the official provider/channel links instead of inventing a playable source.
- AniList streaming links are limited to recognized provider domains such as Bilibili, iQIYI, WeTV, YOUKU, Crunchyroll, Netflix, and other supported services. These pages open in the app's restricted provider WebView; playback, account requirements, region availability, DRM, and subscriptions remain controlled by the provider.
- The legacy third-party server scraper and Anichin source path are disabled. ARYANZZ does not extract protected media URLs, proxy or download episode media, bypass DRM, remove provider branding, or circumvent access controls. The official provider's own player remains responsible for playback and may show its own branding or advertising.
- Configure the Cloudflare Worker secret YOUTUBE_API_KEY for server-side YouTube Data API access. Do not place this key in the Android APK. If the secret is unavailable, metadata and official provider links still work, but automatic discovery of embeddable episode videos is unavailable.
- Before publishing, verify catalogue search, Anime/Donghua switching, poster loading, official episode eligibility, actual YouTube playback, provider WebView fallback, and schedule cards on a physical Android device. YouTube and streaming-provider availability can change by region and licensing window.

## YouTube platform limitations
YouTube playback uses the official YouTube IFrame Player API. YouTube may display its own advertising and player controls. The app supports Android Picture-in-Picture for an actively playing embedded video when the device and player permit it. It does not remove/block YouTube ads, download/cache YouTube audiovisual content, or promise YouTube background-audio playback; those behaviors remain governed by YouTube and its official player. Local saved videos, private notes, and watch history are stored on-device. The project uses original ARYANZZ navigation and visual design rather than copying GoTube or YouTube artwork.

ARYANZZ Tube is an independent application and is not an official YouTube or Google product.


## In-app updates
- The app checks `/api/tube/update` on launch and offers an update when a newer signed production release exists.
- A user can also check manually from the profile screen. The app downloads the APK privately, verifies the SHA-256 digest when GitHub publishes one, and opens Android's package installer.
- Android still requires the user to allow installation from ARYANZZ Tube and confirm the update. Silent installation is not available to ordinary sideloaded apps.
- Automatic release publishing runs only on `main` and only when all four stable signing secrets are configured. The same private signing key must be used for every release so Android can update the installed app without uninstalling it.
- Builds made with the temporary CI debug key are preview-only; they are not published to the in-app update feed. Configure the four signing secrets before installing the production build if you want future in-place updates.


The public App Center page is intentionally minimal: the Aryanzz Tube title, one short description, and the APK download link. The app is built separately from the production downloader website.


## ARYANZZ Tube release safety and Google authorization

- Native search uses the public ARYANZZ Worker endpoint `POST /api/search`, so browsing and keyword search do not require a Google login or an API key embedded in the APK.
- Google authorization still uses the official Android authorization flow and the read-only `youtube.readonly` scope. In Google Cloud Console, register an **Android OAuth client** for package `app.aryanzz.tube` and the SHA-1 printed by the latest stable-signing workflow. The current stable build reported SHA-1: `E0:38:E0:2C:0C:DC:B4:E1:D6:F8:FB:F1:BA:B8:5F:C0:6F:30:B0:28`. If the signing key is rotated, register the new fingerprint instead. If the OAuth consent screen is in Testing, add the Google account used for testing as a test user.
- A Google authorization error with status code 10 means the Android OAuth client configuration does not match the installed package/signing certificate; the app now reports this explicitly.
- The APK is checked for its allowed permissions and signature. The only active permissions are internet access and `REQUEST_INSTALL_PACKAGES`, which is used only for the user's explicitly confirmed in-app update. The app does not silently install APKs, disable Play Protect, or hide security warnings.
- If Play Protect identifies a build as harmful, do not tell users to bypass the warning. Review the APK, dependencies, permissions, privacy behavior, and package integrity first; if the classification is erroneous, submit a Play Protect appeal.
- Main-branch production builds now require the stable signing key. Public release publication is withheld if hosted Android emulator QA fails; the build artifact remains available for a separate physical-device check.
