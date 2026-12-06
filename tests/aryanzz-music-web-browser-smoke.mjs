import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const modulePath = process.env.PLAYWRIGHT_MODULE;
assert.ok(modulePath, "PLAYWRIGHT_MODULE must point to the installed Playwright module.");
const { chromium } = await import(modulePath);
const publicRoot = fileURLToPath(new URL("../public/", import.meta.url));
const wav = makeWav(31);
const server = createServer(async (req, res) => {
  const requestUrl = new URL(req.url || "/", "http://127.0.0.1");
  const pathname = requestUrl.pathname;
  if (pathname === "/api/music/search") {
    res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ results: [{
      id: "spotify-demo-track",
      title: "Demo Spotify Track",
      artist: "Demo Artist",
      url: "https://open.spotify.com/track/1234567890123456789012",
      thumbnail: "https://images.example.com/spotify.jpg"
    }] }));
    return;
  }
  const allowed = new Set(["/music-preview.html", "/music-web.css", "/music-web.js"]);
  if (!allowed.has(pathname)) { res.writeHead(404); res.end("Not found"); return; }
  const file = resolve(publicRoot, pathname.slice(1));
  try {
    const body = await readFile(file);
    const type = pathname.endsWith(".html") ? "text/html; charset=utf-8"
      : pathname.endsWith(".css") ? "text/css; charset=utf-8" : "text/javascript; charset=utf-8";
    res.writeHead(200, { "content-type": type, "cache-control": "no-store" });
    res.end(body);
  } catch { res.writeHead(404); res.end("Not found"); }
});
await new Promise(resolveListen => server.listen(0, "127.0.0.1", resolveListen));
const address = server.address();
const base = "http://127.0.0.1:" + address.port;
const browser = await chromium.launch({ headless: true, args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
page.on("pageerror", error => errors.push(error.message));

const json = (data, headers = {}) => ({
  status: 200,
  contentType: "application/json",
  headers: { "access-control-allow-origin": "*", ...headers },
  body: JSON.stringify(data)
});
await page.route("https://api.audius.co/**", async route => {
  const url = route.request().url();
  if (url.includes("/stream")) {
    if (url.includes("/tracks/qa-track-1/stream")) {
      await route.fulfill({ status: 503, contentType: "text/plain", body: "QA provider outage" });
      return;
    }
    await route.fulfill({ status: 200, contentType: "audio/wav", headers: { "access-control-allow-origin": "*" }, body: wav });
    return;
  }
  const row = (id, title, duration = 31) => ({
    id, title, is_streamable: true, duration,
    user: { name: "Demo Artist", handle: "demo" },
    artwork: { _480x480: "https://images.example.com/cover.jpg" },
    permalink: "/demo/" + id
  });
  const query = new URL(url).searchParams.get("query") || "";
  if (query.toLowerCase().includes("demo apple track demo artist")) {
    await route.fulfill(json({ data: [row("qa-apple-alternative", "Demo Apple Track")] }));
    return;
  }
  await route.fulfill(json({ data: [
    row("qa-track-1", "Demo Track One"),
    row("qa-track-2", "Demo Track Two"),
    row("qa-preview", "Preview Only Audius Track", 30)
  ] }));
});
await page.route("https://discoveryprovider.audius.co/**", route => route.fulfill(json({ data: [] })));
await page.route("https://api.openverse.org/**", route => {
  const query = new URL(route.request().url()).searchParams.get("q") || "";
  const results = [{
    id: "openverse-demo-track",
    title: "Demo Open License Track",
    creator: "Creative Artist",
    url: "https://media.example.com/openverse-demo.wav",
    foreign_landing_url: "https://example.com/openverse/demo",
    thumbnail: "https://images.example.com/openverse.jpg",
    duration: 31,
    license: "by",
    license_version: "4.0",
    license_url: "https://creativecommons.org/licenses/by/4.0/",
    provider: "Openverse"
  }, {
    id: "openverse-noncommercial-track",
    title: "Noncommercial Track Must Be Filtered",
    creator: "Test Artist",
    url: "https://media.example.com/noncommercial.wav",
    foreign_landing_url: "https://example.com/openverse/noncommercial",
    duration: 90,
    license: "by-nc",
    license_url: "https://creativecommons.org/licenses/by-nc/4.0/",
    provider: "Openverse"
  }, {
    id: "openverse-preview-track",
    title: "Preview Only Openverse Track",
    creator: "Test Artist",
    url: "https://media.example.com/openverse-preview.wav",
    foreign_landing_url: "https://example.com/openverse/preview",
    duration: 30,
    license: "by",
    license_url: "https://creativecommons.org/licenses/by/4.0/",
    provider: "Openverse"
  }];
  if (query.toLowerCase().includes("demo track one demo artist")) {
    results.push({
      id: "openverse-fallback-track",
      title: "Demo Track One",
      creator: "Demo Artist",
      url: "https://media.example.com/openverse-fallback.wav",
      foreign_landing_url: "https://example.com/openverse/fallback",
      thumbnail: "https://images.example.com/openverse.jpg",
      duration: 31,
      license: "by",
      license_version: "4.0",
      license_url: "https://creativecommons.org/licenses/by/4.0/",
      provider: "Openverse"
    });
  }
  return route.fulfill(json({ results }));
});
await page.route("https://media.example.com/**", route => route.fulfill({
  status: 200, contentType: "audio/wav", headers: { "access-control-allow-origin": "*" }, body: wav
}));
await page.route("https://itunes.apple.com/search**", route => route.fulfill(json({
  results: [{
    trackId: 1234567890,
    trackName: "Demo Apple Track",
    artistName: "Demo Artist",
    trackViewUrl: "https://music.apple.com/us/album/demo-apple-track/1234567890?i=1234567890",
    artworkUrl100: "https://images.example.com/apple.jpg",
    trackTimeMillis: 180000
  }]
})));
await page.route("https://images.example.com/**", route => route.fulfill({ status: 404, body: "" }));
await page.route("https://embed.music.apple.com/**", route => route.fulfill({
  status: 200, contentType: "text/html", body: "<!doctype html><title>Apple official embed QA</title>"
}));
await page.route("https://open.spotify.com/embed/**", route => route.fulfill({
  status: 200, contentType: "text/html", body: "<!doctype html><title>Spotify official embed QA</title>"
}));
await page.route("https://open.spotify.com/oembed**", route => route.fulfill(json({
  title: "Demo Spotify Playlist",
  author_name: "Demo Curator",
  thumbnail_url: "https://images.example.com/spotify-playlist.jpg"
})));
await page.route("https://archive.org/advancedsearch.php**", route => route.fulfill(json({ response: { docs: [] } })));
await page.route("https://commons.wikimedia.org/**", route => route.fulfill(json({ query: { pages: [] } })));
await page.route("https://lrclib.net/**", route => route.fulfill(json({
  trackName: "Demo Track One",
  artistName: "Demo Artist",
  plainLyrics: "Demo lyric line one\nDemo lyric line two",
  syncedLyrics: "[00:00.00]Demo lyric line one\n[00:01.00]Demo lyric line two"
})));
await page.route("**/api/social/search", route => route.fulfill(json({
  results: [{
    id: "youtube-demo",
    title: "Demo Official Music Video",
    channel: "Demo Channel",
    url: "https://www.youtube.com/watch?v=abcdefghijk",
    thumbnail: "https://images.example.com/youtube.jpg"
  }]
})));
await page.route("https://www.youtube-nocookie.com/**", route => route.fulfill({
  status: 200, contentType: "text/html", body: "<!doctype html><title>Official embed QA</title>"
}));

try {
  await page.goto(base + "/music-preview.html", { waitUntil: "domcontentloaded" });
  assert.match(await page.title(), /ARYANZZ Music/);
  assert.equal(await page.locator('meta[name="robots"]').getAttribute("content"), "noindex,nofollow");
  assert.equal(await page.locator(".source-row").count(), 0, "Provider filters must stay hidden.");
  await page.locator("#searchInput").fill("demo");
  await page.locator("#searchForm button[type=submit]").click();
  await page.waitForFunction(() => document.querySelectorAll("#results .track-card").length > 0, null, { timeout: 30000 }).catch(() => {});
  const firstSearch = await page.evaluate(() => ({
    count: document.querySelectorAll("#results .track-card").length,
    titles: Array.from(document.querySelectorAll("#results .track-info strong")).map(node => node.textContent),
    status: document.querySelector("#searchStatus")?.textContent || ""
  }));
  console.log("ARYANZZ_MUSIC_FIRST_SEARCH_QA", JSON.stringify({ ...firstSearch, pageErrors: errors }));
  assert.ok(firstSearch.count >= 6 && firstSearch.titles.includes("Demo Track One"),
    "Unified search did not return the expected multi-catalogue fixture set: " + JSON.stringify({ ...firstSearch, pageErrors: errors }));
  assert.doesNotMatch(firstSearch.titles.join(" "), /Preview Only/i,
    "Preview-length Audius/Openverse results must not enter the full-track catalogue.");
  const bentoDebug = await page.locator("#results .track-card").first().evaluate(node => ({
    className: node.className,
    gridColumn: getComputedStyle(node).gridColumn,
    stylesheetCount: document.styleSheets.length,
    bentoRulePresent: Array.from(document.styleSheets).some(sheet => {
      try { return Array.from(sheet.cssRules).some(rule => rule.cssText.includes(".track-card.is-featured")); }
      catch { return false; }
    })
  }));
  console.log("ARYANZZ_MUSIC_BENTO_QA", JSON.stringify(bentoDebug));
  assert.ok(bentoDebug.className.includes("is-featured"), "The first Music result should be marked as the Bento feature card.");
  assert.equal(bentoDebug.gridColumn, "span 2",
    "The first Music result should use the wider Bento feature-card layout.");
  await page.locator("#results .track-card").filter({ hasText: "Demo Track One" }).first().locator(".track-actions button").first().click();
  await page.waitForFunction(() => {
    const audio = document.querySelector("#audioPlayer");
    return audio && !audio.paused && audio.currentTime > 0.1
      && audio.currentSrc.includes("openverse-fallback.wav");
  }, null, { timeout: 20000 });
  await page.locator("#loadLyricsButton").click();
  await page.waitForFunction(() => document.querySelectorAll("#lyricsContent .lyric-line").length === 2);
  await page.locator("#panelFavorite").click();
  assert.match(await page.locator("#panelFavorite").textContent(), /Favorit/);
  await page.locator("#closePanel").click();
  await page.locator("#results .track-card").filter({ hasText: "Demo Track Two" }).first().locator(".track-actions button").nth(1).click();
  assert.equal(await page.locator("#queueCount").textContent(), "6", "Playing a search result should queue the current result set.");

  page.on("dialog", dialog => dialog.accept("QA Playlist"));
  await page.locator("#queueButton").click();
  await page.locator("#addPlaylistButton").click();
  assert.equal(await page.locator("#playlistCount").textContent(), "1");
  await page.locator("#closePanel").click();

  await page.locator("#searchInput").fill("demo video");
  await page.locator("#searchForm button[type=submit]").click();
  await page.waitForFunction(() => document.querySelector("#results").textContent.includes("Demo Official Music Video"));
  await page.locator("#results .track-card").filter({ hasText: "Demo Official Music Video" }).locator(".track-actions button").first().click();
  await page.waitForFunction(() => {
    const frame = document.querySelector("#officialFrame");
    return !document.querySelector("#officialPlayer").hidden && frame.src.includes("youtube-nocookie.com/embed/");
  });
  assert.equal(await page.locator("#playButton").isDisabled(), true);
  assert.equal(await page.locator("#volumeBar").isDisabled(), true, "Native volume must be disabled for the YouTube iframe.");
  await page.locator("#closePanel").click();

  await page.locator("#searchInput").fill("demo spotify");
  await page.locator("#searchForm button[type=submit]").click();
  await page.waitForFunction(() => document.querySelector("#results").textContent.includes("Demo Spotify Track"));
  await page.locator("#results .track-card").filter({ hasText: "Demo Spotify Track" }).locator(".track-actions button").first().click();
  await page.waitForFunction(() => document.querySelector("#officialFrame").src.includes("open.spotify.com/embed/track/"));
  assert.equal(await page.locator("#playButton").isDisabled(), true);
  await page.locator("#closePanel").click();

  await page.locator("#searchInput").fill("https://open.spotify.com/playlist/1234567890123456789012");
  await page.locator("#searchForm button[type=submit]").click();
  await page.waitForFunction(() => document.querySelector("#results").textContent.includes("Demo Spotify Playlist"));
  assert.match(await page.locator("#results .track-card").filter({ hasText: "Demo Spotify Playlist" }).locator(".track-info strong").textContent(), /Demo Spotify Playlist/);
  await page.locator("#results .track-card").filter({ hasText: "Demo Spotify Playlist" }).locator(".track-actions button").first().click();
  await page.waitForFunction(() => document.querySelector("#officialFrame").src.includes("open.spotify.com/embed/playlist/"));
  await page.locator("#closePanel").click();

  await page.locator("#searchInput").fill("demo apple");
  await page.locator("#searchForm button[type=submit]").click();
  await page.waitForFunction(() => document.querySelector("#results").textContent.includes("Demo Apple Track"));
  await page.locator("#results .track-card").filter({ hasText: "Demo Apple Track" }).locator(".track-actions button").first().click();
  await page.waitForFunction(() => {
    const audio = document.querySelector("#audioPlayer");
    return audio && !audio.paused && audio.currentSrc.includes("/tracks/qa-apple-alternative/stream");
  }, null, { timeout: 20000 });
  assert.equal(await page.locator("#officialPlayer").isVisible(), false,
    "An exact-title/artist native full-track stream should be preferred over the Apple catalogue embed.");
  await page.locator("#closePanel").click();

  await page.locator("#searchInput").fill("demo open license");
  await page.locator("#searchForm button[type=submit]").click();
  await page.waitForFunction(() => document.querySelector("#results").textContent.includes("Demo Open License Track"));
  assert.match(await page.locator("#results .track-card").filter({ hasText: "Demo Open License Track" }).locator(".track-license").textContent(), /BY 4.0/i);
  assert.doesNotMatch(await page.locator("#results").textContent(), /Noncommercial Track Must Be Filtered/i);
  await page.locator("#results .track-card").filter({ hasText: "Demo Open License Track" }).locator(".track-actions button").first().click();
  await page.waitForFunction(() => {
    const audio = document.querySelector("#audioPlayer");
    return audio && !audio.paused && audio.currentTime > 0.1;
  }, null, { timeout: 12000 });
  await page.locator("#closePanel").click();

  await page.locator(".nav-item[data-view=history]").click();
  assert.ok(await page.locator("#results .track-card").count() >= 1, "Playback history should list recently played audio.");
  assert.equal(await page.locator("#homeHero").isVisible(), false, "Library views should not retain the Home hero.");
  assert.equal(await page.locator("#searchPanel").isVisible(), false, "Library views should not retain the Home search panel.");
  await page.locator(".nav-item[data-view=settings]").click();
  assert.equal(await page.locator("#settingsView").isVisible(), true);
  assert.equal(await page.locator("#resultsArea").isVisible(), false);
  await page.locator("#sleepTimerSelect").selectOption("15");
  assert.match(await page.locator("#sleepTimerStatus").textContent(), /15 menit/);
  await page.locator("#sleepTimerSelect").selectOption("end");
  assert.match(await page.locator("#sleepTimerStatus").textContent(), /berhenti saat lagu langsung selesai/i);
  await page.locator("#sleepTimerSelect").selectOption("off");
  assert.match(await page.locator("#sleepTimerStatus").textContent(), /nonaktif/i);
  await page.locator("#eqPreset").selectOption("bass");
  await page.locator("#eqApplyButton").click();
  await page.waitForFunction(() => document.querySelector("#eqStatus").textContent.includes("Equalizer aktif"), null, { timeout: 10000 });
  await page.locator(".nav-item[data-view=search]").click();
  assert.equal(await page.locator("#settingsView").isVisible(), false);
  assert.equal(await page.locator("#resultsArea").isVisible(), true);
  assert.equal(await page.locator("#homeHero").isVisible(), false);
  assert.equal(await page.locator("#searchPanel").isVisible(), true);
  await page.locator(".nav-item[data-view=discover]").click();
  assert.equal(await page.locator("#homeHero").isVisible(), true, "Beranda should restore the Home hero.");
  await page.locator(".nav-item[data-view=search]").click();

  await page.locator("#localFileInput").setInputFiles({
    name: "local-demo.wav", mimeType: "audio/wav", buffer: wav
  });
  await page.waitForFunction(() => document.querySelector("#dockArtist").textContent.includes("File lokal"));
  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  assert.equal(overflow, false, "Mobile Music preview must not overflow horizontally.");
  const providerLabels = await page.locator(".track-provider,.provider-label,.source-label,.source-chip,[data-provider]").count();
  assert.equal(providerLabels, 0, "Provider names must not be rendered as track/source labels.");
  const artistLabels = await page.locator(".track-info p,#dockArtist,#panelArtist").allTextContents();
  assert.doesNotMatch(artistLabels.join(" "), /Audius|Openverse|Internet Archive|Wikimedia|Apple Music|Spotify|YouTube/i,
    "Provider names must not replace artist names.");
  assert.deepEqual(errors, [], "Music preview should not throw browser-side exceptions.");
  console.log("PASS ARYANZZ Music browser QA: unified catalogue search, full-track preview rejection, exact-title/artist fallback after source failure, direct audio playback, synced lyrics, favorites, history, queue, playlist, official embeds, open-license audio, settings, sleep timer, local audio and mobile layout.");
} finally {
  await browser.close();
  await new Promise(resolveClose => server.close(resolveClose));
}

function makeWav(seconds) {
  const sampleRate = 22050;
  const samples = sampleRate * seconds;
  const dataBytes = samples * 2;
  const buffer = Buffer.alloc(44 + dataBytes);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataBytes, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataBytes, 40);
  for (let i = 0; i < samples; i++) {
    const sample = Math.sin(2 * Math.PI * 440 * i / sampleRate) * 0.12;
    buffer.writeInt16LE(Math.round(sample * 32767), 44 + i * 2);
  }
  return buffer;
}
