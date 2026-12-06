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
const outcomes = { mp4: { attempted: false, ok: false }, mp3: { attempted: false, ok: false } };
const failures = [];

async function verifyMode(resultKey, routeMode, payload) {
  outcomes[resultKey].attempted = true;
  try {
    const job = await createJob(routeMode, payload);
    assert.ok(job.id, resultKey.toUpperCase() + " job did not return an id");
    const ready = await waitForJob(routeMode, job.id);
    assert.equal(ready.status, "ready");
    const file = await verifyFile(routeMode, job.id);
    outcomes[resultKey] = { attempted: true, ok: true, jobId: job.id, file };
  } catch (error) {
    outcomes[resultKey] = { attempted: true, ok: false, error: String(error?.message || error).slice(0, 300) };
    failures.push(resultKey.toUpperCase() + ": " + outcomes[resultKey].error);
  }
}

if (Array.isArray(info.serverMp4Heights) && info.serverMp4Heights.length > 0) {
  const height = Math.min(...info.serverMp4Heights);
  await verifyMode("mp4", "mp4", { videoId, height });
} else {
  outcomes.mp4.error = String(info.serverMp4Error || info.serverMp4Code || "Tidak ada kualitas MP4 terverifikasi.");
  failures.push("MP4 metadata: " + outcomes.mp4.error);
}

// Run the MP3 job independently. A YouTube MP4 verification block must not
// prevent us from finding out whether the audio-only route still works.
if (info.audioAvailable === true || info.serverMp3Available === true) {
  await verifyMode("mp3", "audio", { videoId, bitrate: 128 });
} else {
  outcomes.mp3.error = String(info.serverMp3Error || "Layanan MP3 belum siap.");
  failures.push("MP3 health: " + outcomes.mp3.error);
}

console.log("LIVE_RAILWAY_YOUTUBE_RESULT " + JSON.stringify(outcomes));
if (failures.length) {
  console.error("FAIL live Railway YouTube media verification: " + failures.join(" | "));
  process.exitCode = 1;
} else {
  console.log("PASS live Railway YouTube yt-dlp + FFmpeg: MP4 and MP3 jobs completed with verified file signatures.");
}
