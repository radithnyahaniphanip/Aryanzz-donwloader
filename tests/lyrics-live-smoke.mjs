import assert from "node:assert/strict";

const headers = {
  accept: "application/json",
  "user-agent": "ARYANZZMusic/1.0 (LRCLIB exact lyrics smoke test)"
};
const request = async url => fetch(url, {
  headers,
  signal: AbortSignal.timeout(20000)
});

const exact = new URL("https://lrclib.net/api/get");
exact.searchParams.set("track_name", "Get Lucky");
exact.searchParams.set("artist_name", "Daft Punk");
exact.searchParams.set("duration", "369");

let response = await request(exact);
let item = null;
if (response.status === 200) {
  item = await response.json();
} else if (response.status === 404) {
  const search = new URL("https://lrclib.net/api/search");
  search.searchParams.set("q", "Daft Punk Get Lucky");
  response = await request(search);
  assert.equal(response.status, 200, "LRCLIB fallback search must return HTTP 200");
  const results = await response.json();
  item = (Array.isArray(results) ? results : []).find(result =>
    String(result?.trackName || "").trim().toLowerCase() === "get lucky" &&
    String(result?.artistName || "").toLowerCase().includes("daft punk")
  ) || null;
} else {
  assert.equal(response.status, 200, "LRCLIB exact lookup must return HTTP 200 or a documented 404");
}

assert.ok(item, "LRCLIB must return an exact Get Lucky / Daft Punk lyrics match");
assert.ok(
  (typeof item.syncedLyrics === "string" && item.syncedLyrics.trim())
    || (typeof item.plainLyrics === "string" && item.plainLyrics.trim()),
  "LRCLIB exact match must include synchronized or plain lyrics"
);

console.log(
  "PASS LRCLIB exact track lookup and lyrics:",
  item.trackName,
  "—",
  item.artistName,
  item.syncedLyrics ? "(synchronized LRC)" : "(plain lyrics)"
);
