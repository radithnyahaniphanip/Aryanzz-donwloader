import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const downloader = read("../public/downloader.js");
const guides = read("../public/workspace-guides.js");
const guideCss = read("../public/workspace-guides.css");
const home = read("../public/index.html");
const serviceWorker = read("../public/sw.js");
const polish = read("../public/brand-polish.css");
const brandSystem = read("../public/brand-system.css");
const downloaderRefresh = read("../public/arya-downloader-refresh.css");
const toolsWorkspace = read("../public/workspace-tools.js");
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
assert.ok(downloader.includes("const shouldEscalateFast=!stopExtraction&&fast") && downloader.includes("source_unavailable_or_restricted") && downloader.includes("CREATOR_DOWNLOAD_DISABLED") && downloader.includes('expectedPlatform:selectedPlatform,fast:false') && downloader.includes("otomatis mencoba pemeriksaan lengkap"), "Quick Mode automatically escalates to the full provider cascade for eligible links without a playable stream, not restricted links");
const audioResultCss = read("../public/audio-result-clean.css");
assert.ok(
  downloader.includes('selectedPlatform==="spotify"&&info?.embedUrl') &&
  downloader.includes("ary-audio-v2") &&
  downloader.includes("ary-audio-v2-play") &&
  downloader.includes('mountInlinePlayer?.(playHost,info.externalUrl||url.href') &&
  downloader.includes("Spotify diputar melalui pemutar resminya di halaman ini.") &&
  downloader.includes("Spotify tidak menyediakan file MP3 unduhan") &&
  downloader.includes('const isCollection=["playlist","album","show"].includes(info.spotifyType)') &&
  downloader.includes('"♫ Pilih lagu"') &&
  !downloader.slice(downloader.indexOf('if(selectedPlatform==="spotify"&&info?.embedUrl){'),
    downloader.indexOf("const isTikTokResolvedPhotoPost")).includes("downloadSmart"),
  "Spotify links use the official in-page player, collection browsing and no unsupported MP3 extraction"
);
assert.ok(
  audioResultCss.includes("@media(max-width:520px)") &&
  audioResultCss.includes(".ary-audio-v2-head") &&
  audioResultCss.includes(".ary-audio-v2-actions"),
  "Audio inspection card has responsive mobile styling"
);
assert.ok(downloader.includes("preview.controls=true") && downloader.includes('preview.setAttribute("controls","")'), "media preview exposes native playback controls instead of an inert custom player");
assert.ok(search.includes("const requestId=++searchRequestId") && search.includes("if(requestId!==searchRequestId)return;") && !search.includes("recentTitleSearch"), "repeated identical title searches always run a fresh request and stale requests cannot overwrite results");
assert.ok(search.includes("searchResultBelongsTo(item,selected)") && search.includes('selected==="all"&&!hasYoutubeResult') &&
  search.includes('directYoutubeVideoSearch=kind==="video"&&selected==="youtube"') &&
  search.includes('spotifyAudioSearch=kind==="audio"&&selected==="spotify"') &&
  search.includes('if(selected==="all"&&kind==="video"){') &&
  search.includes('if(selected==="all"&&(kind==="video"||kind==="audio"))'),
  "YouTube title search must use the dedicated YouTube index, Spotify audio search must use the official track catalogue, and Smart Search must retain YouTube results when secondary indexes are rate-limited");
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
assert.ok(home.includes('/arya-downloader-refresh.css?v=__ARYANZZ_VERSION__') && serviceWorker.includes('/arya-downloader-refresh.css?v=__ARYANZZ_VERSION__'), "the refined downloader and tools theme is loaded and precached");
assert.ok(downloaderRefresh.includes("#home .v736-platforms") && downloaderRefresh.includes("#home #analyze") && downloaderRefresh.includes("#toolsArea #allTools .v674-tool-grid") && downloaderRefresh.includes("@media(prefers-reduced-motion:reduce)"), "the refined theme covers platform selection, link analysis, bento tools and reduced-motion accessibility");
assert.ok(toolsWorkspace.includes('event.key==="/"&&!editing') && toolsWorkspace.includes('event.key==="Escape"') && toolsWorkspace.includes('card.style.setProperty("--i"') && toolsWorkspace.includes("panelObserver.observe(root"), "tool search shortcuts, staggered reveal and dynamic panel observation remain functional");
assert.ok(serviceWorker.includes('/brand-polish.css?v=__ARYANZZ_VERSION__'), "offline shell precaches downloader polish stylesheet");
assert.ok(polish.includes("#downloadResult #aryOutputName") && polish.includes("min-height:56px") && polish.includes("font-size:16px"), "filename input and result form are enlarged for mobile");
assert.ok(brandSystem.includes("#downloadResult .youtube-result select.field[hidden]") && brandSystem.includes("#downloadResult .youtube-result .label[hidden]"), "hidden audio format and bitrate controls must not be forced visible by broad form CSS");
// Automatic source evidence replaces the ten manual media-type choices.
const kindsScript=read("../public/link-media-kinds.js");
const kindSandbox={window:{},module:{exports:{}},console};
vm.runInNewContext(kindsScript,kindSandbox,{filename:"link-media-kinds.js"});
const kindApi=kindSandbox.window.ARYANZZLinkMediaKinds;
assert.ok(kindApi,"Automatic link media-kind script must initialize in the browser");
const expectedKinds=["auto","video","video-live","video-photo","video-live-photo","video-slide","photo-mode","photo-slide","photo","photo-live","live-replay","audio"];
assert.equal(kindApi.MODES.map(row=>row.id).join(","),expectedKinds.join(","),
 "Recognized post types remain supported even though manual buttons are removed");
assert.equal(kindApi.selected(),"auto");
assert.equal(kindApi.choose("photo").id,"auto","No manual mode may override public-source evidence");
assert.ok(home.indexOf('src="/link-media-kinds.js')<home.indexOf('src="/downloader.js'),
 "Detector must load before downloader");
assert.ok(home.includes('id="linkMediaKinds"')&&home.includes('id="linkMediaKindHelp"')&&home.includes('id="linkMediaKindTitle"'),
 "Single compact source-kind status must be visible in the paste-link panel");
assert.ok(!home.includes('data-link-media-mode='),"Do not present the manual grid of Video/Photo/LIVE buttons");
assert.ok(downloader.includes('mediaKinds?.start(url.href)')&&downloader.includes('mediaKinds.report(evidence)')&&
 downloader.includes('const imageNeedsWait=shouldTryImageExtraction&&(')&&
 downloader.includes('providerSignalsPhotos?await requestImageExtraction():null'),
 "Video+Foto detection uses real parallel video and gallery extraction, not a manual hint");
assert.ok(!downloader.includes('linkKind.photo')&&
 downloader.includes('imageGalleryAction=make("button","tag","▶ Buat video slideshow (tanpa audio sumber)")'),
 "Photo/Slide output uses real gallery and optional slideshow without pretending thumbnails are MP4");
const mixedGalleryPredicate=downloader.match(/const galleryHasAudio=(.*?)\n      if\(!hasVideoFormat\&\&!galleryHasAudio\&\&imageGallery\)/s)?.[1]?.replace(/;\s*$/,"");
assert.ok(mixedGalleryPredicate,"Media with audio plus photo must not return after rendering only its gallery");
const hasGalleryAudio=new Function("info","isYouTube","directMediaSourceAvailable","return "+mixedGalleryPredicate);
assert.equal(hasGalleryAudio({formats:[{mode:"audio",ext:"mp3",downloadUrl:"/api/social-file"}]},false,(_,x)=>x.downloadUrl==="/api/social-file"),true);
assert.equal(hasGalleryAudio({formats:[{mode:"audio",ext:"mp3",url:"https://example.org/some-page"}]},false,()=>false),false);
assert.ok(downloader.includes("if(showGalleryAfterAudio){box.append(imageGallery,imageGalleryNote,imageGalleryAction);}"),
 "Mixed audio shows download controls first but retains its gallery");
const kindCss=read("../public/downloader.css");
assert.ok(kindCss.includes('#linkMediaKinds[data-state="success"]')&&kindCss.includes("#linkMediaKinds .ary-link-kinds-text"),
 "Compact status remains legible on Android");
assert.ok(!kindCss.includes(".ary-link-kinds-options"),"Remove multi-row media type button layout");
const videoFormats=[{mode:"video",downloadUrl:"https://example.org/actual.mp4"}];
assert.equal(kindApi.classify({info:{formats:videoFormats},photos:2}).id,"video-photo");
assert.equal(kindApi.classify({info:{formats:videoFormats},photos:0}).id,"video",
 "No video thumbnail may be counted as attached photo");
assert.equal(kindApi.classify({info:{formats:videoFormats,isLive:true},photos:2}).id,"video-live-photo");
assert.equal(kindApi.classify({info:{formats:videoFormats},photos:4}).id,"video-photo");
assert.equal(kindApi.classify({photos:1}).id,"photo");
assert.equal(kindApi.classify({photos:4}).id,"photo-slide");
assert.equal(kindApi.classify({info:{isLiveArchive:true}}).id,"live-replay");
assert.equal(kindApi.classify({info:{formats:[{mode:"audio",downloadUrl:"https://example.org/actual.mp3"}]}}).id,"audio");
assert.equal(kindApi.classify({info:{contentKind:"photo-carousel"},photos:0}).id,"unknown",
 "A carousel claim without images must not be promoted to verified Photo Slide");
const downloaderSource=read("../public/downloader.js");
assert.ok(downloaderSource.includes('engineStatus.hidden=false;engineStatus.style.display="block";') && downloaderSource.includes('engineStatus.hidden=true;engineStatus.style.display="none";engineStatus.textContent="";'), "FFmpeg loading status is shown only while the engine is active and cleared when direct fallback takes over");
assert.ok(downloaderSource.includes('const convertToMp3=mode==="audio"&&outputAudioFormat==="mp3";')
  && !downloaderSource.includes('outputAudioFormat==="mp3"&&String(selected.ext||"").toLowerCase()!=="mp3"'),
  "YouTube browser fallback must honor selected bitrate even when the source is already MP3");
const providerDownload = downloaderSource.slice(downloaderSource.indexOf("async function downloadFile("));
assert.ok(providerDownload.includes('if(mode==="audio"&&requestedAudioFormat==="mp3"){')
  && providerDownload.includes('if(mode==="audio"&&requestedAudioFormat!=="mp3")'),
  "Social-provider native MP3 must not bypass an explicit bitrate conversion");
assert.ok(downloaderSource.includes('directMedia?"Unduh file asli"'),
  "Direct-file UI must still offer the original file rather than silently re-encoding");
console.log("ARYANZZ downloader UI smoke test passed: selected-platform search, adaptive Quick Mode, Spotify embeds, checkout readiness, profile and library polish.");

const earlyInspect = home.match(/<script id="aryanzzEarlyAnalyze">([\s\S]*?)<\/script>/);
assert.ok(earlyInspect && earlyInspect.index < home.indexOf('src="/downloader.js?'),
  "the visible inspection control gets its bootstrap before deferred downloader.js");
const initSource = downloader.slice(downloader.lastIndexOf("  function init()"), downloader.lastIndexOf("})();"));
function inspectFixture() {
  const node = (textContent = "") => {
    const target = new EventTarget();
    target.textContent = textContent;
    target.style = {};
    target.attributes = {};
    target.children = [];
    target.setAttribute = (key,value) => { target.attributes[key]=value; };
    target.append = (...children) => target.children.push(...children);
    target.prepend = (...children) => target.children.unshift(...children);
    target.replaceChildren = (...children) => {target.children=[...children];};
    target.focus = () => {};
    target.querySelectorAll = () => [];
    target.click = () => target.dispatchEvent(new Event("click", { cancelable:true }));
    return target;
  };
  const button = node("Periksa ↗"), input = node(), status = node("ready"), result = node();
  const elements = { analyze:button, url:input, linkMediaKindHelp:status, downloadResult:result };
  input.value = "https://example.test/sample.mp4";
  const controls=[];input.parentElement={before:child=>controls.push(child)};
  const calls = [];
  const sandbox = { document:{ readyState:"loading", getElementById:id=>elements[id] },
    $:id=>elements[id], checkLink:(url, control)=>{calls.push([url.href,control]);return Promise.resolve();},
    make:(_tag,_cls,label)=>node(label), navigator:{}, Event,
    activeDownloadController:null,activeDownloadFfmpeg:null,analysisRunId:0,stopYouTubeLiveMonitor(){},
    platformEntryForUrl:()=>null,platformName:()=>"Direct Media URL",directMediaDescriptorForUrl:()=>({mode:"video"}),
    normalizeMediaInput:raw=>{try{return new URL(raw)}catch{return null}}, refreshBackendStatus(){}, setTimeout:()=>1, clearTimeout(){} };
  const enter = composing => {
    const event = new Event("keydown", { cancelable:true });
    Object.assign(event, { key:"Enter", isComposing:composing });
    input.dispatchEvent(event);
  };
  vm.runInNewContext(earlyInspect[1], sandbox);
  return { button,input,status,result,calls,enter,controls,init:()=>vm.runInNewContext(initSource,sandbox) };
}
for (const action of ["click","enter","ordinary","edited","composing"]) {
  const fixture = inspectFixture();
  if (action === "click" || action === "edited") fixture.button.click();
  if (action === "enter" || action === "composing") fixture.enter(action === "composing");
  if (action === "edited") fixture.input.value = "https://example.test/changed.mp4";
  assert.equal(fixture.calls.length,0);
  if (action === "click" || action === "enter") assert.match(fixture.status.textContent,/Memuat/);
  fixture.init();
  assert.equal(fixture.input.attributes["aria-label"],"Tautan media");
  assert.equal(fixture.controls.length,1);
  assert.equal(fixture.controls[0].children[0].textContent,"Hapus");
  assert.match(fixture.controls[0].children[1].textContent,/File media terdeteksi/);
  assert.equal(fixture.status.textContent,"ready");
  assert.equal(fixture.calls.length, (action === "click" || action === "enter") ? 1 : 0,
    "startup replays a pending, unchanged request once and never auto-checks on ordinary load");
  fixture.button.click();
  assert.equal(fixture.calls.at(-1)[0],fixture.input.value);
  assert.equal(fixture.calls.at(-1)[1],fixture.button);
  assert.equal(fixture.calls.length,(action === "click" || action === "enter") ? 2 : 1);
}

// Editing a URL must invalidate a pending analysis and remove old result controls.
{
  const fixture=inspectFixture();
  fixture.init();
  fixture.button.click();
  fixture.button.disabled=true;
  fixture.result.append("old download");
  fixture.input.value="https://example.test/another.mp4";
  fixture.input.dispatchEvent(new Event("input"));
  assert.equal(fixture.result.hidden,true);
  assert.equal(fixture.result.children.length,0);
  assert.equal(fixture.button.disabled,false);
  fixture.button.click();
  assert.equal(fixture.calls.at(-1)[0],"https://example.test/another.mp4");
}
assert.ok(downloaderSource.includes("if(runId!==analysisRunId)return;\n      mediaKinds?.report"),"A stale failed analysis must not overwrite a newer result");

assert.match(downloaderRefresh, /#home #linkModePanel>\.v674-input-row\{grid-template-columns:minmax\(0,1fr\) 44px auto!important\}/,
  "the permalink row must reserve a clear-button track before any URL is entered");
assert.match(downloaderRefresh, /#home #linkModePanel>\.v674-input-row>#url\{grid-area:1\/1\}/);
assert.match(downloaderRefresh, /#home #linkModePanel>\.v674-input-row>\[data-clear-input="url"\]\{grid-area:1\/2;/);
assert.match(downloaderRefresh, /#home #linkModePanel>\.v674-input-row>#analyze\{grid-area:1\/3\}/,
  "Periksa must stay in column three both before and after clear is revealed");
assert.match(downloaderRefresh, /#home #analyze:hover\{filter:brightness\(1\.1\)\}/,
  "Periksa hover must not move its pointer target");

const officialPhotoSource = vm.runInNewContext([
  downloader.slice(downloader.indexOf("  function safeUrl("),downloader.indexOf("  function platformCatalogEntries(")),
  downloader.slice(downloader.indexOf("  function verifiedTikTokPhotoSource("),downloader.indexOf("  function normalizeMediaInput(")),
  "verifiedTikTokPhotoSource"
].join("\n"),{URL});
assert.equal(officialPhotoSource("https://www.tiktok.com/@sample/photo/7700245304691461383?tracking=1#media"),
  "https://www.tiktok.com/@sample/photo/7700245304691461383");
for(const unverified of [
  "https://vt.tiktok.com/short/", "https://www.tiktok.com/player/v1/7700245304691461383",
  "https://www.tiktok.com/@sample/video/7700245304691461383", "https://www.tiktok.com.evil.test/@sample/photo/7700245304691461383",
  "https://test@www.tiktok.com/@sample/photo/7700245304691461383", "http://www.tiktok.com/@sample/photo/7700245304691461383",
  "https://www.tiktok.com/@sample/photo/not-an-item-id", undefined
]) assert.equal(officialPhotoSource(unverified),null,"Only a verified canonical photo post belongs in the official action: "+unverified);
assert.ok(downloader.includes("verifiedTikTokPhotoSource(info.canonicalUrl)"));
assert.ok(downloader.includes("Foto asli belum dapat diverifikasi. Unduhan foto dan pembuatan slideshow tidak tersedia"));
assert.ok(!downloader.includes("Pastikan tautan Photo Mode dapat dibuka tanpa login"));
