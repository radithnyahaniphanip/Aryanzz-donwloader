import assert from "node:assert/strict";

const base = (process.env.WORKER_URL || "https://aryanzz-donwloader.aryanz.workers.dev").replace(/\/$/, "");
const request = (path, init = {}) => fetch(base + path, {
  cache: "no-store",
  signal: AbortSignal.timeout(25000),
  ...init
});

async function getJson(path, label) {
  const response = await request(path, { headers: { accept: "application/json" } });
  const bodyText = await response.text();
  let body;
  try { body = JSON.parse(bodyText); }
  catch { throw new Error(label + " did not return JSON (HTTP " + response.status + "): " + bodyText.slice(0, 240)); }
  assert.equal(response.status, 200, label + " failed: " + JSON.stringify(body).slice(0, 300));
  assert.equal(body?.ok, true, label + " returned ok=false: " + JSON.stringify(body).slice(0, 300));
  return body;
}

const catalog = await getJson("/api/donghua/catalog", "Donghua catalogue");
assert.ok(Array.isArray(catalog.items) && catalog.items.length > 0, "Donghua catalogue must contain titles");
const series = catalog.items.find(item => /renegade immortal/i.test(item.title))
  || catalog.items.find(item => item.seriesUrl);
assert.ok(series?.seriesUrl, "Catalogue must include a valid series URL");

const genres = await getJson("/api/donghua/genres", "Donghua genres");
assert.ok(Array.isArray(genres.genres) && genres.genres.length === 29, "All 29 Donghua genres must be exposed by the live API");

const genreResults = [];
for (let offset = 0; offset < genres.genres.length; offset += 3) {
  const batch = genres.genres.slice(offset, offset + 3);
  const rows = await Promise.all(batch.map(async genre => {
    assert.ok(genre?.name && genre?.slug, "Every Donghua genre must have a name and slug");
    const page = await getJson("/api/donghua/catalog?genre=" + encodeURIComponent(genre.slug),
      "Donghua genre " + genre.name);
    assert.equal(page.genre, genre.slug, "Genre page must preserve the selected genre slug");
    assert.ok(Array.isArray(page.items) && page.items.length > 0,
      "Genre " + genre.name + " must open with at least one title");
    return { name: genre.name, count: page.items.length };
  }));
  genreResults.push(...rows);
}
assert.equal(genreResults.length, 29, "Every supported Donghua genre must be checked");
console.log("✔ All 29 Donghua genre pages returned titles.");

const schedule = await getJson("/api/donghua/schedule", "Donghua schedule");
assert.ok(Array.isArray(schedule.days) && Number(schedule.total) > 0, "Donghua schedule must contain upcoming episodes");

const slug = new URL(series.seriesUrl).pathname.split("/").filter(Boolean).pop();
const episodes = await getJson("/api/donghua/episodes?slug=" + encodeURIComponent(slug), "Donghua episodes");
assert.ok(Array.isArray(episodes.episodes) && episodes.episodes.length > 0, "Series detail must contain episodes");
assert.ok(Number(episodes.total) >= episodes.episodes.length, "Episode pagination total must be consistent");
assert.equal(episodes.type, "Donghua", "Series type must be parsed");
assert.match(String(episodes.year || ""), /^20\d{2}$/, "Series release year must be parsed");
assert.ok(String(episodes.synopsis || "").length > 30, "Series synopsis must not be empty");
assert.ok(String(episodes.rating || "").length > 0, "Series rating must be parsed");

const episode = episodes.episodes.find(item => /episode-168$/.test(item.url)) || episodes.episodes[0];
assert.ok(episode?.url, "Episode list must expose a playable source page URL");

const servers = await getJson("/api/donghua/servers?url=" + encodeURIComponent(episode.url), "Donghua player servers");
assert.ok(Array.isArray(servers.servers), "Player server response must contain a servers array");
assert.ok(Number(servers.count) > 0, "At least one server option must be detected for a playable episode");
const firstServer = servers.servers[0];
assert.ok(firstServer?.hash && firstServer?.label, "Server list must expose a selectable source hash and label");
const resolvedServer = await getJson(
  "/api/donghua/server-source?hash=" + encodeURIComponent(firstServer.hash),
  "Donghua selected server source"
);
assert.match(String(resolvedServer.url || ""), /^https:\/\//, "Selected server must resolve to a secure iframe URL");
assert.ok(["iframe", "video"].includes(String(resolvedServer.type || "").toLowerCase()),
  "Selected server must declare a supported player type");

const posterUrl = episode.thumbnail || episodes.image || series.image;
assert.ok(posterUrl, "Series or episode must provide poster artwork");
const imageResponse = await request("/api/donghua/image?url=" + encodeURIComponent(posterUrl), {
  headers: { accept: "image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8" }
});
assert.equal(imageResponse.status, 200, "Donghua poster proxy must return HTTP 200");
assert.match(String(imageResponse.headers.get("content-type") || ""), /^image\//i, "Poster proxy must return an image content type");
const imageBytes = await imageResponse.arrayBuffer();
assert.ok(imageBytes.byteLength > 512, "Poster proxy must return non-empty image bytes");

console.log("✔ Live Donghua smoke passed: catalogue, genres, schedule, series metadata, episodes, player servers and poster image.");
