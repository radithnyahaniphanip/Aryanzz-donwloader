import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createServer} from "node:http";
import {execFileSync} from "node:child_process";
import {readFileSync,statSync} from "node:fs";
import {dirname,extname,resolve,sep} from "node:path";
import {fileURLToPath} from "node:url";

const {chromium}=await import(process.env.ARYANZZ_TAP_PLAYWRIGHT);
const assets=resolve(dirname(fileURLToPath(import.meta.url)),"../public");
const createClip=height=>execFileSync("ffmpeg",["-v","error","-f","lavfi","-i","color=s="+(height===1080?"1920x1080":"1280x720")+":r=3",
 "-f","lavfi","-i","sine=frequency=440","-t","2","-c:v","libx264","-preset","ultrafast","-c:a","aac","-movflags","frag_keyframe+empty_moov","-f","mp4","pipe:1"]);
const correct=createClip(1080), wrong=createClip(720), sha=bytes=>createHash("sha256").update(bytes).digest("hex");
const post="https://www.tiktok.com/@licensefixture/video/1234567890123456789", title="Authorized Transfer Fixture";
const typeByExt={".html":"text/html; charset=utf-8",".js":"application/javascript",".mjs":"application/javascript",".json":"application/json",".css":"text/css",".svg":"image/svg+xml"};
let scenario;
const json=(res,value)=>{res.writeHead(200,{"content-type":"application/json"});res.end(JSON.stringify(value));};
const server=createServer((req,res)=>{
 const u=new URL(req.url,"http://localhost");
 req.resume();
 const media=[1080,720].map(height=>({mode:"video",ext:"mp4",mimeType:"video/mp4",height,width:height===1080?1920:1280,
  downloadUrl:origin+"/api/social-file?fixture="+height,filesize:height===1080?scenario?.clip.length:wrong.length}));
 if(u.pathname==="/api/social/search")return json(res,{ok:true,results:[{url:post,title,platform:"tiktok",mediaMode:"video",searchOnly:true}]});
 if(u.pathname==="/api/platform/info"||u.pathname==="/api/info")
  return json(res,{ok:true,platform:"tiktok",title,formats:media,type:"video",duration:2,providerReady:true});
 if(u.pathname==="/api/social-file"){
  const test=scenario, clip=u.searchParams.get("fixture")==="720"?wrong:test.clip,n=Math.floor(clip.length/2);
  if(u.searchParams.get("probe")==="1")
   return json(res,{ok:true,valid:true,mimeType:"video/mp4",extension:"mp4",signature:"valid",bytes:clip.length,rangeSupported:true,contentRange:"bytes 0-63/"+clip.length});
  test.started++;
  res.writeHead(200,{"content-type":"video/mp4","content-length":clip.length,"x-aryanzz-media-validation":"signature-ok","connection":"close"});
  res.write(clip.subarray(0,n));
  test.gate.then(()=>{if(!res.destroyed)res.end(clip.subarray(n,test.name==="truncated"?clip.length-16:clip.length));});
  return;
 }
 if(u.pathname.startsWith("/api/"))return json(res,{ok:true,results:[]});
 const target=resolve(assets,u.pathname==="/"?"index.html":"."+u.pathname);
 if(!target.startsWith(assets+sep)){res.writeHead(404).end();return;}
 try{
  if(!statSync(target).isFile()){res.writeHead(404).end();return;}
  res.writeHead(200,{"content-type":typeByExt[extname(target)]||"application/octet-stream"});res.end(readFileSync(target));
 }catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const origin="http://127.0.0.1:"+server.address().port;
const browser=await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
try{
 for(const name of ["valid","wrong-dimensions","truncated"]){
  let release;
  const gate=new Promise(resolve=>release=resolve);
  scenario={name,clip:name==="wrong-dimensions"?wrong:correct,gate,started:0};
  const ctx=await browser.newContext({viewport:{width:393,height:852},isMobile:true,hasTouch:true,acceptDownloads:true,serviceWorkers:"block"});
  try{
   await ctx.route("**/*",route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
   const page=await ctx.newPage(), downloads=[];
   const seen=[];
   page.on("download",d=>downloads.push(d));
   page.on("pageerror",error=>seen.push(String(error)));
   page.on("request",request=>{const u=new URL(request.url());if(u.origin===origin&&u.pathname.startsWith("/api/"))seen.push(u.pathname+u.search);});
   await page.goto(origin+"/",{waitUntil:"domcontentloaded"});
   await page.evaluate(async()=>{await window.aryanzzAuthReady;});
   if(await page.locator("#aryAuthClose").isVisible())await page.locator("#aryAuthClose").tap();
   await page.locator("#downloadTitleMode").tap();
   await page.locator("#titleSearch").fill(title);
   await page.locator("#titleSearchBtn").tap();
   await page.getByRole("button",{name:"Periksa tautan & unduh"}).tap({timeout:10000});
   await page.locator("#aryQuality").selectOption("1080",{timeout:10000});
   const result=page.locator("#downloadResult");
   await result.getByRole("button",{name:"⬇ Unduh MP4",exact:true}).tap();
   const progress=result.locator(".download-progress-meta");
   try{
    await page.waitForFunction(()=>/Terunduh.*\//.test(document.querySelector("#downloadResult .download-progress-meta")?.textContent||""),null,{timeout:10000});
   }catch(error){
    throw new Error("No visible byte progress: "+JSON.stringify({seen,started:scenario.started,ui:await result.innerText()}),{cause:error});
   }
   const liveProgress=await progress.textContent();
   const visiblePercent=Number(liveProgress.match(/Total (\d+)%/)?.[1]);
   // Chromium can split the first server half into much smaller reads.
   assert.ok(visiblePercent>0&&visiblePercent<=50,"Real browser progress stays within sent bytes: "+liveProgress);
   assert.equal(scenario.started,1,"Only one live fixture byte request during preparation");
   assert.equal(downloads.length,0,"No Chrome download before complete transfer and exact validation");
   const pending=name==="valid"?page.waitForEvent("download",{timeout:15000}):null;
   release();
   if(pending){
    const file=await pending;
    assert.equal(await file.failure(),null);
    assert.match(file.suggestedFilename(),/\.mp4$/);
    assert.equal(sha(readFileSync(await file.path())),sha(correct));
    assert.equal(downloads.length,1);
    assert.match(await result.locator(".v851-complete-copy").textContent(),/Permintaan simpan diserahkan ke Chrome/);
    assert.equal(await result.locator("#aryMode").isEnabled(),true);
    assert.equal(await result.locator("#aryQuality").isEnabled(),true);
    await result.locator("#aryQuality").selectOption("720");
    const another=page.waitForEvent("download",{timeout:15000});
    await result.getByRole("button",{name:"⬇ Unduh lagi",exact:true}).tap();
    const lower=await another;
    assert.equal(await lower.failure(),null);
    assert.equal(sha(readFileSync(await lower.path())),sha(wrong));
    assert.equal(downloads.length,2,"A deliberately changed quality can be saved from the same result");
   }else{
    await result.getByRole("button",{name:"Coba lagi",exact:true}).waitFor({state:"visible",timeout:12000});
    assert.equal(downloads.length,0,"An invalid full file never gets a browser save request");
    assert.equal(await result.locator(".v851-complete-copy").count(),0);
    assert.equal(await result.locator("#aryMode").isEnabled(),true);
    assert.equal(await result.locator("#aryQuality").isEnabled(),true);
    await result.locator("#aryQuality").selectOption("720");
    assert.equal(await result.locator("#aryQuality").inputValue(),"720","After a failed exact transfer, another quality is explicitly selectable");
    assert.equal(downloads.length,0);
   }
   assert.equal(page.url(),origin+"/");
   console.log("PASS Android Chromium "+name+": title → source → exact 1080p, real byte progress, verified native save only");
  }finally{release();await ctx.close();}
 }
}finally{await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
