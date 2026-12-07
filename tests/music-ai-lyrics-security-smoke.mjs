import assert from "node:assert/strict";
import worker from "../src/index.js";

function wavSample(seconds = 6) {
  const dataBytes = 16000 * 2 * seconds;
  const bytes = new Uint8Array(44 + dataBytes);
  const view = new DataView(bytes.buffer);
  const text = (offset, value) => {
    for (let i = 0; i < value.length; i++) bytes[offset + i] = value.charCodeAt(i);
  };
  text(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 16000, true);
  view.setUint32(28, 32000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, dataBytes, true);
  return bytes;
}

const env = {
  AI: {
    run: async () => {
      throw new Error("test-only AI model failure");
    }
  }
};

async function send({contentType, body, ip}) {
  const url = new URL("https://music.test/api/music/lyrics-ai");
  url.searchParams.set("title", "Jalan Pagi");
  url.searchParams.set("artist", "Ruang Musik");
  const headers = {"cf-connecting-ip": ip};
  if (contentType !== null) headers["content-type"] = contentType;
  return worker.fetch(new Request(url, {method: "POST", headers, body}), env);
}

const wav = await send({
  contentType: "audio/wav; charset=binary",
  body: wavSample(),
  ip: "198.51.100.1"
});
assert.equal(wav.status, 503, "audio/wav must pass securityFetch and reach the AI handler");
assert.match((await wav.json()).error, /AI belum dapat membaca vokal/);

const octet = await send({
  contentType: "application/octet-stream",
  body: wavSample(),
  ip: "198.51.100.2"
});
assert.equal(octet.status, 503, "legacy octet-stream clients must remain supported");

const unsupported = await send({
  contentType: "audio/mpeg",
  body: wavSample(),
  ip: "198.51.100.3"
});
assert.equal(unsupported.status, 415);

const missingType = await send({
  contentType: null,
  body: wavSample(),
  ip: "198.51.100.4"
});
assert.equal(missingType.status, 415);

const oversized = await send({
  contentType: "audio/wav",
  body: new Uint8Array(600 * 1024 + 1),
  ip: "198.51.100.5"
});
assert.equal(oversized.status, 413, "securityFetch must cap streamed bodies without Content-Length");

console.log("PASS AI Lyrics securityFetch: WAV MIME allowlist, compatibility, missing-type rejection and streamed 600 KB body cap.");
