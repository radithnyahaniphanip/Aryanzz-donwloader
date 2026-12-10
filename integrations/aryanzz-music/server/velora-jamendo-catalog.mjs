// Server-only, disabled by default. No route imports this adapter.
const API = "https://api.jamendo.com/v3.0/tracks/";
const ORDERS = Object.freeze({ latest: "releasedate_desc", popular: "popularity_week_desc" });
const MAX_BYTES = 512 * 1024;
const MAX_ROWS = 24;

const fail = () => new Error("Jamendo catalog unavailable");
const identity = val => (typeof val === "string" || Number.isSafeInteger(val)) && /^[1-9]\d{0,11}$/.test(String(val))
  ? String(val) : "";
const textValue = val => typeof val === "string" && val.trim().length <= 200 && !/[\u0000-\u001f\u007f]/.test(val)
  ? val.trim() : "";
const langValue = val => typeof val === "string" && /^[a-z]{2}$/.test(val) ? val : "";
function confirmedDate(value, today) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value > today) return "";
  const iso = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(iso) && new Date(iso).toISOString().slice(0, 10) === value ? value : "";
}
function licenseOf(value) {
  if (typeof value !== "string") return null;
  const match = value.match(/^https?:\/\/creativecommons\.org\/(?:licenses\/(by|by-sa)\/([1-4]\.0)|publicdomain\/zero\/(1\.0))\/?$/);
  if (!match) return null;
  const prefix = match[3] ? "publicdomain/zero" : "licenses/" + match[1];
  const version = match[3] || match[2];
  const name = match[3] ? "CC0" : match[1] === "by-sa" ? "CC BY-SA" : "CC BY";
  return { name: name + " " + version, url: "https://creativecommons.org/" + prefix + "/" + version + "/" };
}
function exactStream(value, id, privateClientId) {
  if (typeof value !== "string" || value.length > 400 || !value.startsWith("https://")
      || value.includes(privateClientId) || /[\x00-\x20\\]/.test(value)) return "";
  let url;
  try { url = new URL(value); } catch { return ""; }
  if (url.protocol !== "https:" || !/^prod-[1-9]\d{0,2}\.storage\.jamendo\.com$/.test(url.hostname)
      || url.port || url.username || url.password || url.hash || url.pathname !== "/") return "";
  if ([...url.searchParams.keys()].some(k => !["trackid", "format", "from"].includes(k))
      || url.searchParams.getAll("trackid").length !== 1 || url.searchParams.get("trackid") !== id
      || url.searchParams.getAll("format").length !== 1
      || !/^(mp31|mp32|ogg|flac)$/.test(url.searchParams.get("format") || "")
      || url.searchParams.getAll("from").length > 1) return "";
  // Never forward arbitrary app referral fields or provider query values to the APK.
  const out = new URL(url.origin + "/");
  out.searchParams.set("trackid", id);
  out.searchParams.set("format", url.searchParams.get("format"));
  return out.toString();
}
async function boundedJson(response) {
  if (!response?.ok || !response.headers?.get("content-type")?.toLowerCase().startsWith("application/json")
      || Number(response.headers.get("content-length")) > MAX_BYTES || !response.body?.getReader) throw fail();
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0, body = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_BYTES) throw fail();
      body += decoder.decode(value, { stream: true });
    }
    return JSON.parse(body + decoder.decode());
  } finally {
    await reader.cancel().catch(() => {});
  }
}
function parseRows(payload, { mode, language, today, privateClientId }) {
  if (payload?.headers?.status !== "success" || payload?.headers?.code !== 0
      || !Array.isArray(payload.results) || payload.results.length > MAX_ROWS) throw fail();
  const output = [];
  const seen = new Set();
  for (const row of payload.results) {
    const id = identity(row?.id), artistId = identity(row?.artist_id);
    const title = textValue(row?.name), artist = textValue(row?.artist_name);
    if (!id || !artistId || !title || !artist || seen.has(id)
        || id.includes(privateClientId) || artistId.includes(privateClientId)
        || title.includes(privateClientId) || artist.includes(privateClientId)) continue;
    const sourceUrl = "https://www.jamendo.com/track/" + id;
    if (row.shareurl !== sourceUrl) continue;
    const license = licenseOf(row.license_ccurl);
    const publishedDate = confirmedDate(row.releasedate, today);
    const taggedLanguage = langValue(row.musicinfo?.lang);
    if (!license || (mode === "latest" && !publishedDate) || (language && language !== taggedLanguage)
        || !Number.isInteger(row.duration) || row.duration < 10 || row.duration > 14400) continue;
    const streamUrl = exactStream(row.audio, id, privateClientId);
    if (!streamUrl) continue;
    seen.add(id);
    output.push({
      id, artistId, title, artist, provider: "Jamendo", sourceUrl, streamUrl,
      license: license.name, licenseUrl: license.url,
      attribution: title + " · " + artist + " · Jamendo · " + license.name,
      durationMs: row.duration * 1000,
      publishedDate: publishedDate || null, language: taggedLanguage || null,
      // A stream never grants user downloads, even if the upstream advertises one.
      downloadable: false,
    });
  }
  if (mode === "latest") output.sort((a, b) => b.publishedDate.localeCompare(a.publishedDate));
  return output;
}

export async function fetchVeloraJamendoCatalog({
  env = {}, mode = "latest", language = "", fetcher = globalThis.fetch, today = new Date().toISOString().slice(0, 10),
} = {}) {
  // This module is deliberately not connected to a route or APK. Operators still need to ensure permitted usage.
  const privateClientId = typeof env.JAMENDO_CLIENT_ID === "string" ? env.JAMENDO_CLIENT_ID.trim() : "";
  if (env.VELORA_JAMENDO_CATALOG_ENABLED !== "1" || env.VELORA_JAMENDO_TERMS_APPROVED !== "1"
      || !/^[A-Za-z0-9_-]{8,64}$/.test(privateClientId)) return { status: "disabled", tracks: [] };
  if (!Object.hasOwn(ORDERS, mode) || (language && !langValue(language))) throw new Error("Invalid Jamendo catalog request");
  const url = new URL(API);
  for (const [key, value] of Object.entries({
    client_id: privateClientId, format: "json", limit: MAX_ROWS,
    audioformat: "mp32", type: "single albumtrack", include: "musicinfo",
    ccnc: "false", ccnd: "false", order: ORDERS[mode],
  })) url.searchParams.set(key, String(value));
  if (language) url.searchParams.set("lang", language);
  let tracks;
  try {
    const response = await fetcher(url.toString(), {
      method: "GET", redirect: "error", headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(6_000),
    });
    tracks = parseRows(await boundedJson(response), { mode, language, today, privateClientId });
  } catch {
    // fetch errors can include the full request URL with the private app ID.
    throw fail();
  }
  return {
    status: "candidates",
    label: mode === "latest" ? "Rilisan terbaru di Jamendo" : "Populer minggu ini di Jamendo",
    tracks,
  };
}
