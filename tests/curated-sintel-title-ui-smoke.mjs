import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";

const ui=readFileSync(new URL("../public/v674.js",import.meta.url),"utf8");
const start=ui.indexOf("const CURATED_SINTEL_NAMES"),end=ui.indexOf("const go=async",start);
assert.ok(start>=0&&end>start);
const sandbox={URL,AbortSignal,AbortController,location:{origin:"https://aryanzz.test"}};
const [matches,normalize]=runInNewContext(ui.slice(start,end)+"\n[exactSintelVideo,normalizeSintelManifest]",sandbox);
assert.equal(matches("Sintel — Official Trailer (Blender Foundation)","video","all"),true);
assert.equal(matches("Trailer resmi Sintel","video","all"),true);
for(const [q,type,platform] of [["Sintel","video","all"],["Sintel full movie","video","all"],["Sintel trailer","audio","all"],["Sintel trailer","video","youtube"]])
 assert.equal(matches(q,type,platform),false);
const uid="sintel-official-trailer";
const payload={ok:true,results:[{id:uid,mediaMode:"video",creator:"Blender Foundation",license:"CC BY 3.0",
 licenseUrl:"https://creativecommons.org/licenses/by/3.0/",attributionUrl:"https://durian.blender.org/sharing/",
 sourceUrl:"https://durian.blender.org/download/",originalOnly:true,downloadAuthorized:true,formats:
 [[480,854,4372373],[720,1280,7608204],[1080,1920,14621544]].map(([height,width,bytes])=>({
  height,width,bytes,ext:"mp4",mimeType:"video/mp4",sha256:"0".repeat(64),downloadUrl:"/api/open-video/file?id="+uid+"&height="+height
 }))}]};
assert.deepEqual(Array.from(normalize(payload).keys()),[480,720,1080]);
for(const patch of [{height:360},{mimeType:"video/webm"},{bytes:1},{sha256:"bad"},
 {downloadUrl:"https://wrong.test/api/open-video/file?id=sintel-official-trailer&height=480"},
 {downloadUrl:"/api/open-video/file?id=wrong&height=480"}]){
 const bad=structuredClone(payload);
 Object.assign(bad.results[0].formats[0],patch);
 assert.equal(normalize(bad),null);
}
const [earthMatches,earthNormalize]=runInNewContext(ui.slice(start,end)+"\n[exactEarthriseVideo,normalizeEarthriseManifest]",{...sandbox});
const {searchCuratedVideos:lookupEarthrise}=await import("../src/curated-open-video.js");
const earthPayload=await lookupEarthrise(new Request("https://aryanzz.test/api/open-video/search?q=klip+earthrise+nasa")).json();
assert.equal(earthMatches("Klip Earthrise NASA","video","all"),true);
assert.equal(earthMatches("Earthrise NASA Clip","video","all"),true);
for(const [q,type,platform] of [["Earthrise","video","all"],["Earthrise full movie","video","all"],
 ["Earthrise NASA Clip","audio","all"],["Earthrise NASA Clip","video","youtube"]])
 assert.equal(earthMatches(q,type,platform),false);
assert.deepEqual(Array.from(earthNormalize(earthPayload).keys()),[360,720,1080,2160]);
for(const patch of [{height:180},{height:480},{height:4320},{audioCodec:"aac"},{audioChannels:2},
 {bytes:15903699},{sha256:"1".repeat(64)},{downloadUrl:"https://svs.gsfc.nasa.gov/not-the-pinned-file"}]){
 const bad=structuredClone(earthPayload);
 Object.assign(bad.results[0].formats[0],patch);
 assert.equal(earthNormalize(bad),null);
}
assert.ok(ui.includes("tanpa audio. Bukan film lengkap.")&&ui.includes("Tidak ada dukungan atau afiliasi NASA."));
assert.ok(ui.includes('response.headers.get("x-aryanzz-media-verification")!=="sha256-original"'));
assert.ok(ui.includes('if(digest!==f.sha256)'));
assert.ok(ui.includes('Math.min(99,Math.floor(offset/f.bytes*100))'));
assert.ok(ui.includes('URL.revokeObjectURL(blobUrl)'));
assert.ok(ui.includes('MP4 asli "+f.height+"p diserahkan ke Chrome.'));
console.log("PASS: curated title/video/selected-scope gating, exactly three pinned variants, source/bytes/hash fence, bounded progress and native handoff contract.");

const downloadFile=new URL("/api/open-video/file?id=nasa-earthrise-spacecraft-window-reflection&height=2160",sandbox.location.origin);
function busyResponse({status=503,retry="10",state="curated-busy",url=downloadFile.href}={}){
 const response=new Response("fixture",{status,headers:{
  ...(retry===null?{}:{"Retry-After":retry}),...(state===null?{}:{"X-ARYANZZ-Media-State":state})
 }});
 Object.defineProperty(response,"url",{value:url});
 return response;
}
function retryFixture(responses){
 const calls=[],waits=[],notices=[];
 let scheduled=null;
 const fetchMp4=runInNewContext(ui.slice(start,end)+"\nfetchCuratedOriginalMp4",{
  ...sandbox,fetch:async(href,options)=>{calls.push({href,options});return responses[calls.length-1];},
  setTimeout:(fn,delay)=>{waits.push(delay);scheduled=fn;return 1;},
  clearTimeout:()=>{scheduled=null;}
 });
 const controller=new AbortController();
 return {calls,waits,notices,controller,run:(file=downloadFile)=>fetchMp4(file,controller.signal,s=>notices.push(s)),
  advance:()=>scheduled?.(),scheduled:()=>!!scheduled};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const original=busyResponse({status:200,retry:null,state:null});
const normal=retryFixture([original]);
assert.equal(await normal.run(),original);
assert.equal(normal.calls.length,1);
assert.deepEqual(normal.waits,[]);
const busy=busyResponse();
const recovery=retryFixture([busy,original]);
const recovered=recovery.run();
await tick();
assert.equal(busy.bodyUsed,true,"Busy response must not keep the body open while waiting");
assert.deepEqual(recovery.waits,[10000]);
assert.deepEqual(recovery.notices,[10]);
assert.equal(recovery.calls.length,1,"No request before the retry window");
recovery.advance();
assert.equal(await recovered,original);
assert.deepEqual(recovery.calls.map(x=>x.href),[downloadFile.href,downloadFile.href]);
assert.equal(recovery.calls[1].options.signal,recovery.controller.signal);
assert.equal(recovery.calls[1].options.redirect,"error");
const stillBusy=busyResponse();
const bounded=retryFixture([busyResponse(),stillBusy]);
const exhausted=bounded.run();
await tick();bounded.advance();
assert.equal(await exhausted,stillBusy);
assert.equal(bounded.calls.length,2);
assert.deepEqual(bounded.waits,[10000]);
const cancelled=retryFixture([busyResponse()]);
const abandoned=cancelled.run();
await tick();
assert.equal(cancelled.scheduled(),true);
cancelled.controller.abort();
await assert.rejects(abandoned,{name:"AbortError"});
assert.equal(cancelled.scheduled(),false);
cancelled.advance();
assert.equal(cancelled.calls.length,1,"Cancelled wait must not issue another request");
const preAborted=retryFixture([]);
preAborted.controller.abort();
await assert.rejects(preAborted.run(),{name:"AbortError"});
assert.equal(preAborted.calls.length,0);
for(const partial of [{status:500},{status:404},{status:502},{state:null},{retry:null},{retry:"16"},{retry:"0"},{url:"https://other.test/file"}]){
 const response=busyResponse(partial),unrelated=retryFixture([response]);
 assert.equal(await unrelated.run(),response);
 assert.equal(unrelated.calls.length,1);
 assert.deepEqual(unrelated.waits,[]);
}
const foreign=retryFixture([]);
for(const target of [new URL("https://other.test/api/open-video/file"),new URL("/api/other",sandbox.location.origin)]){
 await assert.rejects(foreign.run(target),/Tautan MP4 asli tidak valid/);
}
assert.equal(foreign.calls.length,0);
console.log("PASS: one cancelled-safe retry only for explicit same-origin MP4 busy response with bounded Retry-After.");

const browserScenarios=[
 {fixture:process.env.ARYANZZ_SINTEL_TEST_FILES, name:"Sintel", query:"Sintel official trailer", invalid:"Sintel full movie",
  card:"Video MP4 resmi dari Blender Foundation", license:"CC BY 3.0", policy:"https://creativecommons.org/licenses/by/3.0/",
  prefix:"sintel_trailer-", heights:["480","720","1080"]},
 {fixture:process.env.ARYANZZ_EARTHRISE_TEST_FILES, name:"Earthrise", query:"Klip Earthrise NASA", invalid:"Earthrise full movie",
  card:"Cuplikan MP4 asli NASA SVS tanpa audio", license:"Domain publik (panduan NASA SVS)", policy:"https://svs.gsfc.nasa.gov/help/",
  prefix:"earthrise-window-reflection-", heights:["360","720","1080","2160"]}
];
for(const scenario of browserScenarios.filter(item=>item.fixture&&process.env.ARYANZZ_TAP_PLAYWRIGHT)){
 const {chromium}=await import(process.env.ARYANZZ_TAP_PLAYWRIGHT);
 const path=await import("node:path"),fs=await import("node:fs"),os=await import("node:os");
 const {createHash}=await import("node:crypto"),{fileURLToPath}=await import("node:url");
 const {searchCuratedVideos}=await import("../src/curated-open-video.js");
 const publicRoot=fileURLToPath(new URL("../public/",import.meta.url));
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"aryanzz-sintel-downloads-"));
 const root="https://fixture.aryanzz.test";
 const actual=(await searchCuratedVideos(new Request(root+"/api/open-video/search?q="+encodeURIComponent(scenario.query))).json()).results[0];
 for(const proof of actual.formats){
  const original=fs.readFileSync(path.join(scenario.fixture,scenario.prefix+proof.height+"p.mp4"));
  assert.equal(original.byteLength,proof.bytes);
  assert.equal(createHash("sha256").update(original).digest("hex"),proof.sha256);
 }
 const browser=await chromium.launch({executablePath:process.env.ARYANZZ_TAP_CHROME||undefined,headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try{
  const context=await browser.newContext({viewport:{width:393,height:852},isMobile:true,hasTouch:true,acceptDownloads:true,serviceWorkers:"block"});
  const page=await context.newPage();
  let curatedSearches=0,failNext=false;
  const requests=[];
  await context.route("**/*",async route=>{
   const url=new URL(route.request().url());
   if(url.hostname!=="fixture.aryanzz.test")return route.abort();
   if(url.pathname==="/api/open-video/search"){
    curatedSearches++;
    return route.fulfill({json:await searchCuratedVideos(new Request(url.href)).json()});
   }
   if(url.pathname==="/api/open-video/file"){
    requests.push(url.pathname+url.search);
    const proof=actual.formats.find(x=>x.downloadUrl===url.pathname+url.search);
    if(!proof||failNext){failNext=false;return route.fulfill({status:502,json:{error:"Synthetic failure"}});}
    const file=path.join(scenario.fixture,scenario.prefix+proof.height+"p.mp4");
    return route.fulfill({path:file,headers:{
     "content-type":"video/mp4","content-length":String(proof.bytes),"x-aryanzz-media-verification":"sha256-original",
     "content-disposition":'attachment; filename="'+path.basename(file)+'"'
    }});
   }
   const file=path.join(publicRoot,url.pathname==="/"?"index.html":url.pathname);
   if(fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
   return route.fulfill({status:200,json:{ok:true,results:[]}});
  });
  await page.goto(root,{waitUntil:"domcontentloaded"});
  await page.evaluate(async()=>{await window.aryanzzAuthReady;});
  if(await page.locator("#aryAuthClose").isVisible())await page.locator("#aryAuthClose").tap();
  await page.locator("#downloadTitleMode").tap();
  await page.locator("#titleSearch").fill(scenario.invalid);
  await page.locator("#titleSearchBtn").tap();
  await page.waitForFunction(()=>!document.getElementById("titleSearchBtn").disabled);
  assert.equal(curatedSearches,0);
  const searchField=page.locator("#titleSearch");
  await searchField.press("End");
  for(let i=0;i<scenario.invalid.length;i++)await searchField.press("Backspace");
  await searchField.fill(scenario.query);
  assert.equal(await searchField.inputValue(),scenario.query);
  await page.locator("#titleSearchBtn").tap();
  const card=page.getByRole("region",{name:scenario.card});
  await card.waitFor({state:"visible"});
  assert.equal(curatedSearches,1);
  assert.equal(requests.length,0,"Showing manifest choices must not fetch bytes");
  assert.equal(await card.getByRole("link",{name:scenario.license}).getAttribute("href"),scenario.policy);
  const select=card.getByRole("combobox",{name:"Resolusi MP4 asli "+scenario.name});
  assert.deepEqual(await select.locator("option").evaluateAll(rows=>rows.map(x=>x.value)),["",...scenario.heights]);
  for(const proof of actual.formats){
   await select.selectOption(String(proof.height));
   const downloadEvent=page.waitForEvent("download");
   await card.getByRole("button",{name:"Unduh MP4 asli"}).tap();
   const download=await downloadEvent;
   assert.equal(await download.failure(),null);
   const name=scenario.prefix+proof.height+"p.mp4";
   assert.equal(download.suggestedFilename(),name);
   const saved=path.join(tmp,name);
   await download.saveAs(saved);
   const bytes=fs.readFileSync(saved);
   assert.equal(bytes.length,proof.bytes);
   assert.equal(createHash("sha256").update(bytes).digest("hex"),proof.sha256);
   console.log("PASS Chromium native saved "+name+" "+bytes.length+" exact bytes");
  }
  assert.deepEqual(requests,actual.formats.map(x=>x.downloadUrl),"Exactly one file request per download");
  assert.equal(page.url(),root+"/","No redirect");
  assert.equal(context.pages().length,1,"No alternate browser tab");
  failNext=true;
  let downloadsAfterFailure=0;page.on("download",()=>downloadsAfterFailure++);
  await select.selectOption(scenario.heights[0]);await card.getByRole("button",{name:"Unduh MP4 asli"}).tap();
  await page.waitForFunction(()=>document.querySelector(".ary-curated-sintel [role=status]")?.textContent.includes("Tidak ada unduhan pengganti"));
  assert.equal(downloadsAfterFailure,0);assert.equal(requests.length,actual.formats.length+1);
  assert.equal(page.url(),root+"/");
  console.log("PASS Chromium native handoff suppresses 502 output without alternate quality or redirect");
 }finally{await browser.close();fs.rmSync(tmp,{recursive:true,force:true});}
}
