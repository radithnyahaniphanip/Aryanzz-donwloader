import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {extname} from "node:path";
import {chromium} from "playwright";

const origin="http://127.0.0.1:8267";
const publicDir=new URL("../public/",import.meta.url);
const clip="https://www.tiktok.com/@owned-fixture/video/1234567890123456789";
const missing="https://vt.tiktok.com/ZItestFixture/";
const missingCanonical="https://www.tiktok.com/@owned-fixture/video/1234567890123456790";
const types={".html":"text/html; charset=utf-8",".js":"application/javascript",".mjs":"application/javascript",".css":"text/css",".json":"application/json",".svg":"image/svg+xml",".woff2":"font/woff2"};
const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:"chrome"}),args:["--no-sandbox","--disable-dev-shm-usage"]});
try{
  const page=await browser.newPage({viewport:{width:393,height:852},deviceScaleFactor:2,isMobile:true,hasTouch:true,serviceWorkers:"block"});
  let inspections=0;const probes=[];
  await page.route("**/*",async route=>{
    const req=route.request(),u=new URL(req.url());
    if(u.hostname==="www.tiktok.com"&&u.pathname.startsWith("/player/v1/"))return route.fulfill({contentType:"text/html",body:"<!doctype html><title>Official player fixture</title>"});
    if(u.origin!==origin)return route.abort();
    if(u.pathname==="/api/social-file"){
      if(u.searchParams.get("probe")==="1"){
        const fixture=u.searchParams.get("fixture");probes.push(fixture);
        if(fixture==="good")return route.fulfill({json:{valid:true,signature:"valid",mimeType:"video/mp4",extension:"mp4"}});
        if(fixture==="wrong-audio")return route.fulfill({json:{valid:true,signature:"valid",mimeType:"video/mp4",extension:"mp4"}});
        return route.fulfill({status:502,json:{error:"Source does not return a file"}});
      }
      return route.fulfill({status:503,body:"No native fixture preview"});
    }
    if(u.pathname==="/api/platform/info"){
      inspections++;
      const raw=req.postDataJSON().url;
      const format=(fixture,height,mode="video")=>{
        const url="https://cdn.example.invalid/"+fixture+".mp4";
        const downloadUrl=origin+"/api/social-file?fixture="+fixture+"&url="+encodeURIComponent(url);
        return {height,mode,ext:mode==="video"?"mp4":"mp3",url,previewUrl:downloadUrl,downloadUrl};
      };
      const canonicalUrl=raw===missing?missingCanonical:clip;
      const good=format("good",720);
      const formats=raw===missing?[format("all-failed",480)]:[format("false-4k",2160),good,good,format("wrong-audio",0,"audio")];
      return route.fulfill({json:{ok:true,platform:"tiktok",title:"Authorized format fixture",canonicalUrl,duration:26,formats}});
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
  assert.equal(await box.locator("#aryQuality option[value='2160']").count(),0);
  assert.equal(probes.filter(value=>value==="good").length,1,"duplicate URLs are probed once");
  assert.deepEqual(new Set(probes),new Set(["good","false-4k","wrong-audio"]));
  assert.equal(inspections,1);
  await page.locator("#url").fill(missing);
  await page.locator("#analyze").tap();
  await box.locator('iframe[src$="/1234567890123456790"]').waitFor({state:"attached"});
  assert.match(await box.locator(".ary-player-note").textContent(),/MP4 atau MP3.*belum lolos/);
  assert.equal(await box.locator("#aryQuality").count(),0);
  assert.equal(await box.getByRole("button",{name:/Unduh MP[34]/}).count(),0);
  assert.equal(inspections,2);
  console.log("PASS 393px Chromium: verified 720p remains; dead 4K and wrong MIME excluded; all-failed short link is preview-only");
}finally{await browser.close();}
