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

function isSourceHost(host) {
  const value = String(host || "").toLowerCase().replace(/\.$/, "");
  return Array.from(SOURCE_HOSTS).some(root => value === root || value.endsWith("." + root));
}

function sourceUrl(raw, base = SOURCE_ORIGIN) {
  const value = decodeEntities(raw).trim();
  if (!value) return "";
  try {
    const url = new URL(value, base);
    if (url.protocol !== "https:" || !isSourceHost(url.hostname) || url.username || url.password) return "";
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

function imageFromTag(tag, baseUrl = SOURCE_ORIGIN) {
  const raw = attribute(tag, "data-src")
    || attribute(tag, "data-lazy-src")
    || attribute(tag, "data-original")
    || attribute(tag, "data-srcset")
    || attribute(tag, "srcset")
    || attribute(tag, "src");
  const candidate = String(raw || "").split(",")[0].trim().split(/\s+/)[0];
  return sourceUrl(candidate, baseUrl);
}

function parseOpenGraphImage(html, baseUrl = SOURCE_ORIGIN) {
  const tags = String(html || "").match(/<meta\b[^>]*>/gi) || [];
  for (const tag of tags) {
    const key = (attribute(tag, "property") || attribute(tag, "name")).toLowerCase();
    if (key === "og:image" || key === "twitter:image") {
      const image = sourceUrl(attribute(tag, "content"), baseUrl);
      if (image) return image;
    }
  }
  const linkTags = String(html || "").match(/<link\b[^>]*>/gi) || [];
  for (const tag of linkTags) {
    if (/\brel\s*=\s*["']?image_src/i.test(tag)) {
      const image = sourceUrl(attribute(tag, "href"), baseUrl);
      if (image) return image;
    }
  }
  return "";
}

function parseGenreLinks(markup, baseUrl = SOURCE_ORIGIN) {
  const genres = [];
  const seen = new Set();
  const pattern = /<a\b[^>]*href=["']([^"']*\/genres\/([a-z0-9-]+)[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi;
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
  const source = String(html || "");
  const title = cleanText(firstMatch(source, /<h1\b[^>]*class=["'][^"']*entry-title[^"']*["'][^>]*>([\s\S]*?)<\/h1>/i))
    || cleanText(firstMatch(source, /<h1\b[^>]*>([\s\S]*?)<\/h1>/i));

  // Source pages vary between plain headings, headings with icons, and
  // wrapper divs. Match the rendered heading text rather than requiring an
  // exact empty <h2>Synopsis</h2> element.
  const headings = source.match(/<h[1-6]\b[^>]*>[\s\S]*?<\/h[1-6]>/gi) || [];
  const synopsisHeading = headings.find(tag => /\b(?:Synopsis|Sinopsis)\b/i.test(cleanText(tag)));
  let synopsis = "";
  if (synopsisHeading) {
    const headingIndex = source.indexOf(synopsisHeading);
    const afterHeading = source.slice(headingIndex + synopsisHeading.length,
      headingIndex + synopsisHeading.length + 8000);
    const nextHeading = afterHeading.search(/<h[1-6]\b/i);
    const section = nextHeading >= 0 ? afterHeading.slice(0, nextHeading) : afterHeading;
    const paragraph = section.match(/<p\b[^>]*>([\s\S]*?)<\/p>/i);
    if (paragraph) {
      synopsis = cleanText(paragraph[1]);
    } else {
      const block = section.match(/<(?:div|section|article)\b[^>]*>([\s\S]*?)<\/(?:div|section|article)>/i);
      synopsis = cleanText(block ? block[1] : section);
    }
  }
  if (!synopsis) {
    const synopsisBlock = firstMatch(source, /<(?:div|section|article)\b[^>]*(?:class|id)=["'][^"']*(?:synopsis|description|entry-content|\bdesc\b)[^"']*["'][^>]*>([\s\S]*?)<\/(?:div|section|article)>/i);
    synopsis = cleanText(synopsisBlock);
  }

  const imageTag = firstMatch(source, /<div\b[^>]*class=["'][^"']*\bthumb\b[^"']*["'][^>]*>[\s\S]*?<img\b[^>]*>/i)
    || firstMatch(source, /<img\b[^>]*>/i);
  const image = imageFromTag(imageTag, baseUrl) || parseOpenGraphImage(source, baseUrl);
  const labeledValue = label => {
    const match = source.match(new RegExp("<(?:b|strong)\\b[^>]*>\\s*" + label
      + "\\b\\s*:?\\s*([^<]*)</(?:b|strong)>\\s*([^<\\n]*)", "i"));
    return cleanText(match ? [match[1], match[2]].filter(Boolean).join(" ") : "");
  };
  const status = labeledValue("Status");
  const ratingText = labeledValue("Rating") || labeledValue("Score");
  const rating = ratingText.match(/[0-9]+(?:\.[0-9]+)?/)?.[0] || "";
  const released = labeledValue("Released") || labeledValue("Year");
  const year = released.match(/20\d{2}/)?.[0] || "";
  const type = labeledValue("Type");
  return {
    title, image, synopsis,
    genres: parseGenreLinks(source, baseUrl), status, rating, year, type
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
  const sectionPattern = /<div\b[^>]*class=["'][^"']*\bschedulepage\b[^"']*\bsch_(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b[^"']*["'][^>]*>([\s\S]*?)(?=<div\b[^>]*class=["'][^"']*\bschedulepage\b[^"']*\bsch_|<div\b[^>]*class=["'][^"']*\bclear\b[^"']*><\/div>|$)/gi;
  for (const section of String(html || "").matchAll(sectionPattern)) {
    const day = section[1].toLowerCase();
    const entries = [];
    for (const linkMatch of String(section[2] || "").matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)) {
      const tagStart = String(linkMatch[0]).slice(0, String(linkMatch[0]).indexOf(">") + 1);
      const url = sourceUrl(attribute(tagStart, "href"), baseUrl);
      if (!url || !new URL(url).pathname.startsWith("/anime/")) continue;
      const cardHtml = linkMatch[1];
      const imageTag = firstMatch(cardHtml, /<img\b[^>]*>/i);
      const timerTag = firstMatch(cardHtml, /<span\b[^>]*class=["'][^"']*\bepx\b[^"']*["'][^>]*>/i);
      const episodeTag = firstMatch(cardHtml, /<span\b[^>]*class=["'][^"']*\bsb\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/i);
      const timestamp = Number(attribute(timerTag, "data-rlsdt")) || 0;
      const title = attribute(tagStart, "title")
        || cleanText(firstMatch(cardHtml, /<div\b[^>]*class=["'][^"']*\btt\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i));
      const image = imageFromTag(imageTag, baseUrl);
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
    const image = imageFromTag(imageTag, baseUrl);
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
  const imageTag = firstMatch(html, /<div\b[^>]*class=["'][^"']*\bthumb\b[^"']*["'][^>]*>[\s\S]*?<img\b[^>]*>/i)
    || firstMatch(html, /<img\b[^>]*>/i);
  const image = imageFromTag(imageTag, baseUrl) || parseOpenGraphImage(html, baseUrl) || metadata.image;
  const episodes = [];
  const itemPattern = /<li\b([^>]*)>([\s\S]*?)<\/li>/gi;
  for (const match of String(html || "").matchAll(itemPattern)) {
    const itemAttributes = match[1] || "";
    const itemHtml = match[2];
    if (!/data-index|epl-num|epl-title/i.test(itemAttributes + itemHtml)) continue;
    const anchor = firstMatch(itemHtml, /<a\b[^>]*>/i);
    const url = sourceUrl(attribute(anchor, "href"), baseUrl);
    if (!url || !/-episode-\d+\/?$/i.test(new URL(url).pathname)) continue;
    const number = cleanText(firstMatch(itemHtml, /<div\b[^>]*class=["'][^"']*\bepl-num\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i));
    const episodeTitle = cleanText(firstMatch(itemHtml, /<div\b[^>]*class=["'][^"']*\bepl-title\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i));
    const date = cleanText(firstMatch(itemHtml, /<div\b[^>]*class=["'][^"']*\bepl-date\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i));
    const language = cleanText(firstMatch(itemHtml, /<span\b[^>]*class=["'][^"']*\bstatus\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/i));
    const episodeImageTag = firstMatch(itemHtml, /<img\b[^>]*>/i);
    const thumbnail = imageFromTag(episodeImageTag, baseUrl)
      || sourceUrl(attribute(anchor, "data-thumbnail"), baseUrl)
      || parseOpenGraphImage(itemHtml, baseUrl);
    const fallbackNumber = cleanText(attribute(anchor, "title")).match(/episode\s*(\d+)/i)?.[1] || "";
    const finalNumber = number || fallbackNumber || String(episodes.length + 1);
    episodes.push({ number: finalNumber, title: episodeTitle || ("Episode " + finalNumber), date, language, url, thumbnail });
  }
  return { ...metadata, title: title || metadata.title, image, episodes };
}

function safeEmbedUrl(raw, baseUrl = SOURCE_ORIGIN) {
  const value = String(raw || "").trim();
  if (!value || value.length > 2048 || value.startsWith("#") || /^javascript:/i.test(value)) return "";
  try {
    const url = new URL(value, baseUrl);
    if (url.protocol !== "https:" || url.username || url.password
      || !url.hostname || url.hostname === "localhost" || url.hostname.endsWith(".local")) return "";
    return url.href;
  } catch {
    return "";
  }
}

function parsePlayerOptions(html, baseUrl = SOURCE_ORIGIN) {
  const options = [];
  const seen = new Set();
  const add = (markup, index) => {
    const tag = firstMatch(markup, /<(?:li|a|button|div)\b[^>]*>/i);
    const anchor = firstMatch(markup, /<a\b[^>]*>/i);
    const label = cleanText(markup).slice(0, 48)
      || attribute(tag, "data-server")
      || attribute(tag, "title")
      || ("Server " + (index + 1));
    const raw = attribute(tag, "data-embed") || attribute(tag, "data-src")
      || attribute(tag, "data-url") || attribute(tag, "data-link")
      || attribute(tag, "data-iframe") || attribute(tag, "data-href")
      || attribute(anchor, "data-embed") || attribute(anchor, "data-src")
      || attribute(anchor, "href");
    let url = safeEmbedUrl(raw, baseUrl);
    if (!url) {
      const onclick = attribute(tag, "onclick") + " " + attribute(anchor, "onclick");
      const match = onclick.match(/https?:\/\/[^'"\s)]+/)
        || onclick.match(/(?:src|url|embed)\s*[:=]\s*['"]([^'"]+)['"]/i);
      if (match) url = safeEmbedUrl(match[1] || match[0], baseUrl);
    }
    const key = url || (label + ":" + index);
    if (seen.has(key)) return;
    seen.add(key);
    if (url || /server|player|mirror|embed/i.test(label)) {
      options.push({ label: label.slice(0, 48), url, index, requiresClick: !url });
    }
  };
  let index = 0;
  const listItems = String(html || "").match(/<li\b[^>]*>[\s\S]*?<\/li>/gi) || [];
  for (const item of listItems) {
    if (/playeroptions|player-options|server|mirror|embed/i.test(item)) add(item, index++);
  }
  if (!options.length) {
    const tags = String(html || "").match(/<(?:a|button|div)\b[^>]*(?:data-server|data-embed|data-src|data-url|server-option|server-item)[^>]*>/gi) || [];
    for (const tag of tags) add(tag, index++);
  }
  return options.slice(0, 12);
}

function parseDynamicPlayerOptions(markup) {
  const options = [];
  const seen = new Set();
  const anchors = String(markup || "").match(/<a\b[^>]*\bdata-hash=["'][^"']+["'][^>]*>[\s\S]*?<\/a>/gi) || [];
  for (const tag of anchors) {
    const hash = attribute(tag, "data-hash").trim();
    const label = cleanText(tag).slice(0, 48);
    if (!/^[A-Za-z0-9._~+/-]{8,256}={0,2}$/.test(hash) || !label || seen.has(hash)) continue;
    seen.add(hash);
    options.push({ label, hash, index: options.length, requiresClick: true });
    if (options.length >= 12) break;
  }
  return options;
}

async function fetchEpisodeServerOptions(html, finalUrl) {
  const container = firstMatch(html, /<div\b[^>]*\bid=["']as-servers["'][^>]*>/i);
  const episodeId = attribute(container, "data-episode").trim();
  const fallback = parsePlayerOptions(html, finalUrl);
  if (!/^\d{1,12}$/.test(episodeId)) return { episodeId: "", servers: fallback };
  const endpoint = new URL("/api/theme/episode/servers", finalUrl);
  endpoint.searchParams.set("episodeId", episodeId);
  try {
    const response = await fetchSourcePage(endpoint.href);
    const payload = JSON.parse(response.html);
    const servers = payload?.status === true ? parseDynamicPlayerOptions(payload.html) : [];
    return { episodeId, servers: servers.length ? servers : fallback };
  } catch {
    return { episodeId, servers: fallback };
  }
}

async function fetchEpisodeServerSource(hash) {
  const value = String(hash || "").trim();
  if (!/^[A-Za-z0-9._~+/-]{8,256}={0,2}$/.test(value)) {
    return json({ ok: false, error: "Identitas server tidak valid." }, 400);
  }
  const endpoint = new URL("/api/theme/episode/source", SOURCE_ORIGIN);
  endpoint.searchParams.set("get", value);
  const response = await fetchSourcePage(endpoint.href);
  let payload;
  try { payload = JSON.parse(response.html); }
  catch { return json({ ok: false, error: "Sumber server tidak mengembalikan data JSON." }, 502); }
  const url = safeEmbedUrl(payload?.url, SOURCE_ORIGIN);
  if (payload?.status !== true || !url) {
    return json({ ok: false, error: "Alamat pemutar dari server tidak tersedia." }, 502);
  }
  return json({ ok: true, url, type: String(payload.type || "iframe").slice(0, 24) });
}

async function fetchSourceImage(rawUrl) {
  let currentUrl = sourceUrl(rawUrl);
  if (!currentUrl) return new Response("URL gambar tidak diizinkan.", { status: 400 });
  let response = null;
  for (let redirects = 0; redirects <= 3; redirects++) {
    response = await fetch(currentUrl, {
      method: "GET",
      redirect: "manual",
      headers: {
        "accept": "image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8",
        "referer": new URL(currentUrl).origin + "/",
        "user-agent": "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36"
      },
      signal: AbortSignal.timeout(10000)
    });
    if (response.status < 300 || response.status >= 400) break;
    const location = response.headers.get("location");
    await response.body?.cancel().catch(() => {});
    const nextUrl = location ? sourceUrl(location, currentUrl) : "";
    if (!nextUrl || redirects === 3) return new Response("Redirect gambar tidak diizinkan.", { status: 502 });
    currentUrl = nextUrl;
  }
  if (!response || !response.ok || !response.body) return new Response("Gambar sumber tidak tersedia.", { status: response?.status || 502 });
  const contentType = String(response.headers.get("content-type") || "").split(";")[0].toLowerCase();
  if (!contentType.startsWith("image/")) {
    await response.body.cancel().catch(() => {});
    return new Response("Sumber tidak mengirim gambar.", { status: 415 });
  }
  const length = Number(response.headers.get("content-length") || 0);
  if (length > 12 * 1024 * 1024) {
    await response.body.cancel().catch(() => {});
    return new Response("Gambar terlalu besar.", { status: 413 });
  }
  let received = 0;
  const body = response.body.pipeThrough(new TransformStream({
    transform(chunk, controller) {
      received += chunk.byteLength;
      if (received > 12 * 1024 * 1024) {
        controller.error(new Error("Gambar terlalu besar."));
        return;
      }
      controller.enqueue(chunk);
    }
  }));
  return new Response(body, {
    status: 200,
    headers: {
      "content-type": contentType,
      "cache-control": "public, max-age=86400, stale-while-revalidate=604800",
      "x-content-type-options": "nosniff",
      "access-control-allow-origin": "*"
    }
  });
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
      let html = "";
      let finalUrl = source.href;
      let items = [];
      // Some genre pages intermittently return a valid HTTP 200 page with an
      // empty card grid while the source site is still refreshing its listing.
      // Retry only empty genre pages; ordinary catalogue and search requests
      // remain single-fetch to keep the feed fast.
      const attempts = genre ? 3 : 1;
      for (let attempt = 0; attempt < attempts; attempt++) {
        const result = await fetchSourcePage(source.href);
        html = result.html;
        finalUrl = result.finalUrl;
        items = parseCatalogCards(html, finalUrl);
        if (items.length || attempt === attempts - 1) break;
        await new Promise(resolve => setTimeout(resolve, 350 * (attempt + 1)));
      }
      return json({
        ok: true, source: SOURCE_ORIGIN, page, query, genre, items,
        hasMore: items.length >= 20,
        updatedAt: new Date().toISOString()
      });
    }
    if (requestUrl.pathname === "/api/donghua/image") {
      const raw = String(requestUrl.searchParams.get("url") || "").trim();
      return await fetchSourceImage(raw);
    }
    if (requestUrl.pathname === "/api/donghua/servers") {
      const raw = String(requestUrl.searchParams.get("url") || "").trim();
      const episodeUrl = sourceUrl(raw);
      if (!episodeUrl || !/-episode-\d+\/?$/i.test(new URL(episodeUrl).pathname)) {
        return json({ ok: false, error: "URL episode tidak valid." }, 400);
      }
      const { html, finalUrl } = await fetchSourcePage(episodeUrl);
      const resolved = await fetchEpisodeServerOptions(html, finalUrl);
      const servers = resolved.servers;
      return json({
        ok: true, episodeUrl: finalUrl, episodeId: resolved.episodeId,
        servers, count: servers.length, updatedAt: new Date().toISOString()
      });
    }
    if (requestUrl.pathname === "/api/donghua/server-source") {
      const hash = String(requestUrl.searchParams.get("hash") || "").trim();
      return await fetchEpisodeServerSource(hash);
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
          episode.thumbnail = parseOpenGraphImage(episodeHtml, episodeFinalUrl) || "";
          return episode.thumbnail;
        });
      }
      // Do not copy the same series poster into every episode card. Also
      // clear repeated stills on this page so Android can render a unique
      // episode-number artwork tile instead of cloning one thumbnail.
      const seenEpisodeThumbnails = new Set();
      for (const episode of episodes) {
        const thumbnail = String(episode.thumbnail || "").trim();
        if (!thumbnail || seenEpisodeThumbnails.has(thumbnail)) {
          episode.thumbnail = "";
        } else {
          seenEpisodeThumbnails.add(thumbnail);
        }
      }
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

export { parseCatalogCards, parseEpisodeList, parseSchedule, parseSeriesMetadata, parsePlayerOptions, GENRES };
