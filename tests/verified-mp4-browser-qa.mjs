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
// A legal ISO-BMFF free box makes a large but cheaply decoded QA file.
const pad=Buffer.alloc(96*1024*1024);pad.writeUInt32BE(pad.length,0);pad.write("free",4,"ascii");
const large=Buffer.concat([correct,pad]);
const post="https://www.tiktok.com/@licensefixture/video/1234567890123456789", title="Authorized Transfer Fixture";
const playlistUrl="https://www.youtube.com/playlist?list=PLAryanzzQaFixture01";
const playlistItems=[["fixture0001","Playlist fixture 1080p",1080],["fixture0002","Playlist fixture 720p",720]].map(([id,title,height])=>({id,title,height,platform:"youtube",url:"https://www.youtube.com/watch?v="+id,canInspectMp4:true}));
const photoPost="https://www.tiktok.com/@licensefixture/photo/1234567890123456788";
const spotifyTrack="https://open.spotify.com/track/1234567890123456789012";
const spotifyPlayer="https://open.spotify.com/embed/track/1234567890123456789012";
const searchAudio={title:"Metadata-only Spotify fixture",url:spotifyTrack,externalUrl:spotifyTrack,platform:"spotify",mediaMode:"audio",searchOnly:true,embedUrl:spotifyPlayer};
const longFilename="🦸🏿‍♂️ ".repeat(4)+"#"+ "videoasli".repeat(14);
const typeByExt={".html":"text/html; charset=utf-8",".js":"application/javascript",".mjs":"application/javascript",".json":"application/json",".css":"text/css",".svg":"image/svg+xml"};
let scenario;
const json=(res,value)=>{res.writeHead(200,{"content-type":"application/json"});res.end(JSON.stringify(value));};
const server=createServer((req,res)=>{
 const u=new URL(req.url,"http://localhost");
 req.resume();
 const media=(scenario?.name==="404"?[1080,1080,1080]:[1080,720]).map((height,i)=>({mode:"video",ext:"mp4",mimeType:"video/mp4",height,width:height===1080?1920:1280,
  downloadUrl:origin+"/api/social-file?fixture="+height+"&candidate="+i,...(scenario?.name==="404"?{url:"https://fixture.invalid/preview-"+i+".mp4"}:{}),filesize:scenario?.name==="native"?0:height===1080?scenario?.clip.length:wrong.length}));
 if(scenario?.name==="no-embeds"){
  if(u.pathname==="/api/platform/info"||u.pathname==="/api/info")return json(res,{...searchAudio,ok:true,formats:[],type:"audio",spotifyType:"track"});
  if(u.pathname==="/api/music/search"||u.pathname==="/api/social/search")return json(res,{ok:true,results:[searchAudio]});
  if(u.pathname==="/api/playlist/resolve"){
   if(++scenario.resolves===1)return res.writeHead(502,{"content-type":"application/json"}).end('{"ok":false,"error":"Fixture gagal memuat metadata"}');
   return json(res,{ok:true,platform:"youtube",url:playlistUrl,items:playlistItems});
  }
 }
 if(u.pathname==="/api/image/extract"&&scenario.name==="photo-preview")
  return json(res,{ok:false,images:[],error:"Unverified fixture gallery",retryable:true});
 if(u.pathname==="/api/direct-file"&&scenario.name==="direct-native"){
  const select=u.searchParams.get("url");
  if(select!=="https://fixture.invalid/owned.mp4")return res.writeHead(404).end();
  const preview=u.searchParams.get("preview")==="1";
  if(!preview&&req.headers.range==="bytes=0-63"){
   res.writeHead(206,{"content-type":"video/mp4","content-length":64,"content-range":"bytes 0-63/"+correct.length});
   return res.end(correct.subarray(0,64));
  }
  res.writeHead(200,{"content-type":"video/mp4","content-length":correct.length,"content-disposition":preview?"inline":"attachment; filename=owned.mp4"});
  return res.end(correct);
 }
 if(u.pathname==="/api/direct-file"&&scenario.name==="direct-404"){res.writeHead(404,{"content-type":"text/plain"}).end("Fixture source not found");return;}
 if(scenario?.name==="playlist"){
  if(u.pathname==="/api/playlist/search")return json(res,{ok:true,items:[{url:playlistUrl,title:"ARYANZZ playlist fixture"}]});
  if(u.pathname==="/api/playlist/resolve")return json(res,{ok:true,platform:"youtube",url:playlistUrl,items:playlistItems});
  if(u.pathname==="/api/info"||u.pathname==="/api/platform/info"||u.pathname.startsWith("/api/youtube/")){
   const f=scenario.item;
   return json(res,{ok:true,platform:"youtube",title:f.title,type:"video",duration:2,
    providerName:"Self-hosted yt-dlp",providerReady:true,backend:"self-hosted-yt-dlp-ffmpeg",
    serverMp4Heights:[f.height],audioAvailable:false,formats:[{mode:"video",ext:"mp4",height:f.height,label:f.height+"p"}]});
  }
  if(u.pathname==="/api/download"){
   const f=scenario.item,bytes=f.height===1080?correct:wrong;
   if(u.searchParams.get("url")!==f.url||u.searchParams.get("quality")!==String(f.height))
    return res.writeHead(422).end("Wrong playlist item or quality");
   res.writeHead(200,{"content-type":"video/mp4","content-length":bytes.length,"connection":"close"});
   return res.end(bytes);
  }
 }
 if(u.pathname==="/api/social/search")return json(res,{ok:true,results:[{url:post,title,platform:"tiktok",mediaMode:"video",searchOnly:true}]});
 if(u.pathname==="/api/platform/info"||u.pathname==="/api/info")
  return json(res,{ok:true,platform:"tiktok",title,formats:scenario.name==="preview"?[]:media,type:"video",duration:2,providerReady:true,author:{nickname:"Fixture Creator"},
   ...(scenario.name==="preview"?{embedUrl:"https://www.tiktok.com/player/v1/1234567890123456789",embedId:"1234567890123456789"}:{})});
 if(u.pathname==="/api/social-file"){
  if(u.searchParams.get("preview")==="1"){
   if(scenario.name==="404")return res.writeHead(404).end();
   return res.writeHead(200,{"content-type":"video/mp4","content-length":correct.length}).end(correct);
  }
  const test=scenario, clip=u.searchParams.get("fixture")==="720"?wrong:test.clip,n=Math.floor(clip.length/2);
  if(u.searchParams.get("probe")==="1"){
   test.probes++;
   if(test.name==="404"){res.writeHead(404,{"content-type":"application/json"});res.end(JSON.stringify({error:"Provider tidak mengirim file media utuh (HTTP 404)"}));return;}
   return json(res,{ok:true,valid:true,mimeType:"video/mp4",extension:"mp4",signature:"valid",bytes:test.name==="native"?0:clip.length,rangeSupported:test.name!=="native",contentRange:test.name==="native"?"":"bytes 0-63/"+clip.length});
  }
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
const browser=await chromium.launch({headless:true,executablePath:process.env.ARYANZZ_CHROMIUM_PATH||undefined,args:["--no-sandbox","--disable-dev-shm-usage"]});
try{
 for(const name of ["valid","wrong-dimensions","truncated","404","preview","photo-preview","native","direct-native","direct-404","no-embeds","playlist","cancel","large-native"]){
  let release;
  const gate=new Promise(resolve=>release=resolve);
  scenario={name,clip:name==="wrong-dimensions"?wrong:name==="large-native"?large:correct,gate,started:0,probes:0,resolves:0};
  const ctx=await browser.newContext({viewport:{width:393,height:852},isMobile:true,hasTouch:true,acceptDownloads:true,serviceWorkers:"block"});
  try{
   await ctx.route("**/*",route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
   if(name==="large-native")await ctx.addInitScript(()=>{
    Object.defineProperty(navigator,"deviceMemory",{configurable:true,get:()=>2});
    window.aryQaBlobCalls=0;
    const create=URL.createObjectURL.bind(URL);
    URL.createObjectURL=object=>{if(object instanceof Blob)window.aryQaBlobCalls++;return create(object);};
   });
   const page=await ctx.newPage(), downloads=[];
   const seen=[];
   page.on("download",d=>downloads.push(d));
   page.on("pageerror",error=>seen.push(String(error)));
   page.on("request",request=>{const u=new URL(request.url());if(u.origin===origin&&u.pathname.startsWith("/api/"))seen.push(u.pathname+u.search);});
   await page.goto(origin+"/",{waitUntil:"domcontentloaded"});
   await page.evaluate(async()=>{await window.aryanzzAuthReady;});
   if(await page.locator("#aryAuthClose").isVisible())await page.locator("#aryAuthClose").tap();
   if(name==="no-embeds"){
    const result=page.locator("#downloadResult");
    await page.locator("#url").fill(spotifyTrack);
    await page.locator("#analyze").tap();
    await result.getByText(/Spotify tidak menyediakan file audio/).waitFor({timeout:10000});
    assert.equal(await result.locator("iframe,audio,video").count(),0);
    await page.locator("#downloadTitleMode").tap();
    await page.evaluate(()=>window.aryanzzAutoSelectPlatform("spotify"));
    await page.locator("#titleSearchType").selectOption("audio");
    await page.locator("#titleSearch").fill("Metadata-only Spotify fixture");
    await page.locator("#titleSearchBtn").tap();
    const search=page.locator("#titleSearchResults");
    await search.getByText("Metadata-only Spotify fixture",{exact:true}).waitFor({timeout:10000});
    assert.equal(await search.locator("iframe,audio,video").count(),0);
    assert.equal(await search.getByRole("button",{name:"MP3 tidak tersedia"}).isDisabled(),true);
    await page.locator("#downloadPlaylistMode").tap();
    await page.locator("#playlistQuery").fill(playlistUrl);
    await page.getByRole("button",{name:"Cari Daftar Putar",exact:true}).tap();
    const list=page.locator("#playlistItems");
    await list.getByRole("button",{name:"Periksa playlist lagi"}).tap();
    await list.getByRole("button",{name:"Periksa MP4"}).first().waitFor({timeout:10000});
    assert.equal(await list.locator("iframe,audio,video").count(),0);
    assert.equal(scenario.resolves,2);assert.equal(downloads.length,0);
    assert.equal(page.url(),origin+"/");assert.equal(ctx.pages().length,1);
    console.log("PASS no external embeds: Spotify pasted link, title audio, and YouTube playlist failure/retry/success.");
    continue;
   }
   if(name==="playlist"){
    for(const item of playlistItems){
     scenario.item=item;
     await page.locator("#downloadPlaylistMode").tap();
     await page.locator("#playlistQuery").fill("ARYANZZ playlist fixture");
     await page.getByRole("button",{name:"Cari Daftar Putar",exact:true}).tap();
     await page.getByRole("button",{name:"Lihat semua item",exact:true}).tap();
     const card=page.locator(".ary-playlist-item").filter({hasText:item.title});
     await card.getByRole("button",{name:"Periksa MP4",exact:true}).tap();
     assert.equal(await page.locator("#url").inputValue(),item.url);
     const result=page.locator("#downloadResult");
     await result.locator("#aryQuality").selectOption(String(item.height),{timeout:12000});
     const pending=page.waitForEvent("download",{timeout:16000});
     await result.getByRole("button",{name:"⬇ Unduh MP4",exact:true}).tap();
     const saved=await pending;
     assert.equal(await saved.failure(),null);
     assert.equal(sha(readFileSync(await saved.path())),sha(item.height===1080?correct:wrong));
    }
    assert.equal(downloads.length,2);
    assert.ok(seen.some(route=>route.startsWith("/api/playlist/search?")));
    console.log("PASS Cari Playlist UI: search, two results selected independently, exact 1080p/720p and two verified Chrome saves (local fixtures).");
    continue;
   }
   if(name==="direct-native"){
    const result=page.locator("#downloadResult");
    await page.locator("#url").fill("https://fixture.invalid/owned.mp4");
    await page.locator("#analyze").tap();
    const video=result.locator("video");
    await video.waitFor();
    assert.ok((await video.getAttribute("src")).startsWith(origin+"/api/direct-file?preview=1"));
    await result.getByRole("button",{name:"Putar video",exact:true}).tap();
    await page.waitForFunction(()=>document.querySelector("#downloadResult video").currentTime>.1);
    assert.equal(await video.evaluate(v=>v.videoHeight),1080);
    assert.equal(await result.locator("iframe").count(),0);
    const pending=page.waitForEvent("download",{timeout:15000});
    await result.getByRole("button",{name:"Unduh file asli",exact:true}).tap();
    const saved=await pending;
    assert.equal(await saved.failure(),null);
    assert.equal(sha(readFileSync(await saved.path())),sha(correct));
    assert.equal(page.url(),origin+"/");assert.equal(ctx.pages().length,1);
    console.log("PASS direct MP4: pasted link, actual same-origin play, original Chrome save, no navigation.");
    continue;
   }
   if(name==="direct-404"){
    const result=page.locator("#downloadResult");
    await page.locator("#url").fill("https://fixture.invalid/missing.mp4");
    await page.locator("#analyze").tap();
    await result.getByText(/HTTP 404|file sumber tidak tersedia/i).first().waitFor({timeout:12000});
    assert.ok(seen.some(route=>route.startsWith("/api/direct-file?")));
    assert.equal(await result.getByRole("button",{name:/Unduh.*(MP4|asli)/i}).count(),0);
    assert.equal(downloads.length,0);
    console.log("PASS non-TikTok direct MP4 upstream 404, no download action");continue;
   }
   if(name==="photo-preview"){
    const result=page.locator("#downloadResult");
    await page.locator("#url").fill(photoPost);
    await page.locator("#analyze").tap();
    await result.getByText(/Foto asli belum dapat diverifikasi/).waitFor();
    assert.equal(await result.locator("iframe").count(),0);
    assert.equal(await result.locator('a[target="_blank"]').count(),0);
    assert.equal(await result.getByRole("button",{name:/Unduh|Buat video slideshow/i}).count(),0);
    assert.ok(seen.some(route=>route.startsWith("/api/image/extract?")));
    assert.equal(seen.some(route=>route.startsWith("/api/platform/info")),false,"Direct photo mode does not start a second metadata flow");
    assert.equal(scenario.probes,0);assert.equal(downloads.length,0);
    console.log("PASS real /photo link entry: honest in-app state with no verified photos/MP4, no transfer");continue;
   }
   await page.locator("#downloadTitleMode").tap();
   await page.locator("#titleSearch").fill(title);
   await page.locator("#titleSearchBtn").tap();
   await page.getByRole("button",{name:"Periksa tautan & unduh"}).tap({timeout:10000});
   const result=page.locator("#downloadResult");
   const start=result.getByRole("button",{name:"⬇ Unduh MP4",exact:true});
   if(name==="preview"){
    await result.getByText(/belum memberikan file video atau audio/).waitFor();
    assert.equal(await result.locator("iframe").count(),0);
    assert.equal(await result.locator('a[target="_blank"]').count(),0);
    assert.equal(await start.count(),0);assert.equal(downloads.length,0);assert.equal(scenario.probes,0);
    console.log("PASS embed-only TikTok result stays in Aryanzz without a fake download");continue;
   }
   if(name==="404"){
    await result.getByText(/belum memberikan file video atau audio/).waitFor({timeout:12000});
    assert.equal(await result.locator("iframe").count(),0);
    assert.equal(await result.locator("#aryQuality").count(),0,"Preflight failures must not offer a resolution");
    assert.equal(await start.count(),0);
    assert.equal(scenario.probes,3);assert.equal(scenario.started,0);assert.equal(downloads.length,0);
    console.log("PASS triple controlled HTTP 404 at link inspection: no external player and no download");continue;
   }
   const advanced=result.locator("details.ary-tiktok-download-options");
   await advanced.locator("summary").waitFor({state:"visible",timeout:10000});
   assert.equal(await advanced.evaluate(el=>el.open),false,"TikTok shows download actions before advanced quality controls");
   await advanced.locator("summary").tap();
   await result.locator("#aryQuality").selectOption("1080",{timeout:10000});
   if(name==="valid"){
    const offered=await result.locator("#aryQuality option").evaluateAll(options=>options.map(option=>[option.value,option.textContent]));
    assert.deepEqual(offered.map(([value])=>value),["720","1080"],"Only the two provider-reported resolutions appear");
    assert.ok(offered.every(([,label])=>label.includes("uji file saat unduh")),"Neither reported height implies a verified attachment");
   }
   if(name==="large-native"){
    const before=await page.evaluate(()=>window.aryQaBlobCalls);
    const pending=page.waitForEvent("download",{timeout:30000});
    await start.tap();release();
    const file=await pending;
    assert.equal(await file.failure(),null);
    const path=await file.path();
    assert.equal(statSync(path).size,large.length);
    assert.equal(sha(readFileSync(path)),sha(large));
    assert.equal(await page.evaluate(()=>window.aryQaBlobCalls),before,"Large native save must not assemble an in-page Blob");
    assert.equal(await page.evaluate(()=>navigator.deviceMemory),2);
    assert.equal(scenario.started,1,"One native file request, no page-side transfer first");
    execFileSync("ffmpeg",["-v","error","-xerror","-i",path,"-f","null","-"]);
    console.log("PASS 96 MiB+ MP4 in simulated 2 GB Android Chromium, Chrome native save, exact hash, full decode and no page Blob.");
    continue;
   }
   if(name==="native"){
    await result.locator("#aryOutputName").fill(longFilename);
    const pending=page.waitForEvent("download",{timeout:15000});
    await start.tap();release();
    const file=await pending;assert.equal(await file.failure(),null);assert.equal(sha(readFileSync(await file.path())),sha(correct));
    const status=result.getByText("Diserahkan ke Chrome",{exact:true});
    const filename=result.locator(".ary-video-result-filename");
    await filename.waitFor();
    assert.equal(await result.getByText(/Diserahkan ke Chrome/).count(),1);
    assert.match(await filename.textContent(),/🦸|videoasli/);
    // Chromium may replace joiners in emoji sequences when choosing a disk-safe name.
    const normalizeSuggestedName=name=>name.replace(/[\u200d_](?=♂)/g,"");
    assert.equal(normalizeSuggestedName(await filename.textContent()),normalizeSuggestedName(file.suggestedFilename()));
    for(const width of [320,360,393]){
     await page.setViewportSize({width,height:852});
     assert.equal(await status.evaluate(el=>{const range=new Range();range.selectNodeContents(el);return range.getClientRects().length}),1,`Unbroken Chrome handoff at ${width}px`);
     assert.ok(await filename.evaluate(el=>el.scrollWidth<=el.clientWidth+1),`Filename stays inside result at ${width}px`);
    }
    assert.match(await result.locator(".download-progress-meta").textContent(),/Cek (?:daftar )?Unduhan Chrome/);
    assert.equal(await result.locator(".v851-complete-panel").count(),0);
    console.log("PASS native Chrome handoff, fixture SHA, long filename at 320/360/393px");continue;
   }
   await start.tap();
   const progress=result.locator(".download-progress-meta");
   try{
    await page.waitForFunction(()=>/Transfer tahap ini:.*\//.test(document.querySelector("#downloadResult .download-progress-meta")?.textContent||""),null,{timeout:10000});
   }catch(error){
    throw new Error("No visible byte progress: "+JSON.stringify({seen,started:scenario.started,ui:await result.innerText()}),{cause:error});
   }
   const liveProgress=await progress.textContent();
   const visiblePercent=Number((await result.locator(".download-progress-text").textContent()).match(/(\d+)% tahap ini/)?.[1]);
   // Chromium can split the first server half into much smaller reads.
   assert.ok(visiblePercent>0&&visiblePercent<=50,"Real browser progress stays within sent bytes: "+liveProgress);
   assert.equal(scenario.started,1,"Only one live fixture byte request during preparation");
   assert.equal(downloads.length,0,"No Chrome download before complete transfer and exact validation");
   if(name==="cancel"){
    await result.getByRole("button",{name:"Batalkan",exact:true}).tap();
    await result.getByText("Unduhan dibatalkan.",{exact:true}).waitFor({timeout:12000});
    assert.equal(downloads.length,0);
    assert.equal(await result.getByRole("button",{name:"Coba lagi",exact:true}).isEnabled(),true);
    release();
    console.log("PASS cancellation mid-transfer never starts a Chrome save, and retry is available.");
    continue;
   }
   const pending=name==="valid"?page.waitForEvent("download",{timeout:15000}):null;
   release();
   if(pending){
    const file=await pending;
    assert.equal(await file.failure(),null);
    assert.match(file.suggestedFilename(),/\.mp4$/);
    assert.equal(sha(readFileSync(await file.path())),sha(correct));
    assert.equal(downloads.length,1);
    await result.getByText(/Video siap · permintaan simpan diserahkan ke Chrome/i).waitFor();
    assert.match(await result.locator(".ary-video-result-filename").textContent(),/\.mp4$/);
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
