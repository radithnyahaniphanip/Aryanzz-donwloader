import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";

const base = "https://api.audius.co/v1";
const appName = "Auralys";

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
trendingUrl.searchParams.set("limit", "5");
trendingUrl.searchParams.set("app_name", appName);
const response = await requestWithRetry(trendingUrl.toString());
assert.equal(response.status, 200, "Audius trending endpoint must return HTTP 200");
const payload = await response.json();
assert.ok(Array.isArray(payload.data), "Audius response must contain a data array");
assert.ok(payload.data.length > 0, "Audius must return at least one trending track");

function appSearchQuery(title) {
  return String(title || "").replace(/[^A-Za-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ").trim() || "Audius music";
}

// Select a live track that the same title-only search used by Auralys can
// rediscover. Trending IDs are not necessarily indexed by /tracks/search.
let selected = null;
const searchErrors = [];
for (const candidate of payload.data.filter(item =>
  item && item.id &&
  item.is_streamable !== false &&
  item.isStreamable !== false
).slice(0, 8)) {
  const searchQuery = appSearchQuery(candidate.title);
  const searchUrl = new URL(base + "/tracks/search");
  searchUrl.searchParams.set("query", searchQuery);
  searchUrl.searchParams.set("limit", "100");
  searchUrl.searchParams.set("sort_method", "relevant");
  searchUrl.searchParams.set("app_name", appName);
  try {
    const searchResponse = await requestWithRetry(searchUrl.toString());
    assert.equal(searchResponse.status, 200, "Audius search endpoint must return HTTP 200");
    const searchPayload = await searchResponse.json();
    const match = (Array.isArray(searchPayload.data) ? searchPayload.data : []).find(item =>
      item && String(item.id) === String(candidate.id) &&
      item.is_streamable !== false &&
      item.isStreamable !== false
    );
    if (match) {
      selected = { track: match, searchQuery };
      break;
    }
  } catch (error) {
    searchErrors.push(String(error));
  }
}
assert.ok(selected,
  "Audius trending must include a streamable track discoverable by the app's title search. "
  + searchErrors.slice(-2).join(" | "));
const track = selected.track;
const searchQuery = selected.searchQuery;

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
writeFileSync("build-artifacts/audius-stream-url.txt", streamUrl.toString() + "\n");
writeFileSync("build-artifacts/audius-track-meta.json", JSON.stringify({
  id: String(track.id),
  title: String(track.title || "Untitled"),
  artist: String(track.user?.name || track.user?.handle || track.artist || "Audius artist"),
  searchQuery,
  streamUrl: streamUrl.toString()
}, null, 2) + "\n");

const title = String(track.title || "Untitled").replace(/[\r\n]/g, " ").slice(0, 80);
const artist = String(track.user?.name || track.user?.handle || track.artist || "Audius artist").replace(/[\r\n]/g, " ").slice(0, 60);
console.log("PASS Audius live catalogue, in-app searchable track and stream:", title, "—", artist,
  "(query:", searchQuery + ", HTTP " + streamResponse.status + ")");
