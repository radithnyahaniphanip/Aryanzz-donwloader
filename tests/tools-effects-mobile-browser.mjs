import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {extname} from "node:path";

const {chromium}=await import(process.env.ARYANZZ_TAP_PLAYWRIGHT);
const origin="http://127.0.0.1:8265", publicDir=new URL("../public/",import.meta.url);
const clip="https://www.tiktok.com/@owned-fixture/video/1234567890123456789";
const types={".html":"text/html",".js":"application/javascript",".mjs":"application/javascript",".css":"text/css",".json":"application/json",".svg":"image/svg+xml"};
const browser=await chromium.launch({headless:true,executablePath:process.env.ARYANZZ_CHROMIUM_PATH||undefined,args:["--no-sandbox","--disable-dev-shm-usage"]});
try{
 for(const reducedMotion of ["no-preference","reduce"]){
  const ctx=await browser.newContext({viewport:{width:393,height:852},isMobile:true,hasTouch:true,reducedMotion,serviceWorkers:"block"});
  try{
   const api=[];
   await ctx.route("**/*",async route=>{
    const u=new URL(route.request().url());
    if(u.origin!==origin)return route.abort();
    if(u.pathname.startsWith("/api/")){
     api.push([u.pathname,route.request().method()]);
     if(u.pathname==="/api/social-file"&&u.searchParams.get("probe")==="1")return route.fulfill({json:{ok:true,valid:true,mimeType:"video/mp4",extension:"mp4",signature:"valid",bytes:4096,rangeSupported:true,contentRange:"bytes 0-63/4096"}});
     let json={ok:true,results:[]};
     if(u.pathname==="/api/auth/config")json={ok:true,ready:true,registrationReady:true};
     if(u.pathname==="/api/auth/me"||u.pathname==="/api/auth/guest/bootstrap")json={ok:true,user:{id:"ARY-TEST123456",role:"guest",guest:true,fullName:"Fixture"}};
     if(u.pathname==="/api/platform/info"||u.pathname==="/api/info")json={ok:true,platform:"tiktok",title:"Authorized format fixture",formats:[{height:720,width:1280,mode:"video",ext:"mp4",mimeType:"video/mp4",downloadUrl:origin+"/api/social-file?fixture=1",filesize:4096}],type:"video",duration:2,providerReady:true};
     if(u.pathname==="/api/apify/store")json={ok:true,count:1,total:1,items:[{name:"fixture-catalog",title:"Read-only catalog fixture",author:"fixture",users:null,pricing:"FREE",url:"https://apify.com/fixture/catalog"}]};
     return route.fulfill({status:200,json});
    }
    const path=u.pathname==="/"||u.pathname.startsWith("/tools")?"index.html":u.pathname.slice(1);
    try{return await route.fulfill({body:readFileSync(new URL(path,publicDir)),contentType:types[extname(path)]||"application/octet-stream"})}catch{return route.fulfill({status:404,body:"Missing fixture asset"})}
   });
   const page=await ctx.newPage();
   const home=page.locator('[data-nav="home"]').first(), tools=page.locator('[data-nav="allTools"]').first();
   const firstTile=page.locator("#allTools .v674-tool-grid>.tool").first();
   const closeWelcome=async()=>{const close=page.locator("#aryAuthClose");if(await close.isVisible())await close.tap()};
   await page.goto(origin+"/");
   await page.evaluate(async()=>{await window.aryanzzAuthReady;await window.aryanzzGuestReady});
   await closeWelcome();
   assert.equal(await page.locator("#providerMechanisms").count(),0);
   assert.equal(await page.getByText("Mesin platform",{exact:true}).count(),0);
   assert.equal(api.some(([path])=>path==="/api/apify/store"),false,"Nowhere on the homepage should initialize Apify");
   await tools.tap();
   assert.equal(await page.locator("#aryCatalogEffects,#aryaEffectsControl,#aryaToolsMotionStyle,#aryaEffectsToggle").count(),0);
   assert.equal(await page.locator("#toolGrid .ary-tool-cover[data-semantic-detail]").count(),45);
   const cover=firstTile.locator(".ary-tool-cover");
   assert.ok(await cover.locator(".ary-scene-micro").isVisible());
   const during=await cover.evaluate(el=>({active:el.getAnimations({subtree:true}).some(a=>a.playState==="running"),play:el.dataset.scenePlay,old:getComputedStyle(el.querySelector("svg:not(.ary-scene-micro)")).display}));
   assert.equal(during.old,"none");
   if(reducedMotion==="reduce"){
    assert.equal(during.active,false);assert.equal(during.play,undefined);
    assert.equal(await page.locator("html").getAttribute("data-arya-effects"),"reduced");
   }else{
    assert.equal(await page.locator("html").getAttribute("data-arya-effects"),"full");
    await page.waitForFunction(()=>document.querySelector("#toolGrid .ary-tool-cover").dataset.scenePlay===undefined);
    assert.equal(await cover.evaluate(el=>el.getAnimations({subtree:true}).some(a=>a.playState==="running")),false);
   }
   assert.equal(await page.evaluate(()=>getComputedStyle(document.body,"::before").display),"none");
   await page.reload();
   await page.evaluate(async()=>{await window.aryanzzAuthReady;await window.aryanzzGuestReady});
   await closeWelcome();
   if(!await page.locator("#allTools").isVisible())await tools.tap();
   assert.equal(await page.locator("#aryCatalogEffects").count(),0);
   assert.equal(await page.locator('#allTools [data-panel="apifyCatalog"]').count(),0,"No provider card in the Alat directory");
   assert.equal(api.some(([path])=>path==="/api/apify/store"),false,"Alat does not initialize an unseen provider engine");
   // Check the existing panel-navigation contract without restoring a public menu card.
   await page.evaluate(()=>window.aryanzzShowPanel("apifyCatalog"));
   const actor=page.locator("#apifyResults").getByRole("link",{name:"Lihat Actor & Jalankan di Apify"});
   await actor.waitFor();
   assert.equal(await actor.getAttribute("href"),"https://apify.com/fixture/catalog");
   assert.ok(api.some(([path,method])=>path==="/api/apify/store"&&method==="GET"));
   assert.ok(api.every(([path,method])=>!path.startsWith("/api/apify/")||method==="GET"));
   await page.locator(".ary-tools-back").tap();
   await home.tap();
   await page.evaluate(()=>window.aryanzzAutoSelectPlatform("tiktok"));
   await page.locator("#url").fill(clip);
   await page.locator("#analyze").tap();
   const result=page.locator("#downloadResult");
   await result.locator("#aryQuality option[value='720']").waitFor({state:"attached"});
   assert.equal(await result.locator("#aryMode").inputValue(),"video");
   assert.equal(await result.getByRole("button",{name:"⬇ Unduh MP4",exact:true}).isEnabled(),true);
   assert.ok(api.some(([path,method])=>path==="/api/platform/info"&&method==="POST"));
   assert.equal(await page.locator("#providerMechanisms").count(),0);
  }finally{await ctx.close()}
 }
 console.log("PASS mobile Chrome: no home provider card, Apify in Alat, preserved TikTok format controls, semantic covers, finite animation, device reduced motion and no effects panel");
}finally{await browser.close()}
