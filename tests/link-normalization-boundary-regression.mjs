import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync(new URL("../public/downloader.js",import.meta.url),"utf8");
const start=source.indexOf("  function normalizeMediaInput(raw)");
const end=source.indexOf("  const DIRECT_MEDIA_TYPES",start);
assert.ok(start>=0&&end>start);
const safeUrl=raw=>{try{const u=new URL(raw);return ["https:","http:"].includes(u.protocol)&&!u.username&&!u.password?u:null;}catch{return null;}};
const platformEntryForUrl=u=>["youtube.com","youtu.be","tiktok.com","instagram.com","facebook.com"].some(d=>u.hostname===d||u.hostname.endsWith("."+d));
const normalize=new Function("safeUrl","platformEntryForUrl",source.slice(start,end)+";return normalizeMediaInput;")(safeUrl,platformEntryForUrl);
for(const [input,host] of [
 ["https://www.youtube.com/watch?v=123","www.youtube.com"],
 ["lihat https://vm.tiktok.com/abc/","vm.tiktok.com"],
 ["www.instagram.com/reel/abc/","www.instagram.com"],
 ["https://youtube.com.evil.example/watch?v=123","youtube.com.evil.example"],
 ["https://youtube.com@evil.example/watch",null],
 ["youtube.com@evil.example/watch",null],
 ["http://youtu.be/abc","youtu.be"]
])assert.equal(normalize(input)?.hostname??null,host,input);
assert.equal(normalize("https://www.youtube.com/watch?v=123&list=456").search,"?v=123&list=456");
assert.equal(normalize("http://youtu.be/abc").protocol,"https:");
console.log("PASS: link boundaries and original query parameters");

const downloadStart=source.indexOf("  async function downloadSelfHostedFile(");
const downloadEnd=source.indexOf("  async function downloadServerMp4(",downloadStart);
assert.ok(downloadStart>=0&&downloadEnd>downloadStart);
const routed=new Function("safeUrl","platformEntryForUrl","platformIdForUrl","location","navigator","safeFilename","downloadStreamToBlob","remember","fetch","downloadTimeoutSignal",source.slice(downloadStart,downloadEnd)+";return downloadSelfHostedFile;");
const requests=[],history=[];
let failure=false;
const download=routed(safeUrl,platformEntryForUrl,u=>u.hostname.includes("youtube")||u.hostname==="youtu.be"?"youtube":u.hostname.includes("tiktok")?"tiktok":"instagram",{origin:"https://aryanzz.test"},{deviceMemory:2},s=>s,
 async (...args)=>{requests.push(args);if(failure)throw Error("upstream failed");},
 (...args)=>history.push(args),()=>{throw Error("non-YouTube must not call a YouTube jobs endpoint");},ms=>AbortSignal.timeout(ms));
const info={providerName:"Self-hosted yt-dlp",providerReady:true,serverMp4Heights:[480,1080],serverMp3Available:true,title:"Licensed test fixture"};
const sourceLink="https://www.tiktok.com/@test/video/1234567890";
for(const height of [480,1080]){
 const name=await download(sourceLink,"video",height,{}, {},{},info);
 assert.equal(name,"Licensed test fixture-"+height+"p.mp4");
 const args=requests.at(-1),url=new URL(args[0]);
 assert.equal(url.pathname,"/api/download");
 assert.equal(url.searchParams.get("url"),sourceLink);
 assert.equal(url.searchParams.get("quality"),String(height));
 assert.equal(args.at(-1).exactHeight,height);
 assert.equal(args.at(-1).serverPrepared,true);
}
for(const bitrate of [128,192,256,320]){
 await download(sourceLink,"audio",0,{}, {},{},info,bitrate);
 const args=requests.at(-1),url=new URL(args[0]);
 assert.equal(url.pathname,"/api/download");
 assert.equal(url.searchParams.get("bitrate"),String(bitrate));
 assert.equal(args.at(-1).exactAudioBitrate,bitrate);
}
await assert.rejects(download(sourceLink,"video",2160,{}, {},{},info),/Backend belum/);
// The same YouTube URL must use the actual backend that supplied formats.
const youtubeSource="https://www.youtube.com/watch?v=fixture0001";
for(const backendInfo of [{...info,backend:"self-hosted-yt-dlp-ffmpeg"},{...info,providerName:"Hybrid",serverBackend:"self-hosted-yt-dlp-ffmpeg"}]){
  await download(youtubeSource,"video",1080,{}, {},{},backendInfo);
  assert.equal(new URL(requests.at(-1)[0]).pathname,"/api/download");
}
await assert.rejects(download(youtubeSource,"video",1080,{}, {},{},{...info,backend:"railway-ytdlp-scrapr-bridge"}),/must not call/);
const previous=history.length;failure=true;
await assert.rejects(download(sourceLink,"audio",0,{}, {},{},info,320),/upstream failed/);
assert.equal(history.length,previous,"A failed server transfer must not create a saved-history entry");
assert.match(source,/!info\.isUpcoming&&!serverPreparedTikTok/);
assert.ok(source.includes('verifyExactMp3Output(new Uint8Array(await blob.arrayBuffer())'));
console.log("PASS: simulated non-YouTube backend routing, exact selections, and no false history on failed transfer");

const timeoutStart=source.indexOf("  function downloadTimeoutSignal(");
const timeoutEnd=source.indexOf("  function stopYouTubeLiveMonitor(",timeoutStart);
assert.ok(timeoutStart>=0&&timeoutEnd>timeoutStart);
const timeoutFactory=new Function("AbortSignal","AbortController","activeDownloadController",source.slice(timeoutStart,timeoutEnd)+";return downloadTimeoutSignal;");
for(const cancelFirst of [true,false]){
  const parent=new AbortController(),deadline=new AbortController();
  const legacy={timeout:()=>deadline.signal}; // No AbortSignal.any (older Chromium)
  const combine=timeoutFactory(legacy,AbortController,parent);
  const signal=combine(50);
  assert.equal(signal.aborted,false);
  const reason=new Error(cancelFirst?"user cancelled":"request timeout");
  (cancelFirst?parent:deadline).abort(reason);
  assert.equal(signal.aborted,true);
  assert.equal(signal.reason,reason);
}
const already=new AbortController();already.abort();
assert.equal(timeoutFactory({timeout:()=>new AbortController().signal},AbortController,already)(50).aborted,true);
assert.match(source,/if\(tikTokVideoId[^\n]+!serverPreparedTikTok[^\n]+info\.code!=="CREATOR_DOWNLOAD_DISABLED"/);
assert.ok(source.includes("const sourceFormats=Array.isArray(info.formats)?info.formats:[];"));
assert.ok(source.includes("verifyTikTokDownloads(sourceFormats)"));
assert.ok(source.includes("embedUrl:player.href,downloadProbeChecked}"));
console.log("PASS: legacy Chromium cancellation and deadline; TikTok embed-only recovery guards (static)");

const workerSource=readFileSync(new URL("../src/index.js",import.meta.url),"utf8");
const routeStart=workerSource.indexOf("async function proxyPlatformDownload(");
const routeEnd=workerSource.indexOf("\nasync function platformStatus(",routeStart);
assert.ok(routeStart>=0&&routeEnd>routeStart);
const routeFactory=new Function("isPlatformLink","parseMediaUrl","platformBackendConfigured","platformBackendOrigin","platformBackendToken","json","fetch",workerSource.slice(routeStart,routeEnd)+";return proxyPlatformDownload;");
const proxyCalls=[];
let responseMode="valid";
const proxy=routeFactory(()=>true,()=>{throw Error("platform link")},()=>true,()=>"https://backend.example",env=>env.PLATFORM_API_TOKEN,(data,status)=>Response.json(data,{status}),async (target,init)=>{
  proxyCalls.push({target,init});
  if(responseMode==="html")return new Response("<html>bad upstream</html>",{headers:{"content-type":"text/html","content-length":"25"}});
  if(responseMode==="partial")return new Response(new Uint8Array([1,2]),{status:206,headers:{"content-type":"video/mp4","content-length":"2","content-range":"bytes 0-1/8"}});
  return new Response(new Uint8Array([1,2,3,4]),{headers:{"content-type":"video/mp4","content-length":"4"}});
});
const testEnv={PLATFORM_API_TOKEN:"unit-test-only"};
const proxyRequest=(extra)=>new Request("https://aryanzz.test/api/download?"+new URLSearchParams({url:sourceLink,...extra}));
for(const invalid of [{mode:"invalid"},{mode:"video",quality:"999"},{mode:"audio",bitrate:"999"}])
  assert.equal((await proxy(proxyRequest(invalid),testEnv)).status,400);
assert.equal(proxyCalls.length,0);
assert.equal((await proxy(proxyRequest({mode:"video",quality:"1080"}),testEnv)).status,200);
assert.equal(proxyCalls.at(-1).init.redirect,"error");
assert.equal(new URL(proxyCalls.at(-1).target).searchParams.get("quality"),"1080");
for(const invalid of ["html","partial"]){
  responseMode=invalid;
  assert.equal((await proxy(proxyRequest({mode:"video",quality:"1080"}),testEnv)).status,502);
}
console.log("PASS: simulated backend identity and invalid media response rejection");

const quick=source.slice(source.indexOf("  function startTikTokAudio("),source.indexOf("  function init() {"));
const startTikTokAudio=new Function(quick+"; return startTikTokAudio;")();
let clicks=0,changes=0;
const audioOption={disabled:false};
const quickMode={value:"video",querySelector:()=>audioOption,dispatchEvent:event=>{assert.equal(event.type,"change");changes++;}};
const quickFormat={value:"m4a"};
const quickStart={disabled:false,click:()=>clicks++};
const quickCancel={hidden:true};
startTikTokAudio(quickMode,quickFormat,quickStart,quickCancel);
assert.equal(quickMode.value,"audio");
assert.equal(quickFormat.value,"mp3");
assert.equal(clicks,1);
assert.equal(changes,1);
quickCancel.hidden=false;
startTikTokAudio(quickMode,quickFormat,quickStart,quickCancel);
quickCancel.hidden=true;
audioOption.disabled=true;
startTikTokAudio(quickMode,quickFormat,quickStart,quickCancel);
assert.equal(clicks,1,"A busy or unavailable download never starts a second request");
assert.match(source,/if\(hasAudioSource&&hasVideoTransfer&&audioFormat\.querySelector/);
assert.match(source,/Sumber belum memberikan file video atau audio yang dapat diputar dan diunduh di Aryanzz/);
assert.doesNotMatch(source,/make\("iframe"|showTikTokOfficialPlayer/);
console.log("PASS TikTok one-tap audio uses the validated download path and refuses busy or unavailable media");

const galleryRace=source.slice(source.indexOf("  function canShowTikTokVideoBeforeGallery("),source.indexOf("  async function checkLink("));
const canShowTikTokVideoBeforeGallery=new Function(galleryRace+";return canShowTikTokVideoBeforeGallery;")();
const verifiedMP4={mode:"video",verified:true,mimeType:"video/mp4",downloadUrl:"/api/download?fixture"};
const shortClip={isShort:true,canonicalVideoId:"1234567890",formats:[verifiedMP4],signalsPhotos:false};
assert.equal(canShowTikTokVideoBeforeGallery(shortClip),true);
for(const x of [
  {isShort:false},{canonicalVideoId:null},{signalsPhotos:true},{formats:[]},
  {formats:[{...verifiedMP4,verified:false}]},
  {formats:[{...verifiedMP4,downloadUrl:null}]},
  {formats:[{...verifiedMP4,mimeType:"text/html"}]}
])assert.equal(canShowTikTokVideoBeforeGallery({...shortClip,...x}),false);
assert.match(source,/isTikTokShortLink&&!quickTikTokVideo/);
console.log("PASS verified TikTok videos do not wait for an unrelated photo probe; photo and unverified cases still wait");
