import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {extname} from "node:path";
import {chromium} from "playwright";

const origin="http://127.0.0.1:8267";
const publicDir=new URL("../public/",import.meta.url);
const clip="https://www.tiktok.com/@owned-fixture/video/1234567890123456789";
const types={".html":"text/html; charset=utf-8",".js":"application/javascript",".mjs":"application/javascript",".css":"text/css",".json":"application/json",".svg":"image/svg+xml",".woff2":"font/woff2"};
const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:"chrome"}),args:["--no-sandbox","--disable-dev-shm-usage"]});
try{
  const page=await browser.newPage({viewport:{width:393,height:852},deviceScaleFactor:2,isMobile:true,hasTouch:true,serviceWorkers:"block"});
  let inspections=0;
  await page.route("**/*",async route=>{
    const req=route.request(),u=new URL(req.url());
    if(u.hostname==="www.tiktok.com"&&u.pathname.startsWith("/player/v1/"))return route.fulfill({contentType:"text/html",body:"<!doctype html><title>Official player fixture</title>"});
    if(u.origin!==origin)return route.abort();
    if(u.pathname==="/api/social-file")return route.fulfill({status:503,body:"No native fixture preview"});
    if(u.pathname==="/api/platform/info"){
      inspections++;
      const url="https://cdn.example.invalid/video.mp4";
      return route.fulfill({json:{ok:true,platform:"tiktok",title:"Authorized format fixture",canonicalUrl:clip,duration:26,formats:[{height:720,mode:"video",ext:"mp4",url,previewUrl:origin+"/api/social-file?fixture=1",downloadUrl:origin+"/api/social-file?fixture=1"}]}});
    }
    if(u.pathname.startsWith("/api/"))return route.fulfill({json:{ok:true,results:[]}});
    const path=u.pathname==="/"?"index.html":u.pathname.slice(1);
    try{return await route.fulfill({body:readFileSync(new URL(path,publicDir)),contentType:types[extname(path)]||"application/octet-stream"});}
    catch{return route.fulfill({status:404,body:"Missing fixture asset"});}
  });
  await page.goto(origin+"/");
  await page.evaluate(()=>window.aryanzzAuthReady);
  const close=page.locator("#aryAuthClose");if(await close.isVisible())await close.tap();
  await page.locator("#downloadLinkMode").tap();
  await page.locator("#url").fill(clip);
  await page.locator("#analyze").tap();
  const box=page.locator("#downloadResult");
  await box.locator('iframe[src^="https://www.tiktok.com/player/v1/"]').waitFor({state:"attached",timeout:18000});
  assert.match(await box.locator(".ary-player-status").textContent(),/Pratinjau.*TikTok/);
  assert.equal(await box.locator("video.v737-media-preview").count(),0);
  // Chrome changes its visual viewport when the keyboard opens or the phone rotates.
  // This resize used to re-run the detached video's metadata handler.
  await page.setViewportSize({width:412,height:820});
  await page.evaluate(()=>window.dispatchEvent(new Event("resize")));
  assert.match(await box.locator(".ary-player-status").textContent(),/Pratinjau.*TikTok/);
  assert.doesNotMatch(await box.textContent(),/Menunggu metadata video dari sumber/);
  await box.locator("#aryQuality option[value='720']").waitFor({state:"attached"});
  assert.equal(await box.locator("#aryMode").inputValue(),"video");
  assert.equal(inspections,1);
  console.log("PASS mobile Chromium: unavailable native preview → official TikTok; resize keeps correct status and separate 720p offer");
}finally{await browser.close();}
