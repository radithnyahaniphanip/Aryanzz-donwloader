import fs from "node:fs";
import assert from "node:assert/strict";

const root = "integrations/aryanzz-tube/";
const manifest = fs.readFileSync(root + "app/src/main/AndroidManifest.xml", "utf8");
const gradle = fs.readFileSync(root + "app/build.gradle", "utf8");
const app = fs.readFileSync(root + "app/src/main/java/app/aryanzz/tube/MainActivity.java", "utf8");
const readme = fs.readFileSync(root + "README.md", "utf8");

const declared = [...manifest.matchAll(/<uses-permission\\b([^>]*)\\/?>/g)]
  .map(match => match[1])
  .filter(attrs => !/tools:node="remove"/.test(attrs))
  .map(attrs => attrs.match(/android:name="([^"]+)"/)?.[1])
  .filter(Boolean);
assert.deepEqual(declared, ["android.permission.INTERNET"], "Only normal INTERNET permission may remain in the merged app manifest");
assert.match(gradle, /applicationId "app\\.aryanzz\\.tube"/);
assert.match(gradle, /YOUTUBE_API_KEY/);
assert.match(gradle, /play-services-auth:22\\.0\\.0/);
assert.match(gradle, /androidx\\.activity:activity:1\\.10\\.1/);
assert.match(app, /https:\\/\\/www\\.googleapis\\.com\\/youtube\\/v3\\/search/);
assert.match(app, /https:\\/\\/www\\.googleapis\\.com\\/youtube\\/v3\\/videos/);
assert.match(app, /https:\\/\\/www\\.googleapis\\.com\\/youtube\\/v3\\/channels\\?part=snippet&mine=true/);
assert.match(app, /https:\\/\\/www\\.youtube\\.com\\/embed\\//);
assert.match(app, /youtube\\.readonly/);
assert.match(app, /AuthorizationClient/);
assert.match(app, /RevokeAccessRequest/);
assert.match(app, /ACTION_OPEN_DOCUMENT/);
for (const setting of ["theme", "background", "accent", "avatar_frame", "avatar_uri"]) {
  assert.ok(app.includes('"' + setting + '"'), "Missing personalization setting: " + setting);
}
assert.match(app, /saved_videos/);
assert.match(readme, /does not remove or block YouTube ads/i);
assert.match(readme, /does not request or store the user's Google password/i);
console.log("ARYANZZ Tube source, privacy, API, playback, login, and personalization smoke checks passed.");
