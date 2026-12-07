import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";

const endpoint = new URL("https://archive.org/advancedsearch.php");
const query = 'mediatype:audio AND licenseurl:http* AND NOT collection:librivox* AND NOT collection:audio_book* AND NOT collection:podcast* AND (title:"instrumental music" OR creator:"instrumental music" OR subject:"instrumental music")';
endpoint.searchParams.set("q", query);
for (const field of ["identifier", "title", "creator", "licenseurl", "collection", "subject", "access-restricted-item"]) {
  endpoint.searchParams.append("fl[]", field);
}
endpoint.searchParams.set("rows", "25");
endpoint.searchParams.set("page", "1");
endpoint.searchParams.append("sort[]", "downloads desc");
endpoint.searchParams.set("output", "json");

const request = async (url, options = {}) => fetch(url, {
  ...options,
  headers: { accept: "application/json", "user-agent": "ARYANZZMusic/1.0 (read-only catalogue)", ...(options.headers || {}) },
  signal: AbortSignal.timeout(20000)
});

let response = await request(endpoint);
assert.equal(response.status, 200, "Internet Archive advanced search must return HTTP 200");
let payload = await response.json();
let docs = payload?.response?.docs || [];

if (docs.length === 0) {
  const fallback = new URL("https://archive.org/advancedsearch.php");
  fallback.searchParams.set("q", "mediatype:audio AND licenseurl:http*");
  for (const field of ["identifier", "title", "creator", "licenseurl", "access-restricted-item"]) {
    fallback.searchParams.append("fl[]", field);
  }
  fallback.searchParams.set("rows", "25");
  fallback.searchParams.set("page", "1");
  fallback.searchParams.append("sort[]", "downloads desc");
  fallback.searchParams.set("output", "json");
  response = await request(fallback);
  assert.equal(response.status, 200, "Internet Archive fallback search must return HTTP 200");
  payload = await response.json();
  docs = payload?.response?.docs || [];
}

assert.ok(Array.isArray(docs) && docs.length > 0, "Internet Archive must return licensed audio catalogue items");

const isOpenLicense = value => {
  const url = String(Array.isArray(value) ? value[0] || "" : value || "").replace(/^http:/i, "https:");
  return (url.startsWith("https://creativecommons.org/licenses/")
    && !url.toLowerCase().includes("/by-nc")
    && !url.toLowerCase().includes("/by-nd"))
    || url.startsWith("https://creativecommons.org/publicdomain/");
};

const playableExtensions = [".mp3", ".m4a", ".ogg", ".oga", ".opus", ".flac", ".wav"];
const allStrings = value => Array.isArray(value) ? value.join(" ") : String(value || "");
const isSpokenWordItem = item => {
  const combined = [
    item?.identifier,
    item?.title,
    allStrings(item?.collection),
    allStrings(item?.subject)
  ].join(" ").toLowerCase().replace(/[-\s]+/g, "_");
  return /librivox|audio_book|audiobook|podcast|spoken_word|lecture|speech|talk_radio/.test(combined);
};
let playable = null;

for (const item of docs.slice(0, 25)) {
  const identifier = String(item?.identifier || "").trim();
  const license = String(Array.isArray(item?.licenseurl) ? item.licenseurl[0] || "" : item?.licenseurl || "");
  if (!identifier || !isOpenLicense(license) || isSpokenWordItem(item)) continue;
  if (["true", "1", "yes"].includes(String(item["access-restricted-item"] || "").toLowerCase())) continue;

  const filesUrl = new URL(
    "https://archive.org/metadata/" + encodeURIComponent(identifier) + "/files?start=0&count=80"
  );
  let metadataResponse;
  try {
    metadataResponse = await request(filesUrl);
  } catch {
    continue;
  }
  if (!metadataResponse.ok) continue;
  const metadata = await metadataResponse.json();
  const files = metadata?.result || metadata?.files || [];
  const file = files.find(entry => {
    const name = String(entry?.name || "").toLowerCase();
    const isPrivate = ["true", "1", "yes"].includes(String(entry?.private || "false").toLowerCase());
    const size = Number(entry?.size || entry?.length || 0);
    const format = String(entry?.format || "").toLowerCase();
    return !isPrivate && (!size || size >= 64000)
      && !/metadata|thumbnail|encrypted/.test(format)
      && playableExtensions.some(extension => name.endsWith(extension));
  });
  if (!file?.name) continue;

  const mediaUrl = new URL(
    "https://archive.org/download/" + encodeURIComponent(identifier) + "/" + encodeURIComponent(file.name)
  );
  let mediaResponse;
  try {
    mediaResponse = await request(mediaUrl, {
      headers: { range: "bytes=0-0", accept: "audio/*,*/*" },
      redirect: "manual"
    });
  } catch {
    continue;
  }
  if (![200, 206, 301, 302, 303, 307, 308].includes(mediaResponse.status)) continue;
  if (mediaResponse.body) await mediaResponse.body.cancel();
  playable = { item, license, file };
  break;
}

assert.ok(playable, "Internet Archive must expose at least one public, openly licensed audio file");
const identifier = String(playable.item.identifier);
const fileName = String(playable.file.name);
const streamUrl = "https://archive.org/download/" + encodeURIComponent(identifier) + "/" + encodeURIComponent(fileName);
const creator = Array.isArray(playable.item.creator)
  ? playable.item.creator.join(", ")
  : String(playable.item.creator || "Internet Archive creator");
mkdirSync("build-artifacts", { recursive: true });
writeFileSync("build-artifacts/archive-track-meta.json", JSON.stringify({
  source: "internet_archive",
  id: identifier + ":" + fileName,
  title: String(playable.item.title || "Internet Archive QA track"),
  artist: creator,
  streamUrl,
  sourceUrl: "https://archive.org/details/" + encodeURIComponent(identifier),
  license: playable.license,
  licenseUrl: playable.license,
  collection: allStrings(playable.item.collection),
  subject: allStrings(playable.item.subject)
}, null, 2) + "\n");
console.log(
  "PASS Internet Archive licensed audio catalogue and stream:",
  String(playable.item.title || "Untitled").replace(/[\r\n]/g, " ").slice(0, 80),
  "—",
  creator.replace(/[\r\n]/g, " ").slice(0, 60),
  "(" + playable.license + ")"
);
