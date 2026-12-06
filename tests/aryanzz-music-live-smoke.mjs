import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";

const base = "https://api.audius.co/v1";
const appName = "ARYANZZMusic";

async function requestWithRetry(url, options = {}) {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(url, {
        ...options,
        signal: AbortSignal.timeout(20000),
        headers: { accept: "application/json", ...(options.headers || {}) }
      });
      if (response.ok || [301, 302, 303, 307, 308].includes(response.status)) return response;
      lastError = new Error("HTTP " + response.status + " for " + url);
    } catch (error) {
      lastError = error;
    }
    if (attempt < 3) await new Promise(resolve => setTimeout(resolve, attempt * 1200));
  }
  throw lastError || new Error("Audius request failed");
}

const trendingUrl = new URL(base + "/tracks/trending");
trendingUrl.searchParams.set("limit", "20");
trendingUrl.searchParams.set("app_name", appName);
const response = await requestWithRetry(trendingUrl.toString());
assert.equal(response.status, 200, "Audius trending endpoint must return HTTP 200");
const payload = await response.json();
assert.ok(Array.isArray(payload.data), "Audius response must contain a data array");
assert.ok(payload.data.length > 0, "Audius must return at least one trending track");

function normalize(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
function trackArtist(item) {
  return String(item?.user?.name || item?.user?.handle || item?.artist || "Unknown artist");
}
function isStreamable(item) {
  return item && item.id && item.is_streamable !== false && item.isStreamable !== false
    && Number(item.duration) > 30;
}

// Pick a trending track only after confirming it is searchable through the same
// Audius endpoint used by the app. Random trending tracks are not always indexed.
let selected = null;
let selectedQuery = "";
for (const candidate of payload.data.filter(isStreamable).slice(0, 12)) {
  const title = String(candidate.title || "").trim();
  const artist = trackArtist(candidate).trim();
  if (!title || !artist) continue;
  const queries = [...new Set([title + " " + artist, title, artist])];
  for (const query of queries) {
    const searchableQuery = query.replace(/[^A-Za-z0-9 ]+/g, " ").split(" ").filter(Boolean).join(" ");
    if (!searchableQuery) continue;
    const searchUrl = new URL(base + "/tracks/search");
    searchUrl.searchParams.set("query", searchableQuery);
    searchUrl.searchParams.set("limit", "30");
    searchUrl.searchParams.set("sort_method", "relevant");
    searchUrl.searchParams.set("app_name", appName);
    try {
      const searchResponse = await requestWithRetry(searchUrl.toString());
      if (searchResponse.status !== 200) continue;
      const searchPayload = await searchResponse.json();
      const results = Array.isArray(searchPayload.data) ? searchPayload.data : [];
      const exact = results.find(item => isStreamable(item) &&
        (String(item.id) === String(candidate.id) ||
          (normalize(item.title) === normalize(title) &&
           normalize(trackArtist(item)) === normalize(artist))));
      if (exact) {
        selected = exact;
        selectedQuery = searchableQuery;
        break;
      }
    } catch (error) {
      // Try the next query/candidate; fail only if no live track is searchable.
    }
  }
  if (selected) break;
}
assert.ok(selected, "Audius must provide a trending streamable track also discoverable through /tracks/search.");

const track = selected;

// Explicitly check the user's example title against a native full-track source.
// This is a catalogue-availability probe only; it does not treat metadata as
// proof of commercial rights or fall back to Apple's 30-second preview.
try {
  const tabolaUrl = new URL(base + "/tracks/search");
  tabolaUrl.searchParams.set("query", "Tabola Bale Silet Open Up");
  tabolaUrl.searchParams.set("limit", "30");
  tabolaUrl.searchParams.set("sort_method", "relevant");
  tabolaUrl.searchParams.set("app_name", appName);
  const tabolaResponse = await requestWithRetry(tabolaUrl.toString());
  const tabolaPayload = await tabolaResponse.json();
  const tabola = (Array.isArray(tabolaPayload.data) ? tabolaPayload.data : []).find(item =>
    isStreamable(item) &&
    normalize(item.title).includes("tabola bale") &&
    normalize(trackArtist(item)).includes("silet open up")
  );
  if (tabola) {
    console.log("TABOLA_BALE_FULL_TRACK_CANDIDATE:", String(tabola.title),
      "—", trackArtist(tabola), "(" + Math.round(Number(tabola.duration)) + " seconds; verify rights before release)");
  } else {
    console.log("TABOLA_BALE_FULL_TRACK_NOT_FOUND: no exact Audius full-track match; preview-length audio is not accepted as a substitute.");
  }
} catch (error) {
  console.log("TABOLA_BALE_FULL_TRACK_CHECK_UNAVAILABLE:", String(error).slice(0, 180));
}

const streamUrl = new URL(base + "/tracks/" + encodeURIComponent(String(track.id)) + "/stream");
streamUrl.searchParams.set("app_name", appName);
const streamResponse = await requestWithRetry(streamUrl.toString(), {
  headers: { range: "bytes=0-0" },
  redirect: "manual"
});
assert.ok(
  [200, 206, 301, 302, 303, 307, 308].includes(streamResponse.status),
  "Audius stream endpoint must return audio or a redirect"
);
if (streamResponse.body) await streamResponse.body.cancel();

mkdirSync("build-artifacts", { recursive: true });
writeFileSync("build-artifacts/audius-stream-url.txt", streamUrl.toString() + String.fromCharCode(10));
writeFileSync("build-artifacts/audius-track-meta.json", JSON.stringify({
  id: String(track.id),
  title: String(track.title || "Untitled"),
  artist: trackArtist(track),
  searchQuery: selectedQuery,
  durationSeconds: Number(track.duration),
  streamUrl: streamUrl.toString()
}, null, 2) + String.fromCharCode(10));

const title = String(track.title || "Untitled").replace(/[^A-Za-z0-9 ]+/g, " ").slice(0, 80);
const artist = trackArtist(track).replace(/[^A-Za-z0-9 ]+/g, " ").slice(0, 60);
assert.ok(Number(track.duration) > 30, "Audius QA must select a full-length track, not a 30-second preview.");
console.log("PASS Audius live full-track stream:", title, "—", artist,
  "(" + Math.round(Number(track.duration)) + " seconds; HTTP " + streamResponse.status + ")");
