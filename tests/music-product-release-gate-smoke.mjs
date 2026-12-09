import assert from "node:assert/strict";
import worker from "../src/index.js";

// Regression: ARYANZZ Tube can be public while ARYANZZ Music remains private.
// The shared legacy route prefix must never let Tube's flag unlock Music.
const env = {
  ARYANZZ_TUBE_PUBLIC_RELEASE: "true",
  ARYANZZ_TUBE_MIN_PUBLIC_VERSION: "1103",
  ARYANZZ_MUSIC_PUBLIC_RELEASE: "false",
  ARYANZZ_MUSIC_MIN_PUBLIC_VERSION: "200000"
};
const origin = "https://aryanzz.example";
async function request(path, method = "GET") {
  return worker.fetch(new Request(origin + path, { method }), env);
}

const update = await request("/api/tube/update?product=music");
assert.equal(update.status, 200);
const updateBody = await update.json();
assert.equal(updateBody.available, false);
assert.equal(updateBody.reason, "private_development");
assert.equal(updateBody.product, "music");

const updateHead = await request("/api/tube/update?product=music", "HEAD");
assert.equal(updateHead.status, 200);

const apk = await request("/api/tube/apk?product=music");
assert.equal(apk.status, 404);
const apkBody = await apk.json();
assert.equal(apkBody.available, false);
assert.equal(apkBody.reason, "private_development");
assert.equal(apkBody.product, "music");
assert.equal((await request("/api/tube/apk?product=music", "HEAD")).status, 404);

console.log("ARYANZZ Music independent private-release gate PASS (Tube may remain public).");

const previousFetch = globalThis.fetch;
const digest = "a".repeat(64);
const repo = "radithnyahaniphanip/Aryanzz-donwloader";
try {
  for (const [product, versionCode] of [["music", 200321], ["tube", 1109]]) {
    const tag = "aryanzz-" + product + "-" + versionCode;
    const name = "aryanzz-" + product + ".apk";
    const assetUrl = "https://github.com/" + repo + "/releases/download/" + tag + "/" + name;
    globalThis.fetch = async (input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      if (url === "https://api.github.com/repos/" + repo + "/releases/latest") {
        return Response.json({ tag_name: tag, assets: [{ name, browser_download_url: assetUrl, digest: "sha256:" + digest }] });
      }
      assert.equal(url, assetUrl, "The proxy must fetch the selected product's APK.");
      assert.equal(new Headers(init?.headers).get("range"), "bytes=0-0");
      return new Response(Uint8Array.of(0x50), {
        status: 206,
        headers: { "content-type": "application/octet-stream", "content-range": "bytes 0-0/1000000" }
      });
    };
    const requestPath = product === "music" ? "/api/tube/update?product=music" : "/api/tube/update";
    const releaseEnv = { ...env, ARYANZZ_MUSIC_PUBLIC_RELEASE: "true" }; // Fixture only.
    const response = await worker.fetch(new Request(origin + requestPath), releaseEnv);
    const manifest = await response.json();
    assert.equal(manifest.available, true);
    assert.equal(manifest.product, product);
    assert.equal(manifest.versionCode, versionCode);
    assert.equal(manifest.sha256, digest);
    const download = new URL(manifest.downloadUrl);
    assert.equal(download.origin, origin);
    assert.equal(download.pathname, "/api/tube/apk");
    assert.equal(download.searchParams.get("version"), String(versionCode));
    assert.equal(download.searchParams.get("product"), product === "music" ? "music" : null);
    const head = await worker.fetch(new Request(download, { method: "HEAD" }), releaseEnv);
    assert.equal(head.status, 200);
    assert.equal(head.headers.get("content-disposition"), 'attachment; filename="' + name + '"');
  }
} finally {
  globalThis.fetch = previousFetch;
}
console.log("Pinned Music and legacy Tube update downloads PASS.");
