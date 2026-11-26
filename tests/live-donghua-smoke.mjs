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
  const probes = [
    ["Bilibili", "https://api.bilibili.com/pgc/season/index/result?season_type=4&type=1&page=1&pagesize=2&season_version=-1&spoken_language_type=-1&area=-1&is_finish=-1"],
    ["Bilibili-timeline", "https://api.bilibili.com/pgc/web/timeline?types=4&before=0&after=7"],
    ["Kitsu", "https://kitsu.app/api/edge/anime?page%5Blimit%5D=2&sort=-userCount"]
  ];
  for (const [name, url] of probes) {
    try {
      const response = await fetch(url, {
        headers: { accept: name === "Kitsu" ? "application/vnd.api+json" : "application/json", referer: "https://www.bilibili.com/", "user-agent": "Mozilla/5.0 (compatible; ARYANZZ-Tube/1.0)" },
        signal: AbortSignal.timeout(12000)
      });
      const body = await response.text();
      console.error("LIVE_DONGHUA_PROVIDER_PROBE", JSON.stringify({ name, status: response.status, body: body.slice(0, 1000) }));
    } catch (error) {
      console.error("LIVE_DONGHUA_PROVIDER_PROBE", JSON.stringify({ name, error: String(error?.message || error).slice(0, 240) }));
    }
  }
}
assert.equal(first.response.status, 200, "Donghua catalogue endpoint must respond.");
assert.ok(first.payload && first.payload.ok, "Donghua catalogue must return valid JSON.");
assert.ok(["AniList", "Bilibili", "Kitsu"].includes(first.payload.provider), "Donghua must use a verified metadata provider.");
assert.equal(first.payload.countryOfOrigin, "CN");
assert.ok(Array.isArray(first.payload.items) && first.payload.items.length > 0, "Donghua catalogue should return current entries.");
assert.ok(first.payload.items.every(item => item.type === "Donghua" && item.id && item.pageUrl));
if (first.payload.provider === "Bilibili") {
  assert.ok(first.payload.items.every(item => item.pageUrl.startsWith("https://www.bilibili.com/bangumi/play/ss")));
  assert.ok(first.payload.items.every(item => /^https:\/\/i\d\.hdslb\.com\//.test(item.image)), "Donghua posters must use official Bilibili artwork.");
} else if (first.payload.provider === "Kitsu") {
  assert.ok(first.payload.items.every(item => item.pageUrl.startsWith("https://kitsu.app/anime/")));
  assert.ok(first.payload.items.every(item => /^https:\/\/media\.kitsu\.(app|io)\//.test(item.image)), "Donghua posters must use Kitsu artwork.");
  assert.ok(first.payload.items.every(item => item.countryOfOrigin === "CN"));
} else {
  assert.ok(first.payload.items.every(item => /^https:\/\/s[1-4]\.anilist\.co\//.test(item.image)), "AniList posters must not be sourced from unofficial mirrors.");
}

const anime = await getJson("/api/donghua/catalog?type=anime&page=1");
assert.equal(anime.response.status, 200);
assert.ok(["AniList", "Kitsu"].includes(anime.payload.provider), "Anime must use a verified metadata provider.");
assert.equal(anime.payload.countryOfOrigin, "JP");
assert.ok(Array.isArray(anime.payload.items) && anime.payload.items.length > 0);
assert.ok(anime.payload.items.every(item => item.type === "Anime" && item.id));
if (anime.payload.provider === "Kitsu") {
  assert.ok(anime.payload.items.every(item => /^https:\/\/media\.kitsu\.(app|io)\//.test(item.image)));
}

const detail = await getJson("/api/donghua/episodes?id=" + encodeURIComponent(first.payload.items[0].id) + "&type=donghua");
assert.equal(detail.response.status, 200);
assert.ok(Array.isArray(detail.payload.episodes));
assert.ok(Array.isArray(detail.payload.officialChannels));
assert.equal(detail.payload.officialChannels.length, 4);
if (detail.payload.source === "Bilibili") {
  assert.equal(detail.payload.provider, "Bilibili + kanal distributor resmi");
  for (const item of detail.payload.episodes.filter(entry => entry.embeddable)) {
    assert.equal(item.provider, "Bilibili");
    assert.match(item.url, /^https:\/\/www\.bilibili\.com\/bangumi\/play\/ep/);
    assert.match(item.embedUrl, /^https:\/\/player\.bilibili\.com\/player\.html\?/);
  }
} else {
  assert.equal(detail.payload.provider, detail.payload.source + " + kanal distributor resmi");
  if (detail.payload.streamStatus === "ready") {
    assert.ok(detail.payload.episodes.length > 0, "Ready stream status requires actual official episode videos.");
    for (const item of detail.payload.episodes) {
      assert.match(item.videoId, /^[A-Za-z0-9_-]{11}$/);
      assert.equal(item.embeddable, true);
      assert.match(item.url, /^https:\/\/www\.youtube\.com\/watch\?v=/);
      assert.ok(detail.payload.officialChannels.some(channel => channel.site === item.provider));
    }
  }
}

const schedule = await getJson("/api/donghua/schedule");
assert.equal(schedule.response.status, 200);
assert.ok(["AniList", "Bilibili", "Jikan"].includes(schedule.payload.provider));
assert.equal(schedule.payload.days.length, 7);
assert.ok(schedule.payload.days.every(day => Array.isArray(day.items)));

const disabledServers = await getJson("/api/donghua/servers?url=https%3A%2F%2Fexample.com");
assert.equal(disabledServers.response.status, 410, "Legacy third-party server scraping must remain disabled.");

console.log("✔ Live Anime/Donghua catalogue fallback, official Bilibili player, distributor channels, and schedule smoke passed.");
