import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createServer} from "node:http";
import {execFileSync} from "node:child_process";
import {readFileSync,statSync} from "node:fs";
import {dirname,extname,resolve,sep} from "node:path";
import {fileURLToPath} from "node:url";

const engine=process.env.ARYANZZ_BROWSER_ENGINE||"chromium";
const playwright=await import(process.env.ARYANZZ_TAP_PLAYWRIGHT||"playwright");
const browserType=playwright[engine];assert.ok(browserType);
const assets=resolve(dirname(fileURLToPath(import.meta.url)),"../public");
const createClip=height=>execFileSync("ffmpeg",["-v","error","-f","lavfi","-i","color=s="+(height===1080?"1920x1080":"1280x720")+":r=3",
 "-f","lavfi","-i","sine=frequency=440","-t","2","-c:v","libx264","-preset","ultrafast","-c:a","aac","-movflags","frag_keyframe+empty_moov","-f","mp4","pipe:1"]);
const correct=createClip(1080), wrong=createClip(720), sha=bytes=>createHash("sha256").update(bytes).digest("hex");
const post="https://www.tiktok.com/@licensefixture/video/1234567890123456789", title="Authorized Transfer Fixture";
const photoPost="https://www.tiktok.com/@licensefixture/photo/1234567890123456788";
const longFilename="🦸🏿‍♂️ ".repeat(4)+"#"+ "videoasli".repeat(14);
const typeByExt={".html":"text/html; charset=utf-8",".js":"application/javascript",".mjs":"application/javascript",".json":"application/json",".css":"text/css",".svg":"image/svg+xml"};
let scenario;
const json=(res,value)=>{res.writeHead(200,{"content-type":"application/json"});res.end(JSON.stringify(value));};
const server=createServer((req,res)=>{
 const u=new URL(req.url,"http://localhost");
 req.resume();
 const media=(scenario?.name==="404"?[1080,1080,1080]:[1080,720]).map((height,i)=>({mode:"video",ext:"mp4",mimeType:"video/mp4",height,width:height===1080?1920:1280,
  downloadUrl:origin+"/api/social-file?fixture="+height+"&candidate="+i,...(scenario?.name==="404"?{url:"https://fixture.invalid/preview-"+i+".mp4"}:{}),filesize:scenario?.name==="native"?0:height===1080?scenario?.clip.length:wrong.length}));
 if(u.pathname==="/api/image/extract"&&scenario.name==="photo-preview")
  return json(res,{ok:false,images:[],error:"Unverified fixture gallery",retryable:true});
 if(u.pathname==="/api/direct-file"&&scenario.name==="direct-404"){res.writeHead(404,{"content-type":"text/plain"}).end("Fixture source not found");return;}
 if(u.pathname==="/api/social/search")return json(res,{ok:true,results:[{url:post,title,platform:"tiktok",mediaMode:"video",searchOnly:true}]});
 if(u.pathname==="/api/platform/info"||u.pathname==="/api/info")
  return json(res,{ok:true,platform:"tiktok",title,formats:scenario.name==="preview"?[]:media,type:"video",duration:2,providerReady:true,author:{nickname:"Fixture Creator"},
   ...(scenario.name==="preview"?{embedUrl:"https://www.tiktok.com/player/v1/1234567890123456789",embedId:"1234567890123456789"}:{})});
 if(u.pathname==="/api/social-file"){
  if(scenario.name==="404"&&u.searchParams.get("preview")==="1"){res.writeHead(404).end();return;}
  const test=scenario, clip=u.searchParams.get("fixture")==="720"?wrong:test.clip,n=Math.floor(clip.length/2);
  if(u.searchParams.get("probe")==="1"){
   test.probes++;
   if(test.name==="404"){res.writeHead(404,{"content-type":"application/json"});res.end(JSON.stringify({error:"Provider tidak mengirim file media utuh (HTTP 404)"}));return;}
   return json(res,{ok:true,valid:true,mimeType:"video/mp4",extension:"mp4",signature:"valid",bytes:test.name==="native"?0:clip.length,rangeSupported:test.name!=="native",contentRange:test.name==="native"?"":"bytes 0-63/"+clip.length});
  }
  if(u.searchParams.get("preview")==="1"){res.writeHead(200,{"content-type":"video/mp4","content-length":clip.length});res.end(clip);return;}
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
const browser=await browserType.launch({headless:true,...(engine==="chromium"?{executablePath:process.env.ARYANZZ_CHROMIUM_PATH||process.env.ARYANZZ_TAP_CHROME||undefined,args:["--no-sandbox","--disable-dev-shm-usage"]}:{})});
try{
 for(const name of ["valid","wrong-dimensions","truncated","404","preview","photo-preview","native","direct-404"]){
  let release;
  const gate=new Promise(resolve=>release=resolve);
  scenario={name,clip:name==="wrong-dimensions"?wrong:correct,gate,started:0,probes:0};
  const ctx=await browser.newContext({viewport:{width:393,height:852},...(engine==="firefox"?{hasTouch:false}:{isMobile:true,hasTouch:true}),acceptDownloads:true,serviceWorkers:"block"});
  try{
   await ctx.route("**/*",route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
   const page=await ctx.newPage(), downloads=[];
   const seen=[];
   page.on("download",d=>downloads.push(d));
   page.on("pageerror",error=>seen.push(String(error)));
   page.on("request",request=>{const u=new URL(request.url());if(u.origin===origin&&u.pathname.startsWith("/api/"))seen.push(u.pathname+u.search);});
   await page.goto(origin+"/",{waitUntil:"domcontentloaded"});
   await page.evaluate(async()=>{await window.aryanzzAuthReady;});
   if(await page.locator("#aryAuthClose").isVisible())await page.locator("#aryAuthClose").click();
   if(name==="direct-404"){
    const result=page.locator("#downloadResult");
    await page.locator("#url").fill("https://fixture.invalid/missing.mp4");
    await page.locator("#analyze").click();
    await result.getByText(/HTTP 404|file sumber tidak tersedia/i).first().waitFor({timeout:12000});
    assert.ok(seen.some(route=>route.startsWith("/api/direct-file?")));
    assert.equal(await result.getByRole("button",{name:/Unduh.*(MP4|asli)/i}).count(),0);
    assert.equal(downloads.length,0);
    console.log("PASS non-TikTok direct MP4 upstream 404, no download action");continue;
   }
   if(name==="photo-preview"){
    const result=page.locator("#downloadResult");
    await page.locator("#url").fill(photoPost);
    await page.locator("#analyze").click();
    await result.getByText("File asli belum dapat diverifikasi.",{exact:true}).waitFor();
    assert.equal(await result.locator("iframe").count(),0);
    assert.equal(await result.getByRole("link",{name:/Buka postingan di TikTok/}).count(),0);
    assert.equal(await result.getByRole("button",{name:/Unduh|Buat video slideshow/i}).count(),0);
    assert.ok(seen.some(route=>route.startsWith("/api/image/extract?")));
    assert.equal(seen.some(route=>route.startsWith("/api/platform/info")),false,"Direct photo mode does not start a second metadata flow");
    assert.equal(scenario.probes,0);assert.equal(downloads.length,0);
    console.log("PASS real /photo link entry: no fake player or unverified photo transfer");continue;
   }
   await page.locator("#downloadTitleMode").click();
   await page.locator("#titleSearch").fill(title);
   await page.locator("#titleSearchBtn").click();
   await page.getByRole("button",{name:"Periksa tautan & unduh"}).click({timeout:10000});
   const result=page.locator("#downloadResult");
   const start=result.getByRole("button",{name:"⬇ Unduh MP4",exact:true});
   if(name==="preview"){
    await result.getByText("File asli belum dapat diverifikasi.",{exact:true}).waitFor();
    assert.equal(await result.locator("iframe").count(),0);
    assert.equal(await result.getByRole("link",{name:/Buka video di TikTok/}).count(),0);
    assert.equal(await start.count(),0);assert.equal(downloads.length,0);assert.equal(scenario.probes,0);
    console.log("PASS TikTok metadata only, no iframe, MP4 action or transfer");continue;
   }
   if(name==="404"){
    await result.getByText("File asli belum dapat diverifikasi.",{exact:true}).waitFor({timeout:12000});
    assert.equal(await result.locator('iframe[src^="https://www.tiktok.com/player/v1/"]').count(),0);
    assert.equal(await result.locator("#aryQuality").count(),0,"Preflight failures must not offer a resolution");
    assert.equal(await start.count(),0);
    assert.equal(scenario.probes,3);assert.equal(scenario.started,0);assert.equal(downloads.length,0);
    console.log("PASS triple controlled HTTP 404 at link inspection: no fake player or download");continue;
   }
   await page.locator("#aryQuality").selectOption("1080",{timeout:10000});
   if(name==="valid"){
    const offered=await result.locator("#aryQuality option").evaluateAll(options=>options.map(option=>[option.value,option.textContent]));
    assert.deepEqual(offered.map(([value])=>value),["720","1080"],"Only the two provider-reported resolutions appear");
    assert.ok(offered.every(([,label])=>label.includes("uji file saat unduh")),"Neither reported height implies a verified attachment");
   }
   if(name==="native"){
    await result.locator("#aryOutputName").fill(longFilename);
    const pending=page.waitForEvent("download",{timeout:15000});
    await start.click();release();
    const file=await pending;assert.equal(await file.failure(),null);assert.equal(sha(readFileSync(await file.path())),sha(correct));
    const status=result.getByText("Diserahkan ke browser",{exact:true});
    const filename=result.locator(".ary-video-result-filename");
    await filename.waitFor();
    assert.equal(await result.getByText(/Diserahkan ke browser/).count(),1);
    assert.match(await filename.textContent(),/🦸|videoasli/);
    // Chromium may replace joiners in emoji sequences when choosing a disk-safe name.
    const normalizeSuggestedName=name=>name.replace(/[\u200d_](?=♂)/g,"");
    assert.equal(normalizeSuggestedName(await filename.textContent()),normalizeSuggestedName(file.suggestedFilename()));
    for(const width of [320,360,393]){
     await page.setViewportSize({width,height:852});
     assert.equal(await status.evaluate(el=>{const range=new Range();range.selectNodeContents(el);return range.getClientRects().length}),1,`Unbroken Chrome handoff at ${width}px`);
     assert.ok(await filename.evaluate(el=>el.scrollWidth<=el.clientWidth+1),`Filename stays inside result at ${width}px`);
    }
    assert.match(await result.locator(".download-progress-meta").textContent(),/Cek Unduhan browser/);
    assert.equal(await result.locator(".v851-complete-panel").count(),0);
    console.log("PASS native Chrome handoff, fixture SHA, long filename at 320/360/393px");continue;
   }
   await start.click();
   const progress=result.locator(".download-progress-meta");
   try{
    await page.waitForFunction(()=>/Terunduh.*\//.test(document.querySelector("#downloadResult .download-progress-meta")?.textContent||""),null,{timeout:10000});
   }catch(error){
    throw new Error("No visible byte progress: "+JSON.stringify({seen,started:scenario.started,ui:await result.innerText()}),{cause:error});
   }
   const liveProgress=await progress.textContent();
   const visiblePercent=Number((await result.locator(".ary-download-progress-label").innerText()).match(/(\d+)%/)?.[1]);
   // Chromium can split the first server half into much smaller reads.
   assert.ok(visiblePercent>0&&visiblePercent<=50,"Real browser progress stays within sent bytes: "+liveProgress);
   const paint=await result.locator(".progress-track").evaluate(el=>({percent:Number(el.getAttribute("aria-valuenow")),width:parseFloat(el.querySelector(".progress-fill").style.width),transition:getComputedStyle(el.querySelector(".progress-fill")).transitionProperty}));
   assert.ok(paint.percent>0&&paint.percent<=50);
   assert.ok(Math.abs(paint.width-paint.percent)<=.51,"Animated width represents actual verified byte progress (rounded ARIA)");
   assert.match(paint.transition,/width|all/);
   const surface=await result.locator(".progress-track").evaluate(el=>({bg:getComputedStyle(el).backgroundColor,fill:getComputedStyle(el.querySelector(".progress-fill")).backgroundImage,caption:getComputedStyle(el.parentElement.querySelector(".download-progress-meta")||el).color}));
   assert.equal(surface.bg,"rgb(53, 45, 53)");
   assert.match(surface.fill,/rgb\(189, 135, 150\)/,"Active progress uses warm Glass gradient, not blue");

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
    await result.getByText(/Video siap · permintaan simpan diserahkan ke browser/i).waitFor();
    assert.match(await result.locator(".ary-video-result-filename").textContent(),/\.mp4$/);
    assert.equal(await result.locator("#aryMode").isEnabled(),true);
    assert.equal(await result.locator("#aryQuality").isEnabled(),true);
    await result.locator("#aryQuality").selectOption("720");
    const another=page.waitForEvent("download",{timeout:15000});
    await result.getByRole("button",{name:"⬇ Unduh lagi",exact:true}).click();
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
