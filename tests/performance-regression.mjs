import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL(path,import.meta.url),"utf8");
const server=read("../src/index.js");
const downloader=read("../public/downloader.js");
const search=read("../public/v674.js");
const network=read("../public/network-mode.js");
const serviceWorker=read("../public/sw.js");
const auth=read("../src/auth.js");
const html=read("../public/index.html");
const inlineTheme=read("../scripts/inline-release-theme.mjs");
const checks=[
 ["Fast link inspection is opt-in at the backend and deep fallback remains available",server.includes('fast:body?.fast===true')&&server.includes('const fast=options.fast===true')&&server.includes('fast?5500:')],
 ["Fast social-link provider success skips slow enrichment, but full mode retains the old fallback",server.includes('if(key==="instagram"&&!fast)')&&server.includes('if(key==="tiktok"&&!isTikTokPhotoRoute){')&&server.includes("if(!fast)await enrichTikTokDuration(normalized,canonicalUrl)")&&server.includes('tikwmFallbackMediaInfo')],
 ["Direct 200-platform link detection stays source-based and rejects cross-platform URLs",html.includes('data-platform="all"')&&downloader.includes('window.aryanzzPlatformForUrl?.(url.href)')&&downloader.includes('if(selectedPlatform!=="all"&&(isDirectFile||detectedKey!==selectedPlatform))')],
 ["Fast inspection is the default with an explicit full-check retry button",downloader.includes('async function checkLink(url, button, options={})')&&downloader.includes('const fast=options.deep!==true')&&downloader.includes('fast?40000:85000,analysisSignal')&&downloader.includes('activeAnalysisController?.abort()')&&downloader.includes('Batalkan pemeriksaan')&&downloader.includes("const imageCheckTimeout=fast?9000")&&downloader.includes("Coba pemeriksaan lengkap")&&downloader.includes('checkLink(url,button,{deep:true,queueSourceUrl})')],
 ["Image link inspection still runs and uses a separate timeout",downloader.includes("imageExtractionPromise")&&downloader.includes("isTikTokPhotoPost")&&downloader.includes("imageCheckTimeout=fast?9000")&&downloader.includes("!fast&&error?.name===\"TimeoutError\"")],
 ["Worker title search runs six independent lookups concurrently and bounds provider waits",server.includes("async function boundedLookup(inputs,task,parallel=6)")&&server.includes("AbortSignal.timeout(4600)")],
 ["Title search skips redundant engines when results already meet relevance threshold",server.includes("const enoughFirstPass=")&&server.includes("const enoughSecondPass=")&&server.includes("enoughFirstPass?[]")&&server.includes("enoughSecondPass?[]")],
 ["YouTube search providers launch concurrently, without eight download probes",server.includes("const [hybridPages,directYoutube,youtubeDataApi]=await Promise.all(")&&server.includes("Promise.all(youtubeTerms.slice(0,2).map(term=>hybridYouTubeSearch(term)))")&&server.includes('freeYouTubeSearchItems(query,youtubeTerms.slice(0,platform==="all"?3:4),platform==="all"?7600:8500)')&&server.includes("youtubeDataApiSearch(query,env,request,8500)")&&!server.includes("const fallbackChecked=await Promise.all(youtubeFallbackCandidates.slice(0,8)")],
 ["Title search never mislabels an unchecked result as a verified download",server.includes("verified:false,downloadable:false,searchOnly:true")&&server.includes("const verificationLimit=0")],
 ["Image title discovery preserves platform filters and signature verification",server.includes("const pending=primaryMediaEngine(env)?[]:targetedAllPlatforms.filter(")&&server.includes("const needsFallback=!primaryMediaEngine(env)&&(")&&server.includes("verifySocialImageSearchResult(item,request.url)")&&server.includes("verifiedImages=(await Promise.all(")],
 ["Network cache writes no longer delay API responses to phones",network.includes("void storeApiCache(key,data,response.status)")&&network.includes("void storeLibrary(body,data)")],
 ["Repeated identical title searches always run a fresh request and stale responses cannot overwrite newer results",search.includes("const requestId=++searchRequestId")&&search.includes("if(requestId!==searchRequestId)return;")&&!search.includes("recentTitleSearch")&&search.includes('const searchTimeoutMs=searchType?.value==="audio"?(selected==="all"?55000:30000):')&&search.includes("const timeoutId=setTimeout(()=>{timedOut=true;controller.abort();},searchTimeoutMs)")],
 ["Offline update downloads have a bounded concurrency of 4 rather than one slow serial request per asset",
   serviceWorker.includes("Math.min(4,totalFiles)")&&serviceWorker.includes("Promise.allSettled(Array.from")&&serviceWorker.includes("response.body.getReader")],
 ["Previously installed versioned static assets load from CacheStorage before reaching the network",
   serviceWorker.includes("versionedAsset=SHELL.includes(u.pathname+u.search)")&&serviceWorker.includes("const cached=await proof?.cache.match(e.request);")&&serviceWorker.includes("if(cached)return cached;")],
 ["Private APIs and HTML remain network-first despite static cache optimization",
   serviceWorker.includes('if(u.pathname.startsWith("/api/"))return;')&&serviceWorker.includes('e.request.mode==="navigate"')&&serviceWorker.includes('new Request(e.request,{cache:"no-store"})')],
 ["Secondary non-critical styles never delay first render while the final Beranda stylesheet stays blocking",
   ["audio-studio.css","media-studio.css","download-queue.css","image-studio.css","membership.css","workspace-tools.css","toolbox-100.css"].every(file=>{
     const escaped=file.replaceAll(".","\\.");
     return new RegExp('<link rel="stylesheet" href="/'+escaped+'\\?[^"]+" media="print" onload="this.media=\\\'all\\\'"').test(html);
   })&&html.includes('<link rel="stylesheet" href="/auth-profile-v1.css?v=__ARYANZZ_VERSION__">')],
 ["Owner and Pustaka styles are embedded at their original cascade position (no deferred dependency)",["owner.css","workspace-library.css"].every(file=>inlineTheme.includes('"'+file+'"')&&html.includes('<link rel="stylesheet" href="/'+file+'?v=__ARYANZZ_VERSION__">'))],
 ["D1 moderation checks are concurrent and enforce account, device and linked device-slot bans",
   auth.includes("const [lockOwner,deviceBanned,lineageBan]=await Promise.all([")&&auth.includes("if(!lockOwner&&!deviceBanned&&!lineageBan)return null;")],
 ["Mobile PWA navigation has a bounded timeout and cached offline-first recovery when a workers.dev request stalls",
   serviceWorker.includes('e.request.mode==="navigate"')&&
   serviceWorker.includes('fallbackAfterMs=installed?6500:12000')&&
   serviceWorker.includes('controller.abort()')&&
   serviceWorker.includes('x-aryanzz-offline-fallback')&&
   serviceWorker.includes('ARYANZZ belum terhubung')],
 ["Private APIs and account requests cannot use stale PWA fallback",
   serviceWorker.indexOf('if(u.pathname.startsWith("/api/"))return;')<serviceWorker.indexOf('fallbackAfterMs=installed?6500:12000')],
 ["All earlier public features retain their endpoints",html.includes('id="platformPicker"')&&html.includes('id="titleSearchBtn"')&&server.includes('async function searchSocial(request,env={})')&&server.includes('async function socialImageSearch(request,env={})')&&server.includes('url.pathname==="/api/image/search"&&request.method==="POST")return socialImageSearch(request,env)')&&server.includes('url.pathname==="/api/social/image-search"&&request.method==="POST")return socialImageSearch(request,env)')]
];
for(const [label,ok] of checks){assert.ok(ok,label);console.log("✔ "+label);}
console.log("ARYANZZ V2 speed optimizations regression checks passed.");
