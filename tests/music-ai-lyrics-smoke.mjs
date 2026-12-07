import assert from "node:assert/strict";
import {handleMusicAiLyrics} from "../src/music-ai-lyrics.js";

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

const lyricText = "di ujung pagi mentari datang\nmembawa harapan baru untuk kita berjalan bersama sepanjang hari";
const exactRecord = {
  trackName: "Jalan Pagi",
  artistName: "Ruang Musik",
  duration: 180,
  plainLyrics: lyricText,
  syncedLyrics: "[00:12.00]di ujung pagi mentari datang\n[00:15.00]membawa harapan baru untuk kita berjalan bersama sepanjang hari"
};

function makeRequest({
  title = "Jalan Pagi",
  artist = "Ruang Musik",
  durationMs = 180000,
  positionMs = 30000,
  ip = "192.0.2.10",
  seconds = 6,
  contentType = "audio/wav",
  fingerprintVerified = false,
  body = wavSample(seconds)
} = {}) {
  const url = new URL("https://music.test/api/music/lyrics-ai");
  url.searchParams.set("title", title);
  url.searchParams.set("artist", artist);
  url.searchParams.set("durationMs", String(durationMs));
  url.searchParams.set("positionMs", String(positionMs));
  if (fingerprintVerified) url.searchParams.set("fingerprintVerified", "true");
  return new Request(url, {
    method: "POST",
    headers: {
      "content-type": contentType,
      "cf-connecting-ip": ip
    },
    body
  });
}

function makeEnv(transcript, segments = [{start: 0, end: 6, text: transcript}]) {
  return {
    AI: {
      run: async (model, input) => {
        assert.equal(model, "@cf/openai/whisper-large-v3-turbo");
        assert.equal(input.task, "transcribe");
        assert.equal(input.condition_on_previous_text, false);
        assert.ok(Array.isArray(input.audio) && input.audio.length > 1000);
        return {text: transcript, segments};
      }
    }
  };
}

const exactFetcher = async address => {
  const url = new URL(address);
  if (url.pathname.endsWith("/get")) {
    return new Response(JSON.stringify(exactRecord), {
      status: 200, headers: {"content-type": "application/json"}
    });
  }
  return new Response("[]", {status: 200});
};

const transcript = "di ujung pagi mentari datang membawa harapan baru untuk kita berjalan bersama sepanjang hari";
const exact = await handleMusicAiLyrics(
  makeRequest({ip: "192.0.2.10"}),
  makeEnv(transcript),
  {fetcher: exactFetcher}
);
assert.equal(exact.status, 200);
const exactJson = await exact.json();
assert.equal(exactJson.ok, true);
assert.equal(exactJson.verified, true);
assert.equal(exactJson.syncMode, "provider");
assert.equal(exactJson.syncedLyrics, exactRecord.syncedLyrics);
assert.equal(exactJson.matchScore, 100);
assert.equal(exactJson.sampleStartMs, 30000);
assert.equal(exactJson.sampleDurationMs, 6000);
assert.equal(exactJson.sampleEndMs, 36000);
assert.ok(!("transcript" in exactJson), "Do not return the ASR transcript as substitute lyrics");

const fingerprintedRemix = await handleMusicAiLyrics(
  makeRequest({
    durationMs: 240000,
    positionMs: 30000,
    fingerprintVerified: true,
    ip: "192.0.2.31"
  }),
  makeEnv(transcript),
  {fetcher: exactFetcher}
);
assert.equal(fingerprintedRemix.status, 200,
  "A fingerprint-confirmed remix may use the matching base-song lyric entry despite a different runtime.");
const fingerprintedRemixJson = await fingerprintedRemix.json();
assert.equal(fingerprintedRemixJson.verified, true);
assert.equal(fingerprintedRemixJson.syncMode, "ai-snippet",
  "Do not reuse base-track timestamps when the fingerprinted remix runtime differs.");
assert.equal(fingerprintedRemixJson.sampleStartMs, 30000);
assert.match(fingerprintedRemixJson.syncedLyrics, /\\[00:30\\.\\d{2}\\]di ujung pagi mentari datang/);

const rateLimited = await handleMusicAiLyrics(
  makeRequest({ip: "192.0.2.10"}),
  makeEnv(transcript),
  {fetcher: exactFetcher}
);
assert.equal(rateLimited.status, 429);
assert.equal(rateLimited.headers.get("retry-after"), "8");


const remixFetcher = async address => {
  const url = new URL(address);
  if (url.pathname.endsWith("/get") && url.searchParams.get("track_name") === "Jalan Pagi DJ Remix") {
    return new Response("{}", {status: 404});
  }
  if (url.pathname.endsWith("/search")) {
    return new Response("[]", {status: 200});
  }
  if (url.pathname.endsWith("/get") && url.searchParams.get("track_name") === "Jalan Pagi") {
    return new Response(JSON.stringify({
      ...exactRecord,
      syncedLyrics: "",
      duration: 180
    }), {status: 200, headers: {"content-type": "application/json"}});
  }
  return new Response("[]", {status: 200});
};
const remix = await handleMusicAiLyrics(
  makeRequest({
    title: "Jalan Pagi DJ Remix",
    durationMs: 240000,
    positionMs: 30000,
    ip: "192.0.2.11"
  }),
  makeEnv(transcript),
  {fetcher: remixFetcher}
);
assert.equal(remix.status, 200);
const remixJson = await remix.json();
assert.equal(remixJson.verified, true);
assert.equal(remixJson.syncMode, "ai-snippet");
assert.match(remixJson.syncedLyrics, /\[00:30\.\d{2}\]di ujung pagi mentari datang/);
assert.match(remixJson.note, /baris yang terdengar/);
assert.equal(remixJson.plainLyrics, lyricText);
assert.equal(remixJson.sampleEndMs, 36000);

const nextRemixSection = await handleMusicAiLyrics(
  makeRequest({
    title: "Jalan Pagi DJ Remix",
    durationMs: 240000,
    positionMs: 40000,
    ip: "192.0.2.17"
  }),
  makeEnv("membawa harapan baru untuk kita berjalan bersama sepanjang hari"),
  {fetcher: remixFetcher}
);
assert.equal(nextRemixSection.status, 200);
const nextRemixJson = await nextRemixSection.json();
assert.equal(nextRemixJson.syncMode, "ai-snippet");
assert.equal(nextRemixJson.sampleStartMs, 40000);
assert.equal(nextRemixJson.sampleEndMs, 46000);
assert.match(nextRemixJson.syncedLyrics, /\[00:40\.\d{2}\]membawa harapan baru untuk kita/);

const mismatch = await handleMusicAiLyrics(
  makeRequest({ip: "192.0.2.12"}),
  makeEnv("kata berbeda yang tidak ada di dalam lirik"),
  {fetcher: exactFetcher}
);
assert.equal(mismatch.status, 422);
const mismatchJson = await mismatch.json();
assert.equal(mismatchJson.ok, false);
assert.ok(!("syncedLyrics" in mismatchJson));

const noVocals = await handleMusicAiLyrics(
  makeRequest({ip: "192.0.2.13"}),
  makeEnv("hmm"),
  {fetcher: exactFetcher}
);
assert.equal(noVocals.status, 422);

const multiMix = await handleMusicAiLyrics(
  makeRequest({title: "DJ Set Nonstop 2 Hours", ip: "192.0.2.14"}),
  makeEnv(transcript),
  {fetcher: exactFetcher}
);
assert.equal(multiMix.status, 422);

const invalidType = await handleMusicAiLyrics(
  makeRequest({contentType: "application/json", ip: "192.0.2.15"}),
  makeEnv(transcript),
  {fetcher: exactFetcher}
);
assert.equal(invalidType.status, 415);

const invalidMime = await handleMusicAiLyrics(
  makeRequest({contentType: "audio/wav-bogus", ip: "192.0.2.19"}),
  makeEnv(transcript),
  {fetcher: exactFetcher}
);
assert.equal(invalidMime.status, 415);

const badHeader = wavSample(6);
badHeader[0] = "N".charCodeAt(0);
const invalidHeader = await handleMusicAiLyrics(
  makeRequest({body: badHeader, ip: "192.0.2.20"}),
  makeEnv(transcript),
  {fetcher: exactFetcher}
);
assert.equal(invalidHeader.status, 415);

const wrongRate = wavSample(6);
const wrongRateView = new DataView(wrongRate.buffer);
wrongRateView.setUint32(24, 44100, true);
wrongRateView.setUint32(28, 88200, true);
const invalidRate = await handleMusicAiLyrics(
  makeRequest({body: wrongRate, ip: "192.0.2.21"}),
  makeEnv(transcript),
  {fetcher: exactFetcher}
);
assert.equal(invalidRate.status, 415);

const tooShort = await handleMusicAiLyrics(
  makeRequest({seconds: 5, ip: "192.0.2.22"}),
  makeEnv(transcript),
  {fetcher: exactFetcher}
);
assert.equal(tooShort.status, 400);

const tooLong = await handleMusicAiLyrics(
  makeRequest({seconds: 16, ip: "192.0.2.23"}),
  makeEnv(transcript),
  {fetcher: exactFetcher}
);
assert.equal(tooLong.status, 413);

const wavWithParameters = await handleMusicAiLyrics(
  makeRequest({contentType: "audio/wav; charset=binary", ip: "192.0.2.24"}),
  makeEnv(transcript),
  {fetcher: exactFetcher}
);
assert.equal(wavWithParameters.status, 200);

const legacyOctetStream = await handleMusicAiLyrics(
  makeRequest({contentType: "application/octet-stream", ip: "192.0.2.25"}),
  makeEnv(transcript),
  {fetcher: exactFetcher}
);
assert.equal(legacyOctetStream.status, 200);

const xWav = await handleMusicAiLyrics(
  makeRequest({contentType: "audio/x-wav", ip: "192.0.2.26"}),
  makeEnv(transcript),
  {fetcher: exactFetcher}
);
assert.equal(xWav.status, 200);

const oversized = await handleMusicAiLyrics(
  makeRequest({seconds: 20, ip: "192.0.2.18"}),
  makeEnv(transcript),
  {fetcher: exactFetcher}
);
assert.equal(oversized.status, 413);


const onMyWayLyrics = "when the night is falling and the lights are calling we can find our way home";
const onMyWayRecord = {
  trackName: "On My Way",
  artistName: "Alan Walker",
  albumName: "Different World",
  duration: 193,
  plainLyrics: onMyWayLyrics,
  syncedLyrics: "[00:12.00]when the night is falling and the lights are calling"
};
const uploaderMetadataFetcher = async address => {
  const url = new URL(address);
  if (url.pathname.endsWith("/get")) return new Response("{}", {status: 404});
  if (url.pathname.endsWith("/search")) {
    const query = url.searchParams.get("q") || "";
    if (query === "On My Way Alan Walker") {
      return new Response(JSON.stringify([onMyWayRecord]), {
        status: 200, headers: {"content-type": "application/json"}
      });
    }
    return new Response("[]", {status: 200});
  }
  return new Response("[]", {status: 200});
};
const onMyWay = await handleMusicAiLyrics(
  makeRequest({
    title: "On My Way Alan Walker",
    artist: "Music Series",
    durationMs: 193000,
    seconds: 15,
    ip: "192.0.2.27"
  }),
  makeEnv("when the night is falling the lights are calling we can find", [
    {start: 0, end: 15, text: "when the night is falling the lights are calling we can find"}
  ]),
  {fetcher: uploaderMetadataFetcher}
);
assert.equal(onMyWay.status, 200, "AI Lyrics should resolve the actual artist embedded in an uploader-style track title.");
const onMyWayJson = await onMyWay.json();
assert.equal(onMyWayJson.title, "On My Way");
assert.equal(onMyWayJson.artist, "Alan Walker");
assert.equal(onMyWayJson.sampleDurationMs, 15000);
assert.equal(onMyWayJson.verified, true);

const missingAi = await handleMusicAiLyrics(
  makeRequest({ip: "192.0.2.16"}),
  {},
  {fetcher: exactFetcher}
);
assert.equal(missingAi.status, 503);

console.log("PASS AI Lyrics: 15-second PCM windows, uploader/artist metadata recovery, tolerant transcript alignment, LRCLIB verification, remix snippet alignment and no guessed lyrics.");
