const pageUrl = "https://anichin.ro/renegade-immortal-episode-168";
const headers = {
  accept: "text/html,application/xhtml+xml",
  "user-agent": "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36"
};
const timeout = ms => AbortSignal.timeout(ms);

function snippets(source, label, pattern, limit = 12, radius = 260) {
  const found = [];
  const regex = new RegExp(pattern.source, pattern.flags.includes("g") ? pattern.flags : pattern.flags + "g");
  let match;
  while ((match = regex.exec(source)) && found.length < limit) {
    const start = Math.max(0, match.index - radius);
    const end = Math.min(source.length, match.index + match[0].length + radius);
    found.push({ term: match[0].slice(0, 100), context: source.slice(start, end).replace(/\s+/g, " ") });
  }
  if (found.length) console.log(JSON.stringify({ label, matches: found }));
}

try {
  const response = await fetch(pageUrl, { headers, redirect: "follow", signal: timeout(18000) });
  const html = await response.text();
  console.log(JSON.stringify({
    page: response.url,
    status: response.status,
    bytes: html.length,
    title: html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || ""
  }));
  const scriptUrls = [...html.matchAll(/<script\b[^>]*\bsrc\s*=\s*(["'])(.*?)\1[^>]*>/gi)]
    .map(match => new URL(match[2], response.url).href)
    .filter((url, index, all) => all.indexOf(url) === index)
    .slice(0, 18);
  console.log(JSON.stringify({ scriptUrls }));
  snippets(html, "inline player bootstrap", /(?:as-servers|as-player-loading|admin-ajax|wp-admin|ajaxurl|data-episode)/i, 20, 420);

  const candidates = scriptUrls.filter(url => {
    try { return new URL(url).hostname === new URL(response.url).hostname; }
    catch { return false; }
  }).slice(0, 12);

  for (const url of candidates) {
    try {
      const scriptResponse = await fetch(url, { headers, redirect: "follow", signal: timeout(12000) });
      if (!scriptResponse.ok) {
        console.log(JSON.stringify({ script: url, status: scriptResponse.status }));
        continue;
      }
      const script = await scriptResponse.text();
      snippets(script, url, /(?:as-servers|as-player-loading|admin-ajax|ajaxurl|server|player|embed|iframe|episode)/i, 8, 320);
    } catch (error) {
      console.log(JSON.stringify({ script: url, error: String(error?.message || error) }));
    }
  }
} catch (error) {
  console.log(JSON.stringify({ error: String(error?.message || error) }));
  process.exitCode = 0;
}
