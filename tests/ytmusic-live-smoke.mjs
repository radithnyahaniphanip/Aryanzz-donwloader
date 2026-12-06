import assert from "node:assert/strict";

const origin = "https://music.youtube.com";
const endpoint = origin + "/youtubei/v1/search?alt=json";
const userAgent =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0";
const date = new Date().toISOString().slice(0, 10).replaceAll("-", "");
const clientVersion = "1." + date + ".01.00";

async function requestWithRetry(url, options = {}) {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(url, {
        ...options,
        signal: AbortSignal.timeout(20000)
      });
      if (response.ok) return response;
      const body = (await response.text()).slice(0, 300);
      lastError = new Error("HTTP " + response.status + " from YouTube Music: " + body);
    } catch (error) {
      lastError = error;
    }
    if (attempt < 3) await new Promise(resolve => setTimeout(resolve, attempt * 1000));
  }
  throw lastError || new Error("YouTube Music request failed");
}

let visitorData = "";
try {
  const home = await requestWithRetry(origin + "/", {
    headers: { "user-agent": userAgent, accept: "text/html,*/*" }
  });
  const html = await home.text();
  const match = html.match(/"VISITOR_DATA"\s*:\s*"([^"]+)"/);
  if (match) visitorData = match[1];
} catch {
  // Search may still work without visitor data.
}

const client = {
  clientName: "WEB_REMIX",
  clientVersion,
  hl: "en",
  gl: "ID"
};
if (visitorData) client.visitorData = visitorData;

const payload = {
  context: { client, user: {} },
  query: "Daft Punk"
};
const headers = {
  "content-type": "application/json",
  accept: "application/json",
  origin,
  referer: origin + "/",
  "user-agent": userAgent,
  "x-youtube-client-name": "67",
  "x-youtube-client-version": clientVersion
};
if (visitorData) headers["x-goog-visitor-id"] = visitorData;

const response = await requestWithRetry(endpoint, {
  method: "POST",
  headers,
  body: JSON.stringify(payload)
});
const text = await response.text();
let data;
try {
  data = JSON.parse(text);
} catch {
  throw new Error("YouTube Music returned a non-JSON search response");
}

const renderers = [];
function walk(value) {
  if (Array.isArray(value)) {
    for (const item of value) walk(item);
  } else if (value && typeof value === "object") {
    if (value.musicResponsiveListItemRenderer) {
      renderers.push(value.musicResponsiveListItemRenderer);
    }
    for (const item of Object.values(value)) walk(item);
  }
}
walk(data);
assert.ok(renderers.length > 0, "YouTube Music search must return catalogue items");

const first = renderers[0];
const firstColumn = first.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text;
const title = firstColumn?.runs?.map(run => run.text || "").join("").trim() || "catalogue result";
console.log(
  "PASS YouTube Music catalogue search:",
  renderers.length,
  "renderers; first result:",
  title,
  "; visitor data:",
  visitorData ? "present" : "not provided"
);

// Exercise the song-only filter used by ARYANZZ's expanded unified search.
// This improves exact track discovery while keeping catalogue metadata separate
// from the app's independently validated full-track playback sources.
const songResponse = await requestWithRetry(endpoint, {
  method: "POST",
  headers,
  body: JSON.stringify({
    context: { client, user: {} },
    query: "Daft Punk",
    params: "EgWKAQIIAWoMEA4QChADEAQQCRAF"
  })
});
const songText = await songResponse.text();
let songData;
try {
  songData = JSON.parse(songText);
} catch {
  throw new Error("YouTube Music returned a non-JSON song-filtered response");
}
const songRenderers = [];
function walkSongs(value) {
  if (Array.isArray(value)) {
    for (const item of value) walkSongs(item);
  } else if (value && typeof value === "object") {
    if (value.musicResponsiveListItemRenderer) {
      songRenderers.push(value.musicResponsiveListItemRenderer);
    }
    for (const item of Object.values(value)) walkSongs(item);
  }
}
walkSongs(songData);
assert.ok(songRenderers.length > 0,
  "YouTube Music song-filtered search must return exact song catalogue items");
console.log("PASS YouTube Music song-filtered search:", songRenderers.length, "song results");
