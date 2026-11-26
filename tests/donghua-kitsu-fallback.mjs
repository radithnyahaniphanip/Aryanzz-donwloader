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

const kitsuKingAvatarRecord = {
  id: "12611",
  type: "anime",
  attributes: {
    slug: "quan-zhi-gao-shou",
    canonicalTitle: "Quanzhi Gaoshou",
    titles: {
      en: "The King’s Avatar",
      en_jp: "Quanzhi Gaoshou",
      zh_cn: "全职高手"
    },
    posterImage: {
      original: "https://media.kitsu.app/anime/12611/poster_image/kings-avatar.jpg"
    },
    coverImage: null,
    startDate: "2017-04-07",
    averageRating: "78.66",
    userCount: 24009,
    episodeCount: 12,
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

  if (url.hostname === "kitsu.app" && url.pathname === "/api/edge/anime/48036") {
    return new Response(JSON.stringify({
      data: kitsuRecord,
      included: []
    }), { status: 200, headers: { "content-type": "application/vnd.api+json" } });
  }

  if (url.hostname === "kitsu.app" && url.pathname === "/api/edge/anime/12611") {
    return new Response(JSON.stringify({
      data: kitsuKingAvatarRecord,
      included: []
    }), { status: 200, headers: { "content-type": "application/vnd.api+json" } });
  }

  if (url.hostname === "www.googleapis.com" && url.pathname === "/youtube/v3/search") {
    const channelId = url.searchParams.get("channelId");
    assert.equal(url.searchParams.get("q"), "仙逆", "Donghua search must use the exact Chinese title alias.");
    return new Response(JSON.stringify({
      items: [
        { id: { videoId: "AAAAAAAAAAA" }, snippet: { channelId, title: "《仙帝归来》第1话", publishedAt: "2025-01-04T00:00:00Z" } },
        { id: { videoId: "BBBBBBBBBBB" }, snippet: { channelId, title: "《仙逆》第1话", publishedAt: "2025-01-01T00:00:00Z" } },
        { id: { videoId: "CCCCCCCCCCC" }, snippet: { channelId, title: "【ENGSUB】《仙逆》EP1-12全合集", publishedAt: "2025-01-05T00:00:00Z" } },
        { id: { videoId: "DDDDDDDDDDD" }, snippet: { channelId, title: "《仙逆》特别篇", publishedAt: "2025-01-06T00:00:00Z" } },
        { id: { videoId: "EEEEEEEEEEE" }, snippet: { channelId, title: "《仙逆》第2话：新的旅程", publishedAt: "2025-01-02T00:00:00Z" } }
      ]
    }), { status: 200, headers: { "content-type": "application/json" } });
  }

  if (url.hostname === "www.googleapis.com" && url.pathname === "/youtube/v3/videos") {
    const ids = String(url.searchParams.get("id") || "").split(",");
    const titles = {
      AAAAAAAAAAA: "《仙帝归来》第1话",
      BBBBBBBBBBB: "《仙逆》第1话",
      CCCCCCCCCCC: "【ENGSUB】《仙逆》EP1-12全合集",
      DDDDDDDDDDD: "《仙逆》特别篇",
      EEEEEEEEEEE: "《仙逆》第2话：新的旅程"
    };
    return new Response(JSON.stringify({
      items: ids.map(id => ({
        id,
        snippet: {
          title: titles[id],
          description: id === "AAAAAAAAAAA" ? "An unrelated official upload." : "Official Xian Ni episode.",
          publishedAt: id === "EEEEEEEEEEE" ? "2025-01-02T00:00:00Z" : "2025-01-01T00:00:00Z"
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
  assert.equal(detail.episodes.length, 2, "Only exact, individual Donghua episodes may be shown.");
  assert.deepEqual(detail.episodes.map(episode => episode.videoId), ["BBBBBBBBBBB", "EEEEEEEEEEE"]);
  assert.deepEqual(detail.episodes.map(episode => episode.number), ["1", "2"]);
  assert.ok(detail.episodes.every(episode => /仙逆/.test(episode.title)));
  assert.equal(detail.officialChannels.length, 3);
  assert.ok(requests.some(item => item.url.includes("api.bilibili.com")));
  assert.ok(requests.some(item => item.url.includes("kitsu.app/api/edge/anime")));

  const kingAvatarResponse = await handleDonghuaApi(
    new Request("https://worker.test/api/donghua/episodes?id=kitsu-12611&type=donghua")
  );
  const kingAvatar = await kingAvatarResponse.json();
  assert.equal(kingAvatarResponse.status, 200);
  assert.equal(kingAvatar.ok, true, "Verified Chinese-origin Kitsu records without en_cn must remain accessible.");
  assert.equal(kingAvatar.id, "kitsu-12611");
  assert.equal(kingAvatar.title, "The King’s Avatar");
  assert.equal(kingAvatar.countryOfOrigin, "CN");
  assert.equal(kingAvatar.streamStatus, "youtube_api_key_required");
  assert.deepEqual(kingAvatar.episodes, []);

  const disabledServers = await handleDonghuaApi(
    new Request("https://worker.test/api/donghua/servers?url=https%3A%2F%2Fexample.com")
  );
  assert.equal(disabledServers.status, 410);

  console.log("✔ Kitsu Donghua fallback, provider-qualified IDs, official channels, and legacy-server shutdown passed.");
} finally {
  globalThis.fetch = originalFetch;
}
