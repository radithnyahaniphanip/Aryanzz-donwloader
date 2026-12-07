import assert from "node:assert/strict";
import { createHash } from "node:crypto";

const repository = "radithnyahaniphanip/Aryanzz-donwloader";
const releasesUrl = "https://api.github.com/repos/" + repository + "/releases?per_page=20";
const tagPrefix = "aryanzz-music-";
const maxApkBytes = 120 * 1024 * 1024;
const githubToken = String(process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "").trim();

async function request(url, options = {}) {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(url, {
        ...options,
        redirect: "follow",
        signal: AbortSignal.timeout(20000),
        headers: {
          "User-Agent": "ARYANZZMusic-UpdateChannel-QA/1.0",
          accept: "application/vnd.github+json",
          ...(githubToken ? { authorization: "Bearer " + githubToken } : {}),
          ...(options.headers || {})
        }
      });
      if (response.ok) return response;
      lastError = new Error("HTTP " + response.status + " for " + url);
    } catch (error) {
      lastError = error;
    }
    if (attempt < 3) await new Promise(resolve => setTimeout(resolve, attempt * 1200));
  }
  throw lastError || new Error("Update-channel request failed.");
}

const releasesResponse = await request(releasesUrl);
const releases = await releasesResponse.json();
assert.ok(Array.isArray(releases), "GitHub releases API must return an array.");

const candidates = releases.filter(release =>
  release && !release.draft && !release.prerelease &&
  String(release.tag_name || "").startsWith(tagPrefix)
);
assert.ok(candidates.length > 0, "At least one published ARYANZZ Music release must exist.");

const release = candidates[0];
assert.ok(release, "The latest published ARYANZZ Music release must exist.");

const assets = Array.isArray(release.assets) ? release.assets : [];
const manifestAsset = assets.find(asset => asset.name === "aryanzz-music-update.json");
const apkAsset = assets.find(asset => asset.name === "aryanzz-music.apk");
assert.ok(manifestAsset && apkAsset,
  "The newest published Music release must include both its APK and update manifest.");
const manifestResponse = await request(manifestAsset.browser_download_url);
const manifest = await manifestResponse.json();

assert.equal(manifest.ok, true, "Update manifest must explicitly be valid.");
assert.equal(manifest.product, "music", "Tube and Music update channels must remain separate.");
assert.ok(Number.isSafeInteger(manifest.versionCode) && manifest.versionCode >= 200000);
assert.ok(String(manifest.versionName || "").startsWith("2.0."));
assert.equal(release.tag_name, tagPrefix + manifest.versionCode);
assert.equal(
  manifest.apkUrl,
  "https://github.com/" + repository + "/releases/download/" + release.tag_name + "/aryanzz-music.apk",
  "Manifest APK URL must point to the APK asset from the same release."
);
assert.equal(manifest.apkUrl, apkAsset.browser_download_url);
assert.match(String(manifest.sha256 || ""), /^[a-f0-9]{64}$/);
assert.ok(apkAsset.size > 1000000 && apkAsset.size <= maxApkBytes);

const apkResponse = await request(manifest.apkUrl, {
  headers: { accept: "application/vnd.android.package-archive" }
});
const digest = createHash("sha256");
let size = 0;
let signature = Buffer.alloc(0);
for await (const chunk of apkResponse.body) {
  const bytes = Buffer.from(chunk);
  size += bytes.length;
  if (size > maxApkBytes) throw new Error("Published Music APK exceeds the updater's size limit.");
  if (signature.length < 4) signature = Buffer.concat([signature, bytes]).subarray(0, 4);
  digest.update(bytes);
}
assert.equal(size, apkAsset.size, "Downloaded APK size must match GitHub release metadata.");
assert.equal(signature.toString("hex"), "504b0304", "Published APK must be a valid ZIP/APK container.");
assert.equal(digest.digest("hex"), manifest.sha256, "Published APK must match the manifest SHA-256.");

console.log(
  "PASS ARYANZZ Music update channel:",
  manifest.versionName,
  "(versionCode " + manifest.versionCode + "), APK size " + size + " bytes, SHA-256 verified."
);
