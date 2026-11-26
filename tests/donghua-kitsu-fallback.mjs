import assert from "node:assert/strict";
import { handleDonghuaApi } from "../src/donghua-catalog.js";

const originalFetch = globalThis.fetch;
const requests = [];

const kitsuRecord = {
  id: "48036",
  type: "anime",
  attributes: {
    slug: "xian-ni",
    canonicalTitle: "Xian Ni",
    titles: {
      en: "Renegade Immortal",
      en_cn: "Xian Ni",
      zh_cn: "仙逆"
    },
    posterImage: {
      original: "https://media.kitsu.app/anime/48036/poster_image/renegade-immortal.jpg"
    },
    coverImage: null,
    startDate: "2023-09-25",
    averageRating: "80.0",
    userCount: 12000,
    episodeCount: 180,
    subtype: "ONA",
    status: "current",
    synopsis: "Official metadata record for a Chinese animated series.",
    youtubeVideoId: null,
    nsfw: false
  },
  relationships: {
    genres: { data: [] }
  }
};

globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === "string" ? input : input.url);
  requests.push({ url: url.href, method: init.method || "GET" });

  if (url.hostname === "graphql.anilist.co") {
    return new Response(JSON.stringify({
      errors: [{ message: "You have been manually blocked. Please come to the principal's office." }]
    }), { status: 403, headers: { "content-type": "application/json" } });
  }

  if (url.hostname === "api.bilibili.com") {
    return new Response(JSON.stringify({
      code: -412,
      message: "request was banned"
    }), { status: 200, headers: { "content-type": "application/json" } });
  }

  if (url.hostname === "kitsu.app" && url.pathname === "/api/edge/anime") {
    return new Response(JSON.stringify({
      data: [kitsuRecord],
      included: [],
      meta: { count: 1 },
      links: {}
    }), { status: 200, headers: { "content-type": "application/vnd.api+json" } });
  }

  if (url.hostname === "kitsu.app" && url.pathname === "/api/edge/anime/48036") {
    return new Response(JSON.stringify({
      data: kitsuRecord,
      included: []
    }), { status: 200, headers: { "content-type": "application/vnd.api+json" } });
  }

  if (url.hostname === "www.googleapis.com" && url.pathname === "/youtube/v3/search") {
    const channelId = url.searchParams.get("channelId");
    assert.equal(url.searchParams.get("q"), "仙逆", "Donghua search must use the exact Chinese title alias.");
    return new Response(JSON.stringify({
      items: [
        { id: { videoId: "AAAAAAAAAAA" }, snippet: { channelId, title: "《仙帝归来》第1话", publishedAt: "2025-01-02T00:00:00Z" } },
        { id: { videoId: "BBBBBBBBBBB" }, snippet: { channelId, title: "《仙逆》第1话", publishedAt: "2025-01-01T00:00:00Z" } }
      ]
    }), { status: 200, headers: { "content-type": "application/json" } });
  }

  if (url.hostname === "www.googleapis.com" && url.pathname === "/youtube/v3/videos") {
    const ids = String(url.searchParams.get("id") || "").split(",");
    return new Response(JSON.stringify({
      items: ids.map(id => ({
        id,
        snippet: {
          title: id === "BBBBBBBBBBB" ? "《仙逆》第1话" : "《仙帝归来》第1话",
          description: id === "AAAAAAAAAAA" ? "An unrelated official upload." : "Official Xian Ni episode.",
          publishedAt: "2025-01-01T00:00:00Z"
        },
        contentDetails: { duration: "PT22M" },
        status: { privacyStatus: "public", embeddable: true, madeForKids: false }
      }))
    }), { status: 200, headers: { "content-type": "application/json" } });
  }

  throw new Error("Unexpected upstream request: " + url.href);
};

try {
  const catalogResponse = await handleDonghuaApi(
    new Request("https://worker.test/api/donghua/catalog?type=donghua&page=1")
  );
  const catalog = await catalogResponse.json();

  assert.equal(catalogResponse.status, 200);
  assert.equal(catalog.ok, true);
  assert.equal(catalog.provider, "Kitsu");
  assert.equal(catalog.countryOfOrigin, "CN");
  assert.equal(catalog.items.length, 1);
  assert.equal(catalog.items[0].id, "kitsu-48036");
  assert.equal(catalog.items[0].title, "Renegade Immortal");
  assert.equal(catalog.items[0].type, "Donghua");
  assert.equal(catalog.items[0].countryOfOrigin, "CN");
  assert.match(catalog.items[0].image, /^https:\/\/media\.kitsu\.app\//);
  assert.match(catalog.items[0].pageUrl, /^https:\/\/kitsu\.app\/anime\//);

  const detailResponse = await handleDonghuaApi(
    new Request("https://worker.test/api/donghua/episodes?id=kitsu-48036&type=donghua"),
    { YOUTUBE_API_KEY: "unit-test-key" }
  );
  const detail = await detailResponse.json();

  assert.equal(detailResponse.status, 200);
  assert.equal(detail.ok, true);
  assert.equal(detail.provider, "Kitsu + kanal distributor resmi");
  assert.equal(detail.source, "Kitsu");
  assert.equal(detail.id, "kitsu-48036");
  assert.equal(detail.type, "Donghua");
  assert.equal(detail.countryOfOrigin, "CN");
  assert.equal(detail.streamStatus, "ready");
  assert.equal(detail.episodes.length, 1, "Only a video whose title matches the exact Donghua alias may be shown.");
  assert.equal(detail.episodes[0].videoId, "BBBBBBBBBBB");
  assert.match(detail.episodes[0].title, /仙逆/);
  assert.equal(detail.episodes[0].number, "1", "Chinese 第1话 must be parsed from the title, not assigned by search rank.");
  assert.equal(detail.officialChannels.length, 4);
  assert.ok(requests.some(item => item.url.includes("api.bilibili.com")));
  assert.ok(requests.some(item => item.url.includes("kitsu.app/api/edge/anime")));

  const disabledServers = await handleDonghuaApi(
    new Request("https://worker.test/api/donghua/servers?url=https%3A%2F%2Fexample.com")
  );
  assert.equal(disabledServers.status, 410);

  console.log("✔ Kitsu Donghua fallback, provider-qualified IDs, official channels, and legacy-server shutdown passed.");
} finally {
  globalThis.fetch = originalFetch;
}
