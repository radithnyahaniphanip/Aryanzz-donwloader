import assert from "node:assert/strict";

const base = String(process.env.WORKER_URL || "https://aryanzz-donwloader.aryanz.workers.dev").replace(/\/+$/, "");
const videoId = "aqz-KE-bpKQ"; // Big Buck Bunny, Blender Foundation, CC BY 3.0
const sourceUrl = "https://www.youtube.com/watch?v=" + videoId;
const timeout = ms => AbortSignal.timeout(ms);

async function jsonRequest(url, options = {}, timeoutMs = 30000) {
  const response = await fetch(url, {
    ...options,
    headers: { accept: "application/json", ...(options.headers || {}) },
    cache: "no-store",
    signal: timeout(timeoutMs)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.ok === false) {
    throw new Error("HTTP " + response.status + ": " + String(data.error || "Request failed").slice(0, 260));
  }
  return data;
}

async function createJob(mode, payload) {
  return jsonRequest(base + "/api/youtube/server/" + mode + "/jobs", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload)
  }, 45000);
}

async function waitForJob(mode, id, limitMs = 210000) {
  const start = Date.now();
  let last = null;
  while (Date.now() - start < limitMs) {
    last = await jsonRequest(base + "/api/youtube/server/" + mode + "/jobs/" + encodeURIComponent(id), {}, 25000);
    if (last.status === "ready" && last.fileReady === true) return last;
    if (last.status === "failed") throw new Error(mode.toUpperCase() + " job failed: " + String(last.error || "Unknown error").slice(0, 260));
    await new Promise(resolve => setTimeout(resolve, 2500));
  }
  throw new Error(mode.toUpperCase() + " job timed out. Last status: " + JSON.stringify(last));
}

async function verifyFile(mode, id) {
  const response = await fetch(base + "/api/youtube/server/" + mode + "/jobs/" + encodeURIComponent(id) + "/file", {
    headers: { range: "bytes=0-8191", accept: mode === "mp4" ? "video/mp4" : "audio/mpeg" },
    cache: "no-store",
    signal: timeout(45000)
  });
  assert.ok(response.status === 206 || response.status === 200, mode.toUpperCase() + " file returned HTTP " + response.status);
  const mime = String(response.headers.get("content-type") || "").split(";")[0].toLowerCase();
  assert.equal(mime, mode === "mp4" ? "video/mp4" : "audio/mpeg", mode.toUpperCase() + " MIME type mismatch");
  const reader = response.body?.getReader();
  assert.ok(reader, mode.toUpperCase() + " response has no body");
  let bytes = new Uint8Array();
  try {
    const first = await reader.read();
    bytes = first.value || bytes;
  } finally {
    await reader.cancel().catch(() => {});
  }
  if (mode === "mp4") {
    const hasFtyp = bytes.length >= 12 && String.fromCharCode(...bytes.slice(4, 8)) === "ftyp";
    assert.ok(hasFtyp, "MP4 response does not have an ftyp signature");
  } else {
    const hasId3 = bytes.length >= 3 && String.fromCharCode(...bytes.slice(0, 3)) === "ID3";
    const hasFrameSync = bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0;
    assert.ok(hasId3 || hasFrameSync, "MP3 response does not have an ID3/frame-sync signature");
  }
  return { status: response.status, mime, firstChunkBytes: bytes.length, contentRange: response.headers.get("content-range") || "" };
}

const info = await jsonRequest(base + "/api/info", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ url: sourceUrl, fast: true })
}, 75000);

assert.equal(info.backend, "self-hosted-yt-dlp-ffmpeg", "The production Worker did not route YouTube metadata through the ARYANZZ Media Engine yt-dlp bridge.");
assert.equal(info.providerReady, true, "ARYANZZ Media Engine yt-dlp bridge did not report ready.");
assert.ok(Array.isArray(info.serverMp4Heights) && info.serverMp4Heights.length > 0,
  "ARYANZZ Media Engine yt-dlp returned no verified MP4 heights: " + String(info.serverMp4Error || info.serverMp4Code || "unknown"));
assert.equal(info.audioAvailable, true, "ARYANZZ Media Engine MP3 service health is not ready: " + String(info.serverMp3Error || "unknown"));

const height = Math.min(...info.serverMp4Heights);
const [mp4Job, mp3Job] = await Promise.all([
  createJob("mp4", { videoId, height }),
  createJob("audio", { videoId, bitrate: 128 })
]);
assert.ok(mp4Job.id, "MP4 job did not return an id");
assert.ok(mp3Job.id, "MP3 job did not return an id");

const [mp4Ready, mp3Ready] = await Promise.all([
  waitForJob("mp4", mp4Job.id),
  waitForJob("audio", mp3Job.id)
]);
assert.equal(mp4Ready.status, "ready");
assert.equal(mp3Ready.status, "ready");

const [mp4File, mp3File] = await Promise.all([
  verifyFile("mp4", mp4Job.id),
  verifyFile("audio", mp3Job.id)
]);
console.log("PASS live ARYANZZ Media Engine YouTube yt-dlp + FFmpeg: MP4 " + height + "p and MP3 128 kbps jobs completed; verified file signatures. " +
  JSON.stringify({ mp4: mp4File, mp3: mp3File }));
