import assert from "node:assert/strict";
import { validateReleasePlan } from "./velora-release-preflight.mjs";

const pub = "0123456789abcdef".repeat(4);
const accepted = {
  packageId: "app.aryanzz.velora.music",
  channel: "direct-apk",
  code: "1",
  precedingCode: "0",
  fingerprint: pub,
};
const result = validateReleasePlan(accepted);
assert.deepEqual(result, {
  packageId: accepted.packageId, channel: "direct-apk", version: 1, previous: 0,
  buildEnabled: false, publicationEnabled: false,
});
assert.equal(Object.hasOwn(result, "fingerprint"), false);
assert.equal(validateReleasePlan({
  ...accepted, channel: "play", code: "240", precedingCode: "239",
  fingerprint: pub.match(/.{2}/gu).join(":").toUpperCase(),
}).version, 240);
for (const packageId of ["app.aryanzz.tube", "app.aryanzz.velora", "app.aryanzz.velora.preview",
  "app.aryanzz.velora.preview.next", "app.aryanzz.velora.music.debug", ""]) {
  assert.throws(() => validateReleasePlan({ ...accepted, packageId }), /separate/u);
}
for (const code of ["0", "01", "-1", "1.1", "2100000001", "1e3", "99999999999999999999"]) {
  assert.throws(() => validateReleasePlan({ ...accepted, code }), /version/u);
}
assert.throws(() => validateReleasePlan({ ...accepted, precedingCode: "1" }), /exceed/u);
assert.throws(() => validateReleasePlan({ ...accepted, code: "9", precedingCode: "10" }), /exceed/u);
assert.throws(() => validateReleasePlan({ ...accepted, channel: "debug" }), /distribution/u);
for (const fingerprint of ["", "x".repeat(64), "00".repeat(32), "ff:".repeat(31) + "ff", "not-a-fingerprint",
  "-----BEGIN PRIVATE KEY-----"]) {
  assert.throws(() => validateReleasePlan({ ...accepted, fingerprint }), /fingerprint/u);
}
console.log("PASS Velora unprivileged release preflight");
