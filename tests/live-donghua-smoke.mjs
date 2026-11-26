import assert from "node:assert/strict";

const base = (process.env.WORKER_URL || "https://aryanzz-donwloader.aryanz.workers.dev").replace(/\/$/, "");
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const request = (path, init = {}) => fetch(base + path, {
  cache: "no-store",
  signal: AbortSignal.timeout(25000),
  ...init
});

async function getJson(path, label) {
  for (let attempt = 0; attempt < 3; attempt++) {
    let response;
    let bodyText;
    try {
      response = await request(path, { headers: { accept: "application/json" } });
      bodyText = await response.text();
    } catch (error) {
      if (attempt < 2) {
        await sleep(900 * (attempt + 1));
        continue;
      }
      throw new Error(label + " request failed: " + String(error?.message || error));
    }
    let body;
    try { body = JSON.parse(bodyText); }
    catch {
      if (response.status >= 500 && attempt < 2) {
        await sleep(900 * (attempt + 1));
        continue;
      }
      throw new Error(label + " did not return JSON (HTTP " + response.status + "): " + bodyText.slice(0, 240));
    }
    if ((response.status >= 500 || (response.status === 404
      && /Daftar episode tidak ditemukan pada halaman serial/i.test(String(body?.error || "")))) && attempt < 2) {
      await sleep(900 * (attempt + 1));
      continue;
    }
    assert.equal(response.status, 200, label + " failed: " + JSON.stringify(body).slice(0, 300));
    assert.equal(body?.ok, true, label + " returned ok=false: " + JSON.stringify(body).slice(0, 300));
    return body;
  }
  throw new Error(label + " failed after retry.");
}

async function mapLimit(items, limit, mapper) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const index = next++;
      if (index >= items.length) return;
      results[index] = await mapper(items[index], index);
    }
  }));
  return results;
}

const catalog = await getJson("/api/donghua/catalog", "Donghua catalogue");
assert.ok(Array.isArray(catalog.items) && catalog.items.length > 0, "Donghua catalogue must contain titles");

const genres = await getJson("/api/donghua/genres", "Donghua genres");
assert.ok(Array.isArray(genres.genres) && genres.genres.length >= 10, "Genre catalogue must be populated");

const checkedGenres = await mapLimit(genres.genres, 2, async genre => {
  assert.ok(genre?.slug && genre?.name, "Every genre must expose a name and slug");
  let page = null;
  // A source category can briefly return an empty card grid during upstream
  // refresh. Re-request the category instead of treating that transient
  // response as a permanent failure.
  for (let attempt = 0; attempt < 3; attempt++) {
    page = await getJson(
      "/api/donghua/catalog?genre=" + encodeURIComponent(genre.slug),
      "Donghua genre page: " + genre.name
    );
    if (Array.isArray(page.items) && page.items.length > 0) break;
    if (attempt < 2) await sleep(700 * (attempt + 1));
  }
  assert.ok(Array.isArray(page?.items), genre.name + " must return a valid catalogue array");
  if (genre.slug === "magic") {
    assert.ok(page.items.length > 0,
      "Magic must return at least one catalogue title after retrying the source");
  }
  for (const item of page.items) {
    assert.ok(item.title && item.seriesUrl && /^https:\/\//i.test(item.seriesUrl),
      genre.name + " returned a catalogue item without a valid series URL");
  }
  return { name: genre.name, count: page.items.length };
});
assert.equal(checkedGenres.length, genres.genres.length,
  "Every live genre page must be checked");
const emptyGenres = checkedGenres.filter(genre => genre.count === 0).map(genre => genre.name);
console.log("Donghua genre pages checked: " + checkedGenres.length
  + "; temporarily empty/unused categories: " + (emptyGenres.join(", ") || "none"));

const schedule = await getJson("/api/donghua/schedule", "Donghua schedule");
assert.ok(Array.isArray(schedule.days) && Number(schedule.total) > 0, "Donghua schedule must contain upcoming episodes");

const uniqueSeries = [...new Map(
  catalog.items.filter(item => item.seriesUrl).map(item => [item.seriesUrl, item])
).values()].slice(0, 20);
assert.ok(uniqueSeries.length > 0, "Catalogue must include valid series URLs");

const checkedSeries = await mapLimit(uniqueSeries, 2, async item => {
  const slug = new URL(item.seriesUrl).pathname.split("/").filter(Boolean).pop();
  assert.ok(slug, "Series URL must include a canonical slug: " + item.title);
  const detail = await getJson(
    "/api/donghua/episodes?slug=" + encodeURIComponent(slug),
    "Donghua episodes: " + item.title
  );
  assert.ok(Array.isArray(detail.episodes) && detail.episodes.length > 0,
    item.title + " must expose at least one episode");
  assert.ok(Number(detail.total) >= detail.episodes.length,
    item.title + " episode pagination total must be consistent");
  assert.match(String(detail.episodes[0]?.url || ""), /^https:\/\/anichin\.ro\/.+-episode-\d+\/?$/i,
    item.title + " must expose a secure source episode URL");
  return { item, detail };
});

const sample = checkedSeries.find(entry => /renegade immortal/i.test(entry.item.title)) || checkedSeries[0];
const series = sample.item;
const episodes = sample.detail;
assert.equal(episodes.type, "Donghua", "Series type must be parsed");
assert.match(String(episodes.year || ""), /^20\d{2}$/, "Series release year must be parsed");
assert.ok(String(episodes.synopsis || "").length > 30, "Series synopsis must not be empty");
assert.ok(String(episodes.rating || "").length > 0, "Series rating must be parsed");

const episodeArtwork = await getJson(
  "/api/donghua/episodes?slug=" + encodeURIComponent(new URL(series.seriesUrl).pathname.split("/").filter(Boolean).pop())
    + "&page=1&limit=20&thumbnails=1",
  "Donghua episode artwork"
);
const episodeThumbnails = (episodeArtwork.episodes || []).map(item => String(item.thumbnail || "").trim()).filter(Boolean);
assert.ok(Array.isArray(episodeArtwork.episodes) && episodeArtwork.episodes.length > 0,
  "Episode artwork endpoint must return the requested episode page");
assert.ok(episodeThumbnails.every(url => /^https:\/\//i.test(url)),
  "Every non-empty episode thumbnail must be a secure image URL");

const episode = episodes.episodes.find(item => /episode-168$/.test(item.url)) || episodes.episodes[0];
assert.ok(episode?.url, "Episode list must expose a playable source page URL");

const servers = await getJson("/api/donghua/servers?url=" + encodeURIComponent(episode.url), "Donghua player servers");
assert.ok(Array.isArray(servers.servers), "Player server response must contain a servers array");
assert.ok(Number(servers.count) > 0, "At least one server option must be detected for a playable episode");
const resolvedServers = await mapLimit(servers.servers, 4, async server => {
  assert.ok(server?.hash && server?.label, "Every server option must expose a selectable source hash and label");
  const resolved = await getJson(
    "/api/donghua/server-source?hash=" + encodeURIComponent(server.hash),
    "Donghua server source: " + server.label
  );
  assert.match(String(resolved.url || ""), /^https:\/\//,
    server.label + " must resolve to a secure HTTPS player URL");
  assert.ok(["iframe", "video"].includes(String(resolved.type || "").toLowerCase()),
    server.label + " must declare a supported player type");
  return { label: server.label, host: new URL(resolved.url).hostname };
});
assert.equal(resolvedServers.length, servers.servers.length,
  "Every server option must resolve before the episode is considered healthy");

const posterTargets = checkedSeries
  .map(({ item, detail }) => ({ title: item.title, url: detail.image || item.image }))
  .filter(target => target.url);
if (episode.thumbnail) posterTargets.push({
  title: "Episode " + (episode.number || episode.title || "thumbnail"),
  url: episode.thumbnail
});
const uniquePosters = [...new Map(posterTargets.map(target => [target.url, target])).values()];
assert.ok(uniquePosters.length >= checkedSeries.length,
  "Every checked Donghua series must provide poster artwork");
const checkedPosters = await mapLimit(uniquePosters, 2, async target => {
  const imageResponse = await request("/api/donghua/image?url=" + encodeURIComponent(target.url), {
    headers: { accept: "image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8" }
  });
  assert.equal(imageResponse.status, 200, target.title + " poster proxy must return HTTP 200");
  assert.ok(String(imageResponse.headers.get("content-type") || "").toLowerCase().startsWith("image/"),
    target.title + " poster proxy must return an image content type");
  const imageBytes = await imageResponse.arrayBuffer();
  assert.ok(imageBytes.byteLength > 512, target.title + " poster proxy must return non-empty image bytes");
  return target.title;
});
console.log("✔ Live Donghua smoke passed: catalogue, " + checkedGenres.length + " genre pages, schedule, "
  + checkedSeries.length + " series episode lists, " + resolvedServers.length + " server sources and "
  + checkedPosters.length + " poster images.");
