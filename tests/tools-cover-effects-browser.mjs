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
  const ready=gallery.locator(".ary-catalog-card[data-catalog-ready='true']");
  const details=await ready.evaluateAll(cards=>cards.map(card=>({
   coverText:card.querySelectorAll(".ary-tool-cover svg text,.ary-cover-chip").length,
   material:!!card.querySelector(".ary-cover-material"),
   action:card.querySelector(".ary-catalog-actions>button")?.textContent,
   actionLabel:card.querySelector(".ary-catalog-actions>button")?.getAttribute("aria-label"),
   description:card.querySelector(".ary-catalog-blurb")?.textContent
  })));
  assert.ok(details.length>=52);
  assert.ok(details.every(({coverText,material,action,actionLabel,description})=>
   coverText===0&&material&&action===""&&actionLabel&&description&&description.length<=56));
  assert.equal(await gallery.locator('a[href^="http"]').count(),0);
  if(process.env.ARYANZZ_TOOLS_PREVIEW_PATH)await page.screenshot({path:process.env.ARYANZZ_TOOLS_PREVIEW_PATH,animations:"disabled"});
  await category.selectOption("Motion");
  await gallerySearch.fill("Animasi rute perjalanan");
  const routeReady=gallery.locator(".ary-catalog-card[data-catalog-ready]");
  await routeReady.locator(".ary-tool-cover[data-cover-kind='route']").waitFor({state:"visible"});
  assert.equal(await routeReady.getByRole("button").count(),1);
  assert.match(await routeReady.innerText(),/Gerakkan penanda antara dua kota/);
  await routeReady.getByRole("button").tap();
  const routePanel=gallery.locator("#aryDirectoryWork");
  await routePanel.getByText(/Bukan peta satelit atau jalur penerbangan nyata/).waitFor({state:"visible"});
  await routePanel.getByRole("button",{name:"Tutup alat",exact:true}).tap();
  assert.doesNotMatch(await routeReady.locator(".ary-cover-chip").allTextContents().then(x=>x.join(" ")),/Satelit|MP4/);
  await gallery.getByRole("button",{name:"Bersihkan pencarian"}).tap();
  assert.equal(await gallerySearch.inputValue(),"");
  await gallerySearch.fill("transisi");
  assert.equal(await gallerySearch.inputValue(),"transisi");
  assert.equal(await gallery.locator(".ary-catalog-card").count(),0);
  await gallery.getByRole("checkbox",{name:"Hanya yang siap"}).uncheck();
  const routePlan=gallery.locator(".ary-catalog-card");
  await routePlan.locator(".ary-tool-cover[data-cover-kind='transition']").waitFor({state:"visible"});
  assert.equal(await routePlan.count(),1);
  assert.equal(await routePlan.getByRole("button").count(),0);
  assert.equal(await routePlan.locator(".ary-cover-chip").count(),0,"No capabilities promised for an unimplemented transition tool");
  assert.match(await routePlan.innerText(),/Belum tersedia/);
  await gallery.getByRole("checkbox",{name:"Hanya yang siap"}).check();
  await gallery.getByRole("button",{name:"Bersihkan pencarian"}).tap();
  assert.equal(await gallerySearch.inputValue(),"","Clearing the search control removes the prior Motion term");
  await category.selectOption("PDF");
  const pdfCards=gallery.locator(".ary-catalog-card[data-catalog-group='PDF']");
  await pdfCards.nth(1).waitFor({state:"visible"});
  assert.ok(await pdfCards.count()>1);
  assert.equal(await gallery.locator(".ary-catalog-card:not([data-catalog-group='PDF'])").count(),0);
  await gallerySearch.fill("Halaman PDF ke JPG");
  assert.equal(await gallery.locator(".ary-catalog-card").count(),0);
  await gallery.getByRole("checkbox",{name:"Hanya yang siap"}).uncheck();
  const unready=gallery.locator(".ary-catalog-card");
  assert.equal(await unready.count(),1);assert.equal(await unready.getByRole("button").count(),0);
  assert.match(await unready.innerText(),/Belum tersedia/);
  await gallery.getByRole("checkbox",{name:"Hanya yang siap"}).check();
  await gallery.getByRole("button",{name:"Bersihkan pencarian"}).tap();
  await category.selectOption("Serbaguna");
  await gallerySearch.fill("diskon");
  console.log("Search/filter after a pending-card check:",{value:await gallerySearch.inputValue(),category:await category.inputValue(),results:await gallery.locator(".ary-directory-status p").innerText()});
  const discount=gallery.locator(".ary-catalog-card").first();
  await discount.scrollIntoViewIfNeeded();
  const tile=await discount.boundingBox();
  assert.ok(tile);
  await page.touchscreen.tap(tile.x+tile.width/2,tile.y+tile.height/3);
  const form=gallery.locator(".ary-catalog-work");
  const discountButton=discount.getByRole("button");
  assert.equal(await discountButton.getAttribute("aria-expanded"),"true");
  assert.equal(await discount.getAttribute("data-catalog-selected"),"true");
  await page.waitForFunction(()=>{
   const tile=document.querySelector(".ary-catalog-card[data-catalog-selected='true']");
   if(!tile)return false;
   const style=getComputedStyle(tile);
   return style.borderTopColor==="rgb(255, 173, 99)"&&style.outlineColor==="rgb(255, 173, 99)";
  });
  assert.equal(await discount.evaluate(el=>getComputedStyle(el).borderTopColor),"rgb(255, 173, 99)");
  await form.getByRole("spinbutton",{name:"Harga awal"}).fill("100000");
  await form.getByRole("spinbutton",{name:"Diskon (%)"}).fill("20");
  await form.getByRole("button",{name:"Jalankan alat"}).tap();
  assert.match(await form.getByRole("status").innerText(),/Bayar: Rp\s*80\.000/);
  await form.getByRole("button",{name:"Tutup alat"}).tap();
  assert.equal(await form.isVisible(),false);
  assert.equal(await discountButton.getAttribute("aria-expanded"),"false");
  assert.equal(await discount.getAttribute("data-catalog-selected"),"false");
  // Clear the active search/category before checking the full workspace count.
  await gallery.getByRole("button",{name:"Bersihkan pencarian"}).tap();
  await category.selectOption("");
  await controls.getByRole("button",{name:"Ruang kerja",exact:true}).tap();
  assert.equal(await gallery.isVisible(),true,"Ruang Kerja stays in the shared native 109-entry cover gallery.");
  assert.equal(await tools.locator("#toolGrid").isVisible(),false,"The legacy grid remains hidden in the shared gallery.");
  assert.equal(await gallery.locator(".ary-catalog-card").count(),109,"Ruang Kerja shows all 102 baseline entries plus seven local tools.");
  const art=await gallery.locator(".ary-catalog-card").evaluateAll(cards=>cards.map(card=>{
   const c=card.querySelector(".ary-tool-cover"),svg=c?.querySelector("svg");
   return {slug:card.dataset.catalogSlug,scene:c?.dataset.coverScene,material:c?.dataset.coverMaterial,
    prop:c?.dataset.coverProp,texture:!!c?.querySelector(".ary-cover-material"),
    stage:!!svg?.querySelector('[data-cover-layer="stage"]'),support:!!svg?.querySelector('[data-cover-layer="support"]'),
    subject:!!svg?.querySelector(".ary-cover-subject"),detail:!!svg?.querySelector(".ary-cover-detail"),
    gradient:svg?.querySelector("linearGradient")?.id,text:svg?.querySelectorAll("text").length,
    animations:svg?.getAnimations({subtree:true}).length};
  }));
  assert.equal(art.length,109);
  assert.equal(new Set(art.map(x=>x.scene)).size,109,"Each catalog entry has a distinct scene identity");
  assert.equal(new Set(art.map(x=>x.gradient)).size,109,"Gradient IDs are unique across the rendered gallery");
  assert.ok(new Set(art.map(x=>x.material)).size>=4,"Use category-specific surface materials");
  assert.ok(new Set(art.map(x=>x.prop)).size>=20,"A broad range of semantic operation props is present");
  assert.ok(art.every(x=>x.slug===x.scene&&x.material&&x.prop&&x.texture&&x.stage&&x.support&&x.subject&&x.detail&&x.gradient&&x.text===0&&x.animations===0),"All 109 covers contain layered wordless, idle-static artwork");
  console.log("PASS 109 original miniature cover compositions, distinct materials and operation props");

  await controls.getByRole("button",{name:"Katalog",exact:true}).tap();
  assert.equal(await gallery.isVisible(),true,"Katalog uses the same native gallery with its ready-only filter.");
  assert.equal(await tools.locator("#toolGrid").isVisible(),false);
  assert.equal(await gallery.locator(".ary-catalog-card").count(),56,"Katalog contains only 49 ready baseline tools and seven local tools.");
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
  const pressCover=async name=>{
   assert.equal((await readCover()).animation,"none");
   await first.getByRole("button").tap();
   await form.waitFor({state:"visible"});
   await run(name);
   await form.getByRole("button",{name:"Tutup alat",exact:true}).tap();
   await form.waitFor({state:"hidden"});
   await page.waitForFunction(()=>!document.querySelector("[data-cover-motion]"));
  };
  await toggle.tap();
  await pressCover("aryaCoverStandard");
  state=await readCover();
  assert.equal(state.pref,"full");assert.equal(state.generalToggle,true);assert.equal(state.running,0);
  assert.notEqual(state.shadow,"none");assert.equal(state.pointerEvents,"none");
  const standardAccent=state.shadow;
  await preset.selectOption("mythos");
  await pressCover("aryaCoverMythos");
  const mythosAccent=(await readCover()).shadow;
  assert.notEqual(mythosAccent,standardAccent);
  await preset.selectOption("legends");
  await pressCover("aryaCoverLegends");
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
