const SOURCE_ORIGIN = "https://anichin.ro";
const SOURCE_HOSTS = new Set(["anichin.ro", "anichin.care", "anichin.moe"]);

function decodeEntities(value) {
  return String(value || "")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
}

function cleanText(markup) {
  return decodeEntities(String(markup || "")
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " "))
    .replace(/[\u00a0\s]+/g, " ")
    .trim();
}

function attribute(markup, name) {
  const escaped = name.replace(/[.*+?^{}()|[\]\\]/g, "\\$&");
  const match = String(markup || "").match(new RegExp("(?:^|\\s)" + escaped + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))", "i"));
  return decodeEntities(match ? (match[1] ?? match[2] ?? match[3] ?? "") : "");
}

function sourceUrl(raw, base = SOURCE_ORIGIN) {
  try {
    const url = new URL(decodeEntities(raw), base);
    if (url.protocol !== "https:" || !SOURCE_HOSTS.has(url.hostname.toLowerCase()) || url.username || url.password) return "";
    url.hash = "";
    return url.href;
  } catch {
    return "";
  }
}

function firstMatch(markup, pattern) {
  const match = String(markup || "").match(pattern);
  return match ? (match[1] ?? match[0]) : "";
}


const GENRES = [
  "Action", "Adventure", "Comedy", "Cultivation", "Demons", "Drama", "Fantasy",
  "Friendship", "Game", "Gourmet", "Historical", "Horror", "Isekai", "Magic",
  "Martial Arts", "Mystery", "Psychological", "Reincarnation", "Romance", "School",
  "Sci-fi", "Slice of Life", "Supernatural", "Super Power", "Suspense", "Thriller",
  "Time Travel", "Urban Fantasy", "Video Game"
];

function parseOpenGraphImage(html, baseUrl = SOURCE_ORIGIN) {
  const tags = String(html || "").match(/<meta\\b[^>]*>/gi) || [];
  for (const tag of tags) {
    const key = (attribute(tag, "property") || attribute(tag, "name")).toLowerCase();
    if (key === "og:image" || key === "twitter:image") {
      const image = sourceUrl(attribute(tag, "content"), baseUrl);
      if (image) return image;
    }
  }
  return "";
}

function parseGenreLinks(markup, baseUrl = SOURCE_ORIGIN) {
  const genres = [];
  const seen = new Set();
  const pattern = /<a\\b[^>]*href=["']([^"']*\\/genres\\/([a-z0-9-]+)[^"']*)["'][^>]*>([\\s\\S]*?)<\\/a>/gi;
  for (const match of String(markup || "").matchAll(pattern)) {
    const slug = String(match[2] || "").toLowerCase();
    const name = cleanText(match[3]);
    if (!slug || !name || seen.has(slug)) continue;
    if (!sourceUrl(match[1], baseUrl)) continue;
    seen.add(slug);
    genres.push({ name, slug });
  }
  return genres;
}

function parseSeriesMetadata(html, baseUrl = SOURCE_ORIGIN) {
  const title = cleanText(firstMatch(html, /<h1\\b[^>]*class=["'][^"']*entry-title[^"']*["'][^>]*>([\\s\\S]*?)<\\/h1>/i))
    || cleanText(firstMatch(html, /<h1\\b[^>]*>([\\s\\S]*?)<\\/h1>/i));
  const synopsisMatch = String(html || "").match(/<h[23]\\b[^>]*>[^<]*(?:Synopsis|Sinopsis)[^<]*<\\/h[23]>\\s*<p\\b[^>]*>([\\s\\S]*?)<\\/p>/i);
  const imageTag = firstMatch(html, /<div\\b[^>]*class=["'][^"']*\\bthumb\\b[^"']*["'][^>]*>[\\s\\S]*?<img\\b[^>]*>/i);
  const image = sourceUrl(attribute(imageTag, "data-src") || attribute(imageTag, "src"), baseUrl)
    || parseOpenGraphImage(html, baseUrl);
  const status = cleanText(firstMatch(html, /Status:\\s*(?:<\\/b>)?\\s*([^<\\n]+)/i));
  const rating = cleanText(firstMatch(html, /(?:Rating|Score)\\s*[: ]\\s*([0-9]+(?:\\.[0-9]+)?)/i));
  const year = cleanText(firstMatch(html, /(?:Released|Year):?\\s*(?:<\\/b>)?\\s*(20\\d{2})/i));
  const type = cleanText(firstMatch(html, /Type:?\\s*(?:<\\/b>)?\\s*([^<\\n]+)/i));
  return {
    title, image, synopsis: cleanText(synopsisMatch ? synopsisMatch[1] : ""),
    genres: parseGenreLinks(html, baseUrl), status, rating, year, type
  };
}

async function mapLimit(items, limit, mapper) {
  const results = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(Math.max(1, limit), items.length) }, async () => {
    while (true) {
      const index = next++;
      if (index >= items.length) return;
      try { results[index] = await mapper(items[index], index); }
      catch { results[index] = null; }
    }
  });
  await Promise.all(workers);
  return results;
}

function parseSchedule(html, baseUrl = SOURCE_ORIGIN) {
  const days = [];
  const names = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
  const sectionPattern = /<div\\b[^>]*class=["'][^"']*\\bschedulepage\\b[^"']*\\bsch_(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\\b[^"']*["'][^>]*>([\\s\\S]*?)(?=<div\\b[^>]*class=["'][^"']*\\bschedulepage\\b[^"']*\\bsch_|<div\\b[^>]*class=["'][^"']*\\bclear\\b[^"']*><\\/div>|$)/gi;
  for (const section of String(html || "").matchAll(sectionPattern)) {
    const day = section[1].toLowerCase();
    const entries = [];
    for (const linkMatch of String(section[2] || "").matchAll(/<a\\b[^>]*>([\\s\\S]*?)<\\/a>/gi)) {
      const tagStart = String(linkMatch[0]).slice(0, String(linkMatch[0]).indexOf(">") + 1);
      const url = sourceUrl(attribute(tagStart, "href"), baseUrl);
      if (!url || !new URL(url).pathname.startsWith("/anime/")) continue;
      const cardHtml = linkMatch[1];
      const imageTag = firstMatch(cardHtml, /<img\\b[^>]*>/i);
      const timerTag = firstMatch(cardHtml, /<span\\b[^>]*class=["'][^"']*\\bepx\\b[^"']*["'][^>]*>/i);
      const episodeTag = firstMatch(cardHtml, /<span\\b[^>]*class=["'][^"']*\\bsb\\b[^"']*["'][^>]*>([\\s\\S]*?)<\\/span>/i);
      const timestamp = Number(attribute(timerTag, "data-rlsdt")) || 0;
      const title = attribute(tagStart, "title")
        || cleanText(firstMatch(cardHtml, /<div\\b[^>]*class=["'][^"']*\\btt\\b[^"']*["'][^>]*>([\\s\\S]*?)<\\/div>/i));
      const image = sourceUrl(attribute(imageTag, "data-src") || attribute(imageTag, "src"), baseUrl);
      if (!title) continue;
      entries.push({
        title, image, seriesUrl: url, day: day[0].toUpperCase() + day.slice(1),
        episode: cleanText(episodeTag), countdown: cleanText(timerTag), releaseAt: timestamp
      });
    }
    days.push({ day: day[0].toUpperCase() + day.slice(1), items: entries });
  }
  for (const day of names) {
    if (!days.some(item => item.day.toLowerCase() === day)) {
      days.push({ day: day[0].toUpperCase() + day.slice(1), items: [] });
    }
  }
  return days.sort((a, b) => names.indexOf(a.day.toLowerCase()) - names.indexOf(b.day.toLowerCase()));
}

function parseCatalogCards(html, baseUrl = SOURCE_ORIGIN) {
  const cards = [];
  const articlePattern = /<article\b([^>]*class=["'][^"']*\bbs\b[^"']*["'][^>]*)>([\s\S]*?)<\/article>/gi;
  for (const match of String(html || "").matchAll(articlePattern)) {
    const cardHtml = match[2];
    const anchor = firstMatch(cardHtml, /<a\b[^>]*class=["'][^"']*\btip\b[^"']*["'][^>]*>/i);
    if (!anchor) continue;
    const pageUrl = sourceUrl(attribute(anchor, "href"), baseUrl);
    if (!pageUrl) continue;
    const titleTag = firstMatch(cardHtml, /<h2\b[^>]*>([\s\S]*?)<\/h2>/i);
    const title = cleanText(titleTag) || attribute(anchor, "title");
    const titleContainer = firstMatch(cardHtml, /<div\b[^>]*class=["'][^"']*\btt\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
    const seriesTitle = cleanText(titleContainer.replace(/<h2\b[^>]*>[\s\S]*?<\/h2>/i, "")) || title;
    const imageTag = firstMatch(cardHtml, /<img\b[^>]*>/i);
    const image = sourceUrl(attribute(imageTag, "data-src") || attribute(imageTag, "src"), baseUrl);
    const episodeTag = firstMatch(cardHtml, /<span\b[^>]*class=["'][^"']*\bepx\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/i);
    const languageTag = firstMatch(cardHtml, /<span\b[^>]*class=["'][^"']*\bsb\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/i);
    const typeTag = firstMatch(cardHtml, /<div\b[^>]*class=["'][^"']*\btypez\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
    const titleAttr = attribute(anchor, "title");
    const path = new URL(pageUrl).pathname;
    const isEpisode = !path.startsWith("/anime/");
    const episodeSlug = path.match(/^\/(.+)-episode-\d+\/?$/i);
    const seriesUrl = isEpisode && episodeSlug
      ? sourceUrl("/anime/" + episodeSlug[1], SOURCE_ORIGIN)
      : (!isEpisode ? pageUrl : "");
    const item = {
      id: attribute(anchor, "rel") || path,
      title: seriesTitle,
      latestTitle: title || titleAttr,
      image,
      pageUrl,
      seriesUrl,
      episodeUrl: isEpisode ? pageUrl : "",
      isEpisode,
      episode: cleanText(episodeTag),
      language: cleanText(languageTag),
      type: cleanText(typeTag) || "Donghua",
      genres: parseGenreLinks(cardHtml, baseUrl)
    };
    if (item.title && item.pageUrl && !cards.some(existing => existing.pageUrl === item.pageUrl)) cards.push(item);
  }
  return cards;
}

function parseEpisodeList(html, baseUrl = SOURCE_ORIGIN) {
  const metadata = parseSeriesMetadata(html, baseUrl);
  const title = metadata.title;
  const imageTag = firstMatch(html, /<div\b[^>]*class=["'][^"']*\bthumb\b[^"']*["'][^>]*>[\s\S]*?<img\b[^>]*>/i);
  const image = sourceUrl(attribute(imageTag, "data-src") || attribute(imageTag, "src"), baseUrl) || metadata.image;
  const episodes = [];
  const itemPattern = /<li\b[^>]*data-index=["'](\d+)["'][^>]*>([\s\S]*?)<\/li>/gi;
  for (const match of String(html || "").matchAll(itemPattern)) {
    const itemHtml = match[2];
    const anchor = firstMatch(itemHtml, /<a\b[^>]*>/i);
    const url = sourceUrl(attribute(anchor, "href"), baseUrl);
    if (!url || !/-episode-\d+\/?$/i.test(new URL(url).pathname)) continue;
    const number = cleanText(firstMatch(itemHtml, /<div\b[^>]*class=["'][^"']*\bepl-num\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i));
    const episodeTitle = cleanText(firstMatch(itemHtml, /<div\b[^>]*class=["'][^"']*\bepl-title\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i));
    const date = cleanText(firstMatch(itemHtml, /<div\b[^>]*class=["'][^"']*\bepl-date\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i));
    const language = cleanText(firstMatch(itemHtml, /<span\b[^>]*class=["'][^"']*\bstatus\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/i));
    const episodeImageTag = firstMatch(itemHtml, /<img\b[^>]*>/i);
    const thumbnail = sourceUrl(attribute(episodeImageTag, "data-src") || attribute(episodeImageTag, "src"), baseUrl)
      || sourceUrl(attribute(anchor, "data-thumbnail"), baseUrl);
    episodes.push({ number, title: episodeTitle || ("Episode " + number), date, language, url, thumbnail });
  }
  return { ...metadata, title: title || metadata.title, image, episodes };
}

async function fetchSourcePage(url) {
  let currentUrl = sourceUrl(url);
  if (!currentUrl) throw new Error("URL sumber tidak diizinkan.");
  let response = null;
  for (let redirects = 0; redirects <= 3; redirects++) {
    response = await fetch(currentUrl, {
      method: "GET",
      redirect: "manual",
      headers: {
        "accept": "text/html,application/xhtml+xml",
        "user-agent": "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36"
      },
      signal: AbortSignal.timeout(12000)
    });
    if (response.status < 300 || response.status >= 400) break;
    const location = response.headers.get("location");
    await response.body?.cancel().catch(() => {});
    const nextUrl = location ? sourceUrl(location, currentUrl) : "";
    if (!nextUrl) throw new Error("Sumber mengalihkan permintaan ke domain yang tidak diizinkan.");
    if (redirects === 3) throw new Error("Terlalu banyak pengalihan dari situs sumber.");
    currentUrl = nextUrl;
  }
  if (!response) throw new Error("Situs sumber tidak merespons.");
  const finalUrl = new URL(currentUrl);
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    throw new Error("Situs sumber merespons HTTP " + response.status + ".");
  }
  const html = await response.text();
  if (html.length > 4_000_000) throw new Error("Halaman sumber terlalu besar untuk diproses.");
  return { html, finalUrl: finalUrl.href };
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": status === 200 ? "public, max-age=90, stale-while-revalidate=180" : "no-store",
      "x-content-type-options": "nosniff"
    }
  });
}

export async function handleDonghuaApi(request) {
  const requestUrl = new URL(request.url);
  if (request.method !== "GET") return json({ ok: false, error: "Metode tidak didukung." }, 405);
  try {
    if (requestUrl.pathname === "/api/donghua/catalog") {
      const page = Math.max(1, Math.min(100, Number.parseInt(requestUrl.searchParams.get("page") || "1", 10) || 1));
      const query = String(requestUrl.searchParams.get("q") || "").trim().slice(0, 100);
      const rawGenre = String(requestUrl.searchParams.get("genre") || "").trim().toLowerCase();
      const genre = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(rawGenre) ? rawGenre : "";
      if (rawGenre && !genre) return json({ ok: false, error: "Genre tidak valid." }, 400);
      const source = new URL(query ? "/search" : (genre ? "/genres/" + genre : "/anime"), SOURCE_ORIGIN);
      if (query) source.searchParams.set("s", query);
      else if (!genre) source.searchParams.set("order", "update");
      if (page > 1) source.searchParams.set("page", String(page));
      const { html, finalUrl } = await fetchSourcePage(source.href);
      const items = parseCatalogCards(html, finalUrl);
      return json({
        ok: true, source: SOURCE_ORIGIN, page, query, genre, items,
        hasMore: items.length >= 20,
        updatedAt: new Date().toISOString()
      });
    }
    if (requestUrl.pathname === "/api/donghua/episodes") {
      const raw = String(requestUrl.searchParams.get("url") || "").trim();
      const rawSlug = String(requestUrl.searchParams.get("slug") || "").trim().toLowerCase();
      const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(rawSlug) ? rawSlug : "";
      const seriesUrl = slug ? sourceUrl("/anime/" + slug) : sourceUrl(raw);
      if ((!slug && rawSlug) || !seriesUrl || !new URL(seriesUrl).pathname.startsWith("/anime/")) {
        return json({ ok: false, error: "URL atau slug serial tidak valid." }, 400);
      }
      const { html, finalUrl } = await fetchSourcePage(seriesUrl);
      const parsed = parseEpisodeList(html, finalUrl);
      if (!parsed.episodes.length) return json({ ok: false, error: "Daftar episode tidak ditemukan pada halaman serial." }, 404);
      const page = Math.max(1, Math.min(100, Number.parseInt(requestUrl.searchParams.get("page") || "1", 10) || 1));
      const limit = Math.max(1, Math.min(24, Number.parseInt(requestUrl.searchParams.get("limit") || "20", 10) || 20));
      const start = (page - 1) * limit;
      const episodes = parsed.episodes.slice(start, start + limit);
      if (requestUrl.searchParams.get("thumbnails") === "1") {
        await mapLimit(episodes, 4, async episode => {
          if (episode.thumbnail) return episode.thumbnail;
          const { html: episodeHtml, finalUrl: episodeFinalUrl } = await fetchSourcePage(episode.url);
          episode.thumbnail = parseOpenGraphImage(episodeHtml, episodeFinalUrl) || parsed.image;
          return episode.thumbnail;
        });
      }
      for (const episode of episodes) if (!episode.thumbnail) episode.thumbnail = parsed.image;
      return json({
        ok: true, source: SOURCE_ORIGIN, seriesUrl: finalUrl,
        title: parsed.title, image: parsed.image, synopsis: parsed.synopsis,
        genres: parsed.genres, status: parsed.status, rating: parsed.rating,
        year: parsed.year, type: parsed.type, episodes,
        page, limit, count: episodes.length, total: parsed.episodes.length,
        hasMore: start + episodes.length < parsed.episodes.length,
        updatedAt: new Date().toISOString()
      });
    }
    if (requestUrl.pathname === "/api/donghua/genres") {
      return json({ ok: true, genres: GENRES.map(name => ({
        name, slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
      })) });
    }
    if (requestUrl.pathname === "/api/donghua/schedule") {
      const { html, finalUrl } = await fetchSourcePage(SOURCE_ORIGIN + "/schedule");
      const days = parseSchedule(html, finalUrl);
      const total = days.reduce((sum, day) => sum + day.items.length, 0);
      return json({ ok: true, source: SOURCE_ORIGIN, days, total, updatedAt: new Date().toISOString() });
    }
    return json({ ok: false, error: "Endpoint donghua tidak ditemukan." }, 404);
  } catch (error) {
    return json({
      ok: false,
      error: String(error?.message || "Sumber donghua belum dapat diakses.").slice(0, 220),
      retryable: true
    }, 502);
  }
}

export { parseCatalogCards, parseEpisodeList, parseSchedule, parseSeriesMetadata, GENRES };
