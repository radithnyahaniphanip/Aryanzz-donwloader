import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const downloader = read("../public/downloader.js");
const guides = read("../public/workspace-guides.js");
const guideCss = read("../public/workspace-guides.css");
const home = read("../public/index.html");
const serviceWorker = read("../public/sw.js");
const polish = read("../public/brand-polish.css");
const brandSystem = read("../public/brand-system.css");
const search = read("../public/v674.js");
const catalog = read("../src/platform-catalog.js");
const catalogFallback = read("../public/platform-catalog-fallback.js");
const membership = read("../public/membership-ui.js");
const library = read("../public/workspace-library.js");
const profile = read("../public/v25.js");
const profileCss = read("../public/auth-profile-v1.css");
const libraryCss = read("../public/workspace-library.css");

assert.ok(downloader.includes('outputNameWrap.append(outputName)'), "download filename input remains available");
assert.ok(!downloader.includes("outputNameZoom") && !downloader.includes("ary-output-zoom"), "unused filename zoom and reset controls are removed");
assert.ok(!downloader.includes("Mode otomatis membaca informasi jaringan HP"), "network helper text is removed");
assert.ok(!downloader.includes("Hanya unduh konten milikmu atau yang diizinkan."), "extra disclaimer below filename is removed");
assert.ok(downloader.includes('speedSelect.id="aryDownloadSpeed"'), "download speed selector remains functional");
assert.ok(downloader.includes("const shouldEscalateFast=fast") && downloader.includes('expectedPlatform:selectedPlatform,fast:false') && downloader.includes("otomatis mencoba pemeriksaan lengkap"), "Quick Mode automatically escalates to the full provider cascade for any supported platform without a playable stream");
const audioResultCss = read("../public/audio-result-clean.css");
assert.ok(
  downloader.includes('selectedPlatform==="spotify"&&info?.embedUrl') &&
  downloader.includes("ary-audio-v2") &&
  downloader.includes("ary-audio-v2-play") &&
  downloader.includes('play.href=info.externalUrl||url.href') &&
  downloader.includes("ary-audio-v2-find") &&
  downloader.includes('const download=make("button","tag ary-audio-v2-find","⬇ Download MP3"') &&
  downloader.includes('window.ARYANZZAudioMP3?.downloadSmart?.(') &&
  downloader.includes('ary-audio-v2-status') &&
  !downloader.includes('action.disabled=true;action.title="File MP3 tidak disediakan oleh sumber ini."'),
  "Spotify share links use official playback without fake full-track iframe"
);
assert.ok(
  audioResultCss.includes("@media(max-width:520px)") &&
  audioResultCss.includes(".ary-audio-v2-head") &&
  audioResultCss.includes(".ary-audio-v2-actions"),
  "Audio inspection card has responsive mobile styling"
);
assert.ok(downloader.includes("preview.controls=true") && downloader.includes('preview.setAttribute("controls","")'), "media preview exposes native playback controls instead of an inert custom player");
assert.ok(search.includes("const requestId=++searchRequestId") && search.includes("if(requestId!==searchRequestId)return;") && !search.includes("recentTitleSearch"), "repeated identical title searches always run a fresh request and stale requests cannot overwrite results");
assert.ok(search.includes("searchResultBelongsTo(item,selected)") && search.includes('selected==="all"&&!hasYoutubeResult'), "title-search results stay on the selected platform; YouTube fallback is limited to Smart Search");
assert.ok(catalog.includes('"id":"spotify"') && catalog.includes('const linkOnlyAudio') && catalogFallback.includes('"id":"spotify"') && catalogFallback.includes('"searchModes":["audio"]'), "Spotify is registered for direct share-link analysis rather than title search");
assert.ok(library.includes('"aryanzz.history.v2"') && library.includes('"aryanzz.favorites.v2"') && library.includes('aryanzz:history-updated'), "Pustaka history and favorites use the same storage keys as the Profile counters");
assert.ok(profile.includes('Chrome Android: ketuk ikon pengaturan') && profile.includes('Setelan situs → Lokasi'), "location denial explains how to re-enable Chrome site permissions");
assert.ok(profileCss.includes(".ary-profile2-cover{height:clamp(94px") && libraryCss.includes("#history .ary-library-hero{min-height:132px"), "Profile and Pustaka have compact responsive mobile layouts");
assert.ok(membership.includes('checkoutButton.disabled = false;') && membership.includes('Lihat tagihan sebelumnya →') && membership.includes("Metode pembayaran tersedia, tetapi pembuatan tagihan memerlukan konfigurasi:"), "checkout navigation remains clickable and shows the existing invoice or missing payment prerequisites without creating duplicate charges");
assert.ok(downloader.includes("window.ARYANZZ_PLATFORM_CATALOG_FALLBACK") && downloader.includes("platformEntryForUrl(url)"), "link detection uses the offline catalogue as a fallback when the live catalogue is slow or unavailable");
assert.ok(!downloader.includes("GAGAL — PLATFORM BELUM SIAP"), "a valid pasted link must not fail just because the visual platform picker is still initializing");
assert.ok(!guides.includes("Lihat panduan fitur ini") && !guides.includes("ary-guide-panel-entry"), "contextual guide shortcuts are not injected into Profile or other panels");
assert.ok(!guideCss.includes(".ary-guide-panel-button"), "removed guide shortcut has no remaining visual style");
assert.ok(home.includes('/brand-polish.css?v=__ARYANZZ_VERSION__'), "responsive downloader polish stylesheet is linked");
assert.ok(serviceWorker.includes('/brand-polish.css?v=__ARYANZZ_VERSION__'), "offline shell precaches downloader polish stylesheet");
assert.ok(polish.includes("#downloadResult #aryOutputName") && polish.includes("min-height:56px") && polish.includes("font-size:16px"), "filename input and result form are enlarged for mobile");
assert.ok(brandSystem.includes("#downloadResult .youtube-result select.field[hidden]") && brandSystem.includes("#downloadResult .youtube-result .label[hidden]"), "hidden audio format and bitrate controls must not be forced visible by broad form CSS");
console.log("ARYANZZ downloader UI smoke test passed: selected-platform search, adaptive Quick Mode, Spotify embeds, checkout readiness, profile and library polish.");
