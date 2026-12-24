import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {extname} from "node:path";
import {chromium} from "playwright";

const origin="http://127.0.0.1:8266", publicDir=new URL("../public/",import.meta.url);
const clip="https://www.tiktok.com/@owned-fixture/video/1234567890123456789";
const type={".html":"text/html; charset=utf-8",".js":"application/javascript; charset=utf-8",".mjs":"application/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".json":"application/json",".svg":"image/svg+xml",".woff2":"font/woff2"};
const browser=await chromium.launch({channel:"chrome",args:["--no-sandbox","--disable-dev-shm-usage"]});
try{
 for(const reducedMotion of ["no-preference","reduce"]){
  const ctx=await browser.newContext({viewport:{width:393,height:852},deviceScaleFactor:2,isMobile:true,hasTouch:true,reducedMotion,serviceWorkers:"block"});
  try{
   const api=[];
   await ctx.route("**/*",async route=>{
    const req=route.request(),u=new URL(req.url());
    if(u.origin!==origin)return route.abort();
    if(u.pathname.startsWith("/api/")){
     api.push([u.pathname,req.method()]);
     const json=u.pathname==="/api/platform/info"
      ?{ok:true,platform:"tiktok",title:"Authorized format fixture",formats:[{height:720,mode:"video",ext:"mp4",downloadUrl:origin+"/api/social-file?fixture=1"}]}
      :{ok:true,results:[]};
     return route.fulfill({json});
    }
    const path=u.pathname==="/"||u.pathname.startsWith("/tools")?"index.html":u.pathname.slice(1);
    try{return await route.fulfill({body:readFileSync(new URL(path,publicDir)),contentType:type[extname(path)]||"application/octet-stream"});}
    catch{return route.fulfill({status:404,body:"Missing fixture asset"});}
   });
   const page=await ctx.newPage();
   page.setDefaultTimeout(7000);
   await page.addInitScript(()=>{
    window.aryaFrames=[];
    window.addEventListener("animationstart",event=>{
     const name=event.animationName;
     if(!["aryaDownloadTabRail","aryaDownloadModeEnter","aryaShortcutSettle","aryaHomeMarkSettle"].includes(name))return;
     const el=event.target,pseudo=event.pseudoElement||null;
     const run={name,id:el.id||"",pseudo,frames:[],done:false};window.aryaFrames.push(run);
     const sample=()=>{
      const style=getComputedStyle(el,pseudo);
      run.frames.push({transform:style.transform,opacity:Number(style.opacity),duration:style.animationDuration,iterations:style.animationIterationCount});
      if(!run.done&&run.frames.length<70)requestAnimationFrame(sample);
     };
     const finish=e=>{if(e.target===el&&e.pseudoElement===(pseudo||"")&&e.animationName===name){run.done=true;el.removeEventListener("animationend",finish);}};
     el.addEventListener("animationend",finish);
     sample();
    });
   });
   await page.goto(origin+"/");
   await page.evaluate(()=>window.aryanzzAuthReady);
   const close=page.locator("#aryAuthClose");if(await close.isVisible())await close.tap();
   const title=page.locator("#downloadTitleMode"),link=page.locator("#downloadLinkMode"),playlist=page.locator("#downloadPlaylistMode");
   const hero=page.locator("#aryHeroReplay"),url=page.locator("#url");
   const testRail=tab=>tab.evaluate(el=>{const s=getComputedStyle(el,"::after");return {name:s.animationName,color:s.backgroundImage,events:s.pointerEvents};});
   const findRun=async(name,id,pseudo="")=>{
    const spec={name,id,pseudo};
    await page.waitForFunction(({name,id,pseudo})=>window.aryaFrames.some(r=>r.name===name&&(!id||r.id===id)&&r.pseudo===(pseudo||null)&&r.done),spec);
    return page.evaluate(({name,id,pseudo})=>window.aryaFrames.find(r=>r.name===name&&(!id||r.id===id)&&r.pseudo===(pseudo||null)&&r.done),spec);
   };
   const assertFrames=(run,property,duration)=>{
    assert.ok(run.frames.length>=3,run.name+" captures real compositor frames");
    assert.ok(new Set(run.frames.map(k=>k[property])).size>=3,run.name+" visibly advances between actual browser frames");
    assert.equal(run.frames[0].iterations,"1",run.name+" is never a periodic loop");
    assert.equal(run.frames[0].duration,duration);
   };
   await title.tap();
   assert.equal(await title.getAttribute("aria-selected"),"true");
   await page.locator("#titleModePanel").waitFor({state:"visible"});
   const rail=await testRail(title);
   assert.match(rail.color,/gradient/);
   assert.equal(rail.events,"none");
   if(reducedMotion==="reduce"){
    assert.equal(rail.name,"none");
    assert.equal(await hero.isDisabled(),true);
    assert.equal(await page.locator("#titleModePanel").evaluate(el=>getComputedStyle(el).animationName),"none");
    assert.deepEqual(await page.evaluate(()=>window.aryaFrames),[]);
   }else{
    assertFrames(await findRun("aryaDownloadTabRail","downloadTitleMode","::after"),"transform","0.22s");
    assertFrames(await findRun("aryaDownloadModeEnter","titleModePanel"),"opacity","0.18s");
    await playlist.tap();
    assert.equal(await playlist.getAttribute("aria-selected"),"true");
    await page.locator("#playlistModePanel").waitFor({state:"visible"});
    assertFrames(await findRun("aryaDownloadTabRail","downloadPlaylistMode","::after"),"transform","0.22s");
    await page.evaluate(()=>{window.aryaFrames=window.aryaFrames.filter(r=>r.name!=="aryaHomeMarkSettle");});
    await hero.tap();
    assertFrames(await findRun("aryaHomeMarkSettle","aryHeroReplay"),"transform","0.52s");
    await page.locator(".home-shortcuts").scrollIntoViewIfNeeded();
    const shortcuts=page.locator('.home-shortcuts[data-arya-intro-visible="true"]');
    await shortcuts.waitFor({state:"visible"});
    assertFrames(await findRun("aryaShortcutSettle",""),"transform","0.26s");
    await page.waitForFunction(()=>{
     const selectors=["#home>.v674-top","#home>.v89-welcome","#home .v674-download",".home-shortcuts"];
     const names=new Set(["aryaDownloadTabRail","aryaDownloadModeEnter","aryaShortcutSettle","aryaHomeMarkSettle","aryV1WordReveal","aryV1GradientBreathe"]);
     return selectors.every(s=>document.querySelector(s)?.getAnimations({subtree:true}).every(a=>!names.has(a.animationName)||a.playState!=="running"));
    });
    const legacyDecor=await page.evaluate(()=>[
     [document.body,"::before"],[document.querySelector("#home>.v674-top"),"::after"],
     [document.querySelector("#home>.v674-top .v674-logo"),"::before"],
     [document.querySelector("#home>.v89-welcome"),"::before"],
     [document.querySelector("#home .v674-download"),"::before"]
    ].map(([node,pseudo])=>getComputedStyle(node,pseudo).animationName));
    assert.deepEqual(legacyDecor,["none","none","none","none","none"]);
    assert.ok(await shortcuts.locator(".shortcut").first().isEnabled());
    const home=page.locator('[data-nav="home"]').first(),tools=page.locator('[data-nav="allTools"]').first();
    await tools.tap();
    const toggle=page.locator("#aryaEffectsToggle");
    await page.locator("#aryCatalogEffects summary").tap();await toggle.tap();
    assert.match(await toggle.textContent(),/Mode ringan aktif/);
    await home.tap();
    assert.equal(await hero.isDisabled(),true);
    await title.tap();
    assert.equal((await testRail(title)).name,"none");
    assert.equal(await page.locator("#titleModePanel").evaluate(el=>getComputedStyle(el).animationName),"none");
    await tools.tap();await toggle.tap();await home.tap();
    assert.equal(await hero.isEnabled(),true);
   }
   await link.tap();
   await page.locator("#linkModePanel").waitFor({state:"visible"});
   assert.equal(await link.getAttribute("aria-selected"),"true");
   assert.ok(await url.isEditable(),"returning to Link keeps the original input usable");
   // This product deliberately clears older link work when entering Title.
   await url.fill(clip);
   await page.locator("#analyze").tap();
   const result=page.locator("#downloadResult");
   await result.locator("#aryQuality option[value='720']").waitFor({state:"attached"});
   assert.equal(await result.locator("#aryMode").inputValue(),"video");
   assert.equal(await result.getByRole("button",{name:"⬇ Unduh MP4",exact:true}).isEnabled(),true);
   assert.deepEqual(api.filter(([route])=>route==="/api/platform/info"),[["/api/platform/info","POST"]]);
   assert.equal(api.some(([route])=>route.startsWith("/api/apify/")),false);
   console.log("PASS "+reducedMotion+" 393px actual touch: tab visuals, visibility/focus and 720p fixture preflight");
  }finally{await ctx.close();}
 }
}finally{await browser.close();}
