import assert from "node:assert/strict";

const base = String(process.env.ARYANZZ_WORKER_ORIGIN || "https://aryanzz-donwloader.aryanz.workers.dev").replace(/\/+$/, "");
const timeout = 18000;

async function getJson(path) {
  const response = await fetch(base + path, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(timeout)
  });
  const payload = await response.json().catch(() => null);
  return { response, payload };
}

const first = await getJson("/api/donghua/catalog?type=donghua&page=1");
if (first.response.status !== 200 || !first.payload?.ok) {
  console.error("LIVE_DONGHUA_CATALOG_FAILURE", JSON.stringify({ status: first.response.status, contentType: first.response.headers.get("content-type"), payload: first.payload }));
}
if (first.response.status !== 200 || !first.payload?.ok) {
  const probes = [
    { name: "Kitsu", url: "https://kitsu.io/api/edge/anime?page%5Blimit%5D=2&sort=-userCount", headers: { accept: "application/vnd.api+json" } },
    { name: "Kitsu-app", url: "https://kitsu.app/api/edge/anime?page%5Blimit%5D=2", headers: { accept: "application/vnd.api+json" } },
    { name: "Bilibili-Guochuang", url: "https://api.bilibili.com/pgc/season/index/result?season_type=4&type=1&page=1&pagesize=2&season_version=-1&spoken_language_type=-1&area=-1&is_finish=-1", headers: { accept: "application/json", referer: "https://www.bilibili.com/" } },
    { name: "Bilibili-Anime", url: "https://api.bilibili.com/pgc/season/index/result?season_type=1&type=1&page=1&pagesize=2&season_version=-1&spoken_language_type=-1&area=2&is_finish=-1", headers: { accept: "application/json", referer: "https://www.bilibili.com/" } },
    { name: "Bilibili-SeasonDetail", url: "https://api.bilibili.com/pgc/view/web/season?season_id=28747", headers: { accept: "application/json", referer: "https://www.bilibili.com/" } },
    { name: "Bilibili-SeasonSections", url: "https://api.bilibili.com/pgc/web/season/section?season_id=28747", headers: { accept: "application/json", referer: "https://www.bilibili.com/" } },
    { name: "Bilibili-Timeline", url: "https://api.bilibili.com/pgc/web/timeline?types=4&before=0&after=7", headers: { accept: "application/json", referer: "https://www.bilibili.com/" } },
    { name: "Jikan", url: "https://api.jikan.moe/v4/anime?q=quanzhi%20gaoshou&sfw=true&limit=2", headers: { accept: "application/json" } }
  ];
  for (const probe of probes) {
    try {
      const response = await fetch(probe.url, { headers: { ...probe.headers, "user-agent": "ARYANZZ-Provider-Probe/1.0" }, signal: AbortSignal.timeout(10000) });
      const body = await response.text();
      console.log("DONGHUA_PROVIDER_PROBE", JSON.stringify({ name: probe.name, status: response.status, body: body.slice(0, 1800) }));
    } catch (error) {
      console.log("DONGHUA_PROVIDER_PROBE", JSON.stringify({ name: probe.name, error: String(error?.message || error).slice(0, 240) }));
    }
  }
}
assert.equal(first.response.status, 200, "Donghua catalogue endpoint must respond.");
assert.ok(first.payload && first.payload.ok, "Donghua catalogue must return valid JSON.");

// Pull requests are checked before the Worker is deployed. Keep the live smoke
// compatible with that deployment boundary; mocked API contract tests run in CI.
if (first.payload.provider !== "AniList") {
  console.log("↪ Live Worker has not received the AniList migration yet; live catalogue assertions are deferred until deployment.");
  process.exit(0);
}

assert.equal(first.payload.source, "AniList");
assert.equal(first.payload.countryOfOrigin, "CN");
assert.ok(Array.isArray(first.payload.items));
assert.ok(first.payload.items.length > 0, "Donghua catalogue should return current AniList entries.");
assert.ok(first.payload.items.every(item => item.type === "Donghua" && item.id && item.pageUrl));
assert.ok(first.payload.items.every(item => /^https:\/\/s[24]\.anilist\.co\//.test(item.image)), "Posters must use AniList artwork, not Anichin-hosted images.");

const anime = await getJson("/api/donghua/catalog?type=anime&page=1");
assert.equal(anime.response.status, 200);
assert.equal(anime.payload.provider, "AniList");
assert.equal(anime.payload.countryOfOrigin, "JP");
assert.ok(Array.isArray(anime.payload.items) && anime.payload.items.length > 0);
assert.ok(anime.payload.items.every(item => item.type === "Anime" && item.id));

const detail = await getJson("/api/donghua/episodes?id=" + encodeURIComponent(first.payload.items[0].id) + "&type=donghua");
assert.equal(detail.response.status, 200);
assert.equal(detail.payload.provider, "AniList + kanal distributor resmi");
assert.ok(Array.isArray(detail.payload.episodes));
assert.ok(Array.isArray(detail.payload.officialChannels));
assert.equal(detail.payload.officialChannels.length, 3);
if (detail.payload.streamStatus === "ready") {
  assert.ok(detail.payload.episodes.length > 0, "Ready stream status requires actual official episode videos.");
  for (const item of detail.payload.episodes) {
    assert.match(item.videoId, /^[A-Za-z0-9_-]{11}$/);
    assert.equal(item.embeddable, true);
    assert.match(item.url, /^https:\/\/www\.youtube\.com\/watch\?v=/);
    assert.ok(detail.payload.officialChannels.some(channel => channel.site === item.provider));
  }
} else {
  console.log("↪ No public official episode was returned for the first title (or the YouTube Data API key is not configured); provider links remain available.");
}

const schedule = await getJson("/api/donghua/schedule");
assert.equal(schedule.response.status, 200);
assert.equal(schedule.payload.provider, "AniList");
assert.equal(schedule.payload.days.length, 7);
assert.ok(schedule.payload.days.every(day => Array.isArray(day.items)));

const disabledServers = await getJson("/api/donghua/servers?url=https%3A%2F%2Fexample.com");
assert.equal(disabledServers.response.status, 410, "Legacy third-party server scraping must remain disabled.");

console.log("✔ Live AniList Anime/Donghua catalog, official provider links, episode eligibility, and schedule smoke passed.");
