import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  handleDonghuaApi,
  OFFICIAL_CHANNELS,
  isoDurationSeconds,
  regionAllowsIndonesia
} from "../src/donghua-catalog.js";

const source = readFileSync(new URL("../src/donghua-catalog.js", import.meta.url), "utf8");
assert.doesNotMatch(source, /anichin/i, "The catalogue must not reference Anichin.");
assert.match(source, /AniList/, "Catalogue metadata must come from AniList.");
assert.ok(OFFICIAL_CHANNELS.anime.some(item => item.name === "Muse Indonesia"));
assert.ok(OFFICIAL_CHANNELS.anime.some(item => item.name === "Ani-One Asia"));
assert.ok(OFFICIAL_CHANNELS.donghua.some(item => item.name === "Made By Bilibili"));
assert.ok(OFFICIAL_CHANNELS.donghua.some(item => item.name === "YOUKU Animation"));
assert.ok(OFFICIAL_CHANNELS.donghua.some(item => item.name === "iQIYI Animation"));
assert.ok(OFFICIAL_CHANNELS.donghua.some(item => item.id === "UCdpiId0eJGnnIvfhpbJIM1w"));

assert.equal(isoDurationSeconds("PT23M15S"), 1395);
assert.equal(isoDurationSeconds("PT1H2M3S"), 3723);
assert.equal(regionAllowsIndonesia({ contentDetails: { regionRestriction: { allowed: ["ID", "MY"] } } }), true);
assert.equal(regionAllowsIndonesia({ contentDetails: { regionRestriction: { allowed: ["US"] } } }), false);
assert.equal(regionAllowsIndonesia({ contentDetails: { regionRestriction: { blocked: ["ID"] } } }), false);

const animeMedia = {
  id: 154587,
  title: { romaji: "Sousou no Frieren", english: "Frieren: Beyond Journey's End", native: "葬送のフリーレン" },
  coverImage: { extraLarge: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx154587.jpg" },
  description: "After the party defeated the Demon King, an elf mage reflects on time and friendship.",
  episodes: 28,
  status: "FINISHED",
  seasonYear: 2023,
  averageScore: 92,
  genres: ["Adventure", "Drama", "Fantasy"],
  format: "TV",
  countryOfOrigin: "JP",
  siteUrl: "https://anilist.co/anime/154587",
  isLicensed: true,
  externalLinks: [
    { site: "Crunchyroll", url: "https://www.crunchyroll.com/series/GG5H5XQX4/frieren-beyond-journeys-end", type: "STREAMING" },
    { site: "Unknown mirror", url: "https://unofficial.example/watch", type: "STREAMING" },
    { site: "AniList", url: "https://anilist.co/anime/154587", type: "INFO" }
  ],
  trailer: { site: "youtube", id: "abcdefghijk" }
};
const donghuaMedia = {
  id: 127401,
  title: { romaji: "Xian Wang de Richang Shenghuo", english: "The Daily Life of the Immortal King", native: "仙王的日常生活" },
  coverImage: { extraLarge: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx127401.jpg" },
  description: "A powerful young cultivator tries to live an ordinary school life.",
  episodes: 15,
  status: "RELEASING",
  seasonYear: 2026,
  averageScore: 78,
  genres: ["Action", "Comedy", "Fantasy"],
  format: "ONA",
  countryOfOrigin: "CN",
  siteUrl: "https://anilist.co/anime/127401",
  isLicensed: true,
  externalLinks: [
    { site: "Bilibili", url: "https://www.bilibili.com/bangumi/play/ss123", type: "STREAMING" },
    { site: "Unknown mirror", url: "https://unofficial.example/episode", type: "STREAMING" }
  ],
  trailer: { site: "youtube", id: "abcdefghijk" }
};

const originalFetch = globalThis.fetch;
const calls = [];
let blockAniList = false;
let emptyBilibiliSchedule = false;
const kitsuItem = {
  id: "321", type: "anime",
  attributes: {
    titles: { en: "Frieren: Beyond Journey's End", en_jp: "Sousou no Frieren" },
    canonicalTitle: "Sousou no Frieren", slug: "sousou-no-frieren",
    posterImage: { original: "https://media.kitsu.app/anime/poster_images/321/original.jpg" },
    synopsis: "An elf mage reflects on time and friendship.", startDate: "2023-09-29",
    averageRating: "92.0", episodeCount: 28, status: "finished", subtype: "TV", youtubeVideoId: "abcdefghijk"
  },
  relationships: { genres: { data: [{ id: "adventure", type: "genres" }] } }
};
try {
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    calls.push({ url: url.href, method: init.method || "GET", body: init.body || "" });

    if (url.hostname === "graphql.anilist.co") {
      if (blockAniList) throw new Error("AniList is blocked for fallback test.");
      const payload = JSON.parse(init.body || "{}");
      if (payload.query.includes("airingSchedules")) {
        return Response.json({
          data: {
            Page: {
              airingSchedules: [
                { airingAt: 1795800000, episode: 4, media: { id: 154587, countryOfOrigin: "JP", title: animeMedia.title, coverImage: { large: animeMedia.coverImage.extraLarge }, siteUrl: animeMedia.siteUrl, format: "TV" } },
                { airingAt: 1795810000, episode: 7, media: { id: 127401, countryOfOrigin: "CN", title: donghuaMedia.title, coverImage: { large: donghuaMedia.coverImage.extraLarge }, siteUrl: donghuaMedia.siteUrl, format: "ONA" } }
              ]
            }
          }
        });
      }
      const variables = payload.variables || {};
      if (payload.query.includes("Media(id:")) {
        const media = variables.id === 127401 ? donghuaMedia : animeMedia;
        return Response.json({ data: { Media: media } });
      }
      const media = variables.country === "CN" ? donghuaMedia : animeMedia;
      return Response.json({
        data: {
          Page: {
            pageInfo: { currentPage: variables.page || 1, hasNextPage: true, total: 250 },
            media: [media]
          }
        }
      });
    }

    if (url.hostname === "api.bilibili.com") {
      if (url.pathname === "/pgc/season/index/result") {
        return Response.json({ code: 0, data: { has_next: 1, total: 1938, list: [{
          season_id: 123, title: "Donghua Uji", cover: "https://i0.hdslb.com/bfs/bangumi/image/test.jpg",
          link: "https://www.bilibili.com/bangumi/play/ss123", first_ep: { ep_id: 456 },
          index_show: "更新至第2话", is_finish: 0, score: "9.1", subTitle: "Donghua official catalogue"
        }] } });
      }
      if (url.pathname === "/pgc/view/web/season") {
        return Response.json({ code: 0, result: {
          title: "Donghua Uji", cover: "https://i0.hdslb.com/bfs/bangumi/image/test.jpg",
          link: "https://www.bilibili.com/bangumi/play/ss123", total: 1, evaluate: "Official Bilibili synopsis",
          episodes: [{
            bvid: "BV1vT411d7QE", cid: 1022370693, ep_id: 456, show_title: "Donghua Uji Episode 1",
            title: "1", share_url: "https://www.bilibili.com/bangumi/play/ep456",
            cover: "https://i0.hdslb.com/bfs/archive/test.jpg", duration: 1200000, pub_time: 1795708800,
            rights: { area_limit: 0 }, badge: ""
          }]
        } });
      }
      if (url.pathname === "/pgc/web/timeline") {
        if (emptyBilibiliSchedule) return Response.json({code:0,result:[]});
        return Response.json({ code: 0, data: [{
          day_of_week: 5, date_ts: 1795708800,
          episodes: [{ season_id: 123, episode_id: 456, title: "Donghua Uji", square_cover: "https://i0.hdslb.com/bfs/bangumi/image/test.jpg", pub_index: "第1话", pub_ts: 1795744800 }]
        }] });
      }
    }

    if (url.hostname === "api.jikan.moe") {
      const anime = {mal_id:12345,title:"Jadwal Uji",rating:"PG-13",broadcast:{day:"Fridays",time:"21:00",timezone:"Asia/Tokyo"},images:{jpg:{image_url:"https://cdn.myanimelist.net/images/anime/test.jpg"}}};
      return Response.json({data:url.pathname.includes("/anime/") ? anime : [anime],pagination:{has_next_page:false}});
    }
    if (url.hostname === "kitsu.app") {
      assert.equal(init.headers?.accept, "application/vnd.api+json", "Kitsu JSON:API requires its exact Accept media type.");
      if (url.pathname === "/api/edge/anime") {
        return Response.json({ data: [kitsuItem], included: [{ id: "adventure", type: "genres", attributes: { name: "Adventure" } }], links: { next: "https://kitsu.app/api/edge/anime?page%5Boffset%5D=20" }, meta: { count: 1 } });
      }
      if (url.pathname === "/api/edge/anime/321") {
        return Response.json({ data: kitsuItem, included: [{ id: "adventure", type: "genres", attributes: { name: "Adventure" } }] });
      }
    }

    if (url.hostname === "www.googleapis.com" && url.pathname.endsWith("/search")) {
      const channelId = url.searchParams.get("channelId");
      if (channelId === OFFICIAL_CHANNELS.donghua[0].id) {
        return Response.json({
          items: [{
            id: { videoId: "abcdefghijk" },
            snippet: {
              channelId,
              title: "The Daily Life of the Immortal King EP 1 Full Episode",
              publishedAt: "2026-11-20T00:00:00Z",
              thumbnails: { high: { url: "https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg" } }
            }
          }]
        });
      }
      return Response.json({ items: [] });
    }

    if (url.hostname === "www.googleapis.com" && url.pathname.endsWith("/videos")) {
      return Response.json({
        items: [{
          id: "abcdefghijk",
          snippet: {
            title: "The Daily Life of the Immortal King EP 1 Full Episode",
            description: "Official full episode from Made By Bilibili.",
            publishedAt: "2026-11-20T00:00:00Z",
            thumbnails: { high: { url: "https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg" } }
          },
          contentDetails: {
            duration: "PT23M15S",
            regionRestriction: { allowed: ["ID", "MY"] }
          },
          status: { privacyStatus: "public", embeddable: true }
        }]
      });
    }

    throw new Error("Unexpected fetch URL: " + url.href);
  };

  const invalid = await handleDonghuaApi(new Request("https://worker.test/api/donghua/catalog?type=cartoon"));
  assert.equal(invalid.status, 400);

  const animeResponse = await handleDonghuaApi(new Request("https://worker.test/api/donghua/catalog?type=anime&q=Frieren"));
  const animeJson = await animeResponse.json();
  assert.equal(animeResponse.status, 200);
  assert.equal(animeJson.provider, "AniList");
  assert.equal(animeJson.type, "anime");
  assert.equal(animeJson.countryOfOrigin, "JP");
  assert.equal(animeJson.items[0].id, "154587");
  assert.equal(animeJson.items[0].title, "Frieren: Beyond Journey's End");
  assert.equal(animeJson.items[0].image, animeMedia.coverImage.extraLarge);
  assert.equal(animeJson.items[0].watchProviders.length, 1, "Only allowlisted streaming providers should be returned.");
  assert.equal(animeJson.items[0].watchProviders[0].site, "Crunchyroll");
  assert.equal(animeJson.items[0].trailer.id, "abcdefghijk");
  assert.equal(animeJson.hasMore, true);

  const donghuaResponse = await handleDonghuaApi(new Request("https://worker.test/api/donghua/catalog?type=donghua&genre=action"));
  const donghuaJson = await donghuaResponse.json();
  assert.equal(donghuaResponse.status, 200);
  assert.equal(donghuaJson.type, "donghua");
  assert.equal(donghuaJson.countryOfOrigin, "CN");
  assert.equal(donghuaJson.items[0].id, "127401");
  assert.equal(donghuaJson.items[0].type, "Donghua");
  const trendingResponse = await handleDonghuaApi(new Request("https://worker.test/api/donghua/catalog?type=anime&sort=TRENDING_DESC"));
  assert.equal(trendingResponse.status, 200);
  const trendingCall = calls.filter(call => call.url.includes("graphql.anilist.co")).at(-1);
  assert.deepEqual(JSON.parse(trendingCall.body).variables.sort, ["TRENDING_DESC"],
    "The catalogue must pass the selected sort to AniList rather than sorting a fixed result set locally.");

  const genresResponse = await handleDonghuaApi(new Request("https://worker.test/api/donghua/genres"));
  const genresJson = await genresResponse.json();
  assert.equal(genresResponse.status, 200);
  assert.ok(genresJson.genres.some(item => item.slug === "sci-fi"));
  assert.ok(genresJson.genres.some(item => item.slug === "slice-of-life"));

  const detailWithoutKey = await handleDonghuaApi(
    new Request("https://worker.test/api/donghua/episodes?id=127401&type=donghua")
  );
  const noKeyJson = await detailWithoutKey.json();
  assert.equal(detailWithoutKey.status, 200);
  assert.equal(noKeyJson.streamStatus, "youtube_api_key_required");
  assert.equal(noKeyJson.episodes.length, 15, "The catalogue's 15 declared episodes remain visible even without a configured YouTube key.");
  assert.equal(noKeyJson.count, 0);
  assert.equal(noKeyJson.episodes[0].number, "1");
  assert.equal(noKeyJson.episodes[0].availability, "source_not_found");
  assert.equal(noKeyJson.watchProviders[0].site, "Bilibili");
  assert.equal(noKeyJson.officialChannels.length, 4);

  const detailWithKey = await handleDonghuaApi(
    new Request("https://worker.test/api/donghua/episodes?id=127401&type=donghua"),
    { YOUTUBE_API_KEY: "test-api-key" }
  );
  const detailJson = await detailWithKey.json();
  assert.equal(detailWithKey.status, 200);
  assert.equal(detailJson.streamStatus, "ready");
  assert.equal(detailJson.episodes.length, 15);
  assert.equal(detailJson.count, 1);
  assert.equal(detailJson.episodes[0].videoId, "abcdefghijk");
  assert.equal(detailJson.episodes[1].availability, "source_not_found");
  assert.equal(detailJson.episodes[0].channel, "Made By Bilibili");
  assert.equal(detailJson.episodes[0].embeddable, true);
  assert.equal(detailJson.episodes[0].duration, "23:15");
  assert.equal(detailJson.episodes[0].url, "https://www.youtube.com/watch?v=abcdefghijk");
  const detailWithLegacySecretName = await handleDonghuaApi(
    new Request("https://worker.test/api/donghua/episodes?id=127401&type=donghua"),
    { YOUTUBE_DATA_API_KEY: "test-api-key" }
  );
  const legacySecretJson = await detailWithLegacySecretName.json();
  assert.equal(detailWithLegacySecretName.status, 200);
  assert.equal(legacySecretJson.streamStatus, "ready");
  assert.equal(legacySecretJson.episodes.length, 15, "Existing YOUTUBE_DATA_API_KEY secret must enable official episode search and retain the declared catalog count.");
  assert.equal(legacySecretJson.count, 1);

  const scheduleResponse = await handleDonghuaApi(new Request("https://worker.test/api/donghua/schedule"));
  const scheduleJson = await scheduleResponse.json();
  assert.equal(scheduleResponse.status, 200);
  assert.equal(scheduleJson.provider, "AniList");
  assert.equal(scheduleJson.days.length, 7);
  assert.equal(scheduleJson.total, 2);
  assert.ok(scheduleJson.days.flatMap(day => day.items).some(item => item.type === "anime"));
  assert.ok(scheduleJson.days.flatMap(day => day.items).some(item => item.type === "donghua"));

  const serverResponse = await handleDonghuaApi(new Request("https://worker.test/api/donghua/servers?url=https://example.com"));
  assert.equal(serverResponse.status, 410);

  const imageRejected = await handleDonghuaApi(new Request("https://worker.test/api/donghua/image?url=https%3A%2F%2Fexample.com%2Fposter.jpg"));
  assert.equal(imageRejected.status, 400);

  blockAniList = true;
  const fallbackDonghuaResponse = await handleDonghuaApi(new Request("https://worker.test/api/donghua/catalog?type=donghua&page=1"));
  const fallbackDonghuaJson = await fallbackDonghuaResponse.json();
  assert.equal(fallbackDonghuaResponse.status, 200);
  assert.equal(fallbackDonghuaJson.provider, "Bilibili");
  assert.equal(fallbackDonghuaJson.source, "Bilibili");
  assert.equal(fallbackDonghuaJson.items[0].id, "123");
  assert.match(fallbackDonghuaJson.items[0].pageUrl, /^https:\/\/www\.bilibili\.com\/bangumi\/play\/ss/);
  assert.match(fallbackDonghuaJson.items[0].image, /^https:\/\/i0\.hdslb\.com\//);

  const fallbackAnimeResponse = await handleDonghuaApi(new Request("https://worker.test/api/donghua/catalog?type=anime&page=1"));
  const fallbackAnimeJson = await fallbackAnimeResponse.json();
  assert.equal(fallbackAnimeResponse.status, 200);
  assert.equal(fallbackAnimeJson.provider, "Kitsu");
  assert.equal(fallbackAnimeJson.items[0].id, "321");
  assert.equal(fallbackAnimeJson.items[0].title, "Frieren: Beyond Journey's End");
  assert.equal(fallbackAnimeJson.items[0].genres[0], "Adventure");

  const fallbackDetailResponse = await handleDonghuaApi(new Request("https://worker.test/api/donghua/episodes?id=123&type=donghua"));
  const fallbackDetailJson = await fallbackDetailResponse.json();
  assert.equal(fallbackDetailResponse.status, 200);
  assert.equal(fallbackDetailJson.provider, "Bilibili + kanal distributor resmi");
  assert.equal(fallbackDetailJson.streamStatus, "ready");
  assert.equal(fallbackDetailJson.episodes[0].provider, "Bilibili");
  assert.equal(fallbackDetailJson.episodes[0].embeddable, true);
  assert.match(fallbackDetailJson.episodes[0].embedUrl, /^https:\/\/player\.bilibili\.com\/player\.html\?/);
  assert.match(fallbackDetailJson.episodes[0].url, /^https:\/\/www\.bilibili\.com\/bangumi\/play\/ep/);

  const fallbackKitsuDetailResponse = await handleDonghuaApi(new Request("https://worker.test/api/donghua/episodes?id=321&type=anime"));
  const fallbackKitsuDetailJson = await fallbackKitsuDetailResponse.json();
  assert.equal(fallbackKitsuDetailResponse.status, 200);
  assert.equal(fallbackKitsuDetailJson.provider, "Kitsu + kanal distributor resmi");
  assert.equal(fallbackKitsuDetailJson.streamStatus, "youtube_api_key_required");

  const fallbackScheduleResponse = await handleDonghuaApi(new Request("https://worker.test/api/donghua/schedule"));
  const fallbackScheduleJson = await fallbackScheduleResponse.json();
  assert.equal(fallbackScheduleResponse.status, 200);
  assert.equal(fallbackScheduleJson.provider, "Bilibili");
  assert.equal(fallbackScheduleJson.days.length, 7);
  assert.ok(fallbackScheduleJson.total > 0);
  assert.ok(fallbackScheduleJson.days.flatMap(day => day.items).some(item => item.type === "donghua"));

  emptyBilibiliSchedule = true;
  const thirdSchedule = await (await handleDonghuaApi(new Request("https://worker.test/api/donghua/schedule"))).json();
  assert.equal(thirdSchedule.provider,"Jikan");
  assert.equal(thirdSchedule.total,1);
  assert.equal(thirdSchedule.partial,true);
  const scheduled = thirdSchedule.days.flatMap(day=>day.items)[0];
  assert.equal(scheduled.id,"mal-12345");
  assert.equal(scheduled.episode,"Jadwal rutin (perkiraan)");
  const scheduledDetail = await (await handleDonghuaApi(new Request("https://worker.test/api/donghua/episodes?id=mal-12345&type=anime"))).json();
  assert.equal(scheduledDetail.id,"mal-12345");
  assert.equal(scheduledDetail.title,"Jadwal Uji");
  const graphqlCalls = calls.filter(call => call.url.includes("graphql.anilist.co"));
  assert.ok(graphqlCalls.length >= 5, "Catalog, detail and schedule requests must reach AniList.");
  const animeVariables = JSON.parse(graphqlCalls[0].body).variables;
  assert.equal(animeVariables.country, "JP");
  assert.equal(animeVariables.search, "Frieren");
  assert.equal(animeVariables.genre, null);
  const donghuaVariables = JSON.parse(graphqlCalls[1].body).variables;
  assert.equal(donghuaVariables.country, "CN");
  assert.equal(donghuaVariables.genre[0], "Action");
} finally {
  globalThis.fetch = originalFetch;
}

console.log("✔ AniList catalogue, official provider filtering, licensed YouTube playback, schedule, and source allowlist smoke passed.");
