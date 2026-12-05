import assert from "node:assert/strict";

const base = String(process.env.WORKER_URL || "https://aryanzz-donwloader.aryanz.workers.dev").replace(/\/$/, "");
const publicMode = process.env.MUSIC_EXPECT_PUBLIC === "true" || process.env.TUBE_EXPECT_PUBLIC === "true";
async function request(path, method = "GET") {
  return fetch(new URL(path, base), { method, redirect: "manual", cache: "no-store" });
}
function assertLandingRobots(response) {
  const value = response.headers.get("x-robots-tag") || "";
  if (publicMode) {
    assert.match(value, /index/i);
    assert.doesNotMatch(value, /noindex/i, "Production Music landing must be indexable");
  } else {
    assert.match(value, /noindex/i, "Preview Music landing must remain noindex");
  }
}

const home = await request("/");
assert.equal(home.status, 200, "The production homepage must remain available");
const homeHtml = await home.text();
assert.match(homeHtml, /href="\/youtube-app\.html"/, "The homepage must link directly to the ARYANZZ Music landing page");
assert.match(homeHtml, /id="aryanzzMusicShortcut"/, "The homepage must show the ARYANZZ Music shortcut");
assert.doesNotMatch(homeHtml, /aryanzzMusicDialog|Lagi dalam tahap perbaikan dan penyempurnaan\./, "The obsolete maintenance dialog must be removed");

const landing = await request("/youtube-app.html");
assert.equal(landing.status, 200, "The public Music landing page must be available by direct URL");
assert.match(landing.headers.get("content-type") || "", /text\/html/i);
assertLandingRobots(landing);
const html = await landing.text();
assert.match(html, /<title>ARYANZZ Music — Pemutar Musik Android<\/title>/);
assert.match(html, /<meta name="robots" content="index,follow">/);
assert.match(html, /<h1 id="musicTitle">/);
assert.match(html, /id="downloadButton"/);
assert.match(html, /fetch\("\/api\/tube\/update"/);
assert.match(html, /target\.pathname !== "\/api\/tube\/apk"/);
assert.match(html, /Lirik tersinkron/);
assert.match(html, /Pemutar penuh/);
assert.doesNotMatch(html, /github\.com\/.*releases\/download/i, "The landing page must not expose a raw GitHub APK asset URL");

for (const path of ["/youtube-app", "/youtube-app/"]) {
  const response = await request(path);
  assert.equal(response.status, 302, path + " must redirect to the public Music landing page");
  assert.equal(new URL(response.headers.get("location"), base).pathname, "/youtube-app.html");
  const target = await request(new URL(response.headers.get("location"), base).pathname);
  assert.equal(target.status, 200, "Legacy app URL alias must resolve in exactly one redirect, not a loop");
  assertLandingRobots(target);
}
const landingHead = await request("/youtube-app.html", "HEAD");
assert.equal(landingHead.status, 200);
assertLandingRobots(landingHead);

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let body = null;
for (let attempt = 0; attempt < (publicMode ? 49 : 1); attempt++) {
  const update = await request("/api/tube/update");
  assert.equal(update.status, 200);
  body = await update.json();
  if (!publicMode || (body.available === true && body.product === "music")) break;
  if (attempt === 48) break;
  await sleep(10000);
}
if (!publicMode) {
  assert.equal(body.available, false);
  assert.equal(body.reason, "private_development");
  const apk = await request("/api/tube/apk");
  assert.equal(apk.status, 404);
  assert.equal((await apk.json()).reason, "private_development");
  assert.equal((await request("/api/tube/apk", "HEAD")).status, 404);
} else {
  assert.equal(body?.available, true, "A verified ARYANZZ Music release must be published before production verification completes");
  assert.equal(body.product, "music");
  assert.ok(Number.isSafeInteger(body.versionCode) && body.versionCode >= 200000);
  assert.match(body.sha256, /^[a-f0-9]{64}$/);
  const link = new URL(body.downloadUrl);
  assert.equal(link.origin, new URL(base).origin);
  assert.equal(link.pathname, "/api/tube/apk");
  assert.equal(link.searchParams.get("version"), String(body.versionCode));
  const apk = await request(link.pathname + link.search, "HEAD");
  if (apk.status !== 200) {
    const detail = await apk.clone().text().catch(() => "");
    console.log("[MUSIC_APK_PROXY_HEAD_FAILURE]", JSON.stringify({ status: apk.status, detail: detail.slice(0, 240) }));
  }
  assert.equal(apk.status, 200);
  assert.match(apk.headers.get("content-type") || "", /android.package-archive/);
  assert.match(apk.headers.get("content-disposition") || "", /aryanzz-music\.apk/i);
}
console.log("ARYANZZ Music public landing and verified distribution PASS", publicMode ? "production" : "preview");
