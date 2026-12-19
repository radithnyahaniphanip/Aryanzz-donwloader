import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {extname} from "node:path";
const {chromium}=await import(process.env.ARYANZZ_TAP_PLAYWRIGHT||"playwright");

const origin="http://127.0.0.1:8267";
const publicDir=new URL("../public/",import.meta.url);
const clip="https://www.tiktok.com/@owned-fixture/video/1234567890123456789";
const missing="https://vt.tiktok.com/ZItestFixture/";
const missingCanonical="https://www.tiktok.com/@owned-fixture/video/1234567890123456790";
const types={".html":"text/html; charset=utf-8",".js":"application/javascript",".mjs":"application/javascript",".css":"text/css",".json":"application/json",".svg":"image/svg+xml",".woff2":"font/woff2"};
const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:"chrome"}),args:["--no-sandbox","--disable-dev-shm-usage"]});
try{
  const page=await browser.newPage({viewport:{width:393,height:852},deviceScaleFactor:2,isMobile:true,hasTouch:true,serviceWorkers:"block"});
  let inspections=0,foreignPlayers=0;const probes=[],alternateInspections=[];
  await page.route("**/*",async route=>{
    const req=route.request(),u=new URL(req.url());
    if(u.hostname==="www.tiktok.com"&&u.pathname.startsWith("/player/v1/"))foreignPlayers++;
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
      const input=req.postDataJSON(),raw=input.url;
      if(input.verifyTikTokAlternates){
        alternateInspections.push(raw);
        return route.fulfill({json:{ok:true,verifiedAlternates:false,formats:[]}});
      }
      const format=(fixture,height,mode="video")=>{
        const url="https://cdn.example.invalid/"+fixture+".mp4";
        const downloadUrl=origin+"/api/social-file?fixture="+fixture+"&url="+encodeURIComponent(url);
        return {height,mode,ext:mode==="video"?"mp4":"mp3",url,previewUrl:downloadUrl,downloadUrl};
      };
      const canonicalUrl=raw===missing?missingCanonical:clip;
      const good=format("good",720);
      const formats=raw===missing?[format("all-failed",480)]:[format("false-4k",2160),good,good,format("wrong-audio",0,"audio")];
      return route.fulfill({json:{ok:true,platform:"tiktok",title:"Authorized format fixture",canonicalUrl,duration:26,formats,...(raw===missing?{embedUrl:"https://www.tiktok.com/player/v1/1234567890123456790"}:{})}});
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
  const unavailable=box.getByText(/File sumber tidak dapat diputar di Aryanzz/);
  await unavailable.waitFor({timeout:18000});
  assert.equal(await box.locator("video.v737-media-preview, iframe").count(),0);
  // Rotation must not resurrect a detached player's status.
  await page.setViewportSize({width:412,height:820});
  await page.evaluate(()=>window.dispatchEvent(new Event("resize")));
  assert.ok(await unavailable.isVisible());
  assert.doesNotMatch(await box.textContent(),/Menunggu metadata video dari sumber/);
  await box.locator("#aryQuality option[value='720']").waitFor({state:"attached"});
  assert.equal(await box.locator("#aryMode").inputValue(),"video");
  assert.equal(await box.locator("#aryQuality option[value='2160']").count(),0);
  assert.equal(probes.filter(value=>value==="good").length,1,"duplicate URLs are probed once");
  assert.deepEqual(new Set(probes),new Set(["good","false-4k","wrong-audio"]));
  assert.equal(inspections,1);
  await page.locator("#url").fill(missing);
  await page.locator("#analyze").tap();
  await box.getByText(/Sumber belum memberikan file video atau audio/).waitFor();
  assert.equal(await box.locator("iframe").count(),0);
  assert.equal(foreignPlayers,0);
  assert.equal(await box.locator("#aryQuality").count(),0);
  assert.equal(await box.getByRole("button",{name:/Unduh MP[34]/}).count(),0);
  assert.equal(inspections,3);
  assert.deepEqual(alternateInspections,[missingCanonical],"only one bounded alternate check for the resolved short link");
  console.log("PASS 393px Chromium: verified 720p remains; dead 4K and wrong MIME excluded; all-failed short link stays inside Aryanzz");
}finally{await browser.close();}
