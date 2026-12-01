import assert from "node:assert/strict";

const base = String(process.env.WORKER_URL || "https://aryanzz-donwloader.aryanz.workers.dev").replace(/\/$/, "");
async function request(path, method = "GET") {
  return fetch(new URL(path, base), { method, redirect: "manual", cache: "no-store" });
}

const landing = await request("/youtube-app.html");
assert.equal(landing.status, 200, "The homepage Tube shortcut must open its maintenance notice");
assert.match(landing.headers.get("content-type") || "", /text\/html/i);
assert.match(landing.headers.get("x-robots-tag") || "", /noindex/i);
const html = await landing.text();
assert.match(html, /tahap pengembangan dan perbaikan/i);
assert.match(html, /Akses publik dan unduhan APK belum dibuka/i);
assert.doesNotMatch(html, /api\/tube\/apk|downloadApk|github\.com\/.*releases\/download/i);

for (const path of ["/youtube-app", "/youtube-app/"]) {
  const response = await request(path);
  assert.equal(response.status, 302, path + " must redirect to the maintenance notice");
  assert.equal(new URL(response.headers.get("location"), base).pathname, "/youtube-app.html");
  const target = await request(new URL(response.headers.get("location"), base).pathname);
  assert.equal(target.status, 200, "Tube alias must resolve in exactly one redirect, not a loop");
  assert.match(target.headers.get("x-robots-tag") || "", /noindex/i);
}

const noticeHead = await request("/youtube-app.html", "HEAD");
assert.equal(noticeHead.status, 200);
assert.match(noticeHead.headers.get("x-robots-tag") || "", /noindex/i);
const apk = await request("/api/tube/apk");
assert.equal(apk.status, 404, "The public APK endpoint must remain disabled");
const apkBody = await apk.json();
assert.equal(apkBody.available, false);
assert.equal(apkBody.reason, "private_development");

const update = await request("/api/tube/update");
assert.equal(update.status, 200, "The update manifest should respond without exposing a download");
const updateBody = await update.json();
assert.equal(updateBody.available, false);
assert.equal(updateBody.reason, "private_development");

const apkHead = await request("/api/tube/apk", "HEAD");
assert.equal(apkHead.status, 404, "HEAD must not reveal a public APK");
console.log("ARYANZZ Tube maintenance landing, alias redirects, and private APK/update endpoints PASS");
