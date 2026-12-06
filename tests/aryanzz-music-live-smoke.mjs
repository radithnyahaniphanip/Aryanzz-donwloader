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
const tabolaArtists = ["silet open up", "jacson seran", "juan reza", "diva aurel"];
const isTabolaTitle = value => normalize(value).includes("tabola bale");
const isTabolaArtist = value => {
  const artist = normalize(value);
  return tabolaArtists.some(name => artist.includes(normalize(name)));
};
try {
  let tabola = null;
  for (const query of ["Tabola Bale Silet Open Up", "Tabola Bale", "Tabola Bale Jacson Seran"]) {
    const tabolaUrl = new URL(base + "/tracks/search");
    tabolaUrl.searchParams.set("query", query);
    tabolaUrl.searchParams.set("limit", "30");
    tabolaUrl.searchParams.set("sort_method", "relevant");
    tabolaUrl.searchParams.set("app_name", appName);
    const tabolaResponse = await requestWithRetry(tabolaUrl.toString());
    const tabolaPayload = await tabolaResponse.json();
    tabola = (Array.isArray(tabolaPayload.data) ? tabolaPayload.data : []).find(item =>
      isStreamable(item) &&
      normalize(item.title).includes("tabola bale") &&
      isTabolaArtist(trackArtist(item))
    );
    if (tabola) break;
  }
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


// Probe every native full-track catalogue used by ARYANZZ for the user's
// Tabola Bale example. A 30-second Apple preview is deliberately not counted.
const isReusableLicense = value => {
  const license = String(value || "").toLowerCase();
  return !/by-nc|by-nd|non.?commercial|no.?derivatives|all rights reserved/.test(license)
    && (/creativecommons\.org\/licenses\/by(?:-sa)?\/|creativecommons\.org\/publicdomain\//.test(license));
};
const isAudioFile = value => /\.(mp3|m4a|ogg|oga|opus|flac|wav|aac)(?:$|[?#])/i.test(String(value || ""));
const quickJson = async url => {
  const response = await fetch(url, {
    headers: { accept: "application/json", "user-agent": "ARYANZZMusic/1.0 (full-track availability check)" },
    signal: AbortSignal.timeout(12000)
  });
  if (!response.ok) throw new Error("HTTP " + response.status);
  return await response.json();
};
const altCandidates = [];
const providerChecks = [];

const tabolaSearchQueries = [
  "TABOLA BALE Silet Open Up",
  "TABOLA BALE",
  "TABOLA BALE Jacson Seran",
  "TABOLA BALE Juan Reza"
];
const openverseTasks = [];
for (const query of tabolaSearchQueries) {
  for (const source of ["", "jamendo", "freesound"]) {
    openverseTasks.push((async () => {
      const address = new URL("https://api.openverse.org/v1/audio/");
      address.searchParams.set("q", query);
      address.searchParams.set("category", "music");
      address.searchParams.set("filter_dead", "true");
      address.searchParams.set("page_size", "20");
      if (source) address.searchParams.set("source", source);
      const payload = await quickJson(address);
      const rows = Array.isArray(payload.results) ? payload.results : [];
      for (const item of rows) {
        // Openverse reports duration in milliseconds.
        const durationMs = Number(item.duration) || 0;
        if (isTabolaTitle(item.title) && isTabolaArtist(item.creator)
            && item.url && String(item.url).startsWith("https://")
            && isReusableLicense(item.license_url)
            && durationMs > 30000) {
          altCandidates.push({
            source: "Openverse" + (source ? " / " + source : ""),
            title: String(item.title || ""),
            artist: String(item.creator || ""),
            durationSeconds: durationMs > 0 ? durationMs / 1000 : null,
            license: String(item.license || ""),
            url: String(item.url)
          });
        }
      }
      providerChecks.push({
        source: "Openverse" + (source ? " / " + source : ""),
        query, status: "ok", results: rows.length
      });
    })().catch(error => providerChecks.push({
      source: "Openverse" + (source ? " / " + source : ""),
      query, status: String(error).slice(0, 140)
    })));
  }
}

const archiveCheck = (async () => {
  const seen = new Set();
  for (const query of tabolaSearchQueries) {
    const address = new URL("https://archive.org/advancedsearch.php");
    const lucene = query === "TABOLA BALE"
      ? 'mediatype:audio AND licenseurl:http* AND title:"TABOLA BALE"'
      : 'mediatype:audio AND licenseurl:http* AND (title:"TABOLA BALE" OR creator:"Silet Open Up" OR creator:"Jacson Seran" OR creator:"Juan Reza" OR creator:"Diva Aurel")';
    address.searchParams.set("q", lucene);
    for (const field of ["identifier","title","creator","licenseurl","access-restricted-item"]) address.searchParams.append("fl[]", field);
    address.searchParams.set("rows", "15");
    address.searchParams.set("page", "1");
    address.searchParams.set("output", "json");
    const payload = await quickJson(address);
    const docs = Array.isArray(payload?.response?.docs) ? payload.response.docs : [];
    for (const doc of docs.slice(0, 10)) {
      const identifier = String(doc.identifier || "");
      const title = String(doc.title || "");
      const creator = Array.isArray(doc.creator) ? doc.creator.join(" ") : String(doc.creator || "");
      const licenseUrl = Array.isArray(doc.licenseurl) ? doc.licenseurl[0] : doc.licenseurl;
      if (!identifier || seen.has(identifier) || !isTabolaTitle(title) || !isTabolaArtist(creator)
          || !isReusableLicense(licenseUrl) || String(doc["access-restricted-item"] || "").toLowerCase() === "true") continue;
      seen.add(identifier);
      const metadata = await quickJson("https://archive.org/metadata/" + encodeURIComponent(identifier) + "/files?start=0&count=80");
      const files = Array.isArray(metadata.result) ? metadata.result : Array.isArray(metadata.files) ? metadata.files : [];
      const playable = files.find(file => {
        const name = String(file.name || "");
        const duration = Number(file.length) || 0;
        return isAudioFile(name) && !/sample|preview|thumbnail|spectrogram/i.test(name)
          && duration > 30;
      });
      if (playable) altCandidates.push({
        source: "Internet Archive",
        title,
        artist: creator,
        durationSeconds: Number(playable.length) || null,
        license: String(licenseUrl),
        url: "https://archive.org/download/" + encodeURIComponent(identifier) + "/" + encodeURIComponent(String(playable.name))
      });
    }
    providerChecks.push({ source: "Internet Archive", query, status: "ok", results: docs.length });
  }
})().catch(error => providerChecks.push({ source: "Internet Archive", status: String(error).slice(0, 140) }));

const wikimediaCheck = (async () => {
  const seen = new Set();
  for (const query of ["filetype:audio TABOLA BALE Silet Open Up", "filetype:audio TABOLA BALE", "filetype:audio TABOLA BALE Jacson Seran"]) {
    const address = new URL("https://commons.wikimedia.org/w/api.php");
    address.searchParams.set("action", "query");
    address.searchParams.set("format", "json");
    address.searchParams.set("origin", "*");
    address.searchParams.set("generator", "search");
    address.searchParams.set("gsrsearch", query);
    address.searchParams.set("gsrnamespace", "6");
    address.searchParams.set("gsrlimit", "30");
    address.searchParams.set("prop", "imageinfo");
    address.searchParams.set("iiprop", "url|extmetadata");
    const payload = await quickJson(address);
    const pages = Object.values(payload?.query?.pages || {});
    // Wikimedia's search response has no reliable duration field. Keep those
    // results out of the "verified full-track" conclusion until duration can
    // be confirmed from a separate media probe.
    for (const page of pages) {
      const info = page?.imageinfo?.[0];
      const meta = info?.extmetadata || {};
      const title = String(meta.ObjectName?.value || page.title || "").replace(/^File:/i, "").replace(/<[^>]*>/g, " ");
      const artist = String(meta.Artist?.value || meta.Credit?.value || "").replace(/<[^>]*>/g, " ");
      const licenseUrl = String(meta.LicenseUrl?.value || "").replace(/<[^>]*>/g, " ");
      if (seen.has(String(info?.url || "")) || !isAudioFile(info?.url) || !isTabolaTitle(title)
          || !isTabolaArtist(artist) || !isReusableLicense(licenseUrl)) continue;
      seen.add(String(info.url));
      altCandidates.push({
        source: "Wikimedia Commons",
        title,
        artist,
        durationSeconds: null,
        license: String(meta.LicenseShortName?.value || licenseUrl),
        url: String(info.url)
      });
    }
    providerChecks.push({ source: "Wikimedia Commons", query, status: "ok", results: pages.length });
  }
})().catch(error => providerChecks.push({ source: "Wikimedia Commons", status: String(error).slice(0, 140) }));

await Promise.allSettled(openverseTasks.concat([archiveCheck, wikimediaCheck]));
for (const candidate of altCandidates) {
  try {
    const response = await fetch(candidate.url, {
      headers: { range: "bytes=0-0", accept: "audio/*,*/*" },
      redirect: "manual",
      signal: AbortSignal.timeout(12000)
    });
    candidate.streamProbe = [200,206,301,302,303,307,308].includes(response.status) ? "responded" : "HTTP " + response.status;
    if (response.body) await response.body.cancel();
  } catch (error) {
    candidate.streamProbe = String(error).slice(0, 120);
  }
}
console.log("TABOLA_BALE_ALT_SOURCE_REPORT", JSON.stringify({
  candidates: altCandidates.map(({url,...item}) => item),
  providerChecks,
  conclusion: altCandidates.some(item => item.streamProbe === "responded" && Number(item.durationSeconds) > 30)
    ? "A declared full-length, exact-title/artist open-source candidate was found; Android playback still needs emulator verification."
    : "No verified full-length exact-title/artist candidate was found in the queried native catalogues. Do not substitute the Apple 30-second preview."
}));
