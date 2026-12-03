import assert from "node:assert/strict";

const url = new URL("https://itunes.apple.com/search");
url.searchParams.set("term", "Dua Lipa");
url.searchParams.set("entity", "song");
url.searchParams.set("country", "id");
url.searchParams.set("limit", "10");

const response = await fetch(url, {
  headers: { accept: "application/json", "user-agent": "ARYANZZMusic/1.0" },
  signal: AbortSignal.timeout(20000)
});
assert.equal(response.status, 200, "Apple iTunes Search API must return HTTP 200");
const payload = await response.json();
assert.ok(Array.isArray(payload.results), "Apple catalogue response must contain results");
const song = payload.results.find(item =>
  item &&
  item.kind === "song" &&
  typeof item.trackId === "number" &&
  typeof item.trackName === "string" &&
  typeof item.artistName === "string" &&
  typeof item.trackViewUrl === "string" &&
  item.trackViewUrl.startsWith("https://")
);
assert.ok(song, "Apple catalogue must return a song with a canonical store link");
const previewAvailable=typeof song.previewUrl==="string"&&song.previewUrl.startsWith("https://");
console.log(
  "PASS Apple Music catalogue discovery:",
  song.trackName,
  "—",
  song.artistName,
  previewAvailable?"(preview URL available for in-app playback)":"(catalog-only; ARYANZZ will not open an external music app)"
);
