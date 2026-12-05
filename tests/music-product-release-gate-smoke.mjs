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
