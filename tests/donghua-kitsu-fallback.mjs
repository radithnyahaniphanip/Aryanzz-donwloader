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
    startDate: "2017-04-07",
    averageRating: "78.66",
    userCount: 24009,
    episodeCount: 12,
    subtype: "ONA",
    status: "finished",
    synopsis: "Official metadata record for a Chinese animated series.",
    nsfw: false
  },
  relationships: { genres: { data: [] } }
};

const kitsuSoulLandRecord = {
  id: "41004",
  type: "anime",
  attributes: {
    slug: "douluo-dalu",
    canonicalTitle: "Douluo Dalu",
    titles: {
      en_cn: "Douluo Dalu",
      en_jp: "Douluo Dalu",
      ja_jp: "斗罗大陆",
      zh_cn: "斗罗大陆"
    },
    abbreviatedTitles: ["Combat Continent", "Soul Land"],
    posterImage: {
      original: "https://media.kitsu.app/anime/41004/poster_image/soul-land.jpg"
    },
    startDate: "2018-01-20",
    averageRating: "77.5",
    userCount: 846,
    episodeCount: 26,
    subtype: "ONA",
    status: "finished",
    synopsis: "Official metadata record for Soul Land.",
    nsfw: false
  },
  relationships: { genres: { data: [] } }
};

const kitsuUnrelatedRecord = {
  id: "6103",
  type: "anime",
  attributes: {
    slug: "da-yu-hai-tang",
    canonicalTitle: "Da Yu Hai Tang",
    titles: {
      en: "Big Fish & Begonia",
      en_cn: "Da Yu Hai Tang",
      zh_cn: "大鱼海棠"
    },
    abbreviatedTitles: ["Da Hai", "Big Fish & Chinese Flowering Crabapple", "大魚海棠"],
    posterImage: {
      original: "https://media.kitsu.app/anime/6103/poster_image/big-fish.jpg"
    },
    startDate: "2016-07-08",
    averageRating: "74.9",
    userCount: 10000,
    episodeCount: 1,
    subtype: "movie",
    status: "finished",
    synopsis: "An unrelated Chinese animated film returned by a broad search.",
    nsfw: false
  },
  relationships: { genres: { data: [] } }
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
    const term = url.searchParams.get("filter[text]");
    const data = term === "Renegade Immortal"
      ? [kitsuRecord, kitsuUnrelatedRecord]
      : term === "The King's Avatar"
        ? [kitsuKingAvatarRecord, kitsuUnrelatedRecord]
        : term === "Soul Land"
          ? [kitsuSoulLandRecord, kitsuUnrelatedRecord]
          : [kitsuUnrelatedRecord];
    return new Response(JSON.stringify({
      data,
      included: [],
      meta: { count: data.length },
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
  assert.equal(catalog.items.length, 3);
  assert.deepEqual(
    catalog.items.map(item => item.id).sort(),
    ["kitsu-12611", "kitsu-41004", "kitsu-48036"],
    "Only matching Donghua records should survive; unrelated Chinese animation must not leak into a search result."
  );
  const renegade = catalog.items.find(item => item.id === "kitsu-48036");
  assert.equal(renegade.title, "Renegade Immortal");
  assert.equal(renegade.type, "Donghua");
  assert.equal(renegade.countryOfOrigin, "CN");
  assert.match(renegade.image, /^https:\/\/media\.kitsu\.app\//);
  assert.match(renegade.pageUrl, /^https:\/\/kitsu\.app\/anime\//);

  const soulLandSearchResponse = await handleDonghuaApi(
    new Request("https://worker.test/api/donghua/catalog?type=donghua&page=1&q=Soul%20Land")
  );
  const soulLandSearch = await soulLandSearchResponse.json();
  assert.equal(soulLandSearchResponse.status, 200);
  assert.equal(soulLandSearch.total, 1);
  assert.deepEqual(soulLandSearch.items.map(item => item.id), ["kitsu-41004"]);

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
  assert.equal(detail.officialChannels.length, 4);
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

// Regression for the real production issue: duplicate first episodes and mixed seasons.
const { selectSeriesEpisodes } = await import("../src/donghua-catalog.js");
const seasonFixture = [
 {number:"1",title:"ENG SUB《魔道祖师完结篇》The Founder of Diabolism Final Season | EP01",videoId:"AAAAAAAAAAA"},
 {number:"1",title:"ENG SUB《魔道祖师》The Founder of Diabolism Mo Dao Zu Shi EP01",videoId:"BBBBBBBBBBB"},
 {number:"1",title:"ENG SUB《魔道祖师》The Founder of Diabolism (Mo Dao Zu Shi) EP01",videoId:"CCCCCCCCCCC"},
 {number:"2",title:"《魔道祖师》EP02",videoId:"DDDDDDDDDDD"},
 {number:"1",title:"《魔道祖师羡云篇》EP01",videoId:"EEEEEEEEEEE"},
 {number:"16",title:"《魔道祖师》EP16",videoId:"FFFFFFFFFFF"}
];
assert.deepEqual(selectSeriesEpisodes(seasonFixture,"41036",15).map(v=>v.videoId),["BBBBBBBBBBB","DDDDDDDDDDD"]);
assert.deepEqual(selectSeriesEpisodes(seasonFixture,"42163",8).map(v=>v.videoId),["EEEEEEEEEEE"]);
assert.deepEqual(selectSeriesEpisodes(seasonFixture,"43083",12).map(v=>v.videoId),["AAAAAAAAAAA"]);
