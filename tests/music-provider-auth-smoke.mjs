import assert from "node:assert/strict";
import {
  createAppleMusicDeveloperToken,
  handleAppleMusicDeveloperToken
} from "../src/music-provider-auth.js";

const encoder = new TextEncoder();
const b64urlDecode = value => {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  return Uint8Array.from(atob(padded), char => char.charCodeAt(0));
};
const decodePart = value => JSON.parse(new TextDecoder().decode(b64urlDecode(value)));
const toPem = bytes => {
  let binary = "";
  for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
  const encoded = btoa(binary).match(/.{1,64}/g).join("\n");
  return "-----BEGIN PRIVATE KEY-----\n" + encoded + "\n-----END PRIVATE KEY-----";
};

const pair = await crypto.subtle.generateKey(
  { name: "ECDSA", namedCurve: "P-256" },
  true,
  ["sign", "verify"]
);
const privateKeyPem = toPem(await crypto.subtle.exportKey("pkcs8", pair.privateKey));
const env = {
  ARYANZZ_MUSIC_PROVIDER_AUTH_ENABLED: "true",
  APPLE_MUSIC_TEAM_ID: "TEAM123456",
  APPLE_MUSIC_KEY_ID: "KEY1234567",
  APPLE_MUSIC_PRIVATE_KEY_P8: privateKeyPem
};

const issued = await createAppleMusicDeveloperToken(env, 1_800_000_000);
const parts = issued.token.split(".");
assert.equal(parts.length, 3);
assert.deepEqual(decodePart(parts[0]), { alg: "ES256", kid: env.APPLE_MUSIC_KEY_ID, typ: "JWT" });
const payload = decodePart(parts[1]);
assert.equal(payload.iss, env.APPLE_MUSIC_TEAM_ID);
assert.equal(payload.iat, 1_800_000_000);
assert.equal(payload.exp - payload.iat, 7 * 24 * 60 * 60);
assert.equal(issued.expiresAt, payload.exp);

const signingInput = parts[0] + "." + parts[1];
const valid = await crypto.subtle.verify(
  { name: "ECDSA", hash: "SHA-256" },
  pair.publicKey,
  b64urlDecode(parts[2]),
  encoder.encode(signingInput)
);
assert.equal(valid, true, "Apple Music developer token must have a valid ES256 signature.");

await assert.rejects(
  createAppleMusicDeveloperToken({ APPLE_MUSIC_TEAM_ID: env.APPLE_MUSIC_TEAM_ID }),
  /credentials are not configured/
);

const disabled = await handleAppleMusicDeveloperToken(
  new Request("https://aryanzz.example/api/music/apple/developer-token"),
  { ...env, ARYANZZ_MUSIC_PROVIDER_AUTH_ENABLED: "false" }
);
assert.equal(disabled.status, 404);
assert.equal((await disabled.json()).code, "PROVIDER_AUTH_DISABLED");

const response = await handleAppleMusicDeveloperToken(
  new Request("https://aryanzz.example/api/music/apple/developer-token"),
  env
);
assert.equal(response.status, 200);
assert.match(response.headers.get("cache-control"), /no-store/);
const body = await response.json();
assert.equal(body.ok, true);
assert.equal(body.provider, "apple_music");
const responseParts = body.token.split(".");
assert.equal(responseParts.length, 3);
const responsePayload = decodePart(responseParts[1]);
assert.equal(responsePayload.iss, env.APPLE_MUSIC_TEAM_ID);
assert.equal(responsePayload.exp > responsePayload.iat, true);
const responseSignatureValid = await crypto.subtle.verify(
  { name: "ECDSA", hash: "SHA-256" },
  pair.publicKey,
  b64urlDecode(responseParts[2]),
  encoder.encode(responseParts[0] + "." + responseParts[1])
);
assert.equal(responseSignatureValid, true, "The endpoint must return a valid signed developer token.");
assert.equal(JSON.stringify(body).includes(privateKeyPem), false);

const invalid = await handleAppleMusicDeveloperToken(
  new Request("https://aryanzz.example/api/music/apple/developer-token"),
  { ...env, APPLE_MUSIC_PRIVATE_KEY_P8: "not-a-private-key" }
);
assert.equal(invalid.status, 503);
const invalidBody = await invalid.json();
assert.equal(invalidBody.code, "APPLE_MUSIC_TOKEN_UNAVAILABLE");
assert.equal(JSON.stringify(invalidBody).includes("not-a-private-key"), false);

console.log("PASS Apple Music developer token issuer: ES256 signature, claims, feature gate, no-store response, and secret redaction.");
