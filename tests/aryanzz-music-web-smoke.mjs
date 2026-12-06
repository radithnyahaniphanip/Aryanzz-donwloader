import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const html = read("public/music-preview.html");
const css = read("public/music-web.css");
const js = read("public/music-web.js");
const publicGate = read("public/youtube-app.html");
const wrangler = read("wrangler.toml");

for (const id of [
  "searchForm", "searchInput", "searchStatus", "results", "audioPlayer",
  "playButton", "seekBar", "playerPanel", "officialFrame", "lyricsContent",
  "queueList", "localFileInput", "favoriteCount", "playlistCount"
]) {
  assert.ok(html.includes('id="' + id + '"'), "Music web UI must include #" + id);
}

for (const source of [
  "searchAudius", "searchOpenverse", "searchArchive", "searchWikimedia",
  "searchApple", "searchSpotify", "searchYouTube"
]) {
  assert.ok(js.includes("function " + source) || js.includes("async function " + source),
    "Music web UI must provide " + source);
}

assert.ok(html.includes('name="robots" content="noindex,nofollow"'),
  "Music web preview must stay out of public search indexing.");
assert.ok(html.includes("UNLISTED PREVIEW"), "Unlisted preview status must be visible.");
assert.ok(html.includes('id="audioPlayer"'), "A native audio element is required.");
assert.ok(js.includes("https://www.youtube-nocookie.com/embed/"),
  "YouTube must use its official in-page embed.");
assert.ok(js.includes("https://open.spotify.com/embed/"),
  "Spotify must use its official in-page embed.");
assert.ok(js.includes("https://embed.music.apple.com"),
  "Apple Music must use its official in-page embed.");
assert.ok(js.includes("https://lrclib.net/api/"),
  "Lyrics must use the LRCLIB API.");
assert.ok(js.includes("licenseUrl") && js.includes("allowedLicense"),
  "Open-license sources must retain license details.");
assert.ok(!html.includes("source-chip") && !html.includes("source-row"),
  "Provider filters must not be exposed in the Music interface.");
assert.ok(!html.includes("sourceInfoButton") && !html.includes("officialProvider"),
  "Provider labels and source-info controls must not be exposed in the player.");
assert.ok(!js.includes("track.provider") && !js.includes("showSourceInfo"),
  "Provider names must remain internal and must not be rendered in the interface.");
assert.ok(js.includes("safeStreamUrl") && js.includes('raw.startsWith("blob:")'),
  "Local audio selected by the user must be playable.");

for (const forbidden of [
  "googlevideo.com", "signatureCipher", "racyCheckOk",
  "youtubei/v1/player", "window.open("
]) {
  assert.ok(!js.includes(forbidden), "Music web player must not extract or externally launch media: " + forbidden);
}
assert.ok(!/download\s*=/.test(js), "Music web player must not expose a media download action.");

assert.ok(publicGate.includes("Dalam Perbaikan") || publicGate.includes("tahap perbaikan"),
  "The public Music landing must remain gated while release is private.");
assert.ok(wrangler.includes('ARYANZZ_MUSIC_PUBLIC_RELEASE = "false"'),
  "Public Music release must remain disabled until the full release gate is approved.");

for (const cssRule of [".player-dock", ".track-grid", ".player-panel", "prefers-reduced-motion"]) {
  assert.ok(css.includes(cssRule), "Music web UI is missing responsive/accessibility styling: " + cssRule);
}

assert.ok(js.includes("Number(item.duration) > 30") && js.includes("duration > 0 && duration <= 30"),
  "Audius/Openverse results must reject declared preview-length audio.");
assert.ok(js.includes("handlePlaybackFailure") && js.includes("exactPlayableAlternative")
  && js.includes('searchOpenverse(query, "jamendo")')
  && js.includes('searchOpenverse(query, "soundcloud")')
  && js.includes("const nativeAlternative = await findPlayableFallback(track)"),
  "Failed streams and commercial catalogue taps must search exact-title/artist alternatives across the APK's direct-play sources.");
console.log("PASS ARYANZZ Music web preview: multi-source discovery, exact-match full-track fallback, preview rejection, official embeds, direct authorized audio, queue, library, lyrics and private release gate.");
