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

try {
  const tags = { music: "aryanzz-music-200321", tube: "aryanzz-tube-1109" };
  function release(product) {
    const name = "aryanzz-" + product + ".apk";
    return {
      tag_name: tags[product],
      assets: [{ name, browser_download_url: "https://github.com/" + repo + "/releases/download/" + tags[product] + "/" + name,
        digest: "sha256:" + digest }]
    };
  }
  const endpoints = {
    latestApi: "https://api.github.com/repos/" + repo + "/releases/latest",
    latestPage: "https://github.com/" + repo + "/releases/latest",
    feed: "https://github.com/" + repo + "/releases.atom",
    tagged: "https://api.github.com/repos/" + repo + "/releases/tags/"
  };
  for (const [product, globalLatest, feedProducts, expectedAvailable] of [
    ["tube", "music", ["music", "tube"], true],
    ["music", "tube", ["tube", "music"], true],
    ["tube", "music", ["music"], false],
    ["music", "tube", ["tube"], false]
  ]) {
    const taggedFetches = [];
    globalThis.fetch = async input => {
      const url = input instanceof Request ? input.url : String(input);
      if (url === endpoints.latestApi) return Response.json(release(globalLatest));
      if (url === endpoints.latestPage) return new Response("<a>" + tags[globalLatest] + "</a>");
      if (url === endpoints.feed) {
        return new Response("<feed>" + feedProducts.map(item =>
          "<entry><id>tag:github.com,2008:Repository/1441039135/" + tags[item] + "</id></entry>").join("") + "</feed>");
      }
      if (url.startsWith(endpoints.tagged)) {
        taggedFetches.push(url.slice(endpoints.tagged.length));
        const match = Object.keys(tags).find(item => url === endpoints.tagged + tags[item]);
        if (match) return Response.json(release(match));
      }
      throw new Error("Unexpected mocked GitHub URL: " + url);
    };
    const requestPath = "/api/tube/update" + (product === "music" ? "?product=music" : "");
    const response = await worker.fetch(new Request(origin + requestPath), { ...env, ARYANZZ_MUSIC_PUBLIC_RELEASE: "true" });
    const manifest = await response.json();
    assert.equal(manifest.product, product);
    assert.equal(manifest.available, expectedAvailable, product + " must not depend on the repository-global latest product");
    assert.deepEqual(taggedFetches, expectedAvailable ? [tags[product]] : [], "Only the requested product may be looked up");
    if (expectedAvailable) {
      assert.equal(manifest.apkUrl, release(product).assets[0].browser_download_url);
      assert.equal(manifest.sha256, digest);
    } else {
      assert.equal(manifest.reason, "no_stable_release");
    }
  }
} finally {
  globalThis.fetch = previousFetch;
}
console.log("Mixed GitHub release feed isolation PASS.");
