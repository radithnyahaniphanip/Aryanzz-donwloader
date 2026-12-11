import assert from "node:assert/strict";
import {mkdtempSync,readFileSync,rmSync,statSync} from "node:fs";
import {tmpdir} from "node:os";
import path from "node:path";
import {chromium} from "playwright";
import {checkSintelMp3} from "../public/curated-sintel-audio.mjs";

const origin=(process.env.ARYANZZ_PREVIEW_URL||"https://feat-aryanzz-avesa-tools-catalog-20261210-aryanzz-donwloader.aryanz.workers.dev").replace(/\/+$/,"");
const base=new URL(origin);
assert.equal(base.protocol,"https:","The browser QA must use the HTTPS Cloudflare preview.");
const temp=mkdtempSync(path.join(tmpdir(),"aryanzz-v3-browser-"));
const browser=await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
const pageErrors=[];
try{
 const context=await browser.newContext({
  viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,
  acceptDownloads:true,serviceWorkers:"block",reducedMotion:"no-preference"
 });
 const page=await context.newPage();
 page.setDefaultTimeout(30000);
 page.on("pageerror",error=>pageErrors.push(error.message));
 await page.addInitScript(()=>{
  // The app intentionally disables local FFmpeg below 2 GiB reported memory.
  // Exercise the eligible browser path deterministically on the hosted runner.
  try{Object.defineProperty(Navigator.prototype,"deviceMemory",{configurable:true,get:()=>4});}
  catch{try{Object.defineProperty(navigator,"deviceMemory",{configurable:true,value:4});}catch{}}
  window.__aryaDownloads=[];
  const original=HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click=function(){
   if(this.download)window.__aryaDownloads.push({href:this.href,name:this.download});
   return original.call(this);
  };
 });
 await page.goto(origin+"/",{waitUntil:"domcontentloaded",timeout:60000});
 await page.evaluate(()=>window.aryanzzAuthReady);
 const gate=page.locator("#aryAuthGate");
 if(await gate.isVisible().catch(()=>false)){
  await page.locator("#aryAuthClose").click();
  await gate.waitFor({state:"hidden",timeout:10000});
 }
 assert.equal(await page.locator("body").evaluate(el=>el.classList.contains("arya-v3-studio")),true);
 assert.equal(await page.locator('link[href*="arya-v3-studio.css"]').count(),1);
 const initial=await page.evaluate(()=>({
  width:innerWidth,scroll:document.documentElement.scrollWidth,
  background:getComputedStyle(document.body).backgroundImage,
  cssLoaded:!!document.querySelector('link[href*="arya-v3-studio.css"]')?.sheet
 }));
 assert.ok(initial.cssLoaded,"Studio V3 stylesheet must load in Chromium.");
 assert.ok(initial.scroll<=initial.width,"Mobile home must not overflow horizontally.");
 assert.match(initial.background,/radial-gradient/);

 // Exercise every same-origin link rendered on the home screen from the browser itself.
 const links=await page.evaluate(async()=>{
  const items=[...new Map([...document.querySelectorAll("#home a[href]")]
   .map(a=>[a.href,{href:a.href,text:(a.innerText||a.getAttribute("aria-label")||"").trim().replace(/\s+/g," ").slice(0,90)}])).values()];
  const results=[];
  for(const item of items){
   const url=new URL(item.href);
   if(url.origin!==location.origin)continue;
   try{
    const response=await fetch(url.href,{method:"GET",cache:"no-store",credentials:"same-origin",redirect:"follow"});
    const body=await response.clone().text();
    const title=(body.match(/<title[^>]*>([\s\S]*?)<\/title>/i)||[])[1]||"";
    results.push({...item,status:response.status,type:response.headers.get("content-type")||"",bytes:new TextEncoder().encode(body).length,title:title.trim()});
   }catch(error){results.push({...item,error:String(error)});}
  }
  return results;
 });
 assert.ok(links.length>=5,"At least the logo, media notice and four guide links should be present.");
 for(const item of links){
  assert.equal(item.status,200,item.href+" should return HTTP 200 from the browser.");
  assert.match(item.type,/text\/html/i,item.href+" should serve HTML.");
  assert.ok(item.bytes>1000,item.href+" should not be an empty shell.");
  assert.ok(item.title,item.href+" should have a page title.");
 }
console.log("PASS home links:",links.map(x=>new URL(x.href).pathname+" "+x.status).join(", "));

 // Verify every linked standalone page actually loads the shared design layer.
 for(const item of links){
  const pathname=new URL(item.href).pathname;
  if(pathname==="/")continue;
  await page.goto(item.href,{waitUntil:"domcontentloaded",timeout:60000});
  const pageUi=await page.evaluate(()=>({
   pathname:location.pathname,width:innerWidth,scroll:document.documentElement.scrollWidth,
   studio:document.body.classList.contains("arya-v3-studio"),
   css:!!document.querySelector('link[href*="arya-v3-studio.css"]')?.sheet,
   shell:!!document.querySelector(".shell"),
   hero:!!document.querySelector(".shell .hero"),
   music:!!document.querySelector("body>main .music-icon")
  }));
  assert.equal(pageUi.studio,true,pathname+" must use the shared Studio V3 page shell.");
  assert.equal(pageUi.css,true,pathname+" must load the shared Studio V3 stylesheet.");
  assert.ok(pageUi.scroll<=pageUi.width,pathname+" must not overflow horizontally on mobile.");
  if(pathname==="/youtube-app.html")assert.equal(pageUi.music,true,"The music notice must use the Studio V3 card treatment.");
  else assert.ok(pageUi.shell&&pageUi.hero,pathname+" must use the shared guide/download page layout.");
 }
console.log("PASS Studio V3 standalone pages:",links.map(x=>new URL(x.href).pathname).filter(x=>x!=="/").join(", "));

 // Include the two privacy documents in the same visual regression pass.
 for(const pathname of ["/aryanzz-music-privacy.html","/aryanzz-tube-privacy.html"]){
  const response=await page.goto(origin+pathname,{waitUntil:"domcontentloaded",timeout:60000});
  assert.equal(response?.status(),200,pathname+" must return HTTP 200.");
  const privacyUi=await page.evaluate(()=>({
   title:document.title,width:innerWidth,scroll:document.documentElement.scrollWidth,
   studio:document.body.classList.contains("arya-v3-studio"),
   css:!!document.querySelector('link[href*="arya-v3-studio.css"]')?.sheet,
   card:!!document.querySelector("main.wrap .card")
  }));
  assert.equal(privacyUi.studio,true,pathname+" must use Studio V3.");
  assert.equal(privacyUi.css,true,pathname+" must load the shared stylesheet.");
  assert.equal(privacyUi.card,true,pathname+" must render its privacy document card.");
  assert.ok(privacyUi.title,pathname+" must retain its page title.");
  assert.ok(privacyUi.scroll<=privacyUi.width,pathname+" must not overflow on mobile.");
  await page.setViewportSize({width:1280,height:900});
  const desktopPrivacy=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth}));
  assert.ok(desktopPrivacy.scroll<=desktopPrivacy.width,pathname+" must not overflow on desktop.");
  await page.setViewportSize({width:390,height:844});
 }
 console.log("PASS Studio V3 privacy pages: Music and Tube");


 await page.goto(origin+"/",{waitUntil:"domcontentloaded",timeout:60000});
 await page.evaluate(()=>window.aryanzzAuthReady);
 const homeGate=page.locator("#aryAuthGate");
 if(await homeGate.isVisible().catch(()=>false)){
  await page.locator("#aryAuthClose").click();
  await homeGate.waitFor({state:"hidden",timeout:10000});
 }


 // Check the shared workspace navigation and the responsive tool catalogue.
 for(const [key,view] of [["allTools","tools"],["history","library"],["owner","owner"],["profile","profile"],["membership","tool"],["home","home"]]){
  await page.locator('.nav [data-nav="'+key+'"]').click();
  await page.waitForFunction(expected=>document.body.dataset.view===expected,view);
 }
 await page.locator('.nav [data-nav="allTools"]').click();
 const switcher=page.locator(".ary-directory-switcher");
 await switcher.getByRole("button",{name:"Katalog",exact:true}).click();
 const catalog=page.locator("#aryToolCatalog");
 await catalog.waitFor({state:"visible"});
 const readyCatalog=await catalog.locator(".ary-catalog-card").count();
 assert.equal(readyCatalog,56,"Katalog mode should show only the 49 original and 7 extra actions already implemented.");
 const rubric = catalog.locator('.ary-catalog-card[data-catalog-slug="rubrik"][data-catalog-ready="true"]');
 assert.equal(await rubric.count(),1,"The implemented local rubric should appear exactly once.");
 await switcher.getByRole("button",{name:"Ruang kerja",exact:true}).click();
 const counts=await catalog.locator(".ary-catalog-card").evaluateAll(cards=>({
  total:cards.length,ready:cards.filter(card=>card.dataset.catalogReady==="true").length,
  columns:getComputedStyle(document.querySelector(".ary-catalog-list")).gridTemplateColumns.split(" ").length
 }));
 assert.equal(counts.total,109,"Ruang Kerja must contain all 102 source entries plus 7 extras.");
 assert.equal(counts.ready,56,"Only the 49 original and 7 extra actions already implemented may be marked ready.");
 assert.equal(counts.columns,2,"The mobile workspace should use two cover-first columns.");
 assert.equal(await catalog.getByText("Belum tersedia").count()>0,true,"Pending tools must be shown honestly, not marked usable.");
 await catalog.getByRole("searchbox",{name:"Cari di katalog alat"}).fill("Pas Foto");
 const photo= catalog.locator('.ary-catalog-card[data-catalog-slug="pas-foto"]');
 await photo.waitFor({state:"visible"});
 await photo.getByRole("button",{name:/Buka alat: Pas foto siap cetak/}).click();
 await page.locator("#aryDirectoryWork input[type=file]").waitFor({state:"attached"});
 assert.equal(await page.locator("#aryDirectoryWork").isVisible(),true,"Pas Foto must open inside the real workspace.");
 await page.locator('.nav [data-nav="home"]').click();
 await page.setViewportSize({width:1280,height:900});
 await page.waitForTimeout(100);
 const desktop=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,nav:getComputedStyle(document.querySelector(".nav")).position}));
 assert.ok(desktop.scroll<=desktop.width,"Desktop home and workspace must not overflow horizontally.");
 assert.equal(desktop.nav,"fixed","Desktop workspace navigation must stay in its own fixed rail.");
 await page.setViewportSize({width:390,height:844});
 await page.locator("#downloadTitleMode").click();
 await page.locator("#titleSearchType").selectOption("video");
 await page.locator("#titleSearch").fill("Earthrise in 4K spacecraft window reflection clip");
 await page.locator("#titleSearchBtn").click();
 const videoCard=page.locator('.ary-curated-sintel[aria-label="Cuplikan MP4 asli NASA SVS tanpa audio"]');
 await videoCard.waitFor({state:"visible",timeout:30000});
 const videoSelect=videoCard.getByRole("combobox",{name:"Resolusi MP4 asli Earthrise"});
 const videoResults=[];
 const videoProof={
  360:{bytes:813907,width:640,height:360},
  720:{bytes:2536148,width:1280,height:720},
  1080:{bytes:4792191,width:1920,height:1080},
  2160:{bytes:15903698,width:3840,height:2160}
 };
 for(const height of [360,720,1080,2160]){
  await videoSelect.selectOption(String(height));
  const downloadPromise=page.waitForEvent("download",{timeout:120000});
  // Attach the rejection handler before clicking so a timeout always reports
  // the precise requested quality and the site's real status.
  const downloadOutcome=downloadPromise.then(value=>({value}),error=>({error}));
  await videoCard.getByRole("button",{name:"Unduh MP4 asli",exact:true}).click();
  const outcome=await downloadOutcome;
  if(outcome.error){
   const states=await videoCard.getByRole("status").allTextContents();
   throw new Error(height+"p did not reach Chrome download; card status: "+states.join(" / ").slice(0,350),{cause:outcome.error});
  }
  const download=outcome.value;
  assert.equal(await download.failure(),null,"Chrome should accept the "+height+"p MP4 download.");
  const name="earthrise-window-reflection-"+height+"p.mp4";
  assert.equal(download.suggestedFilename(),name);
  const file=path.join(temp,name);
  await download.saveAs(file);
  const bytes=readFileSync(file);
  assert.equal(bytes.length,videoProof[height].bytes,"Saved MP4 must match the exact source byte length.");
  assert.equal(bytes.subarray(4,8).toString("ascii"),"ftyp","Saved file must be an MP4 container.");
  const metadata=await page.evaluate(async()=>{
   const item=window.__aryaDownloads.at(-1);
   if(!item)throw new Error("The Chrome download anchor was not captured.");
   const blob=await (await fetch(item.href)).blob();
   const video=document.createElement("video");video.preload="metadata";video.src=URL.createObjectURL(blob);
   const result=await new Promise((resolve,reject)=>{
    video.onloadedmetadata=()=>resolve({name:item.name,type:blob.type,size:blob.size,duration:video.duration,width:video.videoWidth,height:video.videoHeight});
    video.onerror=()=>reject(new Error("Chrome could not read the downloaded MP4 metadata."));
    setTimeout(()=>reject(new Error("MP4 metadata timed out.")),15000);
   });
   URL.revokeObjectURL(video.src);return result;
  });
  assert.equal(metadata.name,name);assert.equal(metadata.type,"video/mp4");assert.equal(metadata.size,videoProof[height].bytes);
  assert.equal(metadata.width,videoProof[height].width);assert.equal(metadata.height,videoProof[height].height);
  assert.ok(Math.abs(metadata.duration-20.033333)<.1);
  videoResults.push({height,bytes:bytes.length,width:metadata.width,heightPixels:metadata.height});
 }
 assert.deepEqual(videoResults.map(x=>x.height),[360,720,1080,2160]);
 assert.ok(videoResults.every((x,i)=>i===0||x.bytes>videoResults[i-1].bytes),"MP4 source sizes should increase with selected resolution.");
 console.log("PASS Chrome MP4 download:",videoResults);

 // The MP3 source is CC BY 3.0. Each bitrate is converted locally, validated,
 // handed to Chromium's download manager, saved to disk and decoded by Web Audio.
 await page.locator("#downloadTitleMode").click();
 await page.locator("#titleSearchType").selectOption("audio");
 await page.locator("#titleSearch").fill("Sintel trailer audio");
 await page.locator("#titleSearchBtn").click();
 const audioCard=page.locator('.ary-curated-sintel[aria-label="Audio resmi dari Blender Foundation"]');
 await audioCard.waitFor({state:"visible",timeout:30000});
 const rateSelect=audioCard.getByRole("combobox",{name:"Bitrate MP3 Sintel"});
 const audioResults=[];
 for(const rate of [128,192,256,320]){
  await rateSelect.selectOption(String(rate));
  const status=audioCard.getByRole("status");
  const button=audioCard.getByRole("button",{name:"Siapkan dan unduh MP3",exact:true});
  console.log("Chrome MP3 fixture:",{rate,deviceMemory:await page.evaluate(()=>navigator.deviceMemory),disabled:await button.isDisabled()});
  const failure=status.filter({hasText:/berbeda|tidak sesuai|belum tersedia|belum berhasil|habis|gagal|tidak tersedia|tidak valid|tidak selesai|tidak menyelesaikan|tidak memiliki|tidak menyelesaikan/});
  const downloadPromise=Promise.race([
   page.waitForEvent("download",{timeout:120000}),
   failure.waitFor({state:"visible",timeout:120000}).then(async()=>{throw new Error("MP3 conversion failed at "+rate+" kbps: "+await status.innerText());})
  ]);
  await button.click();
  let download;
  try{download=await downloadPromise;}
  catch(error){
   throw new Error(error.message+"; MP3 status: "+await status.innerText());
  }
  assert.equal(await download.failure(),null,"Chrome should accept the "+rate+" kbps MP3 download.");
  const name="sintel_trailer-audio-"+rate+"kbps.mp3";
  assert.equal(download.suggestedFilename(),name);
  const file=path.join(temp,name);
  await download.saveAs(file);
  const bytes=new Uint8Array(readFileSync(file));
  const proof=checkSintelMp3(bytes,rate);
  const decoded=await page.evaluate(async()=>{
   const item=window.__aryaDownloads.at(-1);
   if(!item)throw new Error("The Chrome MP3 download anchor was not captured.");
   const blob=await (await fetch(item.href)).blob();
   const data=new Uint8Array(await blob.arrayBuffer());
   const context=new AudioContext();
   const audio=await context.decodeAudioData(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength));
   const result={name:item.name,type:blob.type,size:blob.size,duration:audio.duration,sampleRate:audio.sampleRate,channels:audio.numberOfChannels};
   await context.close();return result;
  });
  assert.equal(decoded.name,name);assert.equal(decoded.type,"audio/mpeg");assert.equal(decoded.size,bytes.length);
  assert.equal(decoded.channels,2);assert.ok(Math.abs(decoded.duration-52)<.25);
  assert.equal(proof.rate,rate);
  audioResults.push({rate,bytes:bytes.length,duration:proof.duration,decodedDuration:decoded.duration,channels:decoded.channels});
 }
 assert.deepEqual(audioResults.map(x=>x.rate),[128,192,256,320]);
 assert.ok(audioResults.every((x,i)=>i===0||x.bytes>audioResults[i-1].bytes),"MP3 file size should increase with selected bitrate.");
 assert.deepEqual(pageErrors,[],"No uncaught browser errors should occur during homepage, workspace, or download tests.");
 console.log("PASS Chrome MP3 download:",audioResults);
 console.log("PASS all homepage links, mobile/desktop workspaces, 109 catalogue entries and 8 real media downloads.");
}finally{
 await browser.close();
 rmSync(temp,{recursive:true,force:true});
}
