import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const worker=read("src/index.js");
const matrix=read("tests/live-platform-matrix.mjs");
const downloader=read("public/downloader.js");
const playlist=read("public/playlist-workspace.js");
assert.ok(worker.includes("snackvideo\\.com|kwai\\.com|kuaishou\\.com|kwai\\.net"),
  "SnackVideo native-page fallback must accept the official Kwai CDN redirect host.");
assert.ok(worker.includes('normalized.providerName="SnackVideo native page fallback"')
  &&worker.includes("mediaPattern=/https?:\\/\\/")
  &&worker.includes("kwai\\.net|snackvideo|kwai-cdn"),
  "SnackVideo fallback must still require a validated public media URL from the official page.");
assert.ok(matrix.includes('youtube:"https://www.youtube.com/watch?v=BaW_jenozKc"')
  &&matrix.includes('spotify:"https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M"')
  &&matrix.includes('row.platform==="youtube"&&sampleLinks.youtube'),
  "The provider matrix must test a known YouTube sample and a public Spotify playlist instead of reporting empty search results as extraction failures.");
assert.ok(downloader.includes('selectedPlatform==="spotify"&&info?.embedUrl')
  &&downloader.includes("Spotify tidak menyediakan file audio untuk diputar atau diunduh langsung")
  &&!playlist.includes('element("iframe"'),
  "Spotify must show an honest in-page unavailable state without promising MP3 extraction.");
console.log("PASS SnackVideo official Kwai CDN redirect, known YouTube extraction sample, and Spotify official embed diagnostics.");
