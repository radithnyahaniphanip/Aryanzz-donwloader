import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {extname} from "node:path";
import {chromium} from "playwright";
const origin="http://127.0.0.1:8266", assets=new URL("../public/",import.meta.url);
const types={".html":"text/html",".js":"application/javascript",".mjs":"application/javascript",".css":"text/css",".json":"application/json",".svg":"image/svg+xml"};
const browser=await chromium.launch({channel:"chrome",args:["--no-sandbox","--disable-dev-shm-usage"]});
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,reducedMotion:"no-preference",serviceWorkers:"block"});
 try{
  await ctx.route("**/*",async route=>{
   const u=new URL(route.request().url());
   if(u.origin!==origin)return route.abort();
   if(u.pathname.startsWith("/api/"))return route.fulfill({json:{ok:true,results:[]}});
   const path=u.pathname==="/"?"index.html":u.pathname.slice(1);
   try{return await route.fulfill({body:readFileSync(new URL(path,assets)),contentType:types[extname(path)]||"application/octet-stream"});}
   catch{return route.fulfill({status:404});}
  });
  const page=await ctx.newPage();page.setDefaultTimeout(10000);
  await page.addInitScript(()=>{
   localStorage.setItem("aryanzz:visual-effects:v1","full");
   localStorage.setItem("aryanzz.motion.enabled.v3","1");
   localStorage.setItem("aryanzz:tools-motion-style:v1","standard");
   window.innerRuns=[];
   window.addEventListener("animationstart",e=>{
    if(!e.animationName.startsWith("aryaInner")||!e.target.matches(".ary-cover-detail,.ary-cover-subject"))return;
    const layer=e.target, scene=layer.closest(".ary-tool-cover")?.dataset.coverScene;
    if(!scene)return;
    const record={scene,part:layer.dataset.coverPart||"",name:e.animationName,frames:[],done:false};
    window.innerRuns.push(record);
    const end=x=>{if(x.target===layer&&x.animationName===e.animationName){record.done=true;layer.removeEventListener("animationend",end);}};
    layer.addEventListener("animationend",end);
    const tick=()=>{
     const s=getComputedStyle(layer);
     record.frames.push({transform:s.transform,opacity:Number(s.opacity),clip:s.clipPath,iterations:s.animationIterationCount});
     if(!record.done&&record.frames.length<84&&layer.isConnected)requestAnimationFrame(tick);
    };
    tick();
   });
  });
  await page.goto(origin+"/");await page.evaluate(()=>window.aryanzzAuthReady);
  const auth=page.locator("#aryAuthClose");if(await auth.isVisible())await auth.tap();
  await page.locator(".nav [data-nav='allTools']").tap();
  const tools=page.locator("#allTools"),gallery=tools.locator("#aryToolCatalog"), search=gallery.getByRole("searchbox",{name:"Cari di katalog alat"});
  const first=gallery.locator(".ary-catalog-card").first();
  const cover=slug=>gallery.locator('.ary-tool-cover[data-cover-scene="'+slug+'"]');
  const run=async(scene,name,part="")=>{
   const q={scene,name,part};
   await page.waitForFunction(({scene,name,part})=>window.innerRuns.some(x=>x.done&&x.scene===scene&&x.name===name&&(!part||x.part===part)),q);
   const frames=await page.evaluate(({scene,name,part})=>window.innerRuns.find(x=>x.done&&x.scene===scene&&x.name===name&&(!part||x.part===part)).frames,q);
   assert.ok(frames.length>=5,scene+" has real Chromium frames");
   assert.ok(new Set(frames.map(f=>[f.transform,f.opacity,f.clip].join("|"))).size>=5,scene+" changes the actual internal artwork");
   assert.ok(frames.every(f=>f.iterations==="1"),scene+" does not loop");
   return frames;
  };
  await first.waitFor({state:"visible"});
  const work=gallery.locator("#aryDirectoryWork");
  const button=scene=>gallery.locator('[data-catalog-slug="'+scene+'"] .ary-catalog-actions>button');
  const closeTool=async()=>{await work.getByRole("button",{name:"Tutup alat",exact:true}).tap();await work.waitFor({state:"hidden"});};
  const count=()=>page.evaluate(()=>window.innerRuns.length);
  const waitIdle=()=>page.waitForTimeout(480);
  const show=async scene=>{await cover(scene).scrollIntoViewIfNeeded();await waitIdle();};
  const tap=async scene=>{await button(scene).tap();await work.waitFor({state:"visible"});};
  await show("kompres-gambar");
  assert.equal(await count(),0,"Opening Menu Alat and showing a cover do not start its animation");
  const route=cover("rute-perjalanan");
  await show("rute-perjalanan");
  assert.equal(await count(),0,"Scrolling to a deep cover does not start its animation");
  assert.equal(await button("rute-perjalanan").innerText(),"","Opening copy is not rendered");
  assert.match(await button("rute-perjalanan").getAttribute("aria-label"),/Buka animasi rute/);

  await tap("kompres-gambar");
  await run("kompres-gambar","aryaInnerSqueeze");
  await closeTool();
  await tap("rute-perjalanan");
  const path=await run("rute-perjalanan","aryaInnerRoute","route-marker");
  const dx=path.map(x=>/matrix\([^,]+,[^,]+,[^,]+,[^,]+,\s*(-?[\d.]+),/.exec(x.transform)).filter(Boolean).map(x=>Number(x[1]));
  assert.ok(dx.some(x=>x>65)&&dx.some(x=>x<18),"Marker travels across the arc");
  const countRoute=()=>page.evaluate(()=>window.innerRuns.filter(x=>x.name==="aryaInnerRoute").length);
  await closeTool();
  const before=await countRoute();
  await show("kompres-gambar");await show("rute-perjalanan");
  assert.equal(await countRoute(),before,"Scrolling out and back is not a repeat press");
  await tap("rute-perjalanan");
  await page.waitForFunction(before=>window.innerRuns.filter(x=>x.name==="aryaInnerRoute"&&x.done).length>before,before);
  await closeTool();

  const find=async(title,slug)=>{
   if(await search.inputValue()){
    await gallery.getByRole("button",{name:"Bersihkan pencarian"}).tap();
    assert.equal(await search.inputValue(),"","Clear resets previous title before the next tool search");
   }
   await search.fill(title);assert.equal(await search.inputValue(),title);
   const old=await count();await show(slug);
   assert.equal(await count(),old,"Searching and showing "+slug+" do not play cover motion");
  };
  await find("gambar JPG ke PDF","jpg-ke-pdf");
  await tap("jpg-ke-pdf");await run("jpg-ke-pdf","aryaInnerPage","pdf-page");await closeTool();
  await find("Ubah ukuran gambar","ubah-ukuran");
  await tap("ubah-ukuran");await run("ubah-ukuran","aryaInnerSqueeze","resize-arrow");await closeTool();
  await find("Rapikan dan validasi JSON","format-json");
  await button("format-json").focus();
  await page.keyboard.press("Enter");await work.waitFor({state:"visible"});
  const code=await run("format-json","aryaInnerCode","code-lines");
  assert.ok(code.some(x=>x.clip!=="none"),"The keyboard activates the same in-cover motion");
  await closeTool();

  const clear=gallery.getByRole("button",{name:"Bersihkan pencarian"});
  if(await clear.isVisible())await clear.tap();
  const ready=gallery.locator(".ary-catalog-card[data-catalog-ready='true']");
  const shape=await ready.evaluateAll(cards=>cards.map(card=>({
   scene:card.querySelector(".ary-tool-cover")?.dataset.coverScene,
   buttonCount:card.querySelectorAll(".ary-catalog-actions>button").length,
   label:card.querySelector(".ary-catalog-actions>button")?.getAttribute("aria-label"),
   text:card.querySelector(".ary-catalog-actions>button")?.textContent
  })));
  assert.equal(shape.length,56);
  assert.equal(new Set(shape.map(x=>x.scene)).size,56);
  assert.ok(shape.every(x=>x.scene&&x.buttonCount===1&&x.label&&x.text===""),"Every ready card exposes one named, copy-free button");
  const switcher=tools.locator(".ary-directory-switcher");
  await switcher.getByRole("button",{name:"Ruang kerja",exact:true}).tap();
  let n=await count();await show("ubah-ukuran");assert.equal(await count(),n);
  await tap("ubah-ukuran");await page.waitForFunction(n=>window.innerRuns.length>n,n);await closeTool();
  await switcher.getByRole("button",{name:"Katalog",exact:true}).tap();

  await switcher.getByRole("button",{name:"Efek",exact:true}).tap();
  const toggle=tools.locator("#aryaEffectsToggle");
  await toggle.tap();
  assert.equal(await page.locator("html").getAttribute("data-arya-effects"),"reduced");
  n=await count();await tap("kompres-gambar");await waitIdle();
  assert.equal(await count(),n,"App reduced setting opens the tool without motion");
  await closeTool();
  await toggle.tap();
  await waitIdle();assert.equal(await count(),n,"Re-enabling effects does not animate an unpressed cover");
  await tap("kompres-gambar");
  await page.locator(".nav [data-nav='home']").tap();
  assert.equal(await page.locator("#toolsArea").isVisible(),false);
  assert.equal(await page.locator("#toolsArea [data-cover-motion]").count(),0,"Leaving clears active animation");
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.locator(".nav [data-nav='allTools']").tap();
  if(await work.isVisible())await closeTool();
  n=await count();await tap("kompres-gambar");await waitIdle();
  assert.equal(await count(),n,"OS reduced-motion overrides stored full setting");
  assert.equal(await gallery.locator("[data-cover-motion]").count(),0);
  console.log("PASS 390px: click and keyboard animate only the chosen ready cover; scrolling is still, a repeated press replays, both reduced settings preserve opening.");
 }finally{await ctx.close();}
}finally{await browser.close();}
