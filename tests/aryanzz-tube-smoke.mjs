import fs from "node:fs";
import assert from "node:assert/strict";

const root = "integrations/aryanzz-tube/";
const manifest = fs.readFileSync(root + "app/src/main/AndroidManifest.xml", "utf8");
const gradle = fs.readFileSync(root + "app/build.gradle", "utf8");
const app = fs.readFileSync(root + "app/src/main/java/app/aryanzz/tube/MainActivity.java", "utf8");
const readme = fs.readFileSync(root + "README.md", "utf8");
const workflow = fs.readFileSync(".github/workflows/aryanzz-tube-android.yml", "utf8");
const privacy = fs.readFileSync("public/aryanzz-tube-privacy.html", "utf8");

const permissionTags = manifest.split("<uses-permission").slice(1).map(part => part.split(">")[0]);
const activePermissions = permissionTags
  .filter(attrs => !attrs.includes('tools:node="remove"'))
  .map(attrs => attrs.match(/android:name="([^"]+)"/)?.[1])
  .filter(Boolean);
assert.deepEqual(activePermissions, ["android.permission.INTERNET"], "Only normal INTERNET permission may remain in the app manifest");

for (const expected of [
  'applicationId "app.aryanzz.tube"',
  "YOUTUBE_API_KEY",
  'play-services-auth:22.0.0',
  'androidx.activity:activity:1.10.1'
]) assert.ok(gradle.includes(expected), "Missing Gradle setting: " + expected);

for (const expected of [
  "https://www.googleapis.com/youtube/v3/search",
  "https://www.googleapis.com/youtube/v3/videos",
  "https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true",
  "https://www.youtube.com/embed/",
  "youtube.readonly",
  "AuthorizationClient",
  "RevokeAccessRequest",
  "ACTION_OPEN_DOCUMENT",
  "saved_videos",
  "editPrivateNote",
  "Catatan pribadi",
  "loadVideoStatuses",
  "madeForKids",
  "autoplay=0",
  "setMediaPlaybackRequiresUserGesture(true)",
  "status.has(\"madeForKids\") && status.has(\"embeddable\")",
  "setAllowFileAccess(false)",
  "setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW)"
]) assert.ok(app.includes(expected), "Missing app feature: " + expected);

for (const setting of ["theme", "background", "accent", "avatar_frame", "avatar_uri",
  "accent_hex", "background_hex", "surface_hex", "design_border_style", "design_border_color",
  "design_border_width", "design_radius", "design_bg_style", "design_bg_a", "design_bg_b",
  "design_effect", "design_speed_tenths", "design_intensity", "motion_enabled", "design_enabled"]) {
  assert.ok(app.includes('"' + setting + '"'), "Missing personalization setting: " + setting);
}
assert.ok(readme.toLowerCase().includes("does not remove/block"));
assert.ok(readme.toLowerCase().includes("no google password is collected or stored"));
assert.ok(readme.includes("any key embedded in an APK can be extracted"));
assert.ok(!workflow.includes("secrets.YOUTUBE_DATA_API_KEY"), "CI must not embed the YouTube API key in a distributed APK");
assert.ok(!workflow.includes("YOUTUBE_API_KEY:"), "CI must not pass a secret API key into BuildConfig");
assert.ok(workflow.includes("ARYANZZ_ANDROID_KEYSTORE_BASE64") && workflow.includes("assembleRelease") && workflow.includes("assembleDebug"), "CI must support stable release signing with a debug fallback");
assert.ok(workflow.includes("build-artifacts/aryanzz-tube.apk"), "CI must stage the selected APK at a stable artifact path");
assert.ok(readme.includes("ARYANZZ_ANDROID_KEYSTORE_PASSWORD") && readme.includes("fallback CI debug key"), "Signing instructions must explain stable OAuth fingerprints");
assert.ok(workflow.includes("ARYANZZ_ANDROID_KEYSTORE_BASE64") && workflow.includes("assembleRelease") && workflow.includes("assembleDebug"), "CI must support stable release signing with a debug fallback");
assert.ok(workflow.includes("build-artifacts/aryanzz-tube.apk"), "CI must stage the selected APK at a stable artifact path");
assert.ok(readme.includes("ARYANZZ_ANDROID_KEYSTORE_PASSWORD") && readme.includes("fallback CI debug key"), "Signing instructions must explain stable OAuth fingerprints");
assert.ok(privacy.includes("youtube.readonly"), "Privacy policy must disclose the requested YouTube OAuth scope");
assert.ok(privacy.includes("Foto avatar dan catatan pribadi tidak diunggah ke server ARYANZZ"));
for (const feature of [
  'addNavItem("studio", "✦", "Studio")',
  'private void showStudio()',
  'Studio Personalisasi',
  'Advanced Design Studio',
  'studioPresetButton("Midnight"',
  'studioPresetButton("Ocean"',
  'studioPresetButton("Violet"',
  'studioPresetButton("Emerald"',
  'private void chooseStudioColor',
  'private void applyStudioAppearance()',
  'StudioBackgroundDrawable',
  'design_border_style',
  'design_bg_style',
  'design_effect',
  'putBoolean("design_enabled", true)'
]) assert.ok(app.includes(feature), "Missing native personalization studio feature: " + feature);
assert.ok(!app.includes("loadUrl(\"https://aryanzz-donwloader.aryanz.workers.dev/youtube-app.html"), "The native personalization studio must not be a website wrapper");
assert.ok(app.includes("requestJson(url, token)"), "OAuth token must be used for YouTube API requests when no API key is configured");
assert.ok(app.includes("homeVideos") && app.includes("searchLoading") && app.includes("homeLoading"), "Home feed and search state must remain independent");
const appCenter = fs.readFileSync("public/youtube-app.html", "utf8");
assert.ok(appCenter.includes("ARYANZZ Tube") && appCenter.toLowerCase().includes("pemutar resmi"), "App Center must describe the original ARYANZZ Tube app");
assert.ok(!appCenter.includes("LibreTube"), "App Center must no longer advertise a third-party LibreTube APK");
console.log("ARYANZZ Tube source, privacy, API, playback, login, and native personalization studio smoke checks passed.");
