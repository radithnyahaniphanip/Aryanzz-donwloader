const ANILIST_ENDPOINT = "https://graphql.anilist.co";
const CACHE = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000;
const IMAGE_HOSTS = new Set(["s1.anilist.co", "s2.anilist.co", "s3.anilist.co", "s4.anilist.co", "i.ytimg.com", "img.youtube.com", "yt3.ggpht.com", "hdslb.com", "bstarstatic.com", "media.kitsu.app", "media.kitsu.io"]);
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
    { id: "UCQe8YEJaNoqWQCiw0p6XjXg", name: "iQIYI Animation" },
    { id: "UCdpiId0eJGnnIvfhpbJIM1w", name: "Tencent Video Animation" }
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

async function fetchGraphQL(query, variables, timeoutMs = 12000) {
  const response = await fetch(ANILIST_ENDPOINT, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "accept": "application/json",
      "user-agent": "ARYANZZ-Tube/1.0 (catalog metadata)"
    },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(timeoutMs),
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
  const patterns = [
    /第\s*0*(\d{1,4})\s*(?:集|话|話|期|回)/i,
    /\b(?:episode|ep\.?)\s*0*(\d{1,4})(?!\d)/i,
    /\bS\s*\d+\s*[-_. ]?\s*E\s*0*(\d{1,4})(?!\d)/i,
    /\bE\s*0*(\d{1,4})(?!\d)/i
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) return match[1];
  }
  return String(fallback);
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
  endpoint.searchParams.set("maxResults", "50");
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
    // Reject highlights and compilations; never manufacture episode numbers.
    if (/(合集|合辑|特辑|小剧场|全集|精彩片段|预告|花絮|\bcompilation\b|\bhighlights?\b|\brecap\b|\ball episodes\b|\b(?:ep|episode)\s*\d+\s*[-–~]\s*\d+)/i.test(videoTitle)) continue;
    const number = episodeNumber(videoTitle, "");
    if (!number || Number(number) <= 0) continue;
    const description = String(detail.snippet?.description || "");
    const titleWords = queryTitle.toLowerCase().split(/\s+/).filter(word => word.length >= 3);
    const searchable = (videoTitle + " " + description).toLowerCase();
    if (titleWords.length && !titleWords.some(word => searchable.includes(word))) continue;
    result.push({
      number,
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
  result.sort((a, b) => Number(a.number) - Number(b.number) || String(b.date).localeCompare(String(a.date)));
  return result.slice(0, 50);
}

async function fetchOfficialVideos(title, type, apiKey, aliases = []) {
  const queryTitle = String(title || "").trim().slice(0, 120);
  if (!queryTitle || !apiKey) return [];
  const cacheKey = "official-videos-v5:" + type + ":" + queryTitle.toLowerCase() + ":" + aliases.join("|");
  const cached = cacheRead(cacheKey);
  if (cached) return cached;
  // Query distributors one at a time. Stop as soon as a valid official source
  // is found so a single detail view does not spend quota across every channel.
  const channels = [...officialSearchChannels(type)];
  if (type === "donghua" && /魔道祖师|mo dao zu shi|grandmaster of demonic cultivation|founder of diabolism/i.test([queryTitle, ...aliases].join(" "))) {
    channels.sort((a, b) => Number(b.id === "UCdpiId0eJGnnIvfhpbJIM1w") - Number(a.id === "UCdpiId0eJGnnIvfhpbJIM1w"));
  }
  for (const channel of channels) {
    const candidates = await searchOfficialChannel(channel, queryTitle, apiKey);
    const videos = aliases.length ? filterOfficialDonghuaEpisodes(candidates, aliases) : candidates;
    if (videos.length) return cacheWrite(cacheKey, videos, 15 * 60 * 1000);
  }
  return cacheWrite(cacheKey, [], 2 * 60 * 1000);
}

function filterOfficialVideosByAliases(videos, aliases) {
  const terms = Array.from(new Set((Array.isArray(aliases) ? aliases : [aliases])
    .map(value => String(value || "").trim().toLocaleLowerCase())
    .filter(value => value.length >= 2)));
  if (!terms.length) return [];
  return (Array.isArray(videos) ? videos : []).filter(video => {
    const title = String(video?.title || "").trim().toLocaleLowerCase();
    return title && terms.some(term => title.includes(term));
  });
}

function filterOfficialDonghuaEpisodes(videos, aliases) {
  const compilationOrExtra = /合集|合辑|全季|全集|全\s*\d+\s*(?:集|话|話)|collection|compilation|complete\s+season|full\s+season|full\s+episodes|all\s+episodes|special|特辑|特別|特别篇|番外|花絮|幕后|making\s+of|reaction|trailer|teaser|preview|opening|ending|amv|promo|shorts/i;
  const episodeMarker = /第\s*0*\d{1,4}\s*(?:集|话|話|期|回)|\b(?:episode|ep\.?)\s*0*\d{1,4}\b|\bS\s*\d+\s*[-_. ]?\s*E\s*0*\d{1,4}\b/i;
  return filterOfficialVideosByAliases(videos, aliases)
    .filter(video => {
      const title = String(video?.title || "").trim();
      return title && !compilationOrExtra.test(title) && episodeMarker.test(title);
    })
    .map(video => ({ ...video, number: episodeNumber(video.title, video.number) }))
    .sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));
}

// Verified Kitsu records for the three distinct Mo Dao Zu Shi seasons.
// A shared Chinese title alone is insufficient to identify the season.
function moDaoSeasonForTitle(title) {
  const s = String(title || "").normalize("NFKC");
  if (/完结篇|完結篇|最终季|最終季|final\s+season|season\s*(?:3|three)\b|第\s*三\s*季|魔道祖师\s*3|mo dao zu shi\s*3\b|\bS0?3\s*E/i.test(s)) return 3;
  if (/羡云篇|羨雲篇|season\s*(?:2|two)\b|第\s*二\s*季|魔道祖师\s*2|mo dao zu shi\s*2\b|\bS0?2\s*E/i.test(s)) return 2;
  return 1;
}

function selectSeriesEpisodes(videos, sourceId, episodeCount = 0) {
  const season = {"41036":1,"42163":2,"43083":3}[String(sourceId).replace(/^kitsu-/,"")];
  if (!season) return videos;
  const byNumber = new Map();
  for (const video of videos) {
    if (moDaoSeasonForTitle(video.title) !== season) continue;
    const number = Number(video.number);
    if (!Number.isInteger(number) || number <= 0 || (episodeCount > 0 && number > episodeCount)) continue;
    const previous = byNumber.get(number);
    // Prefer a result with an actual thumbnail; otherwise preserve discovery order.
    if (!previous || (!previous.thumbnail && video.thumbnail)) byNumber.set(number, video);
  }
  return [...byNumber.values()].sort((a,b)=>Number(a.number)-Number(b.number));
}

function completeEpisodeCatalog(videos, episodeCount = 0) {
  const total = Math.max(0, Math.min(240, Number(episodeCount) || 0));
  const byNumber = new Map();
  for (const video of Array.isArray(videos) ? videos : []) {
    const number = Number(video?.number || episodeNumber(video?.title, 0));
    if (Number.isInteger(number) && number > 0 && (!total || number <= total)) {
      const previous = byNumber.get(number);
      if (!previous || (!previous.thumbnail && video.thumbnail)) byNumber.set(number, video);
    }
  }
  if (!total) return [...byNumber.values()].sort((a,b)=>Number(a.number)-Number(b.number));
  const complete = [];
  for (let number = 1; number <= total; number++) {
    const existing = byNumber.get(number);
    complete.push(existing || {
      number: String(number),
      title: "Episode " + number,
      videoId: "",
      url: "",
      thumbnail: "",
      channel: "Sumber resmi belum ditemukan",
      provider: "Unavailable",
      duration: "",
      embeddable: false,
      available: false,
      availability: "source_not_found",
      contentType: "episode"
    });
  }
  // Keep verified extras only when they fall within the catalog's declared
  // episode count; placeholders make missing sources visible without inventing URLs.
  return complete;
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


const KITSU_ENDPOINT = "https://kitsu.app/api/edge";
const KITSU_DONGHUA_VERIFIED_IDS = new Set(["12611"]);
const KITSU_DONGHUA_SEED_QUERIES = [
  "Link Click",
  "The King's Avatar",
  "Fog Hill of Five Elements",
  "Battle Through the Heavens",
  "Scissor Seven",
  "Heaven Official's Blessing",
  "Grandmaster of Demonic Cultivation",
  "Soul Land",
  "The Daily Life of the Immortal King",
  "Dragon Raja",
  "Swallowed Star",
  "Renegade Immortal",
  "Throne of Seal",
  "Blades of the Guardians",
  "The Island of Siliang",
  "Apotheosis"
];
const BILIBILI_API = "https://api.bilibili.com";
const BILIBILI_HEADERS = {
  accept: "application/json",
  referer: "https://www.bilibili.com/",
  "user-agent": "Mozilla/5.0 (compatible; ARYANZZ-Tube/1.0)"
};

async function fetchKitsuJson(pathOrUrl) {
  const url = String(pathOrUrl).startsWith("https://") ? String(pathOrUrl) : KITSU_ENDPOINT + pathOrUrl;
  const response = await fetch(url, {
    headers: { accept: "application/vnd.api+json", "user-agent": "ARYANZZ-Tube/1.0" },
    signal: AbortSignal.timeout(12000),
    cache: "no-store"
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload || payload.errors?.length) {
    const message = payload?.errors?.[0]?.detail || ("Kitsu merespons HTTP " + response.status + ".");
    throw new Error(String(message).slice(0, 180));
  }
  return payload;
}

async function fetchBilibiliJson(path, params = {}, timeoutMs = 12000) {
  const endpoint = new URL(path, BILIBILI_API);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && String(value) !== "") endpoint.searchParams.set(key, String(value));
  }
  const response = await fetch(endpoint.href, {
    headers: BILIBILI_HEADERS,
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store"
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload || Number(payload.code) !== 0) {
    const message = payload?.message || payload?.msg || ("Bilibili merespons HTTP " + response.status + ".");
    throw new Error(String(message).slice(0, 180));
  }
  return payload;
}

function safeArtwork(raw, hosts) {
  let value = String(raw || "").trim();
  if (value.startsWith("//")) value = "https:" + value;
  if (value.toLowerCase().startsWith("http://")) value = "https://" + value.slice(7);
  return safeHttpsUrl(value, hosts);
}

function safeBilibiliImage(raw) {
  return safeArtwork(raw, ["hdslb.com", "bstarstatic.com"]);
}

function safeKitsuImage(raw) {
  return safeArtwork(raw, ["media.kitsu.app", "media.kitsu.io"]);
}

function normalizeBilibiliSeason(item) {
  const id = String(Number(item?.season_id || 0));
  const title = String(item?.title || "").trim();
  const image = safeBilibiliImage(item?.cover);
  if (!/^[1-9][0-9]*$/.test(id) || !title || !image) return null;
  const pageUrl = safeHttpsUrl(item?.link, ["bilibili.com"]) || ("https://www.bilibili.com/bangumi/play/ss" + id);
  const firstEpisodeId = String(item?.first_ep?.ep_id || "");
  const isFinished = Number(item?.is_finish) === 1;
  const score = String(item?.score || "").trim();
  return {
    id,
    title,
    latestTitle: String(item?.index_show || item?.subTitle || (isFinished ? "Selesai" : "Sedang tayang")).trim(),
    image,
    pageUrl,
    seriesUrl: pageUrl,
    episodeUrl: /^[1-9][0-9]*$/.test(firstEpisodeId) ? "https://www.bilibili.com/bangumi/play/ep" + firstEpisodeId : pageUrl,
    episode: String(item?.index_show || (isFinished ? "Selesai" : "Episode terbaru")),
    language: "Tiongkok",
    type: "Donghua",
    isEpisode: false,
    year: 0,
    status: isFinished ? "FINISHED" : "RELEASING",
    rating: score,
    synopsis: stripMarkup(item?.subTitle || ""),
    genres: [],
    countryOfOrigin: "CN",
    isLicensed: true,
    watchProviders: [{ site: "Bilibili", url: pageUrl }],
    trailer: null,
    source: "Bilibili"
  };
}

function hasKitsuChineseTitle(item) {
  const titles = item?.attributes?.titles || {};
  // Prefer Kitsu's en_cn field. A small, manually verified allowlist covers
  // established Chinese donghua records whose Kitsu entry only has en_jp/zh_cn.
  return Boolean(String(titles.en_cn || "").trim()) ||
    KITSU_DONGHUA_VERIFIED_IDS.has(String(item?.id || ""));
}

function normalizeKitsuSearchText(value) {
  return String(value || "")
    .normalize("NFKC")
    .toLocaleLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z0-9\u3400-\u9fff]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function matchesKitsuDonghuaQuery(item, query) {
  const needle = normalizeKitsuSearchText(query);
  if (!needle) return true;
  const attributes = item?.attributes || {};
  const titles = attributes.titles || {};
  const aliases = Array.isArray(attributes.abbreviatedTitles) ? attributes.abbreviatedTitles : [];
  const values = [...Object.values(titles), attributes.canonicalTitle, attributes.slug, ...aliases];
  const tokens = needle.split(" ").filter(Boolean);
  return values.some(value => {
    const normalized = normalizeKitsuSearchText(value);
    return normalized && (normalized.includes(needle) || tokens.every(token => normalized.includes(token)));
  });
}

function normalizeKitsuMedia(item, included = [], mediaType = "anime") {
  const type = mediaType === "donghua" ? "donghua" : "anime";
  const attributes = item?.attributes || {};
  const titles = attributes.titles || {};
  const title = String(titles.en || titles.en_jp || titles.en_cn || attributes.canonicalTitle || titles.ja_jp || titles.zh_cn || "").trim();
  const image = safeKitsuImage(attributes.posterImage?.original || attributes.posterImage?.large || attributes.coverImage?.original || "");
  const id = String(item?.id || "");
  if (!/^[1-9][0-9]*$/.test(id) || !title || !image) return null;
  const includedById = new Map((Array.isArray(included) ? included : []).map(entry => [String(entry?.id || ""), entry]));
  const genreRelations = item?.relationships?.genres?.data || [];
  const genres = genreRelations.map(entry => includedById.get(String(entry?.id || "")))
    .filter(Boolean).map(entry => String(entry.attributes?.name || "").trim()).filter(Boolean).slice(0, 12);
  const startDate = String(attributes.startDate || "");
  const yearMatch = startDate.match(/^([0-9]{4})/);
  const averageRating = Number(attributes.averageRating || 0);
  const score = averageRating > 0 ? (averageRating / 10).toFixed(1) : "";
  const episodeCount = Number(attributes.episodeCount || 0);
  const slug = String(attributes.slug || "");
  const pageUrl = "https://kitsu.app/anime/" + encodeURIComponent(slug || id);
  const youtubeId = String(attributes.youtubeVideoId || "").trim();
  return {
    id,
    title,
    latestTitle: [String(attributes.subtype || "ANIME"), String(attributes.status || "").replace(/_/g, " ")].filter(Boolean).join(" · "),
    image,
    pageUrl,
    seriesUrl: pageUrl,
    episodeUrl: "",
    episode: episodeCount > 0 ? episodeCount + " episode" : "Jumlah episode belum diketahui",
    language: type === "donghua" ? "Tiongkok" : "Anime",
    type: type === "donghua" ? "Donghua" : "Anime",
    isEpisode: false,
    year: Number(yearMatch?.[1] || 0),
    status: String(attributes.status || ""),
    rating: score,
    synopsis: stripMarkup(attributes.synopsis || attributes.description || "").slice(0, 1800),
    genres,
    countryOfOrigin: type === "donghua" ? "CN" : "JP",
    isLicensed: type === "donghua" ? null : false,
    watchProviders: [],
    trailer: /^[A-Za-z0-9_-]{6,20}$/.test(youtubeId) ? { site: "youtube", id: youtubeId, url: "https://www.youtube.com/watch?v=" + youtubeId } : null,
    source: "Kitsu"
  };
}

async function fetchBilibiliIndexPage(page) {
  const payload = await fetchBilibiliJson("/pgc/season/index/result", {
    season_type: 4,
    type: 1,
    page,
    pagesize: 24,
    season_version: -1,
    spoken_language_type: -1,
    area: -1,
    is_finish: -1,
    order: 3,
    sort: 0
  });
  return payload.data || {};
}

async function bilibiliCatalogResponse(page, query, genre) {
  const cacheKey = "catalog:bilibili:donghua:" + page + ":" + query.toLowerCase() + ":" + genre;
  const cached = cacheRead(cacheKey);
  if (cached) return cached;

  let rawItems = [];
  let hasMore = false;
  let total = 0;
  if (!query) {
    const data = await fetchBilibiliIndexPage(page);
    rawItems = Array.isArray(data.list) ? data.list : [];
    hasMore = Number(data.has_next) === 1;
    total = Number(data.total) || rawItems.length;
  } else {
    // Bilibili's public season index has no keyword parameter. Scan a bounded
    // number of public pages and filter the returned official catalogue locally.
    for (let currentPage = 1; currentPage <= 8; currentPage++) {
      const data = await fetchBilibiliIndexPage(currentPage);
      const list = Array.isArray(data.list) ? data.list : [];
      rawItems.push(...list);
      total = Number(data.total) || total;
      if (Number(data.has_next) !== 1 || rawItems.length >= 192) break;
    }
    const needle = query.toLocaleLowerCase();
    rawItems = rawItems.filter(item => (String(item.title || "") + " " + String(item.subTitle || "")).toLocaleLowerCase().includes(needle));
    hasMore = rawItems.length > page * 24;
  }
  const items = rawItems.map(normalizeBilibiliSeason).filter(Boolean);
  const response = {
    ok: true,
    provider: "Bilibili",
    source: "Bilibili",
    sourceAttribution: "Metadata dan tautan episode dari katalog publik Bilibili. Pemutaran mengikuti lisensi, wilayah, dan ketentuan resmi distributor.",
    type: "donghua",
    countryOfOrigin: "CN",
    page,
    query,
    genre,
    items: items.slice(query ? (page - 1) * 24 : 0, query ? page * 24 : 24),
    hasMore,
    total: query ? items.length : total,
    updatedAt: new Date().toISOString()
  };
  return cacheWrite(cacheKey, response);
}

async function kitsuCatalogResponse(page, query, genre, sort) {
  const cacheKey = "catalog:kitsu:anime:" + page + ":" + query.toLowerCase() + ":" + genre + ":" + sort;
  const cached = cacheRead(cacheKey);
  if (cached) return cached;
  const endpoint = new URL(KITSU_ENDPOINT + "/anime");
  endpoint.searchParams.set("page[limit]", "20");
  endpoint.searchParams.set("page[offset]", String((page - 1) * 20));
  endpoint.searchParams.set("sort", sort === "START_DATE_DESC" ? "-startDate" : sort === "UPDATED_AT_DESC" ? "-updatedAt" : "-userCount");
  endpoint.searchParams.set("include", "genres");
  if (query) endpoint.searchParams.set("filter[text]", query);
  if (genre) endpoint.searchParams.set("filter[categories]", genre);
  const payload = await fetchKitsuJson(endpoint.href);
  const rawItems = Array.isArray(payload.data) ? payload.data : [];
  const items = rawItems.map(item => normalizeKitsuMedia(item, payload.included)).filter(Boolean);
  const response = {
    ok: true,
    provider: "Kitsu",
    source: "Kitsu",
    sourceAttribution: "Metadata dari Kitsu. Poster dan artwork tetap milik pemegang hak masing-masing; video hanya dari kanal distributor resmi.",
    type: "anime",
    countryOfOrigin: "JP",
    page,
    query,
    genre,
    items,
    hasMore: !!payload.links?.next,
    total: Number(payload.meta?.count) || items.length,
    updatedAt: new Date().toISOString()
  };
  return cacheWrite(cacheKey, response);
}

async function kitsuDonghuaCatalogResponse(page, query, genre) {
  const cacheKey = "catalog:kitsu:donghua:data:" + query.toLowerCase() + ":" + genre;
  let allItems = cacheRead(cacheKey);

  if (!Array.isArray(allItems)) {
    const searchTerms = query ? [query] : KITSU_DONGHUA_SEED_QUERIES;
    const results = await Promise.allSettled(searchTerms.map(async term => {
      const endpoint = new URL(KITSU_ENDPOINT + "/anime");
      endpoint.searchParams.set("page[limit]", "20");
      endpoint.searchParams.set("sort", "-userCount");
      endpoint.searchParams.set("include", "genres");
      endpoint.searchParams.set("filter[text]", term);
      const payload = await fetchKitsuJson(endpoint.href);
      return { term, payload };
    }));

    const byId = new Map();
    let successfulSearches = 0;
    for (const result of results) {
      if (result.status !== "fulfilled") continue;
      successfulSearches++;
      const { term, payload } = result.value;
      const rawItems = Array.isArray(payload.data) ? payload.data : [];
      for (const item of rawItems) {
        if (!matchesKitsuDonghuaQuery(item, term)) continue;
        if (!hasKitsuChineseTitle(item)) continue;
        const subtype = String(item?.attributes?.subtype || "").toLowerCase();
        if (!["ona", "tv", "movie", "ova", "special"].includes(subtype)) continue;
        if (item?.attributes?.nsfw === true) continue;
        const normalized = normalizeKitsuMedia(item, payload.included, "donghua");
        if (!normalized) continue;
        if (genre && !normalized.genres.some(value => value.toLowerCase() === genre.toLowerCase())) continue;
        const rank = Number(item?.attributes?.userCount || 0);
        const providerId = "kitsu-" + normalized.id;
        normalized.id = providerId;
        const previous = byId.get(providerId);
        if (!previous || rank > previous.rank) byId.set(providerId, { rank, item: normalized });
      }
    }
    if (successfulSearches === 0) throw new Error("Kitsu tidak dapat diakses dari Worker.");
    allItems = Array.from(byId.values())
      .sort((a, b) => b.rank - a.rank || a.item.title.localeCompare(b.item.title))
      .map(entry => entry.item);
    cacheWrite(cacheKey, allItems);
  }

  const start = (page - 1) * 24;
  return {
    ok: true,
    provider: "Kitsu",
    source: "Kitsu",
    sourceAttribution: "Metadata dan artwork dari Kitsu. Hak cipta poster tetap milik pemegang hak; video hanya ditampilkan dari kanal distributor resmi.",
    type: "donghua",
    countryOfOrigin: "CN",
    page,
    query,
    genre,
    items: allItems.slice(start, start + 24),
    hasMore: allItems.length > start + 24,
    total: allItems.length,
    updatedAt: new Date().toISOString()
  };
}

async function bilibiliDetailResponse(id) {
  const cacheKey = "detail:bilibili:donghua:" + id;
  const cached = cacheRead(cacheKey);
  if (cached) return json(cached);
  const payload = await fetchBilibiliJson("/pgc/view/web/season", { season_id: id });
  const season = payload.result || {};
  if (!season || !String(season.title || "").trim()) return json({ ok: false, error: "Judul tidak ditemukan pada katalog Bilibili." }, 404);
  let rawEpisodes = Array.isArray(season.episodes) ? season.episodes : [];
  if (!rawEpisodes.length) {
    try {
      const sections = await fetchBilibiliJson("/pgc/web/season/section", { season_id: id });
      rawEpisodes = Array.isArray(sections.result?.main_section?.episodes) ? sections.result.main_section.episodes : [];
    } catch {}
  }
  const episodes = rawEpisodes.slice(0, 240).map((episode, index) => {
    const bvid = String(episode?.bvid || "").trim();
    const cid = Number(episode?.cid || 0);
    const epId = String(episode?.ep_id || episode?.id || "");
    const pageUrl = safeHttpsUrl(episode?.share_url || episode?.link, ["bilibili.com"]) ||
      (/^[1-9][0-9]*$/.test(epId) ? "https://www.bilibili.com/bangumi/play/ep" + epId : "");
    const restricted = Number(episode?.rights?.area_limit || 0) > 0 ||
      /大会员|会员|vip/i.test(String(episode?.badge || "")) || episode?.showDrmLoginDialog === true;
    const embeddable = /^[A-Za-z0-9_-]{12}$/.test(bvid) && cid > 0 && !restricted;
    const embedUrl = embeddable
      ? "https://player.bilibili.com/player.html?bvid=" + encodeURIComponent(bvid) + "&cid=" + cid + "&page=1&high_quality=1&danmaku=0"
      : "";
    const seconds = Math.max(0, Math.round(Number(episode?.duration || 0) / 1000));
    const title = String(episode?.show_title || episode?.long_title || episode?.share_copy || ("Episode " + (index + 1))).trim();
    const number = String(episode?.title || episodeNumber(title, index + 1));
    return {
      number,
      title,
      videoId: bvid,
      url: pageUrl,
      embedUrl,
      thumbnail: safeBilibiliImage(episode?.cover || ""),
      date: Number(episode?.pub_time) > 0 ? new Date(Number(episode.pub_time) * 1000).toISOString() : "",
      language: "Bilibili resmi",
      channel: "Bilibili",
      provider: "Bilibili",
      duration: seconds > 0 ? durationLabel(seconds) : "",
      embeddable,
      requiresLogin: restricted,
      region: restricted ? "restricted" : "public"
    };
  }).filter(episode => episode.url);
  const pageUrl = safeHttpsUrl(season.link, ["bilibili.com"]) || ("https://www.bilibili.com/bangumi/play/ss" + id);
  const image = safeBilibiliImage(season.cover);
  const styles = Array.isArray(season.styles) ? season.styles.map(style => String(style?.name || style || "").trim()).filter(Boolean).slice(0, 12) : [];
  const response = {
    ok: true,
    provider: "Bilibili + kanal distributor resmi",
    source: "Bilibili",
    sourceAttribution: "Metadata dan episode dari katalog publik Bilibili. Pemutaran menggunakan player atau halaman resmi; akses premium dan wilayah tetap mengikuti aturan distributor.",
    id: String(id),
    title: String(season.title || "Donghua"),
    image,
    pageUrl,
    seriesUrl: pageUrl,
    episodeUrl: episodes[0]?.url || pageUrl,
    latestTitle: String(season.new_ep?.index_show || season.new_ep?.index || ""),
    episode: String(season.new_ep?.index_show || (episodes.length ? episodes.length + " episode" : "Episode belum tersedia")),
    episodeCount: Number(season.total || episodes.length),
    count: episodes.filter(episode => episode.embeddable).length,
    total: episodes.length,
    episodes,
    officialChannels: fallbackOfficialChannels(String(season.title || ""), "donghua"),
    watchProviders: [{ site: "Bilibili", url: pageUrl }],
    trailer: null,
    genres: styles,
    year: Number(String(season.publish?.pub_time || "").slice(0, 4)) || 0,
    status: Number(season.status) === 2 ? "FINISHED" : "RELEASING",
    rating: String(season.rating?.score || ""),
    synopsis: stripMarkup(season.evaluate || season.subtitle || "").slice(0, 1800),
    countryOfOrigin: "CN",
    language: "Tiongkok",
    type: "Donghua",
    streamStatus: episodes.some(episode => episode.embeddable) ? "ready" : episodes.length ? "official_page_only" : "no_public_episode_found"
  };
  return json(cacheWrite(cacheKey, response, 10 * 60 * 1000));
}

async function kitsuDetailResponse(id, env, mediaType = "anime") {
  const type = mediaType === "donghua" ? "donghua" : "anime";
  const numericId = String(id).replace(/^kitsu-/, "");
  const payload = await fetchKitsuJson("/anime/" + encodeURIComponent(numericId) + "?include=genres");
  const item = payload.data;
  if (type === "donghua" && !hasKitsuChineseTitle(item)) {
    return json({ ok: false, error: "Judul tidak memiliki metadata asal Tiongkok pada Kitsu." }, 404);
  }
  const normalized = normalizeKitsuMedia(item, payload.included, type);
  if (!normalized || normalized.id !== String(id)) return json({ ok: false, error: "Judul tidak ditemukan pada katalog Kitsu." }, 404);
  const apiKey = String(env?.YOUTUBE_API_KEY || env?.YOUTUBE_DATA_API_KEY || "").trim();
  const titles = item?.attributes?.titles || {};
  const moDaoSeason = type === "donghua" ? {"41036":1,"42163":2,"43083":3}[numericId] : 0;
  const aliases = type === "donghua"
    ? [titles.zh_cn, titles.en_cn, normalized.title, ...(moDaoSeason ? ["魔道祖师","The Founder of Diabolism","Mo Dao Zu Shi"] : [])]
    : [normalized.title];
  const searchTitle = moDaoSeason === 2 ? "魔道祖师 羡云篇" : moDaoSeason === 3 ? "魔道祖师 完结篇" : type === "donghua"
    ? String(titles.zh_cn || titles.en_cn || normalized.title)
    : normalized.title;
  const candidates = await fetchOfficialVideos(searchTitle, type, apiKey, aliases);
  const episodes = type === "donghua"
    ? selectSeriesEpisodes(filterOfficialDonghuaEpisodes(candidates, aliases), numericId, Number(item?.attributes?.episodeCount) || 0)
    : completeEpisodeCatalog(candidates, Number(item?.attributes?.episodeCount) || 0);
  const channels = fallbackOfficialChannels(aliases.filter(Boolean).join(" "), type);
  const response = {
    ok: true,
    provider: "Kitsu + kanal distributor resmi",
    source: "Kitsu",
    sourceAttribution: "Metadata dari Kitsu; video hanya dari kanal distributor resmi yang diizinkan untuk embed di YouTube.",
    ...normalized,
    id: type === "donghua" ? "kitsu-" + numericId : normalized.id,
    episodes,
    count: episodes.length,
    total: episodes.length,
    episodeCount: Number(item?.attributes?.episodeCount) || 0,
    officialChannels: channels,
    count: episodes.filter(episode => episode.embeddable !== false && /^[A-Za-z0-9_-]{11}$/.test(String(episode.videoId || ""))).length,
    total: episodes.length,
    streamStatus: !apiKey ? "youtube_api_key_required" : episodes.some(episode => episode.embeddable !== false && episode.videoId) ? "ready" : "no_public_episode_found"
  };
  return json(cacheWrite("detail:kitsu:" + type + ":" + id, response, 10 * 60 * 1000));
}

async function bilibiliScheduleResponse() {
  const [animeResult, donghuaResult] = await Promise.allSettled([
    fetchBilibiliJson("/pgc/web/timeline", { types: 1, before: 0, after: 7 }, 4000),
    fetchBilibiliJson("/pgc/web/timeline", { types: 4, before: 0, after: 7 }, 4000)
  ]);
  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map(day => ({ day, items: [] }));
  let total = 0;
  const groups = [
    { type: "anime", result: animeResult },
    { type: "donghua", result: donghuaResult }
  ];
  for (const group of groups) {
    if (group.result.status !== "fulfilled") continue;
    const payload = group.result.value;
    const timeline = Array.isArray(payload.result) ? payload.result
      : Array.isArray(payload.data) ? payload.data
      : Array.isArray(payload.data?.timeline) ? payload.data.timeline : [];
    for (const day of timeline) {
      for (const episode of Array.isArray(day?.episodes) ? day.episodes : []) {
        const releaseAt = Number(episode?.pub_ts || day?.date_ts || 0);
        const dayIndex = releaseAt > 0 ? new Date((releaseAt + 7 * 3600) * 1000).getUTCDay() : Number(day?.day_of_week) % 7;
        if (!Number.isInteger(dayIndex) || dayIndex < 0 || dayIndex > 6) continue;
        const target = days[dayIndex];
        const seasonId = String(episode?.season_id || "");
        const episodeId = String(episode?.episode_id || "");
        if (!/^[1-9][0-9]*$/.test(seasonId)) continue;
        target.items.push({
          id: seasonId,
          type: group.type,
          title: String(episode?.title || "Judul belum tersedia"),
          image: safeBilibiliImage(episode?.square_cover || episode?.cover || episode?.ep_cover || ""),
          episode: String(episode?.pub_index || ""),
          releaseAt,
          seriesUrl: "https://www.bilibili.com/bangumi/play/ss" + seasonId,
          episodeUrl: /^[1-9][0-9]*$/.test(episodeId) ? "https://www.bilibili.com/bangumi/play/ep" + episodeId : ""
        });
        total++;
      }
    }
  }
  if (!total) return await jikanScheduleResponse();
  for (const day of days) day.items.sort((a, b) => a.releaseAt - b.releaseAt);
  return json({
    ok: true,
    provider: "Bilibili",
    source: "Bilibili",
    days,
    total,
    updatedAt: new Date().toISOString()
  });
}

// Weekly broadcast times from Jikan are estimates of the regular slot,
// not a promise that a particular episode is available.
async function jikanScheduleResponse() {
  const key = "schedule:jikan:v1";
  const cached = cacheRead(key);
  if (cached) return json(cached);
  const names = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const days = names.map(day => ({ day, items: [] }));
  let total = 0;
  const seen = new Set();
  for (let page = 1; page <= 2; page++) {
    try {
      const response = await fetch("https://api.jikan.moe/v4/schedules?sfw=true&page=" + page, {
        headers: {accept: "application/json"}, signal: AbortSignal.timeout(3000)
      });
      if (!response.ok) break;
      const payload = await response.json();
      for (const item of Array.isArray(payload.data) ? payload.data : []) {
        const id = Number(item.mal_id);
        const broadcast = item.broadcast || {};
        const dayIndex = names.findIndex(day => String(broadcast.day || "").toLowerCase().startsWith(day.toLowerCase()));
        const clock = String(broadcast.time || "").match(/^(\d{2}):(\d{2})$/);
        if (!Number.isSafeInteger(id) || id <= 0 || seen.has(id) || dayIndex < 0 || !clock || broadcast.timezone !== "Asia/Tokyo") continue;
        if (Number(clock[1]) > 23 || Number(clock[2]) > 59) continue;
        if (item.rating === "Rx - Hentai") continue;
        const now = Date.now();
        const japan = new Date(now + 9 * 3600000);
        const next = Date.UTC(japan.getUTCFullYear(), japan.getUTCMonth(), japan.getUTCDate() + (dayIndex - japan.getUTCDay() + 7) % 7, Number(clock[1]), Number(clock[2])) - 9 * 3600000;
        const time = next < now ? next + 7 * 86400000 : next;
        const localDay = new Date(time + 7 * 3600000).getUTCDay();
        const title = String(item.title_english || item.title || "").trim();
        if (!title) continue;
        seen.add(id);
        days[localDay].items.push({id: "mal-" + id, type: "anime", title,
          image: safeHttpsUrl(item.images?.jpg?.image_url, ["cdn.myanimelist.net"]),
          episode: "Jadwal rutin (perkiraan)", releaseAt: Math.floor(time / 1000),
          seriesUrl: "https://myanimelist.net/anime/" + id});
        total++;
      }
      if (!payload.pagination?.has_next_page) break;
    } catch { break; }
  }
  for (const day of days) day.items.sort((a,b) => a.releaseAt - b.releaseAt);
  return json(cacheWrite(key, {ok:true, provider:"Jikan", source:"MyAnimeList via Jikan", days, total,
    partial:true, note:"Jadwal rutin anime (perkiraan); jadwal donghua belum tersedia dari sumber.", updatedAt:new Date().toISOString()}, total ? 300000 : 30000));
}

async function jikanDetailResponse(id, env) {
  const response = await fetch("https://api.jikan.moe/v4/anime/" + id + "/full", {
    headers: {accept:"application/json"}, signal:AbortSignal.timeout(8000)
  });
  if (!response.ok) return json({ok:false,error:"Detail jadwal belum tersedia."},502);
  const item = (await response.json()).data;
  if (!item || Number(item.mal_id) !== id || item.rating === "Rx - Hentai") return json({ok:false,error:"Judul tidak tersedia."},404);
  const title = String(item.title_english || item.title || "");
  const aliases = [title,item.title,item.title_japanese,...(item.title_synonyms || [])].filter(Boolean);
  const apiKey = String(env?.YOUTUBE_API_KEY || env?.YOUTUBE_DATA_API_KEY || "").trim();
  const episodes = completeEpisodeCatalog(
    filterOfficialVideosByAliases(await fetchOfficialVideos(title,"anime",apiKey,aliases),aliases),
    Number(item.episodes) || 0
  );
  const pageUrl = "https://myanimelist.net/anime/" + id;
  return json({ok:true,provider:"Jikan + kanal distributor resmi",source:"Jikan",id:"mal-"+id,
    type:"Anime",countryOfOrigin:"JP",title,image:safeHttpsUrl(item.images?.jpg?.image_url,["cdn.myanimelist.net"]),
    pageUrl,seriesUrl:pageUrl,year:item.year || 0,status:item.status || "",rating:item.score || "",
    synopsis:stripMarkup(item.synopsis || "").slice(0,1800),genres:(item.genres || []).map(g=>g.name),
    episodeCount:Number(item.episodes)||0,episodes,
    count:episodes.filter(episode=>episode.embeddable!==false&&/^[A-Za-z0-9_-]{11}$/.test(String(episode.videoId||""))).length,total:episodes.length,
    watchProviders:(item.streaming || []).map(p=>({site:p.name,url:safeStreamingUrl(p.url)})).filter(p=>p.url),
    officialChannels:fallbackOfficialChannels(title,"anime"),streamStatus:episodes.some(episode=>episode.embeddable!==false&&episode.videoId)?"ready":apiKey?"no_public_episode_found":"youtube_api_key_required"});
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
  try {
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
  } catch (error) {
    try {
      let response;
      if (type === "donghua") {
        try {
          response = await bilibiliCatalogResponse(page, query, rawGenre);
        } catch {
          response = await kitsuDonghuaCatalogResponse(page, query, genre);
        }
      } else {
        response = await kitsuCatalogResponse(page, query, rawGenre, sort[0]);
      }
      return json(response);
    } catch (fallbackError) {
      return json({
        ok: false,
        provider: type === "donghua" ? "AniList + Bilibili + Kitsu fallback" : "AniList + Kitsu fallback",
        error: String(fallbackError?.message || error?.message || "Katalog belum dapat diakses.").slice(0, 180),
        primaryError: String(error?.message || "Unknown primary provider error").slice(0, 180),
        fallbackError: String(fallbackError?.message || "Unknown fallback provider error").slice(0, 180),
        retryable: true
      }, 502);
    }
  }
}

async function detailResponse(requestUrl, env) {
  const type = normalizedType(requestUrl.searchParams.get("type"));
  const rawId = String(requestUrl.searchParams.get("id") || "").trim();
  if (type === "anime" && /^mal-[1-9][0-9]*$/.test(rawId)) {
    const malId = Number(rawId.slice(4));
    if (Number.isSafeInteger(malId)) return await jikanDetailResponse(malId, env);
  }
  const isKitsuDonghuaId = type === "donghua" && /^kitsu-[1-9][0-9]*$/.test(rawId);
  const id = Number.parseInt(isKitsuDonghuaId ? rawId.slice(6) : rawId, 10);
  if (!type || !Number.isSafeInteger(id) || id <= 0 || (!isKitsuDonghuaId && !/^[1-9][0-9]*$/.test(rawId))) {
    return json({ ok: false, error: "ID judul dan jenis katalog tidak valid." }, 400);
  }
  if (isKitsuDonghuaId) return await kitsuDetailResponse(id, env, "donghua");
  try {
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
    const aliases = type === "donghua"
      ? [media.title?.native, media.title?.romaji, media.title?.english, normalized.title]
      : [normalized.title];
    const searchTitle = type === "donghua"
      ? String(media.title?.english || media.title?.romaji || media.title?.native || normalized.title)
      : normalized.title;
    const candidates = await fetchOfficialVideos(searchTitle, type, apiKey, aliases);
    const episodes = type === "donghua"
      ? filterOfficialDonghuaEpisodes(candidates, aliases)
      : completeEpisodeCatalog(candidates, Number(media.episodes) || 0);
    const channels = fallbackOfficialChannels(aliases.filter(Boolean).join(" "), type);
    const response = {
      ok: true,
      provider: "AniList + kanal distributor resmi",
      source: "AniList",
      sourceAttribution: "Metadata dari AniList; video hanya dari kanal distributor resmi yang diizinkan untuk embed di YouTube.",
      ...normalized,
      episodes,
      count: episodes.filter(episode => episode.embeddable !== false && /^[A-Za-z0-9_-]{11}$/.test(String(episode.videoId || ""))).length,
      total: episodes.length,
      episodeCount: Number(media.episodes) || 0,
      watchProviders: normalized.watchProviders,
      officialChannels: channels,
      trailer: normalized.trailer,
      streamStatus: !apiKey ? "youtube_api_key_required" : episodes.some(episode => episode.embeddable !== false && episode.videoId) ? "ready" : "no_public_episode_found"
    };
    return json(cacheWrite(key, response, 10 * 60 * 1000));
  } catch (error) {
    if (type === "donghua") {
      try {
        return await bilibiliDetailResponse(id);
      } catch (bilibiliError) {
        try {
          return await kitsuDetailResponse(id, env, "donghua");
        } catch (kitsuError) {
          return json({
            ok: false,
            provider: "Bilibili + Kitsu",
            error: String(kitsuError?.message || bilibiliError?.message || error?.message || "Detail Donghua belum tersedia.").slice(0, 180),
            retryable: true
          }, 502);
        }
      }
    }
    try {
      return await kitsuDetailResponse(id, env);
    } catch (fallbackError) {
      return json({
        ok: false,
        provider: "Kitsu",
        error: String(fallbackError?.message || error?.message || "Detail judul belum tersedia.").slice(0, 180),
        retryable: true
      }, 502);
    }
  }
}

async function scheduleResponse() {
  try {
    const now = Math.floor(Date.now() / 1000);
    const data = await fetchGraphQL(SCHEDULE_QUERY, {
      page: 1,
      perPage: 50,
      after: now,
      before: now + 7 * 24 * 60 * 60
    }, 4000);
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
    const total = days.reduce((sum, day) => sum + day.items.length, 0);
    if (!total) return await bilibiliScheduleResponse();
    return json({
      ok: true,
      provider: "AniList",
      source: "AniList",
      days,
      total,
      updatedAt: new Date().toISOString()
    });
  } catch {
    return await bilibiliScheduleResponse();
  }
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

export { selectSeriesEpisodes };
