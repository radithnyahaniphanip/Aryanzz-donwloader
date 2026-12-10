import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {extname} from "node:path";
import {chromium} from "playwright";

const origin="http://127.0.0.1:8266", publicDir=new URL("../public/",import.meta.url);
const type={".html":"text/html; charset=utf-8",".js":"application/javascript; charset=utf-8",".mjs":"application/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".json":"application/json",".svg":"image/svg+xml",".woff2":"font/woff2"};
const browser=await chromium.launch({channel:"chrome",args:["--no-sandbox","--disable-dev-shm-usage"]});
try{
 const ctx=await browser.newContext({viewport:{width:393,height:852},deviceScaleFactor:2,isMobile:true,hasTouch:true,reducedMotion:"no-preference",serviceWorkers:"block"});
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
    if(!name.startsWith("aryaCover")||!el.matches("#toolGrid>.tool:first-child .ary-tool-cover>svg"))return;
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
  const tools=page.locator("#allTools"), cover=tools.locator("#toolGrid>.tool:first-child .ary-tool-cover");
  await cover.waitFor({state:"visible"});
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
  console.log("PASS Menu Alat at 393px: Main effects sync, visible full-mode art motion plus resting accent, both reduced modes suppress it.");
 }finally{await ctx.close();}
}finally{await browser.close();}
