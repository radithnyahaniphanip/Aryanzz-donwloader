import assert from "node:assert/strict";

const base = String(process.env.WORKER_URL || "https://aryanzz-donwloader.aryanz.workers.dev").replace(/\/+$/, "");
const signal = ms => AbortSignal.timeout(ms);

async function requestJson(path, options = {}, timeoutMs = 25000) {
  const response = await fetch(base + path, { cache: "no-store", ...options, signal: signal(timeoutMs) });
  const data = await response.json().catch(() => ({}));
  return { response, data };
}
async function postJson(path, body, timeoutMs = 25000) {
  return requestJson(path, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(body)
  }, timeoutMs);
}
function imageSignature(bytes, mime) {
  return (mime === "image/jpeg" && bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    || (mime === "image/png" && bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47)
    || (mime === "image/gif" && bytes.length >= 6 && /^GIF8[79]a$/.test(String.fromCharCode(...bytes.slice(0, 6))))
    || (mime === "image/webp" && bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP")
    || (mime === "image/avif" && bytes.length >= 12 && String.fromCharCode(...bytes.slice(4, 8)) === "ftyp" && /^(avif|avis)$/.test(String.fromCharCode(...bytes.slice(8, 12))));
}
async function probeImage(rawUrl) {
  const url = new URL(rawUrl, base);
  assert.equal(url.origin, new URL(base).origin, "Image proxy must stay on the ARYANZZ Worker origin.");
  const response = await fetch(url, { headers: { accept: "image/*" }, cache: "no-store", signal: signal(18000) });
  const mime = String(response.headers.get("content-type") || "").split(";")[0].toLowerCase();
  const disposition = String(response.headers.get("content-disposition") || "");
  const reader = response.body?.getReader();
  let bytes = new Uint8Array();
  try { if (reader) { const part = await reader.read(); bytes = part.value || bytes; } }
  finally { await reader?.cancel().catch(() => {}); }
  return { http: response.status, mime, disposition, bytes: bytes.byteLength, signatureValid: imageSignature(bytes, mime) };
}

const report = { worker: base, searches: {}, playlists: {}, generatedAt: new Date().toISOString() };

const health = await requestJson("/api/health");
assert.ok(health.response.ok && health.data.ok === true, "Production Worker health check failed.");
report.health = { http: health.response.status, version: health.data.version || null };

const platforms = await requestJson("/api/platform/status");
assert.ok(platforms.response.ok && platforms.data.ok === true, "Platform status endpoint failed.");
report.platformStatus = {
  platformCount: Number(platforms.data.platformCount) || 0,
  titleSearchReady: (platforms.data.platforms || []).filter(item => item.titleSearch === true).length,
  videoSearchReady: (platforms.data.platforms || []).filter(item => item.searchModes?.includes("video")).length,
  audioSearchReady: (platforms.data.platforms || []).filter(item => item.searchModes?.includes("audio")).length,
  imageSearchReady: (platforms.data.platforms || []).filter(item => item.searchModes?.includes("image")).length
};

const video = await postJson("/api/social/search", { platform: "youtube", query: "Tabola Bale", mediaType: "video" });
const videoItems = Array.isArray(video.data.results) ? video.data.results : [];
report.searches.video = { http: video.response.status, ok: video.response.ok && video.data.ok !== false, results: videoItems.length, first: videoItems[0] ? { title: videoItems[0].title, platform: videoItems[0].platform, urlHost: (() => { try { return new URL(videoItems[0].url).hostname; } catch { return null; } })() } : null, error: video.data.error || null };

const audioQueries = [
  ["all", "/api/social/search", { platform: "all", query: "lofi hip hop", mediaType: "audio" }],
  ["soundcloud", "/api/social/search", { platform: "soundcloud", query: "lofi hip hop", mediaType: "audio" }]
];
for (const [name, path, body] of audioQueries) {
  try {
    const result = await postJson(path, body);
    const items = Array.isArray(result.data.results) ? result.data.results : [];
    report.searches["audio_" + name] = { http: result.response.status, ok: result.response.ok && result.data.ok !== false, results: items.length, first: items[0] ? { title: items[0].title, platform: items[0].platform } : null, error: result.data.error || null };
    if (items.length) break;
  } catch (error) {
    report.searches["audio_" + name] = { error: String(error?.message || error).slice(0, 180) };
  }
}

async function externalJson(url, timeoutMs = 18000) {
  const response = await fetch(url, { headers: { accept: "application/json" }, cache: "no-store", signal: signal(timeoutMs) });
  const data = await response.json().catch(() => ({}));
  return { response, data };
}
function allowedOpenverseLicense(item) {
  const code = String(item.license || "").toLowerCase();
  const url = String(item.license_url || "").toLowerCase();
  const approvedUrl = url.includes("creativecommons.org/licenses/by/")
    || url.includes("creativecommons.org/licenses/by-sa/")
    || url.includes("creativecommons.org/publicdomain/");
  return ["cc0", "publicdomain", "public-domain", "by", "ccby", "by-sa", "ccby-sa"].includes(code)
    || (approvedUrl && !/by-nc|by-nd|non.?commercial|no.?derivatives/.test(url));
}
report.searches.musicProviders = {};
try {
  const audius = await externalJson("https://discoveryprovider.audius.co/v1/tracks/search?query=" + encodeURIComponent("lofi hip hop") + "&limit=12&sort_method=relevant&app_name=ARYANZZMusic");
  const tracks = Array.isArray(audius.data.data) ? audius.data.data.filter(item => item && item.id && item.is_streamable !== false) : [];
  report.searches.musicProviders.audius = { http: audius.response.status, ok: audius.response.ok, results: tracks.length, first: tracks[0] ? { title: tracks[0].title, artist: tracks[0].user?.name || null } : null };
} catch (error) {
  report.searches.musicProviders.audius = { error: String(error?.message || error).slice(0, 180) };
}
try {
  const openverse = await externalJson("https://api.openverse.org/v1/audio/?q=" + encodeURIComponent("lofi hip hop") + "&category=music&filter_dead=true&page_size=16");
  const tracks = Array.isArray(openverse.data.results) ? openverse.data.results.filter(allowedOpenverseLicense) : [];
  report.searches.musicProviders.openverse = { http: openverse.response.status, ok: openverse.response.ok, results: tracks.length, first: tracks[0] ? { title: tracks[0].title, creator: tracks[0].creator, license: tracks[0].license } : null };
} catch (error) {
  report.searches.musicProviders.openverse = { error: String(error?.message || error).slice(0, 180) };
}
try {
  const apple = await externalJson("https://itunes.apple.com/search?term=" + encodeURIComponent("lofi hip hop") + "&entity=song&limit=12");
  const tracks = Array.isArray(apple.data.results) ? apple.data.results : [];
  report.searches.musicProviders.apple = { http: apple.response.status, ok: apple.response.ok, results: tracks.length, first: tracks[0] ? { title: tracks[0].trackName, artist: tracks[0].artistName } : null };
} catch (error) {
  report.searches.musicProviders.apple = { error: String(error?.message || error).slice(0, 180) };
}
try {
  const spotify = await externalJson("https://open.spotify.com/oembed?url=" + encodeURIComponent("https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M"));
  report.searches.musicProviders.spotifyEmbed = { http: spotify.response.status, ok: spotify.response.ok, title: spotify.data.title || null, author: spotify.data.author_name || null };
} catch (error) {
  report.searches.musicProviders.spotifyEmbed = { error: String(error?.message || error).slice(0, 180) };
}

const image = await postJson("/api/image/search", { platform: "all", query: "cat" }, 35000);
const imageGroups = Array.isArray(image.data.results) ? image.data.results : [];
const firstImage = imageGroups.find(group => Array.isArray(group.images) && group.images.length)?.images?.[0] || null;
report.searches.image = { http: image.response.status, ok: image.response.ok && image.data.ok !== false, results: Number(image.data.imageCount) || imageGroups.length, first: firstImage ? { title: firstImage.title, platform: firstImage.platform } : null, error: image.data.error || null };
if (firstImage?.previewUrl && firstImage?.downloadUrl) {
  const [preview, download] = await Promise.all([
    probeImage(firstImage.previewUrl).catch(error => ({ error: String(error?.message || error).slice(0, 160) })),
    probeImage(firstImage.downloadUrl).catch(error => ({ error: String(error?.message || error).slice(0, 160) }))
  ]);
  report.searches.image.preview = preview;
  report.searches.image.download = download;
  report.searches.image.downloadReady = preview.http === 200 && preview.mime?.startsWith("image/") && preview.signatureValid === true
    && download.http === 200 && download.mime?.startsWith("image/") && download.signatureValid === true && /attachment/i.test(download.disposition || "");
}

const playlistStatus = await requestJson("/api/playlist/status");
report.playlists.status = { http: playlistStatus.response.status, ok: playlistStatus.response.ok && playlistStatus.data.ok !== false, youtube: playlistStatus.data.youtube || null, spotify: playlistStatus.data.spotify || null };

async function playlistSearch(platform, query) {
  const path = "/api/playlist/search?platform=" + encodeURIComponent(platform) + "&query=" + encodeURIComponent(query);
  const result = await requestJson(path, {}, 30000);
  const items = Array.isArray(result.data.items) ? result.data.items : [];
  return { http: result.response.status, ok: result.response.ok && result.data.ok === true, source: result.data.source || null, results: items.length, first: items[0] ? { title: items[0].title || null, url: items[0].url || null } : null, error: result.data.error || null };
}
report.playlists.youtube = await playlistSearch("youtube", "lofi hip hop");
if (!report.playlists.youtube.results) {
  try {
    const fallback = await postJson("/api/media/playlist-search", { query: "lofi hip hop" }, 25000);
    const items = Array.isArray(fallback.data.results) ? fallback.data.results : [];
    report.playlists.youtubeFallback = { http: fallback.response.status, ok: fallback.response.ok && fallback.data.ok === true, results: items.length, provider: fallback.data.provider || null, error: fallback.data.error || null };
  } catch (error) {
    report.playlists.youtubeFallback = { error: String(error?.message || error).slice(0, 180) };
  }
}
report.playlists.spotify = await playlistSearch("spotify", "lofi hip hop playlist");
const spotifyMusic = await requestJson("/api/music/search?query=" + encodeURIComponent("Tabola Bale"), {}, 25000);
const spotifyTracks = Array.isArray(spotifyMusic.data.results) ? spotifyMusic.data.results : Array.isArray(spotifyMusic.data.items) ? spotifyMusic.data.items : [];
report.playlists.spotifyTrackSearch = { http: spotifyMusic.response.status, ok: spotifyMusic.response.ok && spotifyMusic.data.ok !== false, results: spotifyTracks.length, code: spotifyMusic.data.code || null, source: spotifyMusic.data.source || null, error: spotifyMusic.data.error || null };
const spotifyUrl = "https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M";
const spotifyEmbed = await requestJson("/api/playlist/resolve?url=" + encodeURIComponent(spotifyUrl), {}, 25000);
const spotifyEmbedUrl = "https://open.spotify.com/embed/playlist/37i9dQZF1DXcBWIGoYBM5M";
let spotifyEmbedHttp = 0;
try {
  const response = await fetch(spotifyEmbedUrl, { headers: { accept: "text/html" }, redirect: "follow", cache: "no-store", signal: signal(12000) });
  spotifyEmbedHttp = response.status;
  await response.body?.cancel().catch(() => {});
} catch {}
report.playlists.spotifyEmbed = {
  http: spotifyEmbed.response.status,
  ok: spotifyEmbed.response.ok && spotifyEmbed.data.ok !== false,
  canDownload: spotifyEmbed.data.canDownload === true,
  metadataAvailable: Boolean(spotifyEmbed.data.title),
  officialEmbedUrl: spotifyEmbedUrl,
  officialEmbedHttp: spotifyEmbedHttp,
  officialEmbedReady: spotifyEmbedHttp === 200,
  title: spotifyEmbed.data.title || null,
  error: spotifyEmbed.data.error || null
};

console.log("LIVE_SEARCH_PLAYLIST_REPORT " + JSON.stringify(report));

assert.ok(report.searches.video.ok && report.searches.video.results > 0, "Video title search returned no results.");
const audio = report.searches.audio_all?.results ? report.searches.audio_all : report.searches.audio_soundcloud;
assert.ok(audio?.ok && audio.results > 0, "Audio title search returned no results from global or SoundCloud search.");
assert.ok((report.searches.musicProviders.audius?.results || 0) + (report.searches.musicProviders.openverse?.results || 0) > 0, "Music player could not retrieve any real Audius or openly licensed Openverse audio results.");
assert.ok(report.searches.image.ok && report.searches.image.results > 0, "Image title search returned no verified results.");
assert.ok(report.searches.image.downloadReady === true, "Image preview/download proxy did not return a real image with an attachment response.");

const youtubeRequired = playlistStatus.data.youtube?.officialApi === true;
const spotifyRequired = playlistStatus.data.spotify?.officialMetadataApi === true && playlistStatus.data.spotify?.titleSearch !== "unavailable";
if (youtubeRequired) assert.ok(report.playlists.youtube.ok && report.playlists.youtube.results > 0, "Configured YouTube playlist search returned no results.");
if (spotifyRequired) assert.ok(report.playlists.spotify.ok && report.playlists.spotify.results > 0, "Configured Spotify playlist search returned no results.");
assert.ok(spotifyEmbed.response.ok, "Spotify playlist resolve/embed endpoint did not respond successfully.");
