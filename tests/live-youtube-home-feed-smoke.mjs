import assert from "node:assert/strict";

const base = (process.env.WORKER_URL || "https://aryanzz-donwloader.aryanz.workers.dev").replace(/\/$/, "");
const timeout = () => AbortSignal.timeout(20000);

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function getJson(path, label) {
  let lastNetworkError = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    let response;
    try {
      response = await fetch(base + path, {
        cache: "no-store",
        signal: timeout(),
        headers: { accept: "application/json" }
      });
    } catch (error) {
      lastNetworkError = error;
      if (attempt === 3) throw new Error(label + " network request failed after retries: " + String(error?.message || error));
      await sleep(500 * (attempt + 1));
      continue;
    }

    if ([502, 503, 504].includes(response.status) && attempt < 3) {
      lastNetworkError = new Error(label + " temporary HTTP " + response.status);
      await response.body?.cancel().catch(() => {});
      await sleep(500 * (attempt + 1));
      continue;
    }

    const raw = await response.text();
    let payload;
    try { payload = JSON.parse(raw); }
    catch { throw new Error(label + " did not return JSON (HTTP " + response.status + "): " + raw.slice(0, 220)); }
    assert.equal(response.status, 200, label + " failed: " + JSON.stringify(payload).slice(0, 260));
    assert.equal(payload?.ok, true, label + " returned ok=false: " + JSON.stringify(payload).slice(0, 260));
    return payload;
  }
  throw lastNetworkError || new Error(label + " failed after bounded retries.");
}

function isYoutubeVideo(item) {
  if (!item || typeof item.title !== "string" || !item.title.trim()) return false;
  try {
    const url = new URL(item.url);
    const host = url.hostname.toLowerCase();
    const validHost = host === "youtube.com" || host === "www.youtube.com"
      || host === "m.youtube.com" || host === "youtu.be";
    const id = url.searchParams.get("v")
      || url.pathname.match(/\/(?:shorts|embed)\/([A-Za-z0-9_-]{11})/)?.[1]
      || (host === "youtu.be" ? url.pathname.split("/").filter(Boolean)[0] : "");
    return validHost && /^[A-Za-z0-9_-]{11}$/.test(String(id || ""))
      && /^https:\/\//i.test(String(item.thumbnail || ""));
  } catch {
    return false;
  }
}

const feed = await getJson("/api/youtube/home-feed", "YouTube Home feed");
assert.ok(Array.isArray(feed.results) && feed.results.length > 0,
  "Live Home feed must contain at least one video");
function durationSeconds(item) {
  const raw = item?.durationSeconds ?? item?.duration ?? item?.lengthSeconds;
  if (typeof raw === "number") return raw;
  const value = String(raw || "").trim();
  if (/^[0-9]+$/.test(value)) return Number(value);
  const parts = value.split(":").map(Number);
  return parts.length > 1 && parts.every(Number.isFinite)
    ? parts.reduce((total, part) => total * 60 + part, 0) : 0;
}
function youtubeId(item) {
  try {
    const url = new URL(item.url);
    const parts = url.pathname.split("/").filter(Boolean);
    const marker = parts.findIndex(part => part === "shorts" || part === "embed");
    return url.searchParams.get("v")
      || (marker >= 0 ? parts[marker + 1] : "")
      || (url.hostname === "youtu.be" ? parts[0] : "");
  } catch { return ""; }
}
function isShort(item, seconds = durationSeconds(item)) {
  const url = String(item?.url || "");
  const kind = String(item?.kind || "").toLowerCase();
  return item?.isShort === true || kind === "shorts" || url.toLowerCase().includes("/shorts/")
    || (seconds > 0 && seconds <= 180);
}
const ids = feed.results.slice(0, 15).map(youtubeId).filter(Boolean);
assert.ok(ids.length > 0, "Home feed must expose IDs for duration verification");
const missingDurationIds = feed.results.slice(0, 15)
  .filter(item => durationSeconds(item) <= 0)
  .map(youtubeId).filter(Boolean);
const metadata = missingDurationIds.length
  ? await getJson("/api/youtube/metadata?ids=" + encodeURIComponent(missingDurationIds.join(",")),
      "YouTube Home video duration metadata")
  : { items: [] };
const durationById = new Map((metadata.items || []).map(item =>
  [String(item.id || ""), Number(item.durationSeconds || 0)]));
const secondsFor = item => durationSeconds(item) || durationById.get(youtubeId(item)) || 0;
assert.ok(feed.results.every(item => !isShort(item, secondsFor(item))),
  "Home feed must not mix Shorts or videos up to three minutes into long-form recommendations");
const firstVideo = feed.results.find(item => isYoutubeVideo(item) && secondsFor(item) > 180);
assert.ok(firstVideo, "Home feed must contain a verified long-form YouTube video URL and thumbnail");
assert.ok(feed.results.some(item => secondsFor(item) > 180),
  "Live Home feed must contain a video longer than three minutes after metadata lookup");
assert.ok(firstVideo.title.trim().length > 3, "Featured video title must be populated");

const imageResponse = await fetch(firstVideo.thumbnail, {
  cache: "no-store",
  signal: timeout(),
  headers: { accept: "image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8" }
});
assert.equal(imageResponse.status, 200, "Featured video thumbnail must load");
assert.match(String(imageResponse.headers.get("content-type") || ""), /^image\//i,
  "Featured video thumbnail must return an image content type");
const imageBytes = await imageResponse.arrayBuffer();
assert.ok(imageBytes.byteLength > 512, "Featured video thumbnail must not be empty");

if (feed.continuation && feed.continuation !== "null") {
  const next = await getJson("/api/youtube/home-feed?continuation=" + encodeURIComponent(feed.continuation),
    "YouTube Home feed continuation");
  assert.ok(Array.isArray(next.results) && next.results.length > 0,
    "Home feed pagination must return another page of videos");
}

const searchResponse = await fetch(base + "/api/search", {
  method: "POST",
  cache: "no-store",
  signal: timeout(),
  headers: {
    accept: "application/json",
    "content-type": "application/json",
    origin: base,
    referer: base + "/"
  },
  body: JSON.stringify({ query: "MiawAug" })
});
const searchRaw = await searchResponse.text();
let search;
try { search = JSON.parse(searchRaw); }
catch { throw new Error("YouTube public search did not return JSON (HTTP " + searchResponse.status + ")"); }
assert.equal(searchResponse.status, 200, "YouTube public search must return HTTP 200");
assert.equal(search?.ok, true, "YouTube public search must return ok=true");
assert.ok(Array.isArray(search.results) && search.results.some(isYoutubeVideo),
  "YouTube public search must return at least one valid video with a thumbnail");

console.log("✔ Live YouTube Home smoke passed: feed, featured thumbnail, pagination, and public video search.");
