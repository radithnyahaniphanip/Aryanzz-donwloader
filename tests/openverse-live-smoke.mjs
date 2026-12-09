import assert from "node:assert/strict";

const endpoint = new URL("https://api.openverse.org/v1/audio/");
endpoint.searchParams.set("q", "instrumental music");
endpoint.searchParams.set("category", "music");
endpoint.searchParams.set("filter_dead", "true");
endpoint.searchParams.set("page", "1");
endpoint.searchParams.set("page_size", "10");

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

const allowedLicense = item => {
  const code = String(item?.license || "").trim().toLowerCase();
  const url = String(item?.license_url || "").trim().toLowerCase();
  if (code.includes("nc") || code.includes("nd") || url.includes("/by-nc") || url.includes("/by-nd")) return false;
  if (!url.startsWith("https://creativecommons.org/")) return false;
  if (code === "cc0") return url.includes("/publicdomain/zero/");
  if (code === "publicdomain" || code === "public-domain") return url.includes("/publicdomain/mark/");
  if (code === "by") return url.includes("/licenses/by/");
  return code === "by-sa" && url.includes("/licenses/by-sa/");
};

const track = payload.results.find(item =>
  item &&
  item.category === "music" &&
  item.id &&
  item.title &&
  typeof item.url === "string" && item.url.startsWith("https://") &&
  typeof item.foreign_landing_url === "string" && item.foreign_landing_url.startsWith("https://") &&
  typeof item.license === "string" && item.license.length > 0 &&
  typeof item.license_url === "string" && item.license_url.startsWith("https://") &&
  allowedLicense(item)
);
assert.ok(track, "Openverse must return music with a direct media URL and license attribution");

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

const { mkdirSync, writeFileSync } = await import("node:fs");
mkdirSync("build-artifacts", { recursive: true });
writeFileSync("build-artifacts/openverse-track-meta.json", JSON.stringify({
  source: "openverse",
  id: String(track.id),
  title: String(track.title || "Openverse QA track"),
  artist: String(track.creator || "Openverse creator"),
  streamUrl: String(track.url),
  sourceUrl: String(track.foreign_landing_url),
  license: String(track.license),
  licenseUrl: String(track.license_url)
}, null, 2) + "\n");

console.log(
  "PASS Openverse music catalogue and media URL:",
  String(track.title || "Untitled").replace(/[\r\n]/g, " ").slice(0, 80),
  "—",
  String(track.creator || "Unknown creator").replace(/[\r\n]/g, " ").slice(0, 60),
  "(" + String(track.provider || track.source || "Openverse") + ", " + track.license + ")"
);
