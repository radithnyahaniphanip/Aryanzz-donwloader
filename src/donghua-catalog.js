const ANILIST_ENDPOINT = "https://graphql.anilist.co";
const CACHE = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000;
const IMAGE_HOSTS = new Set(["s1.anilist.co", "s2.anilist.co", "s3.anilist.co", "s4.anilist.co", "i.ytimg.com", "img.youtube.com", "yt3.ggpht.com"]);
const STREAMING_HOSTS = [
  "youtube.com", "youtu.be", "bilibili.com", "iq.com", "wetv.vip", "v.qq.com",
  "youku.com", "crunchyroll.com", "netflix.com", "primevideo.com", "disneyplus.com",
  "hulu.com", "hidive.com", "viu.com", "vidio.com"
];
const GENRES = [
  { name: "Action", slug: "action" },
  { name: "Adventure", slug: "adventure" },
  { name: "Comedy", slug: "comedy" },
  { name: "Drama", slug: "drama" },
  { name: "Fantasy", slug: "fantasy" },
  { name: "Horror", slug: "horror" },
  { name: "Mystery", slug: "mystery" },
  { name: "Psychological", slug: "psychological" },
  { name: "Romance", slug: "romance" },
  { name: "Sci-Fi", slug: "sci-fi" },
  { name: "Slice of Life", slug: "slice-of-life" },
  { name: "Sports", slug: "sports" },
  { name: "Supernatural", slug: "supernatural" },
  { name: "Thriller", slug: "thriller" }
];
const OFFICIAL_CHANNELS = {
  anime: [
    { id: "UCGbshtvS9t-8CW11W7TooQg", name: "Muse Asia" },
    { id: "UCxxnxya_32jcKj4yN1_kD7A", name: "Muse Indonesia" },
    { id: "UC0wNSTMWIL3qaorLx0jie6A", name: "Ani-One Asia" }
  ],
  donghua: [
    { id: "UCQFyMGc6h30NMCd6HCk0ZPA", name: "Made By Bilibili" },
    { id: "UCcYw1UUwxjIMYfvmdQrcyUA", name: "YOUKU Animation" },
    { id: "UCQe8YEJaNoqWQCiw0p6XjXg", name: "iQIYI Animation" }
  ]
};
const CATALOG_QUERY = [
  "query ($page: Int, $perPage: Int, $search: String, $country: CountryCode, $genre: [String], $sort: [MediaSort]) {",
  " Page(page: $page, perPage: $perPage) {",
  "  pageInfo { currentPage hasNextPage total }",
  "  media(type: ANIME, countryOfOrigin: $country, isAdult: false, search: $search, genre_in: $genre, sort: $sort) {",
  "   id title { romaji english native } coverImage { extraLarge large medium }",
  "   description(asHtml: false) episodes status seasonYear averageScore genres format",
  "   countryOfOrigin siteUrl isLicensed externalLinks { site url type } trailer { site id }",
  "  }",
  " }",
  "}"
].join(" ");
const DETAIL_QUERY = [
  "query ($id: Int!) {",
  " Media(id: $id, type: ANIME) {",
  "  id title { romaji english native } coverImage { extraLarge large medium }",
  "  description(asHtml: false) episodes status seasonYear averageScore genres format",
  "  countryOfOrigin siteUrl isLicensed externalLinks { site url type } trailer { site id }",
  " }",
  "}"
].join(" ");
const SCHEDULE_QUERY = [
  "query ($page: Int, $perPage: Int, $after: Int, $before: Int) {",
  " Page(page: $page, perPage: $perPage) {",
  "  airingSchedules(airingAt_greater: $after, airingAt_lesser: $before, sort: TIME) {",
  "   airingAt episode media { id countryOfOrigin title { romaji english native } coverImage { medium large } siteUrl format }",
  "  }",
  " }",
  "}"
].join(" ");

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": status === 200 ? "public, max-age=60, stale-while-revalidate=180" : "no-store",
      "x-content-type-options": "nosniff",
      "access-control-allow-origin": "*"
    }
  });
}

function normalizedType(raw) {
  const value = String(raw || "donghua").trim().toLowerCase();
  return value === "anime" ? "anime" : value === "donghua" ? "donghua" : "";
}

function countryForType(type) {
  return type === "anime" ? "JP" : "CN";
}

function genreForSlug(raw) {
  const slug = String(raw || "").trim().toLowerCase();
  const item = GENRES.find(genre => genre.slug === slug);
  return item ? item.name : "";
}

function safeHttpsUrl(raw, allowedHosts) {
  try {
    const url = new URL(String(raw || ""));
    if (url.protocol !== "https:" || url.username || url.password || !url.hostname) return "";
    const host = url.hostname.toLowerCase().replace(/\.$/, "");
    const allowed = Array.from(allowedHosts || []).some(root => host === root || host.endsWith("." + root));
    return allowed ? url.href : "";
  } catch {
    return "";
  }
}

function safeStreamingUrl(raw) {
  return safeHttpsUrl(raw, STREAMING_HOSTS);
}

function stripMarkup(value) {
  return String(value || "")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/p>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, "\"")
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/[ \t\r\n]+/g, " ")
    .trim();
}

function displayTitle(media) {
  const title = media?.title || {};
  return String(title.english || title.romaji || title.native || "Tanpa judul").trim();
}

function providerLinks(media) {
  const links = Array.isArray(media?.externalLinks) ? media.externalLinks : [];
  const seen = new Set();
  return links.filter(link => {
    if (String(link?.type || "").toUpperCase() !== "STREAMING") return false;
    const url = safeStreamingUrl(link?.url);
    if (!url || seen.has(url)) return false;
    seen.add(url);
    return true;
  }).map(link => ({
    site: String(link.site || "Platform resmi").slice(0, 80),
    url: safeStreamingUrl(link.url)
  }));
}

function trailerInfo(media) {
  const trailer = media?.trailer;
  if (!trailer || String(trailer.site || "").toLowerCase() !== "youtube") return null;
  const id = String(trailer.id || "").trim();
  if (!/^[A-Za-z0-9_-]{6,20}$/.test(id)) return null;
  return { site: "youtube", id, url: "https://www.youtube.com/watch?v=" + id };
}

function normalizeMedia(media, type) {
  const title = displayTitle(media);
  const image = String(media?.coverImage?.extraLarge || media?.coverImage?.large || media?.coverImage?.medium || "");
  const id = Number(media?.id);
  if (!Number.isSafeInteger(id) || id <= 0 || !title || !image.startsWith("https://")) return null;
  const status = String(media?.status || "").replace(/_/g, " ").toLowerCase();
  const format = String(media?.format || "").replace(/_/g, " ").toUpperCase();
  const episodes = Number(media?.episodes) || 0;
  const country = type === "anime" ? "Jepang" : "Tiongkok";
  const siteUrl = safeHttpsUrl(media?.siteUrl, ["anilist.co"]) || ("https://anilist.co/anime/" + id);
  const synopsis = stripMarkup(media?.description).slice(0, 1800);
  const score = Number(media?.averageScore) || 0;
  return {
    id: String(id),
    title,
    latestTitle: [format, status].filter(Boolean).join(" · ") || (type === "anime" ? "Anime" : "Donghua"),
    image,
    pageUrl: siteUrl,
    seriesUrl: siteUrl,
    episodeUrl: "",
    episode: episodes > 0 ? episodes + " episode" : "Jumlah episode belum diketahui",
    language: country,
    type: type === "anime" ? "Anime" : "Donghua",
    isEpisode: false,
    year: Number(media?.seasonYear) || 0,
    status: String(media?.status || ""),
    rating: score ? (score / 10).toFixed(1) : "",
    synopsis,
    genres: Array.isArray(media?.genres) ? media.genres.slice(0, 12) : [],
    countryOfOrigin: String(media?.countryOfOrigin || countryForType(type)),
    isLicensed: media?.isLicensed === true,
    watchProviders: providerLinks(media),
    trailer: trailerInfo(media),
    source: "AniList"
  };
}

async function fetchGraphQL(query, variables) {
  const response = await fetch(ANILIST_ENDPOINT, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "accept": "application/json",
      "user-agent": "ARYANZZ-Tube/1.0 (catalog metadata)"
    },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(12000),
    cache: "no-store"
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload || payload.errors?.length) {
    const message = payload?.errors?.[0]?.message || ("AniList merespons HTTP " + response.status + ".");
    throw new Error(String(message).slice(0, 180));
  }
  return payload.data || {};
}

function cacheRead(key) {
  const entry = CACHE.get(key);
  if (!entry) return null;
  if (Date.now() - entry.savedAt > entry.ttl) {
    CACHE.delete(key);
    return null;
  }
  return entry.value;
}

function cacheWrite(key, value, ttl = CACHE_TTL_MS) {
  if (CACHE.size > 300) {
    const oldest = CACHE.keys().next().value;
    if (oldest) CACHE.delete(oldest);
  }
  CACHE.set(key, { value, savedAt: Date.now(), ttl });
  return value;
}

function isoDurationSeconds(value) {
  const match = String(value || "").match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!match) return 0;
  return (Number(match[1]) || 0) * 3600 + (Number(match[2]) || 0) * 60 + (Number(match[3]) || 0);
}

function durationLabel(seconds) {
  const value = Math.max(0, Number(seconds) || 0);
  const hours = Math.floor(value / 3600);
  const minutes = Math.floor((value % 3600) / 60);
  const remaining = value % 60;
  return hours > 0
    ? hours + ":" + String(minutes).padStart(2, "0") + ":" + String(remaining).padStart(2, "0")
    : minutes + ":" + String(remaining).padStart(2, "0");
}

function episodeNumber(title, fallback) {
  const text = String(title || "");
  const match = text.match(/(?:episode|ep\.?|e)\s*0*(\d{1,4})/i) || text.match(/第\s*(\d{1,4})\s*集/);
  return match ? match[1] : String(fallback);
}

function regionAllowsIndonesia(details) {
  const restriction = details?.contentDetails?.regionRestriction;
  if (!restriction) return true;
  const allowed = Array.isArray(restriction.allowed) ? restriction.allowed : null;
  const blocked = Array.isArray(restriction.blocked) ? restriction.blocked : [];
  if (blocked.includes("ID")) return false;
  return !allowed || allowed.includes("ID");
}

function officialSearchChannels(type) {
  return OFFICIAL_CHANNELS[type] || [];
}

async function searchOfficialChannel(channel, queryTitle, apiKey) {
  const endpoint = new URL("https://www.googleapis.com/youtube/v3/search");
  endpoint.searchParams.set("part", "snippet");
  endpoint.searchParams.set("type", "video");
  endpoint.searchParams.set("channelId", channel.id);
  endpoint.searchParams.set("q", queryTitle);
  endpoint.searchParams.set("maxResults", "25");
  endpoint.searchParams.set("order", "relevance");
  endpoint.searchParams.set("regionCode", "ID");
  endpoint.searchParams.set("safeSearch", "moderate");
  endpoint.searchParams.set("videoEmbeddable", "true");
  endpoint.searchParams.set("videoSyndicated", "true");
  endpoint.searchParams.set("key", apiKey);
  let candidates = [];
  try {
    const response = await fetch(endpoint.href, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(9000),
      cache: "no-store"
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !Array.isArray(data?.items)) return [];
    candidates = data.items.map(item => ({
      videoId: String(item?.id?.videoId || ""),
      channelId: String(item?.snippet?.channelId || ""),
      channel: channel.name,
      searchTitle: String(item?.snippet?.title || ""),
      publishedAt: String(item?.snippet?.publishedAt || ""),
      thumbnail: String(item?.snippet?.thumbnails?.maxres?.url || item?.snippet?.thumbnails?.high?.url || item?.snippet?.thumbnails?.medium?.url || "")
    })).filter(item => /^[A-Za-z0-9_-]{11}$/.test(item.videoId) && item.channelId === channel.id);
  } catch {
    return [];
  }
  if (!candidates.length) return [];
  const endpointDetails = new URL("https://www.googleapis.com/youtube/v3/videos");
  endpointDetails.searchParams.set("part", "snippet,contentDetails,status");
  endpointDetails.searchParams.set("id", candidates.map(item => item.videoId).join(","));
  endpointDetails.searchParams.set("key", apiKey);
  let details = [];
  try {
    const response = await fetch(endpointDetails.href, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(9000),
      cache: "no-store"
    });
    const data = await response.json().catch(() => null);
    if (response.ok && Array.isArray(data?.items)) details = data.items;
  } catch {}
  const detailById = new Map(details.map(item => [String(item.id), item]));
  const rejectedTitle = /\b(trailer|teaser|preview|opening|ending|amv|promo|shorts|members?\s+only|ultra|vip)\b/i;
  const result = [];
  for (const candidate of candidates) {
    const detail = detailById.get(candidate.videoId);
    if (!detail || detail.status?.privacyStatus !== "public" || detail.status?.embeddable !== true) continue;
    if (detail.status?.madeForKids === true || detail.contentDetails?.contentRating?.ytRating === "ytAgeRestricted") continue;
    if (!regionAllowsIndonesia(detail)) continue;
    const videoTitle = String(detail.snippet?.title || candidate.searchTitle || "").trim();
    if (!videoTitle || rejectedTitle.test(videoTitle)) continue;
    const seconds = isoDurationSeconds(detail.contentDetails?.duration);
    if (seconds < 300) continue;
    const description = String(detail.snippet?.description || "");
    const titleWords = queryTitle.toLowerCase().split(/\s+/).filter(word => word.length >= 3);
    const searchable = (videoTitle + " " + description).toLowerCase();
    if (titleWords.length && !titleWords.some(word => searchable.includes(word))) continue;
    result.push({
      number: episodeNumber(videoTitle, result.length + 1),
      title: videoTitle,
      videoId: candidate.videoId,
      url: "https://www.youtube.com/watch?v=" + candidate.videoId,
      thumbnail: String(detail.snippet?.thumbnails?.maxres?.url || detail.snippet?.thumbnails?.high?.url || candidate.thumbnail || ""),
      date: String(detail.snippet?.publishedAt || candidate.publishedAt || ""),
      language: "YouTube resmi",
      channel: candidate.channel,
      provider: candidate.channel,
      duration: durationLabel(seconds),
      embeddable: true,
      region: "ID"
    });
  }
  result.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  return result.slice(0, 24);
}

async function fetchOfficialVideos(title, type, apiKey) {
  const queryTitle = String(title || "").trim().slice(0, 120);
  if (!queryTitle || !apiKey) return [];
  const cacheKey = "official-videos:" + type + ":" + queryTitle.toLowerCase();
  const cached = cacheRead(cacheKey);
  if (cached) return cached;
  // Query distributors one at a time. Stop as soon as a valid official source
  // is found so a single detail view does not spend quota across every channel.
  for (const channel of officialSearchChannels(type)) {
    const videos = await searchOfficialChannel(channel, queryTitle, apiKey);
    if (videos.length) return cacheWrite(cacheKey, videos, 15 * 60 * 1000);
  }
  return cacheWrite(cacheKey, [], 2 * 60 * 1000);
}

function fallbackOfficialChannels(title, type) {
  const query = encodeURIComponent(String(title || ""));
  return officialSearchChannels(type).map(channel => ({
    site: channel.name,
    url: "https://www.youtube.com/channel/" + channel.id,
    searchUrl: "https://www.youtube.com/results?search_query=" + encodeURIComponent(String(title || "") + " " + channel.name),
    note: "Kanal distributor resmi; ketersediaan judul mengikuti wilayah dan lisensi."
  }));
}

async function catalogResponse(requestUrl) {
  const type = normalizedType(requestUrl.searchParams.get("type"));
  if (!type) return json({ ok: false, error: "Jenis katalog harus anime atau donghua." }, 400);
  const page = Math.max(1, Math.min(100, Number.parseInt(requestUrl.searchParams.get("page") || "1", 10) || 1));
  const query = String(requestUrl.searchParams.get("q") || "").trim().slice(0, 100);
  const rawGenre = String(requestUrl.searchParams.get("genre") || "").trim().toLowerCase();
  const genre = rawGenre ? genreForSlug(rawGenre) : "";
  if (rawGenre && !genre) return json({ ok: false, error: "Genre tidak dikenal." }, 400);
  const rawSort = String(requestUrl.searchParams.get("sort") || "").trim().toUpperCase();
  const sort = query ? ["SEARCH_MATCH"] : (["TRENDING_DESC", "START_DATE_DESC", "UPDATED_AT_DESC"].includes(rawSort) ? [rawSort] : ["POPULARITY_DESC"]);
  const key = "catalog:" + type + ":" + page + ":" + query.toLowerCase() + ":" + genre + ":" + sort[0];
  const cached = cacheRead(key);
  if (cached) return json(cached);
  const data = await fetchGraphQL(CATALOG_QUERY, {
    page,
    perPage: 24,
    search: query || null,
    country: countryForType(type),
    genre: genre ? [genre] : null,
    sort
  });
  const pageData = data.Page || {};
  const pageInfo = pageData.pageInfo || {};
  const items = (Array.isArray(pageData.media) ? pageData.media : [])
    .map(item => normalizeMedia(item, type))
    .filter(Boolean);
  const response = {
    ok: true,
    provider: "AniList",
    source: "AniList",
    sourceAttribution: "Metadata dari AniList. Poster dan artwork tetap dimiliki pemegang hak masing-masing.",
    type,
    countryOfOrigin: countryForType(type),
    page,
    query,
    genre: rawGenre,
    items,
    hasMore: pageInfo.hasNextPage === true,
    total: Number(pageInfo.total) || items.length,
    updatedAt: new Date().toISOString()
  };
  return json(cacheWrite(key, response));
}

async function detailResponse(requestUrl, env) {
  const type = normalizedType(requestUrl.searchParams.get("type"));
  const id = Number.parseInt(requestUrl.searchParams.get("id") || "", 10);
  if (!type || !Number.isSafeInteger(id) || id <= 0) {
    return json({ ok: false, error: "ID judul dan jenis katalog tidak valid." }, 400);
  }
  const apiKey = String(env?.YOUTUBE_API_KEY || env?.YOUTUBE_DATA_API_KEY || "").trim();
  const key = "detail:" + type + ":" + id + ":" + (apiKey ? "with-official-video-search" : "metadata-only");
  const cached = cacheRead(key);
  if (cached) return json(cached);
  const data = await fetchGraphQL(DETAIL_QUERY, { id });
  const media = data.Media;
  if (!media || Number(media.id) !== id || String(media.countryOfOrigin || "") !== countryForType(type)) {
    return json({ ok: false, error: "Judul tidak ditemukan pada katalog yang dipilih." }, 404);
  }
  const normalized = normalizeMedia(media, type);
  if (!normalized) return json({ ok: false, error: "Metadata judul tidak lengkap." }, 502);
  const episodes = await fetchOfficialVideos(normalized.title, type, apiKey);
  const channels = fallbackOfficialChannels(normalized.title, type);
  const response = {
    ok: true,
    provider: "AniList + kanal distributor resmi",
    source: "AniList",
    sourceAttribution: "Metadata dari AniList; video hanya dari kanal distributor resmi yang diizinkan untuk embed di YouTube.",
    ...normalized,
    episodes,
    count: episodes.length,
    total: episodes.length,
    episodeCount: Number(media.episodes) || 0,
    watchProviders: normalized.watchProviders,
    officialChannels: channels,
    trailer: normalized.trailer,
    streamStatus: !apiKey ? "youtube_api_key_required" : episodes.length ? "ready" : "no_public_episode_found"
  };
  return json(cacheWrite(key, response, 10 * 60 * 1000));
}

async function scheduleResponse() {
  const now = Math.floor(Date.now() / 1000);
  const data = await fetchGraphQL(SCHEDULE_QUERY, {
    page: 1,
    perPage: 50,
    after: now,
    before: now + 7 * 24 * 60 * 60
  });
  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
    .map(day => ({ day, items: [] }));
  const schedules = data.Page?.airingSchedules || [];
  for (const airing of schedules) {
    const media = airing?.media;
    const country = String(media?.countryOfOrigin || "");
    if (!media || !["JP", "CN"].includes(country)) continue;
    const id = Number(media.id);
    const releaseAt = Number(airing.airingAt) || 0;
    if (!Number.isSafeInteger(id) || id <= 0 || !releaseAt) continue;
    const localDate = new Date((releaseAt + 7 * 3600) * 1000);
    const dayIndex = localDate.getUTCDay();
    const type = country === "CN" ? "donghua" : "anime";
    days[dayIndex].items.push({
      id: String(id),
      type,
      title: displayTitle(media),
      image: String(media.coverImage?.large || media.coverImage?.medium || ""),
      episode: String(airing.episode || ""),
      releaseAt,
      seriesUrl: "https://anilist.co/anime/" + id
    });
  }
  for (const day of days) day.items.sort((a, b) => a.releaseAt - b.releaseAt);
  const total = days.reduce((sum, day) => sum + day.items.length, 0);
  return json({
    ok: true,
    provider: "AniList",
    source: "AniList",
    days,
    total,
    updatedAt: new Date().toISOString()
  });
}

async function imageResponse(requestUrl) {
  const raw = String(requestUrl.searchParams.get("url") || "").trim();
  const imageUrl = safeHttpsUrl(raw, Array.from(IMAGE_HOSTS));
  if (!imageUrl) return new Response("URL gambar tidak diizinkan.", { status: 400 });
  try {
    const response = await fetch(imageUrl, {
      headers: { accept: "image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8" },
      signal: AbortSignal.timeout(9000),
      redirect: "follow",
      cache: "public"
    });
    const contentType = String(response.headers.get("content-type") || "").split(";")[0].toLowerCase();
    if (!response.ok || !contentType.startsWith("image/")) {
      await response.body?.cancel().catch(() => {});
      return new Response("Artwork tidak tersedia.", { status: 502 });
    }
    return new Response(response.body, {
      status: 200,
      headers: {
        "content-type": contentType,
        "cache-control": "public, max-age=3600, stale-while-revalidate=86400",
        "x-content-type-options": "nosniff",
        "access-control-allow-origin": "*"
      }
    });
  } catch {
    return new Response("Artwork tidak dapat dimuat.", { status: 502 });
  }
}

export async function handleDonghuaApi(request, env = {}) {
  const requestUrl = new URL(request.url);
  if (request.method !== "GET") return json({ ok: false, error: "Metode tidak didukung." }, 405);
  try {
    if (requestUrl.pathname === "/api/donghua/catalog") return await catalogResponse(requestUrl);
    if (requestUrl.pathname === "/api/donghua/genres") {
      return json({ ok: true, provider: "AniList", genres: GENRES });
    }
    if (requestUrl.pathname === "/api/donghua/episodes") return await detailResponse(requestUrl, env);
    if (requestUrl.pathname === "/api/donghua/schedule") return await scheduleResponse();
    if (requestUrl.pathname === "/api/donghua/image") return await imageResponse(requestUrl);
    if (requestUrl.pathname === "/api/donghua/servers" || requestUrl.pathname === "/api/donghua/server-source") {
      return json({ ok: false, error: "Server pihak ketiga tidak digunakan. Pilih video dari kanal distributor resmi." }, 410);
    }
    return json({ ok: false, error: "Endpoint katalog tidak ditemukan." }, 404);
  } catch (error) {
    return json({
      ok: false,
      provider: "AniList",
      error: String(error?.message || "Katalog belum dapat diakses.").slice(0, 180),
      retryable: true
    }, 502);
  }
}

export { GENRES, OFFICIAL_CHANNELS, normalizeMedia, isoDurationSeconds, regionAllowsIndonesia };
