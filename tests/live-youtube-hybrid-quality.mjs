import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const base = String(process.env.WORKER_URL || "https://aryanzz-donwloader.aryanz.workers.dev").replace(/\/+$/, "");
const videoId = process.env.YOUTUBE_TEST_VIDEO_ID || "aqz-KE-bpKQ";
const videoUrl = "https://www.youtube.com/watch?v=" + videoId;
const timeout = ms => AbortSignal.timeout(ms);
const expected = [480, 720, 1080, 1440, 2160, 4320];

async function json(url, timeoutMs = 35000) {
  const response = await fetch(url, { headers: { accept: "application/json" }, cache: "no-store", signal: timeout(timeoutMs) });
  const data = await response.json().catch(() => ({}));
  return { response, data };
}
function fileRoute(format, info, probe) {
  const params = new URLSearchParams({
    url: format.url,
    ext: format.ext,
    title: "ARYANZZ-Quality-QA",
    instance: format.instance || info.instance || "",
    videoId,
    height: String(Number(format.height) || 0),
    mode: format.mode || "video"
  });
  if (probe) params.set("probe", "1");
  return base + "/api/youtube/hybrid/file?" + params.toString();
}
async function probeFormat(format, info) {
  const result = await json(fileRoute(format, info, true), 35000);
  if (!result.response.ok || result.data.ok !== true || result.data.signatureValid !== true) {
    throw new Error("HTTP " + result.response.status + ": " + String(result.data.error || "Media signature verification failed").slice(0, 220));
  }
  return {
    httpStatus: result.response.status,
    ext: format.ext,
    height: Number(format.height) || 0,
    videoOnly: Boolean(format.videoOnly),
    contentType: result.data.contentType || null,
    totalBytes: Number(result.data.totalBytes) || Number(result.data.contentLength) || null,
    provider: result.data.resolvedProvider || format.provider || null,
    instance: format.instance || null,
    resolvedUrl: result.data.resolvedUrl || null,
    resolvedInstance: result.data.resolvedInstance || null,
    signatureValid: result.data.signatureValid === true
  };
}
async function fetchVerifiedRange(target, start, end, total) {
  const expected = end - start + 1;
  let response = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    response = await fetch(target, {
      headers: { Range: "bytes=" + start + "-" + end },
      cache: "no-store",
      signal: timeout(45000)
    });
    if (response.status === 206) break;
    const status = response.status;
    if (status === 200) {
      await response.body?.cancel().catch(() => {});
      throw new Error("Provider ignored the requested byte range.");
    }
    const data = await response.json().catch(() => ({}));
    if (![429, 500, 502, 503, 504].includes(status) || attempt === 2) {
      throw new Error("Range " + start + "-" + end + " HTTP " + status + ": " + String(data.error || "Range download failed").slice(0, 180));
    }
    await new Promise(resolve => setTimeout(resolve, 350 * (attempt + 1)));
  }
  if (!response || response.status !== 206) throw new Error("Provider did not return a valid byte range.");
  const expectedRange = "bytes " + start + "-" + end + "/" + total;
  const actualRange = response.headers.get("content-range") || "";
  if (actualRange !== expectedRange) throw new Error("Provider returned Content-Range " + actualRange + "; expected " + expectedRange + ".");
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length !== expected) throw new Error("Provider returned an incomplete media chunk.");
  return bytes;
}

async function downloadTrack(format, info, maxBytes) {
  // Mirror the browser downloader: media providers may allow a 1 MiB range
  // request while rejecting a single un-ranged full-file request.
  const probe = await probeFormat(format, info);
  const total = Number(probe.totalBytes) || Number(format.sizeBytes) || 0;
  if (!total) throw new Error("Provider did not report a verifiable total media size.");
  if (total > maxBytes) throw new Error("Track " + total + " bytes exceeds the " + maxBytes + " byte live-QA cap.");
  const resolvedFormat = { ...format, url: probe.resolvedUrl || format.url, instance: probe.resolvedInstance || format.instance };
  const target = fileRoute(resolvedFormat, info, false);
  const chunkSize = 1024 * 1024;
  const ranges = [];
  for (let start = 0; start < total; start += chunkSize) {
    const end = Math.min(total - 1, start + chunkSize - 1);
    ranges.push({ start, end, expected: end - start + 1 });
  }
  const chunks = new Array(ranges.length);
  const queue = ranges.map((range, index) => ({ ...range, index }));
  let next = 0, failure = null;
  const worker = async () => {
    while (!failure) {
      const item = queue[next++];
      if (!item) return;
      try {
        let bytes;
        try {
          bytes = await fetchVerifiedRange(target, item.start, item.end, total);
        } catch (error) {
          const status = Number(String(error?.message || "").match(/HTTP\s*(\d+)/i)?.[1] || 0);
          if (![429, 500, 502, 503, 504].includes(status)) throw error;
          const fallbackChunk = 256 * 1024;
          const parts = [];
          for (let subStart = item.start; subStart <= item.end; subStart += fallbackChunk) {
            const subEnd = Math.min(item.end, subStart + fallbackChunk - 1);
            parts.push(await fetchVerifiedRange(target, subStart, subEnd, total));
          }
          bytes = Buffer.concat(parts);
        }
        if (bytes.length !== item.expected) throw new Error("Provider returned an incomplete assembled media chunk.");
        chunks[item.index] = bytes;
      } catch (error) {
        failure = error;
        throw error;
      }
    }
  };
  const settled = await Promise.allSettled(Array.from({ length: Math.min(3, queue.length) }, () => worker()));
  const rejected = settled.find(item => item.status === "rejected");
  if (rejected) throw rejected.reason;
  const output = Buffer.allocUnsafe(total);
  let offset = 0;
  for (const chunk of chunks) {
    if (!chunk) throw new Error("A media range was missing.");
    chunk.copy(output, offset);
    offset += chunk.length;
  }
  if (offset !== total || output.length > maxBytes) throw new Error("Downloaded track is incomplete or exceeds the live-QA cap.");
  return output;
}
function ffprobe(path) {
  const run = spawnSync("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", path], { encoding: "utf8", timeout: 30000, maxBuffer: 2 * 1024 * 1024 });
  if (run.status !== 0) throw new Error("ffprobe failed: " + String(run.stderr || run.error || "unknown").slice(0, 220));
  return JSON.parse(run.stdout);
}
function verifyMp4(bytes, expectedHeight) {
  assert.ok(bytes.length >= 12 && bytes.toString("ascii", 4, 8) === "ftyp", "Output does not have an MP4 ftyp signature.");
  const dir = mkdtempSync(join(tmpdir(), "aryanzz-hybrid-mp4-"));
  try {
    const output = join(dir, "quality-" + expectedHeight + ".mp4");
    writeFileSync(output, bytes);
    const metadata = ffprobe(output);
    const streams = Array.isArray(metadata.streams) ? metadata.streams : [];
    const video = streams.find(item => item.codec_type === "video");
    const audio = streams.find(item => item.codec_type === "audio");
    assert.ok(video, "Output MP4 has no video stream.");
    assert.equal(Number(video.height), expectedHeight, "Output MP4 height differs from the selected source quality.");
    assert.ok(audio, "Output MP4 has no audio stream.");
    assert.match(String(metadata.format?.format_name || ""), /mp4|mov/i, "Output container is not MP4.");
    return { bytes: bytes.length, width: Number(video.width) || null, height: Number(video.height), audioCodec: audio.codec_name || null, format: metadata.format?.format_name || null };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const infoUrl = base + "/api/youtube/hybrid/info?url=" + encodeURIComponent(videoUrl);
let infoResponse = null, info = {}, formats = [], videoFormats = [];
const infoAttempts = [];
for (let attempt = 0; attempt < 3; attempt++) {
  try {
    const result = await json(infoUrl, 45000);
    infoResponse = result.response;
    info = result.data;
    formats = Array.isArray(info.formats) ? info.formats : [];
    videoFormats = formats.filter(item => item?.mode === "video" && ["mp4", "webm"].includes(item.ext) && expected.includes(Number(item.height)));
    infoAttempts.push({ attempt: attempt + 1, http: infoResponse.status, providerReady: info.providerReady === true, formatCount: formats.length, videoFormatCount: videoFormats.length, providers: (info.providers || []).map(item => ({ provider: item.provider, formatCount: item.formatCount })) });
    if (infoResponse.ok && info.ok !== false && videoFormats.length) break;
  } catch (error) {
    infoAttempts.push({ attempt: attempt + 1, error: String(error?.message || error).slice(0, 180) });
  }
  if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 2500));
}
const mp4Heights = [...new Set(videoFormats.filter(item => item.ext === "mp4").map(item => Number(item.height)))].sort((a, b) => a - b);
const webmHeights = [...new Set(videoFormats.filter(item => item.ext === "webm").map(item => Number(item.height)))].sort((a, b) => a - b);
const available = [...new Set(videoFormats.map(item => Number(item.height)))].sort((a, b) => a - b);
const report = {
  videoId,
  title: info.title || null,
  metadataHttp: infoResponse.status,
  providerReady: info.providerReady === true,
  providers: Array.isArray(info.providers) ? info.providers.map(item => ({ provider: item.provider, formatCount: item.formatCount })) : [],
  mp4SourceHeights: mp4Heights,
  webmSourceHeights: webmHeights,
  webmOnlyHeights: webmHeights.filter(height => !mp4Heights.includes(height)),
  mp4OutputHeightsTested: available,
  missingMp4HeightsOnThisSource: expected.filter(height => !mp4Heights.includes(height)),
  formatCandidates: expected.map(height => ({
    height,
    formats: videoFormats.filter(item => Number(item.height) === height).map(item => ({
      ext: item.ext, videoOnly: Boolean(item.videoOnly), sizeBytes: Number(item.sizeBytes) || null,
      bitrate: Number(item.bitrate) || null, provider: item.provider || null, instance: item.instance || null
    }))
  })),
  qualities: []
};
if (!infoResponse?.ok || info.ok === false || !videoFormats.length) {
  console.log("LIVE_YOUTUBE_HYBRID_QUALITY_REPORT " + JSON.stringify({ ...report, infoAttempts, error: info.error || info.providerMessage || "No provider returned downloadable video formats.", formats: formats.slice(0, 8).map(item => ({ mode: item.mode, ext: item.ext, height: item.height, provider: item.provider, instance: item.instance })), diagnostics: (info.diagnostics || []).slice(0, 12) }));
  throw new Error("Production hybrid YouTube provider returned no downloadable MP4/WebM video formats for the test source after three attempts.");
}

for (const height of available) {
  const candidates = videoFormats.filter(item => Number(item.height) === height).sort((a, b) => (a.ext === "mp4" ? 0 : 1) - (b.ext === "mp4" ? 0 : 1)).slice(0, 3);
  let passed = null, errors = [];
  for (const candidate of candidates) {
    try { passed = await probeFormat(candidate, info); break; }
    catch (error) { errors.push(String(error?.message || error).slice(0, 220)); }
  }
  report.qualities.push({
    height,
    status: passed ? "source-stream-probe-passed" : "source-stream-probe-failed",
    ...passed,
    errors: passed ? [] : errors
  });
  await new Promise(resolve => setTimeout(resolve, 500));
}

const audioFormats = formats.filter(item => item?.mode === "audio" && ["m4a", "mp3", "webm", "opus", "ogg"].includes(item.ext));
let audioProbe = null;
if (audioFormats.length) {
  for (const candidate of audioFormats.slice(0, 3)) {
    try { audioProbe = await probeFormat(candidate, info); break; }
    catch {}
  }
}
report.audioTrackProbe = audioProbe ? { status: "passed", ...audioProbe } : { status: audioFormats.length ? "failed" : "not-offered" };
const audioFormat = audioProbe ? audioFormats.find(item => item.ext === audioProbe.ext && item.instance === audioProbe.instance) || audioFormats.find(item => item.ext === audioProbe.ext) : null;

if (audioFormat) {
  const dir = mkdtempSync(join(tmpdir(), "aryanzz-live-mp3-"));
  try {
    const audioBytes = await downloadTrack(audioFormat, info, 80 * 1024 * 1024);
    const input = join(dir, "source." + audioFormat.ext);
    const output = join(dir, "final.mp3");
    writeFileSync(input, audioBytes);
    const convert = spawnSync("ffmpeg", ["-y", "-i", input, "-vn", "-codec:a", "libmp3lame", "-b:a", "192k", output], { encoding: "utf8", timeout: 180000, maxBuffer: 2 * 1024 * 1024 });
    if (convert.status !== 0) throw new Error("FFmpeg could not convert the verified audio track to MP3: " + String(convert.stderr || "").slice(-220));
    const metadata = ffprobe(output);
    const stream = (metadata.streams || []).find(item => item.codec_type === "audio");
    assert.ok(stream, "Converted MP3 has no audio stream.");
    assert.equal(stream.codec_name, "mp3", "Converted audio stream is not MP3.");
    const bytes = readFileSync(output);
    assert.ok(bytes.length > 3, "Converted MP3 is empty.");
    report.fullMp3Download = { status: "passed", bytes: bytes.length, codec: stream.codec_name, bitrate: stream.bit_rate || null, sourceExt: audioFormat.ext };
  } catch (error) {
    report.fullMp3Download = { status: "failed", error: String(error?.message || error).slice(0, 260) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
} else {
  report.fullMp3Download = { status: "not-run", reason: "No verified source audio stream was returned." };
}

const low = report.qualities.find(item => item.height === 480 && item.status === "source-stream-probe-passed");
if (low) {
  const format = videoFormats.find(item => Number(item.height) === 480 && item.ext === "mp4" && (item.videoOnly === false || audioFormats.some(audio => audio.instance && audio.instance === item.instance)))
    || videoFormats.find(item => Number(item.height) === 480 && item.ext === "mp4" && item.videoOnly === false);
  if (format) {
    const dir = mkdtempSync(join(tmpdir(), "aryanzz-live-480-"));
    try {
      const videoBytes = await downloadTrack(format, info, 180 * 1024 * 1024);
      const videoPath = join(dir, "video." + format.ext);
      writeFileSync(videoPath, videoBytes);
      let outputPath = videoPath;
      if (format.videoOnly) {
        const audio = audioFormats.find(item => item.instance && item.instance === format.instance && item.ext === "m4a") || audioFormats.find(item => item.instance && item.instance === format.instance) || audioFormats.find(item => item.provider && item.provider === format.provider && item.ext === "m4a") || null;
        if (!audio) throw new Error("480p video is video-only and no audio track is available.");
        const audioBytes = await downloadTrack(audio, info, 80 * 1024 * 1024);
        const audioPath = join(dir, "audio." + audio.ext);
        writeFileSync(audioPath, audioBytes);
        outputPath = join(dir, "final-480.mp4");
        let mux = spawnSync("ffmpeg", ["-y", "-i", videoPath, "-i", audioPath, "-map", "0:v:0", "-map", "1:a:0", "-c", "copy", "-movflags", "+faststart", "-shortest", outputPath], { encoding: "utf8", timeout: 180000, maxBuffer: 2 * 1024 * 1024 });
        if (mux.status !== 0) {
          mux = spawnSync("ffmpeg", ["-y", "-i", videoPath, "-i", audioPath, "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest", outputPath], { encoding: "utf8", timeout: 180000, maxBuffer: 2 * 1024 * 1024 });
        }
        if (mux.status !== 0) throw new Error("FFmpeg could not mux the live 480p source into MP4.");
      } else if (format.ext === "webm") {
        outputPath = join(dir, "final-480.mp4");
        const convert = spawnSync("ffmpeg", ["-y", "-i", videoPath, "-map", "0:v:0", "-map", "0:a:0?", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", outputPath], { encoding: "utf8", timeout: 180000, maxBuffer: 2 * 1024 * 1024 });
        if (convert.status !== 0) throw new Error("FFmpeg could not remux the live 480p WebM source into MP4.");
      } else {
        outputPath = join(dir, "final-480.mp4");
        writeFileSync(outputPath, videoBytes);
      }
      const finalBytes = readFileSync(outputPath);
      report.full480Download = { status: "passed", ...verifyMp4(finalBytes, 480) };
    } catch (error) {
      report.full480Download = { status: "failed", error: String(error?.message || error).slice(0, 260) };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  } else {
    report.full480Download = { status: "failed", error: "No 480p MP4 source with a matching audio track or embedded audio was returned." };
  }
} else {
  report.full480Download = { status: "not-run", reason: "This YouTube source does not expose a verified 480p MP4 stream." };
}

const high = report.qualities.find(item => item.height === 4320 && item.status === "source-stream-probe-passed");
if (high) {
  const format = videoFormats.find(item => Number(item.height) === 4320);
  const maxBytes = 380 * 1024 * 1024;
  if (Number(high.totalBytes) > maxBytes) {
    report.full8kDownload = { status: "skipped-over-backend-cap", bytes: Number(high.totalBytes), maxBytes };
  } else {
    const dir = mkdtempSync(join(tmpdir(), "aryanzz-live-8k-"));
    try {
      const videoBytes = await downloadTrack(format, info, maxBytes);
      const videoPath = join(dir, "video." + format.ext);
      writeFileSync(videoPath, videoBytes);
      let outputPath = videoPath;
      if (format.videoOnly) {
        const audio = audioFormats.find(item => item.instance && item.instance === format.instance && item.ext === "m4a") || audioFormats.find(item => item.instance && item.instance === format.instance) || audioFormats.find(item => item.provider && item.provider === format.provider && item.ext === "m4a") || null;
        if (!audio) throw new Error("8K video is video-only and no compatible audio track is available.");
        const audioBytes = await downloadTrack(audio, info, 80 * 1024 * 1024);
        const audioPath = join(dir, "audio." + audio.ext);
        writeFileSync(audioPath, audioBytes);
        outputPath = join(dir, "final-8k.mp4");
        let mux = spawnSync("ffmpeg", ["-y", "-i", videoPath, "-i", audioPath, "-map", "0:v:0", "-map", "1:a:0", "-c", "copy", "-movflags", "+faststart", "-shortest", outputPath], { encoding: "utf8", timeout: 240000, maxBuffer: 2 * 1024 * 1024 });
        if (mux.status !== 0) mux = spawnSync("ffmpeg", ["-y", "-i", videoPath, "-i", audioPath, "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest", outputPath], { encoding: "utf8", timeout: 240000, maxBuffer: 2 * 1024 * 1024 });
        if (mux.status !== 0) throw new Error("FFmpeg could not mux the live 8K source into MP4.");
      } else if (format.ext === "webm") {
        outputPath = join(dir, "final-8k.mp4");
        const convert = spawnSync("ffmpeg", ["-y", "-i", videoPath, "-map", "0:v:0", "-map", "0:a:0?", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", outputPath], { encoding: "utf8", timeout: 240000, maxBuffer: 2 * 1024 * 1024 });
        if (convert.status !== 0) throw new Error("FFmpeg could not remux the live 8K WebM source into MP4.");
      } else {
        outputPath = join(dir, "final-8k.mp4");
        writeFileSync(outputPath, videoBytes);
      }
      report.full8kDownload = { status: "passed", ...verifyMp4(readFileSync(outputPath), 4320) };
    } catch (error) {
      report.full8kDownload = { status: "failed", error: String(error?.message || error).slice(0, 260) };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
} else {
  report.full8kDownload = { status: "not-offered-by-test-source", note: "8K must exist in the original video; the downloader will not upscale a lower-resolution stream and label it 8K." };
}

report.downloadableWithinWorkerCap = report.qualities.map(item => ({ height: item.height, ext: item.ext, bytes: item.totalBytes, within500MB: item.totalBytes == null || item.totalBytes <= 500 * 1024 * 1024 }));
console.log("LIVE_YOUTUBE_HYBRID_QUALITY_REPORT " + JSON.stringify(report));
const failed = report.qualities.filter(item => item.status !== "source-stream-probe-passed");
if (failed.length) throw new Error("One or more MP4 source qualities failed live stream verification: " + failed.map(item => item.height + "p").join(", "));
if (report.full480Download?.status !== "passed") throw new Error("Full 480p MP4 download/mux did not pass: " + String(report.full480Download?.error || report.full480Download?.reason || report.full480Download?.status));
if (report.audioTrackProbe.status === "failed") throw new Error("Hybrid audio track failed live stream verification.");
if (report.fullMp3Download?.status !== "passed") throw new Error("Full MP3 download/conversion did not pass: " + String(report.fullMp3Download?.error || report.fullMp3Download?.reason || report.fullMp3Download?.status));
