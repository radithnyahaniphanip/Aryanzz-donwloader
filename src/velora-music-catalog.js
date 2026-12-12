const MAX_PAGE_SIZE = 50;
const JOBS_PER_TICK = 4;
const LEASE_MS = 120000;
const CACHE_TTL_MS = 30000;
const AUDIUS_HOSTS = ["https://api.audius.co/v1", "https://discoveryprovider.audius.co/v1"];
const OPENVERSE_ENDPOINT = "https://api.openverse.org/v1/audio/";
const ARCHIVE_SEARCH_ENDPOINT = "https://archive.org/advancedsearch.php";
const ARCHIVE_METADATA_ENDPOINT = "https://archive.org/metadata/";
const PUBLIC_STREAM_LICENSE = "Streaming publik Audius (bukan lisensi unduh)";
const DJ_TERMS = /\b(dj|remix|remixed|mix|mashup|bootleg|edit|rework|breakbeat|koplo|jedag.?jedug|nightcore|phonk|bounce|disco|club|extended|festival|radio.?edit|sped.?up|slowed|bass.?boost)\b/i;
const SEED_QUERIES = [
  "DJ Indonesia","DJ remix","DJ jedag jedug","DJ koplo","DJ breakbeat","DJ TikTok",
  "breakbeat","koplo","dangdut","dangdut remix","pop Indonesia","Indonesian pop",
  "EDM","house music","deep house","tech house","techno","trance","drum and bass",
  "phonk","hip hop","rap","R&B","rock","indie","alternative","jazz","lofi",
  "ambient","classical","reggae","disco","funk","soul","metal","mashup",
  "nightcore","viral remix","electronic","acoustic","world music"
];
const ARCHIVE_SEEDS = ["DJ Indonesia","breakbeat","koplo","dangdut","electronic dance music","hip hop","house music","indonesian pop"];
const memoryCache = new Map();

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    ...headers
  }});
}
function cleanText(value, max = 500) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}
function safeHttpsUrl(raw) {
  try {
    const url = new URL(String(raw || ""));
    const host = url.hostname.toLowerCase();
    if (url.protocol !== "https:" || url.username || url.password || url.port ||
      !host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
      host === "::1" || host === "::" || /^127\./.test(host) || /^10\./.test(host) ||
      /^192\.168\./.test(host) || /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      /^fc[0-9a-f]{2}:/i.test(host) || /^fd[0-9a-f]{2}:/i.test(host) || /^fe80:/i.test(host)) return "";
    return url.href;
  } catch { return ""; }
}
export function isReusableLicense(code, rawUrl) {
  const license = cleanText(code, 40).toLowerCase();
  const url = safeHttpsUrl(rawUrl);
  if (!url) return false;
  const parsed = new URL(url);
  if (parsed.hostname !== "creativecommons.org") return false;
  const path = parsed.pathname.toLowerCase();
  if (/\b(nc|nd)\b/.test(license) || /\/by-(?:nc|nd)(?:-|\/)/.test(path)) return false;
  if (["cc0","publicdomain","public-domain"].includes(license)) {
    return /^\/publicdomain\/zero\/1[.]0(?:\/.*)?$/.test(path);
  }
  if (license === "pdm") return /^\/publicdomain\/mark\/1[.]0(?:\/.*)?$/.test(path);
  if (license === "by") return /^\/licenses\/by\/(?:[1-4][.]0|2[.]5)(?:\/.*)?$/.test(path);
  if (license === "by-sa") return /^\/licenses\/by-sa\/(?:[1-4][.]0|2[.]5)(?:\/.*)?$/.test(path);
  return false;
}
export function catalogFtsExpression(query) {
  const clean = cleanText(query, 120).toLowerCase();
  const tokens = [...clean.matchAll(/[\p{L}\p{N}]{2,}/gu)]
    .map(match => match[0]).slice(0, 8);
  if (/\br\s*&\s*b\b/.test(clean)) tokens.push("r", "b");
  return [...new Set(tokens)].map(token => '"' + token.replace(/"/g, '""') + '"*').join(" AND ");
}
export function encodeCatalogCursor(row) {
  const id = String(row?.id || "");
  if (!row || !Number.isSafeInteger(Number(row.updated_at)) || !id || id.length > 220 || /[\u0000-\u001f]/.test(id)) return "";
  const bytes = new TextEncoder().encode(JSON.stringify({ t: Number(row.updated_at), id }));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
export function decodeCatalogCursor(value) {
  if (!value) return null;
  if (typeof value !== "string" || value.length > 1024 || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
  try {
    const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(base64 + "=".repeat((4 - base64.length % 4) % 4));
    const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    const id = String(parsed.id || "");
    if (!Number.isSafeInteger(parsed.t) || !id || id.length > 220 || /[\u0000-\u001f]/.test(id)) return null;
    return { updated_at: parsed.t, id };
  } catch { return null; }
}
export function classifyDj(title, artist, genre, tags = "") {
  return DJ_TERMS.test([title, artist, genre, tags].join(" "));
}
function displayLicense(provider, code, url, publicStream) {
  if (publicStream) return PUBLIC_STREAM_LICENSE;
  const normalized = cleanText(code, 40).toLowerCase();
  const path = safeHttpsUrl(url) ? new URL(url).pathname.toLowerCase() : "";
  if (provider === "internet_archive") {
    return path.includes("/publicdomain/") ? "Public Domain" : "Creative Commons (see license)";
  }
  if (normalized === "cc0") return "CC0";
  if (normalized === "pdm") return "Public Domain Mark";
  if (normalized === "publicdomain" || normalized === "public-domain") return "Public Domain";
  const version = (path.match(/\/(?:by|by-sa)\/([^/]+)/) || [])[1] || "";
  const label = normalized === "by-sa" ? "CC BY-SA" : "CC BY";
  return label + (version ? " " + version : "");
}
export function normalizeTrack(input, query) {
  const provider = String(input.provider || "");
  const providerId = cleanText(input.providerId, 180);
  const title = cleanText(input.title, 240);
  const artist = cleanText(input.artist, 180);
  if (!/^(audius|openverse|internet_archive)$/.test(provider) || !providerId || !title || !artist) return null;
  const sourceUrl = safeHttpsUrl(input.sourceUrl);
  if (!sourceUrl) return null;
  const streamUrl = input.streamUrl ? safeHttpsUrl(input.streamUrl) : "";
  const licenseUrl = input.licenseUrl ? safeHttpsUrl(input.licenseUrl) : "";
  const publicStream = provider === "audius" && input.publicStream === true;
  const licensedDirectAudio = provider !== "audius" && !!streamUrl &&
    isReusableLicense(input.licenseCode, licenseUrl);
  if (!publicStream && !licensedDirectAudio) return null;
  if (provider === "audius" && !/^[A-Za-z0-9]{3,24}$/.test(providerId)) return null;
  const durationMs = Math.max(0, Math.min(86400000, Math.round(Number(input.durationMs) || 0)));
  if (durationMs < 0 || (provider === "audius" && durationMs < 1000)) return null;
  const artworkUrl = input.artworkUrl ? safeHttpsUrl(input.artworkUrl) : "";
  const genre = cleanText(input.genre, 100);
  const tags = cleanText(input.tags, 500);
  const license = displayLicense(provider, input.licenseCode, licenseUrl, publicStream);
  const searchable = [title, artist, input.album, genre, tags]
    .map(value => cleanText(value, 240)).filter(Boolean).join(" ");
  const metadata = { provider, providerId, genre, tags, license, sourceUrl };
  return {
    id: provider + ":" + providerId, provider, providerId, title, artist,
    album: cleanText(input.album, 180), durationMs, artworkUrl,
    streamUrl: publicStream ? "" : streamUrl,
    mimeType: cleanText(input.mimeType, 80),
    license, licenseUrl: publicStream ? "" : licenseUrl,
    attribution: cleanText(input.attribution, 700) ||
      title + " — " + artist + " · " + sourceUrl + (licenseUrl ? " · " + licenseUrl : ""),
    sourceUrl, genre, country: cleanText(input.country, 2).toUpperCase(),
    isDj: classifyDj(title, artist, genre, tags) ? 1 : 0,
    isPlayable: 1, titleNorm: title.toLowerCase(), artistNorm: artist.toLowerCase(),
    searchText: searchable.toLowerCase(), metadataJson: JSON.stringify(metadata)
  };
}
function audiusTrack(item, query) {
  const user = item?.user || {};
  const id = cleanText(item?.id || item?.track_id, 32);
  const title = cleanText(item?.title, 240);
  const artist = cleanText(user.name || user.handle, 180);
  const permalink = cleanText(item?.permalink, 500);
  if (!item?.is_streamable || item.is_stream_gated || item.is_unlisted ||
      item.is_private || item.is_delete || item.is_cover ||
      String(item.genre || "").toLowerCase() === "podcast" ||
      (item.stream_conditions && Object.keys(item.stream_conditions).length) ||
      (Array.isArray(item.allowed_api_keys) && item.allowed_api_keys.length) ||
      !/^\/[A-Za-z0-9_.~-]+\/[A-Za-z0-9_.~%/-]+$/.test(permalink)) return null;
  const artwork = item.artwork?.["480x480"] || item.artwork?._480x480 || "";
  const tags = Array.isArray(item.tags) ? item.tags.join(" ") : cleanText(item.tags, 500);
  return normalizeTrack({
    provider: "audius", providerId: id, title, artist, album: item.album || "",
    durationMs: Number(item.duration) * 1000, artworkUrl: artwork,
    sourceUrl: "https://audius.co" + permalink, publicStream: true,
    genre: item.genre || "", tags
  }, query);
}
function openverseTrack(item, query) {
  if (!item) return null;
  const licenseCode = cleanText(item.license, 40).toLowerCase();
  const licenseUrl = safeHttpsUrl(item.license_url);
  const streamUrl = safeHttpsUrl(item.url);
  const landing = safeHttpsUrl(item.foreign_landing_url);
  if (!streamUrl || !landing || !isReusableLicense(licenseCode, licenseUrl)) return null;
  return normalizeTrack({
    provider: "openverse", providerId: cleanText(item.id, 180),
    title: item.title, artist: item.creator || "Unknown creator",
    album: item.source || item.provider || "",
    durationMs: Number(item.duration) * 1000,
    artworkUrl: item.thumbnail, streamUrl,
    mimeType: item.filetype ? "audio/" + cleanText(item.filetype, 20).toLowerCase() : "",
    sourceUrl: landing, licenseCode, licenseUrl,
    attribution: item.attribution || ""
  }, query);
}
function parseArchiveDurationMs(raw) {
  const value = cleanText(raw, 40);
  if (!value) return 0;
  if (/^\d+(?:\.\d+)?$/.test(value)) {
    const seconds = Number(value);
    return Number.isFinite(seconds) && seconds > 0 && seconds <= 86400
      ? Math.round(seconds * 1000) : 0;
  }
  if (!/^\d{1,2}:\d{2}(?::\d{2})?$/.test(value)) return 0;
  const seconds = value.split(":").reduce((total, part) => total * 60 + Number(part), 0);
  return seconds > 0 && seconds <= 86400 ? seconds * 1000 : 0;
}
function archiveTrack(doc, file, query) {
  const id = cleanText(doc?.identifier, 180);
  const licenseUrl = safeHttpsUrl(doc?.licenseurl);
  const licenseCode = licenseUrl.includes("/publicdomain/zero/") ? "cc0"
    : licenseUrl.includes("/publicdomain/mark/") ? "pdm"
    : licenseUrl.includes("/licenses/by-sa/") ? "by-sa"
    : licenseUrl.includes("/licenses/by/") ? "by" : "";
  if (!id || !isReusableLicense(licenseCode, licenseUrl) ||
      !file?.name || file.private === true || file.private === "true") return null;
  const name = String(file.name);
  const extension = (name.match(/\.([a-z0-9]{2,5})$/i) || [])[1]?.toLowerCase() || "";
  const mime = ({mp3:"audio/mpeg",m4a:"audio/mp4",ogg:"audio/ogg",oga:"audio/ogg",
    opus:"audio/ogg",flac:"audio/flac",wav:"audio/wav"})[extension] || "";
  if (!mime) return null;
  const encodedName = encodeURIComponent(name);
  const streamUrl = safeHttpsUrl("https://archive.org/download/" +
    encodeURIComponent(id) + "/" + encodedName);
  if (!streamUrl) return null;
  const durationMs = parseArchiveDurationMs(file.length);
  return normalizeTrack({
    provider: "internet_archive", providerId: id + "-" + name,
    title: doc.title, artist: Array.isArray(doc.creator)
      ? doc.creator.join(", ") : (doc.creator || "Unknown creator"),
    album: String(doc.year || ""), durationMs,
    artworkUrl: "https://archive.org/services/img/" + encodeURIComponent(id),
    streamUrl, mimeType: mime,
    sourceUrl: "https://archive.org/details/" + encodeURIComponent(id),
    licenseCode, licenseUrl,
    attribution: String(doc.title || "") + " by " +
      String(doc.creator || "Unknown creator") + ". Internet Archive · " + licenseUrl
  }, query);
}
async function fetchJson(url, timeoutMs = 9000) {
  const response = await fetch(url, {
    headers: { accept: "application/json",
      "user-agent": "Velora-Music-Catalog/1.0 (+https://aryanzz-donwloader.aryanz.workers.dev)" },
    signal: AbortSignal.timeout(timeoutMs),
    redirect: "follow"
  });
  if (!response.ok) throw new Error("provider_http_" + response.status);
  const body = await response.text();
  if (body.length > 4000000) throw new Error("provider_response_too_large");
  return JSON.parse(body);
}
async function fetchAudius(query, offset) {
  let lastError;
  for (const host of AUDIUS_HOSTS) {
    try {
      const url = new URL(host + "/tracks/search");
      url.searchParams.set("query", query);
      url.searchParams.set("limit", "50");
      url.searchParams.set("offset", String(offset));
      url.searchParams.set("sort_method", "relevant");
      url.searchParams.set("app_name", "Velora");
      const payload = await fetchJson(url.href);
      const rows = Array.isArray(payload.data) ? payload.data : [];
      return { tracks: rows.map(item => audiusTrack(item, query)).filter(Boolean), returned: rows.length };
    } catch (error) { lastError = error; }
  }
  throw lastError || new Error("audius_unavailable");
}
async function fetchOpenverse(query, page) {
  const url = new URL(OPENVERSE_ENDPOINT);
  url.searchParams.set("q", query);
  url.searchParams.set("category", "music");
  url.searchParams.set("license", "cc0,by,by-sa,pdm");
  url.searchParams.set("filter_dead", "true");
  url.searchParams.set("page", String(page));
  url.searchParams.set("page_size", "20");
  const payload = await fetchJson(url.href);
  const rows = Array.isArray(payload.results) ? payload.results : [];
  return { tracks: rows.map(item => openverseTrack(item, query)).filter(Boolean),
    total: Number(payload.count) || 0, returned: rows.length };
}
function archiveLucene(query) {
  const terms = cleanText(query, 100).replace(/[^\p{L}\p{N} ]/gu, " ")
    .split(/\s+/).filter(Boolean).slice(0, 6);
  if (!terms.length) return "";
  const clauses = terms.map(term => '(title:"' + term.replace(/"/g, "") +
    '" OR creator:"' + term.replace(/"/g, "") + '" OR subject:"' +
    term.replace(/"/g, "") + '")');
  return "mediatype:audio AND licenseurl:http* AND NOT collection:librivox* " +
    "AND NOT collection:audio_book* AND NOT collection:audiobook* AND NOT collection:podcast* " +
    "AND NOT collection:lecture* AND NOT collection:speech* AND (" +
    clauses.join(" AND ") + ")";
}
function archiveDocAllowed(doc) {
  const access = doc?.["access-restricted-item"];
  const restricted = Array.isArray(access) ? access.some(value => /^(true|1|yes)$/i.test(String(value).trim()))
    : /^(true|1|yes)$/i.test(String(access ?? "").trim());
  if (restricted) return false;
  const metadata = [doc?.identifier,doc?.title,doc?.collection,doc?.subject]
    .map(value => Array.isArray(value) ? value.join(" ") : String(value ?? "")).join(" ").toLowerCase();
  return !/\b(librivox|audio.?book|audiobook|podcast|spoken.?word|lecture|speech|talk.?radio)\b/.test(metadata);
}
async function fetchArchive(query, page) {
  const url = new URL(ARCHIVE_SEARCH_ENDPOINT);
  url.searchParams.set("q", archiveLucene(query));
  for (const field of ["identifier","title","creator","licenseurl","collection","subject","year","access-restricted-item"]) {
    url.searchParams.append("fl[]", field);
  }
  url.searchParams.set("rows", "5");
  url.searchParams.set("page", String(page));
  url.searchParams.append("sort[]", "downloads desc");
  url.searchParams.append("sort[]", "identifier asc");
  url.searchParams.set("output", "json");
  const payload = await fetchJson(url.href);
  const docs = payload.response?.docs || [];
  const tracks = [];
  const candidates = docs.filter(doc => {
    if (!archiveDocAllowed(doc)) return false;
    const licenseUrl = safeHttpsUrl(doc?.licenseurl);
    const code = licenseUrl.includes("/publicdomain/zero/") ? "cc0"
      : licenseUrl.includes("/publicdomain/mark/") ? "pdm"
      : licenseUrl.includes("/licenses/by-sa/") ? "by-sa"
      : licenseUrl.includes("/licenses/by/") ? "by" : "";
    return isReusableLicense(code, licenseUrl);
  }).slice(0, 5);
  const settled = await Promise.allSettled(candidates.map(async doc => {
    const metaUrl = new URL(encodeURIComponent(doc.identifier) +
      "/files?start=0&count=80", ARCHIVE_METADATA_ENDPOINT);
    const metadata = await fetchJson(metaUrl.href, 7000);
    const files = Array.isArray(metadata.result) ? metadata.result :
      Array.isArray(metadata.files) ? metadata.files : [];
    const file = files.filter(row => row && row.private !== true && row.private !== "true")
      .map(row => ({row, name:String(row.name || "").toLowerCase()}))
      .filter(item => /\.(mp3|m4a|ogg|oga|opus|flac|wav)$/.test(item.name))
      .sort((a,b) => (a.name.endsWith(".mp3") ? 0 : 1) -
        (b.name.endsWith(".mp3") ? 0 : 1))[0]?.row;
    return archiveTrack(doc, file, query);
  }));
  for (const item of settled) if (item.status === "fulfilled" && item.value) tracks.push(item.value);
  return { tracks, total: Number(payload.response?.numFound) || 0, returned: docs.length };
}
function trackStatement(db, track, now) {
  const sql = "INSERT INTO music_tracks (" +
    "id,provider,provider_id,title,artist,album,duration_ms,artwork_url,stream_url,mime_type," +
    "license,license_url,attribution,source_url,genre,country,is_dj,is_playable,title_norm," +
    "artist_norm,search_text,metadata_json,indexed_at,updated_at,last_verified_at) " +
    "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) " +
    "ON CONFLICT(provider,provider_id) DO UPDATE SET " +
    "title=excluded.title,artist=excluded.artist,album=excluded.album,duration_ms=excluded.duration_ms," +
    "artwork_url=CASE WHEN excluded.artwork_url<>'' THEN excluded.artwork_url ELSE music_tracks.artwork_url END," +
    "stream_url=excluded.stream_url,mime_type=excluded.mime_type,license=excluded.license," +
    "license_url=excluded.license_url,attribution=excluded.attribution,source_url=excluded.source_url," +
    "genre=excluded.genre,is_dj=excluded.is_dj,is_playable=excluded.is_playable," +
    "title_norm=excluded.title_norm,artist_norm=excluded.artist_norm,search_text=excluded.search_text," +
    "metadata_json=excluded.metadata_json,updated_at=excluded.updated_at,last_verified_at=excluded.last_verified_at";
  return db.prepare(sql).bind(
    track.id,track.provider,track.providerId,track.title,track.artist,track.album,
    track.durationMs,track.artworkUrl,track.streamUrl,track.mimeType,track.license,
    track.licenseUrl,track.attribution,track.sourceUrl,track.genre,track.country,
    track.isDj,track.isPlayable,track.titleNorm,track.artistNorm,track.searchText,
    track.metadataJson,now,now,now
  );
}
async function enqueueJob(db, provider, query, cursor, priority = 0, now = Date.now()) {
  const sql = "INSERT INTO catalog_sync_jobs " +
    "(provider,query_key,cursor,priority,status,attempts,run_after,lease_until,last_error,created_at,updated_at) " +
    "VALUES (?,?,?,?,'pending',0,?,0,'',?,?) " +
    "ON CONFLICT(provider,query_key,cursor) DO UPDATE SET " +
    "status='pending',priority=MAX(catalog_sync_jobs.priority,excluded.priority)," +
    "run_after=excluded.run_after,attempts=0,lease_until=0,last_error='',updated_at=excluded.updated_at " +
    "WHERE catalog_sync_jobs.status='failed' OR " +
    "(catalog_sync_jobs.status='done' AND catalog_sync_jobs.updated_at<?)";
  await db.prepare(sql).bind(provider,query,String(cursor),priority,now,now,now,now-86400000).run();
}
async function seedCatalogJobs(db, now = Date.now()) {
  const statements = [];
  const refreshFailedBefore = now - 6 * 60 * 60 * 1000;
  const refreshDoneBefore = now - 7 * 86400000;
  for (const query of SEED_QUERIES) {
    for (const provider of ["audius","openverse"]) {
      const cursor = provider === "audius" ? "0" : "1";
      const sql = "INSERT INTO catalog_sync_jobs " +
        "(provider,query_key,cursor,priority,status,attempts,run_after,lease_until,last_error,created_at,updated_at) " +
        "VALUES (?,?,?,10,'pending',0,?,0,'',?,?) " +
        "ON CONFLICT(provider,query_key,cursor) DO UPDATE SET status='pending'," +
        "run_after=excluded.run_after,attempts=0,lease_until=0,last_error='',updated_at=excluded.updated_at " +
        "WHERE (catalog_sync_jobs.status='failed' AND catalog_sync_jobs.updated_at<?) OR " +
        "(catalog_sync_jobs.status='done' AND catalog_sync_jobs.updated_at<?)";
      statements.push(db.prepare(sql).bind(provider,query,cursor,now,now,now,refreshFailedBefore,refreshDoneBefore));
    }
  }
  for (const query of ARCHIVE_SEEDS) {
    const sql = "INSERT INTO catalog_sync_jobs " +
      "(provider,query_key,cursor,priority,status,attempts,run_after,lease_until,last_error,created_at,updated_at) " +
      "VALUES ('internet_archive',?,?,5,'pending',0,?,0,'',?,?) " +
      "ON CONFLICT(provider,query_key,cursor) DO UPDATE SET status='pending'," +
      "run_after=excluded.run_after,attempts=0,lease_until=0,last_error='',updated_at=excluded.updated_at " +
      "WHERE (catalog_sync_jobs.status='failed' AND catalog_sync_jobs.updated_at<?) OR " +
      "(catalog_sync_jobs.status='done' AND catalog_sync_jobs.updated_at<?)";
    statements.push(db.prepare(sql).bind(query,"1",now,now,now,refreshFailedBefore,refreshDoneBefore));
  }
  if (statements.length) await db.batch(statements);
}
async function runProviderPage(provider, query, cursor) {
  if (provider === "audius") {
    const offset = Math.max(0, Math.min(5000, Number(cursor) || 0));
    const result = await fetchAudius(query, offset);
    return {tracks:result.tracks,next:result.returned>=50 && offset<5000 ? String(offset+50) : ""};
  }
  if (provider === "openverse") {
    const page = Math.max(1, Math.min(100, Number(cursor) || 1));
    const result = await fetchOpenverse(query,page);
    return {tracks:result.tracks,next:result.returned>=20 && page*20<result.total ? String(page+1) : ""};
  }
  if (provider === "internet_archive") {
    const page = Math.max(1, Math.min(100, Number(cursor) || 1));
    const result = await fetchArchive(query,page);
    return {tracks:result.tracks,next:result.returned>=5 && page*5<result.total ? String(page+1) : ""};
  }
  throw new Error("unsupported_provider");
}
async function recordMetric(db, key, amount, now) {
  await db.prepare("INSERT INTO catalog_metrics(metric_key,metric_value,updated_at) VALUES(?,?,?) " +
    "ON CONFLICT(metric_key) DO UPDATE SET metric_value=catalog_metrics.metric_value+excluded.metric_value," +
    "updated_at=excluded.updated_at").bind(key,amount,now).run();
}
async function processCatalogJobs(db, now = Date.now(), maximum = JOBS_PER_TICK) {
  const selected = await db.prepare("SELECT id,provider,query_key,cursor,attempts FROM catalog_sync_jobs " +
    "WHERE ((status IN ('pending','retry') AND run_after<=? AND lease_until<=?) " +
    "OR (status='processing' AND lease_until<=?)) " +
    "ORDER BY priority DESC,created_at ASC LIMIT ?").bind(now,now,now,maximum).all();
  const jobs = selected.results || [];
  let processed = 0, indexed = 0, failed = 0;
  for (const job of jobs) {
    const claim = await db.prepare("UPDATE catalog_sync_jobs SET status='processing',lease_until=?," +
      "attempts=attempts+1,updated_at=? WHERE id=? AND lease_until<=? AND " +
      "(status IN ('pending','retry') OR status='processing')")
      .bind(now+LEASE_MS,now,job.id,now).run();
    if (Number(claim.meta?.changes || 0) !== 1) continue;
    try {
      const result = await runProviderPage(job.provider,job.query_key,job.cursor);
      const statements = result.tracks.map(track => trackStatement(db,track,now));
      if (statements.length) await db.batch(statements);
      await db.prepare("UPDATE catalog_sync_jobs SET status='done',lease_until=0,last_error='',updated_at=? WHERE id=?")
        .bind(now,job.id).run();
      await db.prepare("INSERT INTO catalog_sync_state(provider,query_key,cursor,page,status,last_success_at,last_error,lease_until,updated_at) " +
        "VALUES(?,?,?,?, 'done',?,'',0,?) ON CONFLICT(provider,query_key) DO UPDATE SET " +
        "cursor=excluded.cursor,page=excluded.page,status='done',last_success_at=excluded.last_success_at," +
        "last_error='',lease_until=0,updated_at=excluded.updated_at")
        .bind(job.provider,job.query_key,result.next || job.cursor,Number(job.cursor)||1,now,now).run();
      if (result.next) await enqueueJob(db,job.provider,job.query_key,result.next,Number(job.priority)||0,now+1000);
      processed++;
      indexed += result.tracks.length;
    } catch (error) {
      const attempts = Number(job.attempts || 0) + 1;
      const retry = attempts < 7;
      const delay = Math.min(6*60*60*1000,30000*Math.pow(2,Math.min(attempts,8)));
      const message = cleanText(error?.message || "provider_error",160);
      await db.prepare("UPDATE catalog_sync_jobs SET status=?,run_after=?,lease_until=0,last_error=?,updated_at=? WHERE id=?")
        .bind(retry ? "retry" : "failed",now+delay,message,now,job.id).run();
      await db.prepare("INSERT INTO catalog_sync_state(provider,query_key,cursor,page,status,last_success_at,last_error,lease_until,updated_at) " +
        "VALUES(?,?,?,?,'error',0,?,0,?) ON CONFLICT(provider,query_key) DO UPDATE SET " +
        "status='error',last_error=excluded.last_error,lease_until=0,updated_at=excluded.updated_at")
        .bind(job.provider,job.query_key,String(job.cursor),Number(job.cursor)||1,message,now).run();
      failed++;
    }
  }
  if (indexed) await recordMetric(db,"tracks_indexed",indexed,now);
  if (processed) await recordMetric(db,"jobs_processed",processed,now);
  if (failed) await recordMetric(db,"jobs_failed",failed,now);
  return {processed,indexed,failed};
}
function resultItem(row) {
  return {
    id:row.provider_id,title:row.title,artist:row.artist,album:row.album,
    artworkUrl:row.artwork_url,streamUrl:row.stream_url,source:row.provider,
    sourceUrl:row.source_url,durationMs:row.duration_ms,downloadable:false,
    provider:row.provider==="audius" ? "Audius" : row.provider==="openverse" ? "Openverse" : "Internet Archive",
    license:row.license,licenseUrl:row.license_url,attribution:row.attribution,
    mimeType:row.mime_type,isDj:!!row.is_dj,indexedAt:row.indexed_at
  };
}
async function getCached(db,key) {
  const memory = memoryCache.get(key);
  if (memory && memory.expires > Date.now()) return memory.body;
  memoryCache.delete(key);
  try {
    const row = await db.prepare("SELECT response_json,expires_at FROM catalog_search_cache WHERE cache_key=?")
      .bind(key).first();
    if (row && Number(row.expires_at)>Date.now()) {
      const body = JSON.parse(row.response_json);
      memoryCache.set(key,{body,expires:Number(row.expires_at)});
      return body;
    }
  } catch { /* cache failures must not break catalogue reads */ }
  return null;
}
async function setCached(db,key,body) {
  const expires = Date.now()+CACHE_TTL_MS;
  if (memoryCache.size>250) memoryCache.delete(memoryCache.keys().next().value);
  memoryCache.set(key,{body,expires});
  try {
    await db.prepare("INSERT INTO catalog_search_cache(cache_key,response_json,expires_at,created_at) VALUES(?,?,?,?) " +
      "ON CONFLICT(cache_key) DO UPDATE SET response_json=excluded.response_json," +
      "expires_at=excluded.expires_at,created_at=excluded.created_at")
      .bind(key,JSON.stringify(body),expires,Date.now()).run();
  } catch { /* transient cache write failure is non-fatal */ }
}
async function searchCatalog(request,env,djOnly=false) {
  const url = new URL(request.url);
  const query = cleanText(url.searchParams.get("q") || url.searchParams.get("query"),120);
  const dj = djOnly || ["1","true","yes"].includes(String(url.searchParams.get("dj")||"").toLowerCase());
  const genre = cleanText(url.searchParams.get("genre"),80);
  const limit = Math.max(1,Math.min(MAX_PAGE_SIZE,Number(url.searchParams.get("limit"))||30));
  const cursorValue = url.searchParams.get("cursor") || "";
  const cursor = decodeCatalogCursor(cursorValue);
  if (cursorValue && !cursor) return json({ok:false,error:"Cursor pencarian tidak valid."},400);
  if (query && query.length<2) return json({ok:false,error:"Masukkan minimal dua karakter."},400);
  const expression = query ? catalogFtsExpression(query) : "";
  if (query && !expression) return json({ok:false,error:"Kata pencarian tidak valid."},400);
  const cacheKey = [query.toLowerCase(),dj,genre.toLowerCase(),limit,cursorValue].join("|");
  const cached = await getCached(env.VELORA_MUSIC_CATALOG,cacheKey);
  if (cached) return json(cached,200,{"cache-control":"public, max-age=10, s-maxage=20, stale-while-revalidate=30"});
  const where = ["t.is_playable=1"];
  const params = [];
  if (query) { where.push("music_tracks_fts MATCH ?"); params.push(expression); }
  if (dj) where.push("t.is_dj=1");
  if (genre) { where.push("LOWER(t.genre) = LOWER(?)"); params.push(genre); }
  if (cursor) {
    where.push("(t.updated_at < ? OR (t.updated_at = ? AND t.id < ?))");
    params.push(cursor.updated_at,cursor.updated_at,cursor.id);
  }
  const from = query ? "FROM music_tracks_fts JOIN music_tracks t ON t.rowid=music_tracks_fts.rowid" : "FROM music_tracks t";
  const sql = "SELECT t.id,t.provider,t.provider_id,t.title,t.artist,t.album,t.duration_ms,t.artwork_url," +
    "t.stream_url,t.mime_type,t.license,t.license_url,t.attribution,t.source_url,t.genre,t.is_dj," +
    "t.indexed_at,t.updated_at " + from + " WHERE " + where.join(" AND ") +
    " ORDER BY t.updated_at DESC,t.id DESC LIMIT ?";
  params.push(limit+1);
  const result = await env.VELORA_MUSIC_CATALOG.prepare(sql).bind(...params).all();
  const rows = result.results || [];
  const hasMore = rows.length>limit;
  const items = rows.slice(0,limit).map(resultItem);
  const nextCursor = hasMore ? encodeCatalogCursor(rows[limit-1]) : "";
  const body = {ok:true,query,items,count:items.length,hasMore,nextCursor,indexing:false,djOnly:dj};
  if (query && items.length<limit) {
    const now = Date.now();
    await enqueueJob(env.VELORA_MUSIC_CATALOG,"audius",query,"0",30,now);
    await enqueueJob(env.VELORA_MUSIC_CATALOG,"openverse",query,"1",25,now);
    if (items.length===0) await enqueueJob(env.VELORA_MUSIC_CATALOG,"internet_archive",query,"1",10,now);
    body.indexing = true;
  } else if (dj && items.length===0) {
    const now = Date.now();
    await enqueueJob(env.VELORA_MUSIC_CATALOG,"audius","DJ remix","0",30,now);
    await enqueueJob(env.VELORA_MUSIC_CATALOG,"audius","DJ Indonesia","0",30,now);
  }
  await setCached(env.VELORA_MUSIC_CATALOG,cacheKey,body);
  return json(body,200,{"cache-control":"public, max-age=10, s-maxage=20, stale-while-revalidate=30"});
}
export async function handleVeloraMusicCatalog(request,env) {
  const db = env?.VELORA_MUSIC_CATALOG;
  if (!db) return json({ok:false,error:"Katalog musik belum terhubung pada environment ini."},503);
  const path = new URL(request.url).pathname;
  if (request.method==="GET" && path.endsWith("/status")) {
    const [counts,providers,jobs,metrics] = await Promise.all([
      db.prepare("SELECT COUNT(*) AS total,SUM(is_playable) AS playable,SUM(is_dj) AS dj FROM music_tracks").first(),
      db.prepare("SELECT provider,COUNT(*) AS total,SUM(is_playable) AS playable,SUM(is_dj) AS dj FROM music_tracks GROUP BY provider ORDER BY total DESC").all(),
      db.prepare("SELECT status,COUNT(*) AS total FROM catalog_sync_jobs GROUP BY status").all(),
      db.prepare("SELECT metric_key,metric_value,updated_at FROM catalog_metrics ORDER BY metric_key").all()
    ]);
    return json({ok:true,catalog:{total:Number(counts?.total||0),playable:Number(counts?.playable||0),
      dj:Number(counts?.dj||0),providers:providers.results||[],jobs:jobs.results||[],metrics:metrics.results||[]}});
  }
  if (request.method==="GET" &&
      (path.endsWith("/search") || path.endsWith("/dj") || path.endsWith("/browse"))) {
    return searchCatalog(request,env,path.endsWith("/dj"));
  }
  if (request.method==="POST" && path.endsWith("/sync")) {
    const configured = String(env.VELORA_CATALOG_ADMIN_TOKEN||"");
    const supplied = String(request.headers.get("authorization")||"").replace(/^Bearer\s+/i,"");
    if (!configured || !supplied || !crypto.subtle) return json({ok:false,error:"Sinkronisasi manual belum diotorisasi."},403);
    const encoder = new TextEncoder();
    const digestA = new Uint8Array(await crypto.subtle.digest("SHA-256",encoder.encode(configured)));
    const digestB = new Uint8Array(await crypto.subtle.digest("SHA-256",encoder.encode(supplied)));
    let difference = digestA.length ^ digestB.length;
    for (let index=0;index<digestA.length;index++) difference |= digestA[index] ^ digestB[index];
    if (difference!==0) return json({ok:false,error:"Sinkronisasi manual belum diotorisasi."},403);
    await seedCatalogJobs(db);
    return json({ok:true,...await processCatalogJobs(db,Date.now(),JOBS_PER_TICK)});
  }
  return json({ok:false,error:"Rute katalog musik tidak ditemukan."},404);
}
export async function runVeloraMusicCatalogScheduled(env,scheduledTime=Date.now()) {
  const db = env?.VELORA_MUSIC_CATALOG;
  if (!db) return {ok:false,reason:"database_unbound"};
  const now = Date.now();
  await db.prepare("DELETE FROM catalog_search_cache WHERE expires_at < ?").bind(now).run();
  await seedCatalogJobs(db,Number(scheduledTime)||now);
  return {ok:true,...await processCatalogJobs(db,now,JOBS_PER_TICK)};
}
