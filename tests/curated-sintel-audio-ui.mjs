import assert from "node:assert/strict";
import {isExactSintelAudio,isSintelAudioManifest,checkSintelMp3} from "../public/curated-sintel-audio.mjs";
import {searchCuratedAudio} from "../src/curated-open-audio.js";

const root="https://fixture.aryanzz.test";
const exact="Sintel official trailer audio";
const search=root+"/api/open-audio/search?q="+encodeURIComponent(exact);
const manifest=await searchCuratedAudio(new Request(search)).json();
assert.equal(isExactSintelAudio(exact,"audio","all"),true);
for(const args of [["Sintel","audio","all"],["Sintel official trailer","audio","all"],[exact,"video","all"],[exact,"audio","youtube"]])
 assert.equal(isExactSintelAudio(...args),false);
assert.equal(isSintelAudioManifest(manifest),true);
for(const patch of [{downloadAuthorized:false},{musicCredit:""},{durationSeconds:53}]){
 const bad=structuredClone(manifest);
 Object.assign(bad.results[0],patch);assert.equal(isSintelAudioManifest(bad),false);
}
const bad=structuredClone(manifest);
bad.results[0].formats[0].downloadUrl="https://unverified.example/track.flac";
assert.equal(isSintelAudioManifest(bad),false);
assert.throws(()=>checkSintelMp3(new Uint8Array(5000),320));
console.log("PASS exact audio-only manifest, attribution, no generic file target, and fake MP3 rejection.");

if(process.env.ARYANZZ_SINTEL_AUDIO_TEST_FILES&&process.env.ARYANZZ_TAP_PLAYWRIGHT){
 const {chromium}=await import(process.env.ARYANZZ_TAP_PLAYWRIGHT);
 const path=await import("node:path"),fs=await import("node:fs"),os=await import("node:os");
 const {createHash}=await import("node:crypto"),{fileURLToPath}=await import("node:url");
 const {execFileSync}=await import("node:child_process");
 const publicRoot=fileURLToPath(new URL("../public/",import.meta.url));
 const fixture=process.env.ARYANZZ_SINTEL_AUDIO_TEST_FILES;
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"aryanzz-sintel-native-mp3-"));
 const original=path.join(fixture,"source.flac"),proof=manifest.results[0].formats[0];
 assert.equal(createHash("sha256").update(fs.readFileSync(original)).digest("hex"),proof.sha256);
 const browser=await chromium.launch({executablePath:process.env.ARYANZZ_TAP_CHROME||undefined,headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try{
  const context=await browser.newContext({viewport:{width:393,height:852},isMobile:true,hasTouch:true,acceptDownloads:true,serviceWorkers:"block"});
  const page=await context.newPage();
  page.on("pageerror",error=>console.error("page error",error.message));
  let searchCount=0,fileCount=0,coreCount=0,rejectFile=false;
  await context.route("**/*",async route=>{
   const url=new URL(route.request().url());
   if(url.origin==="https://cdn.jsdelivr.net"&&url.pathname.startsWith("/npm/@ffmpeg/core@0.12.10/dist/esm/")){
    coreCount++;
    const file=path.join(fixture,path.basename(url.pathname));
    return route.fulfill({path:file,headers:{"access-control-allow-origin":"*"}});
   }
   if(url.origin!==root)return route.abort();
   if(url.pathname==="/api/open-audio/search"){
    searchCount++;
    return route.fulfill({json:await searchCuratedAudio(new Request(url.href)).json()});
   }
   if(url.pathname==="/api/open-audio/file"){
    fileCount++;
    if(rejectFile)return route.fulfill({status:429,json:{error:"Synthetic rate limit"}});
    return route.fulfill({path:original,contentType:"audio/flac",headers:{"content-length":String(proof.bytes),
      "x-aryanzz-media-verification":"sha256-original","content-disposition":"attachment; filename=source.flac"}});
   }
   const file=path.join(publicRoot,url.pathname==="/"?"index.html":url.pathname);
   if(fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
   return route.fulfill({status:200,json:{ok:true,results:[]}});
  });
  await page.goto(root,{waitUntil:"domcontentloaded"});
  await page.evaluate(async()=>{await window.aryanzzAuthReady;});
  if(await page.locator("#aryAuthClose").isVisible())await page.locator("#aryAuthClose").tap();
  await page.locator("#downloadTitleMode").tap();
  await page.locator("#titleSearchType").selectOption("audio");
  await page.locator("#titleSearch").fill("Sintel");
  await page.locator("#titleSearchBtn").tap();
  await page.waitForFunction(()=>!document.getElementById("titleSearchBtn").disabled);
  assert.equal(searchCount,0);
  await page.locator("#titleSearch").fill(exact);
  assert.equal(await page.locator("#titleSearch").inputValue(),exact);
  await page.locator("#titleSearchBtn").tap();
  const card=page.getByRole("region",{name:"Audio resmi dari Blender Foundation"});
  await card.waitFor({state:"visible"});
  assert.equal(searchCount,1);assert.equal(coreCount+fileCount,0);
  assert.match(await card.innerText(),/Jan Morgenstern/);
  assert.equal(await card.getByRole("link",{name:"CC BY 3.0"}).getAttribute("href"),"https://creativecommons.org/licenses/by/3.0/");
  rejectFile=true;
  await card.getByRole("button",{name:"Siapkan pemutar FLAC"}).tap();
  await card.getByText("Sumber sedang sibuk. Coba lagi nanti.").waitFor();
  assert.equal(coreCount,0);assert.equal(fileCount,1);
  rejectFile=false;
  await card.getByRole("button",{name:"Siapkan pemutar FLAC"}).tap();
  await card.locator("audio").waitFor({state:"visible",timeout:7000}).catch(async error=>{console.error("FLAC diagnostic",fileCount,await card.getByRole("status").innerText());throw error;});
  assert.equal(await card.locator("audio").evaluate(el=>el.paused),true);
  await card.locator("audio").tap({position:{x:23,y:25}});
  await page.waitForFunction(()=>document.querySelector("section[aria-label='Audio resmi dari Blender Foundation'] audio").currentTime>.1);
  assert.equal(fileCount,2,"Only one successful original transfer after explicit retry");
  console.log("PASS Chromium real FLAC playhead advances in page; no autoplay");
  const rate=card.getByRole("combobox",{name:"Bitrate MP3 Sintel"});
  for(const b of [128,192,256,320]){
   await rate.selectOption(String(b));
   const downloadOrError=Promise.race([page.waitForEvent("download",{timeout:110000}),
    card.getByRole("status").filter({hasText:/berbeda|tidak sesuai|belum tersedia|belum berhasil|habis|gagal|tidak tersedia|tidak valid|tidak selesai|tidak menyelesaikan|tidak memiliki/})
      .waitFor({state:"visible",timeout:110000}).then(async()=>{throw Error(await card.getByRole("status").innerText());})]);
   await card.getByRole("button",{name:"Siapkan dan unduh MP3"}).tap();
   const dl=await downloadOrError;
   assert.equal(await dl.failure(),null);
   const name="sintel_trailer-audio-"+b+"kbps.mp3";
   assert.equal(dl.suggestedFilename(),name);
   const file=path.join(tmp,name);
   await dl.saveAs(file);
   const bytes=fs.readFileSync(file);
   assert.equal(checkSintelMp3(bytes,b).rate,b);
   const probe=JSON.parse(execFileSync("ffprobe",["-v","error","-show_format","-show_streams","-of","json",file]));
   assert.equal(probe.streams[0].codec_name,"mp3");assert.equal(Number(probe.streams[0].bit_rate),b*1000);
   assert.equal(probe.streams[0].channels,2);assert.equal(probe.streams[0].sample_rate,"48000");
   assert.ok(Math.abs(Number(probe.format.duration)-52)<.25);assert.match(probe.format.tags.comment,/encoding changed/);
   execFileSync("ffmpeg",["-v","error","-xerror","-i",file,"-f","null","-"]);
   console.log("PASS Chromium native saved "+name+" "+bytes.length+" bytes, exact CBR, "+probe.format.duration+" s stereo, source/license tags and full FFmpeg decode");
  }
  assert.equal(fileCount,2,"Inline playback and repeated conversions reuse original in page memory");
  assert.equal(page.url(),root+"/");assert.equal(context.pages().length,1);
 }finally{await browser.close();fs.rmSync(tmp,{recursive:true,force:true});}
}
