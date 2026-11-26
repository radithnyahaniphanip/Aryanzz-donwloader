import assert from "node:assert/strict";
import { handleDonghuaApi } from "../src/donghua-catalog.js";

const originalFetch = globalThis.fetch;
const requests = [];

const kitsuRecord = {
  id: "44503",
  type: "anime",
  attributes: {
    slug: "shiguang-daili-ren",
    canonicalTitle: "Shiguang Daili Ren",
    titles: {
      en: "LINK CLICK",
      en_cn: "Shiguang Daili Ren",
      zh_cn: "时光代理人"
    },
    posterImage: {
      original: "https://media.kitsu.app/anime/44503/poster_image/link-click.jpg"
    },
    coverImage: null,
    startDate: "2021-04-30",
    averageRating: "82.77",
    userCount: 16558,
    episodeCount: 11,
    subtype: "ONA",
    status: "finished",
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

  if (url.hostname === "kitsu.app" && url.pathname === "/api/edge/anime/44503") {
    return new Response(JSON.stringify({
      data: kitsuRecord,
      included: []
    }), { status: 200, headers: { "content-type": "application/vnd.api+json" } });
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
  assert.equal(catalog.items[0].id, "kitsu-44503");
  assert.equal(catalog.items[0].title, "LINK CLICK");
  assert.equal(catalog.items[0].type, "Donghua");
  assert.equal(catalog.items[0].countryOfOrigin, "CN");
  assert.match(catalog.items[0].image, /^https:\/\/media\.kitsu\.app\//);
  assert.match(catalog.items[0].pageUrl, /^https:\/\/kitsu\.app\/anime\//);

  const detailResponse = await handleDonghuaApi(
    new Request("https://worker.test/api/donghua/episodes?id=kitsu-44503&type=donghua")
  );
  const detail = await detailResponse.json();

  assert.equal(detailResponse.status, 200);
  assert.equal(detail.ok, true);
  assert.equal(detail.provider, "Kitsu + kanal distributor resmi");
  assert.equal(detail.source, "Kitsu");
  assert.equal(detail.id, "kitsu-44503");
  assert.equal(detail.type, "Donghua");
  assert.equal(detail.countryOfOrigin, "CN");
  assert.equal(detail.streamStatus, "youtube_api_key_required");
  assert.deepEqual(detail.episodes, []);
  assert.equal(detail.officialChannels.length, 3);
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
