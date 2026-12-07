import assert from "node:assert/strict";

const base = String(process.env.WORKER_URL || "https://aryanzz-donwloader.aryanz.workers.dev").replace(/\/$/, "");
const publicMode = process.env.MUSIC_EXPECT_PUBLIC === "true" || process.env.TUBE_EXPECT_PUBLIC === "true";
assert.equal(publicMode, false, "ARYANZZ Music must remain private until the owner approves a public release.");

async function request(path, method = "GET") {
  return fetch(new URL(path, base), { method, redirect: "manual", cache: "no-store" });
}

function assertPrivateRobots(response) {
  assert.match(response.headers.get("x-robots-tag") || "", /noindex/i,
    "The Music development page must never be indexed.");
}

const home = await request("/");
assert.equal(home.status, 200, "The main ARYANZZ website must remain available.");
const homeHtml = await home.text();
assert.match(homeHtml, /href="\/youtube-app\.html"/);
assert.match(homeHtml, /id="aryanzzMusicShortcut"/);
assert.match(homeHtml, /Aplikasi musik · sedang disempurnakan/);
assert.doesNotMatch(homeHtml, /Lihat dan unduh ARYANZZ Music|versi resmi dan fitur lengkap/);

const landing = await request("/youtube-app.html");
assert.equal(landing.status, 200);
assert.match(landing.headers.get("content-type") || "", /text\/html/i);
assertPrivateRobots(landing);
const html = await landing.text();
assert.match(html, /<title>ARYANZZ Music — Private Preview<\/title>/);
assert.match(html, /<meta name="robots" content="noindex,nofollow">/);
assert.match(html, /<h1>Dengarkan musik\.<\/h1>/);
assert.match(html, /id="musicSearch"/); assert.match(html, /id="musicAudio"/);
assert.match(html, /href="\/"/);
assert.doesNotMatch(html, /downloadButton|\/api\/tube\/apk|github\.com\/.*releases\/download/i);

for (const path of ["/youtube-app", "/youtube-app/"]) {
  const response = await request(path);
  assert.equal(response.status, 302, path + " must resolve through the private Music landing.");
  assert.equal(new URL(response.headers.get("location"), base).pathname, "/youtube-app.html");
  const target = await request("/youtube-app.html");
  assert.equal(target.status, 200);
  assertPrivateRobots(target);
}

const head = await request("/youtube-app.html", "HEAD");
assert.equal(head.status, 200);
assertPrivateRobots(head);

// Tube and Music share a legacy route prefix but must have independent release gates.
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
assert.equal(apkBody.reason, "private_development");
assert.equal(apkBody.product, "music");
assert.equal((await request("/api/tube/apk?product=music", "HEAD")).status, 404);

console.log("ARYANZZ Music private development gate PASS");
