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
  previewAvailable?"(preview metadata present; not used as full-track playback)":"(catalog-only; no external music-app handoff)"
);

// Verify the Indonesian song example requested for ARYANZZ Music has real
// Apple catalogue artwork and an official store destination. A preview is
// optional because Apple does not expose one for every recording.
async function searchApple(query, country) {
  const target = new URL("https://itunes.apple.com/search");
  target.searchParams.set("term", query);
  target.searchParams.set("entity", "song");
  target.searchParams.set("country", country);
  target.searchParams.set("limit", "25");
  const result = await fetch(target, {
    headers: { accept: "application/json", "user-agent": "ARYANZZMusic/1.0" },
    signal: AbortSignal.timeout(20000)
  });
  assert.equal(result.status, 200, "Apple catalogue search for " + query + " (" + country + ") must return HTTP 200");
  const data = await result.json();
  assert.ok(Array.isArray(data.results), "Apple catalogue search must return a results array");
  return data.results;
}
const normalize = value => String(value || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/\s+/g, " ");
assert.equal(normalize("Tabola Bale!"), "tabola bale", "Artwork matching must normalize Unicode text and whitespace correctly.");
let tabolaResults = await searchApple("Tabola Bale", "id");
if (!tabolaResults.length) tabolaResults = await searchApple("Tabola Bale", "us");
const tabola = tabolaResults.find(item =>
  item?.kind === "song" && normalize(item.trackName).includes("tabola bale") &&
  typeof item.artworkUrl100 === "string" && item.artworkUrl100.startsWith("https://") &&
  typeof item.trackViewUrl === "string" && item.trackViewUrl.startsWith("https://")
);
assert.ok(tabola, "Apple catalogue must provide Tabola Bale with cover artwork and an official store link");
const tabolaPreview = typeof tabola.previewUrl === "string" && tabola.previewUrl.startsWith("https://");
console.log("PASS Tabola Bale artwork:", tabola.trackName, "—", tabola.artistName,
  tabolaPreview ? "(30-second preview metadata present; not treated as a full track)" : "(artwork verified; commercial playback requires an authorized native stream)");
