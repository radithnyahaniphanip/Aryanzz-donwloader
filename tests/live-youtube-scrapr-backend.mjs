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

assert.equal(info.backend, "railway-ytdlp-scrapr-bridge", "The production Worker did not route YouTube metadata through the Railway yt-dlp bridge.");
assert.equal(info.providerReady, true, "Railway yt-dlp bridge did not report ready.");

const failures = [];
if (info.audioAvailable === true) {
  try {
    const job = await createJob("audio", { videoId, bitrate: 128 });
    assert.ok(job.id, "MP3 job did not return an id");
    await waitForJob("audio", job.id);
    const result = await verifyFile("audio", job.id);
    console.log("PASS live Railway YouTube MP3 128 kbps: " + JSON.stringify(result));
  } catch (error) {
    failures.push("MP3: " + String(error?.message || error).slice(0, 320));
  }
} else {
  failures.push("MP3 health: " + String(info.serverMp3Error || "Railway audio service is not ready").slice(0, 320));
}

if (Array.isArray(info.serverMp4Heights) && info.serverMp4Heights.length > 0) {
  try {
    const height = Math.min(...info.serverMp4Heights);
    const job = await createJob("mp4", { videoId, height });
    assert.ok(job.id, "MP4 job did not return an id");
    await waitForJob("mp4", job.id);
    const result = await verifyFile("mp4", job.id);
    console.log("PASS live Railway YouTube MP4 " + height + "p: " + JSON.stringify(result));
  } catch (error) {
    failures.push("MP4: " + String(error?.message || error).slice(0, 320));
  }
} else {
  failures.push("MP4 metadata: " + String(info.serverMp4Error || info.serverMp4Code || "No verified MP4 heights").slice(0, 320));
}

if (failures.length) throw new Error("Live Railway YouTube media probe incomplete. " + failures.join(" | "));
console.log("PASS live Railway YouTube yt-dlp + FFmpeg: MP4 and MP3 jobs completed with verified file signatures.");
