import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";

const endpoint = new URL("https://api.openverse.org/v1/audio/");
endpoint.searchParams.set("q", "instrumental music");
endpoint.searchParams.set("category", "music");
endpoint.searchParams.set("filter_dead", "true");
endpoint.searchParams.set("page", "1");
endpoint.searchParams.set("page_size", "20");

const response = await fetch(endpoint, {
  headers: {
    accept: "application/json",
    "user-agent": "ARYANZZMusic/1.0"
  },
  signal: AbortSignal.timeout(20000)
});
assert.equal(response.status, 200, "Openverse audio search must return HTTP 200");
const payload = await response.json();
assert.ok(Array.isArray(payload.results), "Openverse response must include results");

const isReusableLicense = item => {
  const code = String(item?.license || "").toLowerCase();
  const url = String(item?.license_url || "").toLowerCase();
  return ["by", "by-sa", "cc0", "pdm", "publicdomain"].includes(code)
    || /creativecommons\.org\/licenses\/by(?:-sa)?\/|creativecommons\.org\/publicdomain\//.test(url);
};
const eligibleTracks = payload.results.filter(item =>
  item &&
  item.category === "music" &&
  typeof item.url === "string" && item.url.startsWith("https://") &&
  typeof item.foreign_landing_url === "string" && item.foreign_landing_url.startsWith("https://") &&
  typeof item.license === "string" && item.license.length > 0 &&
  isReusableLicense(item) &&
  !/by-nc|by-nd|non.?commercial|no.?derivatives|all rights reserved/i.test(item.license) &&
  typeof item.license_url === "string" && item.license_url.startsWith("https://") &&
  !/\/by-nc\/|\/by-nd\//i.test(item.license_url) &&
  (!(Number(item.duration) > 0) || Number(item.duration) > 30000)
);
const track = eligibleTracks.find(item => Number(item.duration) > 30000) || eligibleTracks[0];
assert.ok(track, "Openverse must return licensed music with a direct media URL and no declared preview-length duration");

const mediaResponse = await fetch(track.url, {
  method: "GET",
  headers: { range: "bytes=0-0", accept: "audio/*,*/*" },
  redirect: "manual",
  signal: AbortSignal.timeout(20000)
});
assert.ok(
  [200, 206, 301, 302, 303, 307, 308].includes(mediaResponse.status),
  "Openverse media URL must respond with audio or a redirect"
);
if (mediaResponse.body) await mediaResponse.body.cancel();

// Hand a verified, declared full-length Openverse recording to the Android
// emulator so the native player is tested against a second streaming provider.
// Unknown-duration entries remain valid catalogue results, but are not used
// for this full-track playback assertion.
if (Number(track.duration) > 30000) {
  mkdirSync("build-artifacts", { recursive: true });
  writeFileSync("build-artifacts/openverse-stream-url.txt", track.url + String.fromCharCode(10));
  writeFileSync("build-artifacts/openverse-track-meta.json", JSON.stringify({
    id: String(track.id || ""),
    title: String(track.title || "Openverse full track"),
    artist: String(track.creator || "Unknown creator"),
    durationMs: Number(track.duration),
    durationSeconds: Number(track.duration) / 1000,
    provider: String(track.provider || track.source || "Openverse"),
    license: String(track.license || ""),
    licenseUrl: String(track.license_url || ""),
    sourceUrl: String(track.foreign_landing_url || ""),
    streamUrl: String(track.url)
  }, null, 2) + String.fromCharCode(10));
}

console.log(
  "PASS Openverse music catalogue and media URL:",
  String(track.title || "Untitled").replace(/[\\r\\n]/g, " ").slice(0, 80),
  "—",
  String(track.creator || "Unknown creator").replace(/[\\r\\n]/g, " ").slice(0, 60),
  "(" + String(track.provider || track.source || "Openverse") + ", " + track.license
    + ", " + (Number(track.duration) > 0
      ? Math.round(Number(track.duration) / 1000) + " seconds"
      : "duration unknown") + ")"
);

// Verify that Openverse accepts the source filters used by the app's
// Jamendo and Freesound discovery fallback. Empty catalogues are valid;
// a rejected filter is not.
for (const source of ["jamendo", "freesound"]) {
  const filtered = new URL("https://api.openverse.org/v1/audio/");
  filtered.searchParams.set("q", "instrumental music");
  filtered.searchParams.set("category", "music");
  filtered.searchParams.set("filter_dead", "true");
  filtered.searchParams.set("page", "1");
  filtered.searchParams.set("page_size", "5");
  filtered.searchParams.set("source", source);
  const filteredResponse = await fetch(filtered, {
    headers: { accept: "application/json", "user-agent": "ARYANZZMusic/1.0" },
    signal: AbortSignal.timeout(20000)
  });
  assert.equal(filteredResponse.status, 200,
    "Openverse must accept the " + source + " source filter");
  const filteredPayload = await filteredResponse.json();
  assert.ok(Array.isArray(filteredPayload.results),
    "Openverse " + source + " response must include results");
  console.log("PASS Openverse " + source + " catalogue filter:",
    filteredPayload.results.length, "results");
}
