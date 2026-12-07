import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";

const endpoint = new URL("https://commons.wikimedia.org/w/api.php");
endpoint.searchParams.set("action", "query");
endpoint.searchParams.set("format", "json");
endpoint.searchParams.set("origin", "*");
endpoint.searchParams.set("generator", "search");
endpoint.searchParams.set("gsrsearch", "filetype:audio instrumental music");
endpoint.searchParams.set("gsrnamespace", "6");
endpoint.searchParams.set("gsrlimit", "30");
endpoint.searchParams.set("prop", "imageinfo");
endpoint.searchParams.set("iiprop", "url|extmetadata");

const request = async url => fetch(url, {
  headers: {
    accept: "application/json",
    "user-agent": "ARYANZZMusic/1.0 (Android; https://aryanzz-donwloader.aryanz.workers.dev)"
  },
  signal: AbortSignal.timeout(20000)
});

const isAudio = url => /\.(mp3|ogg|oga|opus|flac|wav|m4a|aac)(?:$|[?#])/i.test(String(url || ""));
const isOpenLicense = (url, name) => {
  const combined = (String(url || "") + " " + String(name || "")).toLowerCase();
  if (/by-nc|by-nd|non.?commercial|no.?derivatives|all rights reserved/.test(combined)) return false;
  return /creativecommons\.org\/licenses\/by\//.test(combined)
    || /creativecommons\.org\/licenses\/by-sa\//.test(combined)
    || /creativecommons\.org\/publicdomain\//.test(combined);
};

let response = await request(endpoint);
assert.equal(response.status, 200, "Wikimedia Commons API must return HTTP 200");
let payload = await response.json();
let pages = Object.values(payload?.query?.pages || {});

if (!pages.length) {
  endpoint.searchParams.set("gsrsearch", "filetype:audio");
  response = await request(endpoint);
  assert.equal(response.status, 200, "Wikimedia Commons fallback search must return HTTP 200");
  payload = await response.json();
  pages = Object.values(payload?.query?.pages || {});
}

const cleanMediaUrl = value => {
  const url = new URL(String(value || ""));
  for (const key of [...url.searchParams.keys()]) {
    if (key.toLowerCase().startsWith("utm_")) url.searchParams.delete(key);
  }
  return url.href;
};

const candidate = pages.map(page => {
  const info = page?.imageinfo?.[0];
  const metadata = info?.extmetadata || {};
  const mediaUrl = cleanMediaUrl(info?.url || "");
  const licenseUrl = String(metadata?.LicenseUrl?.value || "").replace(/<[^>]*>/g, "").trim();
  const licenseName = String(metadata?.LicenseShortName?.value || "").replace(/<[^>]*>/g, "").trim();
  if (!isAudio(mediaUrl) || !mediaUrl.startsWith("https://") || !isOpenLicense(licenseUrl, licenseName)) return null;
  return { page, mediaUrl, licenseUrl, licenseName };
}).find(Boolean);

assert.ok(candidate, "Wikimedia Commons must return public audio with CC BY, CC BY-SA, CC0 or Public Domain metadata");

const mediaResponse = await fetch(candidate.mediaUrl, {
  headers: {
    range: "bytes=0-0",
    accept: "audio/*,*/*",
    "user-agent": "ARYANZZMusic/1.0 (Android; https://aryanzz-donwloader.aryanz.workers.dev)"
  },
  redirect: "follow",
  signal: AbortSignal.timeout(20000)
});
assert.ok(
  [200, 206].includes(mediaResponse.status),
  "Wikimedia Commons final audio URL must return media bytes; got HTTP " + mediaResponse.status
);
const mediaType = String(mediaResponse.headers.get("content-type") || "").toLowerCase();
assert.ok(
  mediaType.startsWith("audio/") || ["application/octet-stream", "application/ogg", "application/x-ogg"].includes(mediaType),
  "Wikimedia Commons must return an audio content type; got " + mediaType
);
if (mediaResponse.body) await mediaResponse.body.cancel();

const metadata = candidate.page.imageinfo?.[0]?.extmetadata || {};
const cleanMetadata = value => String(value || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const title = cleanMetadata(metadata.ObjectName?.value) ||
  String(candidate.page.title || "Wikimedia Commons QA track").replace(/^File:/i, "");
const artist = cleanMetadata(metadata.Artist?.value) ||
  cleanMetadata(metadata.Credit?.value) || "Wikimedia Commons contributor";
const pageId = String(candidate.page.pageid || "");
mkdirSync("build-artifacts", { recursive: true });
writeFileSync("build-artifacts/wikimedia-track-meta.json", JSON.stringify({
  source: "wikimedia_commons",
  id: "commons-" + pageId,
  title,
  artist,
  streamUrl: candidate.mediaUrl,
  sourceUrl: "https://commons.wikimedia.org/?curid=" + pageId,
  license: candidate.licenseName,
  licenseUrl: candidate.licenseUrl
}, null, 2) + "\n");

console.log(
  "PASS Wikimedia Commons open audio catalogue and media URL:",
  String(candidate.page.title || "Untitled").replace(/[\r\n]/g, " ").slice(0, 90),
  "(" + candidate.licenseName + ")"
);
