import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {extname} from "node:path";
import {chromium} from "playwright";

const origin="http://127.0.0.1:8266", publicDir=new URL("../public/",import.meta.url);
const type={".html":"text/html; charset=utf-8",".js":"application/javascript; charset=utf-8",".mjs":"application/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".json":"application/json",".svg":"image/svg+xml",".woff2":"font/woff2"};
const browser=await chromium.launch({channel:"chrome",args:["--no-sandbox","--disable-dev-shm-usage"]});
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,reducedMotion:"no-preference",serviceWorkers:"block"});
 try{
  await ctx.route("**/*",async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin!==origin)return route.abort();
   if(u.pathname.startsWith("/api/"))return route.fulfill({json:{ok:true,results:[]}});
   const path=u.pathname==="/"?"index.html":u.pathname.slice(1);
   try{return await route.fulfill({body:readFileSync(new URL(path,publicDir)),contentType:type[extname(path)]||"application/octet-stream"});}
   catch{return route.fulfill({status:404,body:"Missing fixture asset"});}
  });
  const page=await ctx.newPage();
  page.setDefaultTimeout(8000);
  await page.addInitScript(()=>{
   localStorage.setItem("aryanzz:visual-effects:v1","reduced");
   localStorage.setItem("aryanzz.motion.enabled.v3","0");
   localStorage.setItem("aryanzz:tools-motion-style:v1","standard");
   window.coverFrames=[];
   window.addEventListener("animationstart",event=>{
    const name=event.animationName, el=event.target;
    if(!name.startsWith("aryaCover")||!el.matches("#aryToolCatalog .ary-catalog-list>.ary-catalog-card:first-child .ary-tool-cover>svg"))return;
    const run={name,frames:[],done:false};window.coverFrames.push(run);
    const finish=e=>{if(e.target===el&&e.animationName===name){run.done=true;el.removeEventListener("animationend",finish);}};
    el.addEventListener("animationend",finish);
    const sample=()=>{
     const s=getComputedStyle(el);
     run.frames.push({transform:s.transform,opacity:Number(s.opacity),iterations:s.animationIterationCount});
     if(!run.done&&run.frames.length<90)requestAnimationFrame(sample);
    };
    sample();
   });
  });
  await page.goto(origin+"/");
  await page.evaluate(()=>window.aryanzzAuthReady);
  const close=page.locator("#aryAuthClose");
  if(await close.isVisible())await close.tap();
  await page.locator(".nav [data-nav='allTools']").tap();
  const tools=page.locator("#allTools"), cover=tools.locator("#aryToolCatalog .ary-catalog-list>.ary-catalog-card:first-child .ary-tool-cover");
  await cover.waitFor({state:"visible"});
  const gallery=tools.locator("#aryToolCatalog"), controls=tools.locator(".ary-directory-switcher");
  const gallerySearch=gallery.getByRole("searchbox",{name:"Cari di katalog alat"});
  const clearSearch=gallery.getByRole("button",{name:"Bersihkan pencarian"});
  const category=gallery.getByRole("combobox",{name:"Kategori katalog"});
  assert.equal(await tools.locator("#toolGrid").isVisible(),false);
  assert.equal(await gallerySearch.isVisible(),true);
  const first=gallery.locator(".ary-catalog-card").first(), second=gallery.locator(".ary-catalog-card").nth(1);
  for(const width of [360,390,430]){
   await page.setViewportSize({width,height:844});
   const [a,b,layout]=await Promise.all([first.boundingBox(),second.boundingBox(),page.evaluate(()=>({inner:innerWidth,scroll:document.documentElement.scrollWidth}))]);
   assert.ok(a&&b&&Math.abs(a.y-b.y)<2&&a.x<b.x,"Exactly two first cards share a row at "+width);
   assert.ok(layout.scroll<=layout.inner+1,"No document horizontal overflow at "+width+JSON.stringify(layout));
  }
  await page.setViewportSize({width:390,height:844});
  const heading=await tools.locator(".v674-tools-head").boundingBox();
  assert.ok(heading&&heading.height<72,"A compact header leaves room for real tool covers: "+JSON.stringify(heading));
  const kinds=await gallery.locator(".ary-catalog-card:nth-child(-n+4) .ary-tool-cover").evaluateAll(covers=>covers.map(c=>c.dataset.coverKind));
  assert.equal(new Set(kinds).size,4,"The first four covers communicate distinct operations");
  assert.equal(await gallery.locator(".ary-catalog-card:not([data-catalog-ready])").count(),0);
  assert.equal(await gallery.locator('a[href^="http"]').count(),0);
  if(process.env.ARYANZZ_TOOLS_PREVIEW_PATH)await page.screenshot({path:process.env.ARYANZZ_TOOLS_PREVIEW_PATH,animations:"disabled"});
  await category.selectOption("PDF");
  assert.ok(await gallery.locator(".ary-catalog-card[data-catalog-group='PDF']").count()>1);
  assert.equal(await gallery.locator(".ary-catalog-card:not([data-catalog-group='PDF'])").count(),0);
  await gallerySearch.fill("Halaman PDF ke JPG");
  assert.equal(await gallery.locator(".ary-catalog-card").count(),0);
  await gallery.getByRole("checkbox",{name:"Hanya yang siap"}).uncheck();
  const unready=gallery.locator(".ary-catalog-card");
  assert.equal(await unready.count(),1);assert.equal(await unready.getByRole("button").count(),0);
  assert.match(await unready.innerText(),/Belum tersedia/);
  await gallery.getByRole("checkbox",{name:"Hanya yang siap"}).check();
  await clearSearch.tap();assert.equal(await gallerySearch.inputValue(),"");
  await category.selectOption("Serbaguna");
  await gallerySearch.fill("diskon");
  console.log("Search/filter after a pending-card check:",{value:await gallerySearch.inputValue(),category:await category.inputValue(),results:await gallery.locator(".ary-directory-status p").innerText()});
  const discount=gallery.locator(".ary-catalog-card").first();
  await discount.scrollIntoViewIfNeeded();
  const tile=await discount.boundingBox();
  assert.ok(tile);
  await page.touchscreen.tap(tile.x+tile.width/2,tile.y+tile.height/3);
  const form=gallery.locator(".ary-catalog-work");
  await form.getByRole("spinbutton",{name:"Harga awal"}).fill("100000");
  await form.getByRole("spinbutton",{name:"Diskon (%)"}).fill("20");
  await form.getByRole("button",{name:"Jalankan alat"}).tap();
  assert.match(await form.getByRole("status").innerText(),/Bayar: Rp\s*80\.000/);
  await form.getByRole("button",{name:"Tutup alat"}).tap();
  assert.equal(await form.isVisible(),false);
  await gallerySearch.fill("Konversi subtitle");
  await gallery.getByRole("button",{name:"Gunakan di Aryanzz: Konversi subtitle SRT dan VTT"}).tap();
  const subtitleFile="1\r\n00:00:01,250 --> 00:00:03,500\r\nHalo dunia\r\n";
  const expectedVtt="WEBVTT\n\n00:00:01.250 --> 00:00:03.500\nHalo dunia\n";
  await form.locator('input[type="file"]').setInputFiles({name:"sample.srt",mimeType:"text/plain",buffer:Buffer.from(subtitleFile)});
  await page.waitForFunction(()=>document.querySelector('.ary-catalog-work textarea')?.value.includes("Halo dunia"));
  await form.getByRole("button",{name:"Jalankan alat"}).tap();
  assert.equal(await form.getByRole("status").textContent(),expectedVtt);
  const [vttDownload]=await Promise.all([page.waitForEvent("download"),form.getByRole("link",{name:"Unduh subtitle"}).tap()]);
  assert.equal(vttDownload.suggestedFilename(),"subtitle.vtt");
  assert.equal(readFileSync(await vttDownload.path(),"utf8"),expectedVtt);
  await form.getByRole("textbox",{name:"Isi subtitle"}).fill(expectedVtt);
  await form.getByRole("combobox",{name:"Arah"}).selectOption("VTT ke SRT");
  await form.getByRole("button",{name:"Jalankan alat"}).tap();
  const [srtDownload]=await Promise.all([page.waitForEvent("download"),form.getByRole("link",{name:"Unduh subtitle"}).tap()]);
  assert.equal(srtDownload.suggestedFilename(),"subtitle.srt");
  assert.equal(readFileSync(await srtDownload.path(),"utf8"),subtitleFile.replace(/\r\n/g,"\n"));
  await form.getByRole("textbox",{name:"Isi subtitle"}).fill("WEBVTT\n\nbad cue");
  await form.getByRole("button",{name:"Jalankan alat"}).tap();
  assert.match(await form.getByRole("status").textContent(),/tidak valid/);
  assert.equal(await form.getByRole("link",{name:"Unduh subtitle"}).isVisible(),false);
  await form.getByRole("button",{name:"Tutup alat"}).tap();
  await controls.getByRole("button",{name:"Ruang kerja",exact:true}).tap();
  assert.equal(await gallery.isVisible(),false);assert.equal(await tools.locator("#toolGrid").isVisible(),true);
  await controls.getByRole("button",{name:"Katalog",exact:true}).tap();
  assert.equal(await tools.locator("#toolGrid").isVisible(),false);
  await clearSearch.tap();assert.equal(await gallerySearch.inputValue(),"");await category.selectOption("");
  await controls.getByRole("button",{name:"Efek",exact:true}).tap();
  const toggle=tools.locator("#aryaEffectsToggle"), preset=tools.locator("#aryaToolsMotionStyle");
  const readCover=()=>cover.evaluate(node=>{
   const art=node.querySelector("svg"), shade=getComputedStyle(node,"::after"), style=getComputedStyle(art);
   return {shadow:shade.boxShadow,pointerEvents:shade.pointerEvents,animation:style.animationName,
     running:art.getAnimations().filter(a=>a.playState==="running").length,
     pref:document.documentElement.dataset.aryaEffects,generalToggle:document.getElementById("aryMotionToggle")?.checked};
  });
  const run=async name=>{
   await page.waitForFunction(name=>window.coverFrames.some(r=>r.name===name&&r.done),name);
   const frames=await page.evaluate(name=>window.coverFrames.find(r=>r.name===name).frames,name);
   assert.ok(frames.length>=3, name+" captured Chromium animation frames");
   assert.ok(new Set(frames.map(f=>f.transform)).size>=3,name+" changes the visible cover transform");
   assert.ok(new Set(frames.map(f=>f.opacity)).size>=3,name+" changes the visible cover opacity");
   assert.ok(frames.every(f=>f.iterations==="1"),name+" does not loop");
   console.log(name+" advanced over "+frames.length+" real frames");
  };
  let state=await readCover();
  assert.equal(state.pref,"reduced");assert.equal(state.animation,"none");assert.equal(state.shadow,"none");assert.equal(state.generalToggle,false);
  await toggle.tap();
  await run("aryaCoverStandard");
  state=await readCover();
  assert.equal(state.pref,"full");assert.equal(state.generalToggle,true);assert.equal(state.running,0);
  assert.notEqual(state.shadow,"none");assert.equal(state.pointerEvents,"none");
  const standardAccent=state.shadow;
  await preset.selectOption("mythos");
  await run("aryaCoverMythos");
  const mythosAccent=(await readCover()).shadow;
  assert.notEqual(mythosAccent,standardAccent);
  await preset.selectOption("legends");
  await run("aryaCoverLegends");
  assert.notEqual((await readCover()).shadow,mythosAccent);
  await toggle.tap();
  state=await readCover();
  assert.equal(state.pref,"reduced");assert.equal(state.generalToggle,false);assert.equal(state.animation,"none");assert.equal(state.shadow,"none");
  await page.emulateMedia({reducedMotion:"reduce"});
  const before=await page.evaluate(()=>window.coverFrames.length);
  await toggle.tap();
  await preset.selectOption("mythos");
  state=await readCover();
  assert.equal(state.pref,"reduced");assert.equal(state.generalToggle,true);assert.equal(state.animation,"none");assert.equal(state.shadow,"none");assert.equal(state.running,0);
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  assert.equal(await page.evaluate(()=>window.coverFrames.length),before);
  console.log("PASS Menu Alat: default gallery, 2 columns at 360/390/430, no horizontal overflow, working filter, real card tap, pending guard, workspaces and visible effects.");
 }finally{await ctx.close();}
}finally{await browser.close();}
