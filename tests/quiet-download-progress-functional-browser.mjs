import assert from "node:assert/strict";
import {createServer} from "node:http";
import {execFileSync} from "node:child_process";
import {readFileSync,statSync} from "node:fs";
import {resolve,extname,sep} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE):"playwright");
const assets=fileURLToPath(new URL("../public/",import.meta.url));
const video=execFileSync("ffmpeg",["-v","error","-f","lavfi","-i","color=c=blue:s=1280x720:r=4","-f","lavfi","-i","anullsrc=r=44100:cl=mono","-t","2","-c:v","libx264","-preset","ultrafast","-c:a","aac","-movflags","frag_keyframe+empty_moov","-f","mp4","pipe:1"]);
const post="https://www.tiktok.com/@fixture/video/1234567890123456789";
const playlist="https://www.youtube.com/playlist?list=PL6B3937A5D230E335";
const mime={".js":"text/javascript",".css":"text/css",".html":"text/html",".json":"application/json",".svg":"image/svg+xml",".wav":"audio/wav"};
let pendingLink=null,pendingSearch=null,pendingPlaylist=null,pendingTransfer=null,failLink=false,embedOnly=false,youtubeOnlySearch=false,serverAudioFixture=false,serverMetadataFixture=false;
const deferred=()=>{let release;const wait=new Promise(r=>release=r);return{wait,release}};
const json=(res,value,status=200)=>{res.writeHead(status,{"content-type":"application/json"});res.end(JSON.stringify(value));};
let origin,quick=false;
const audio=execFileSync("ffmpeg",["-v","error","-f","lavfi","-i","anullsrc=r=44100:cl=mono","-t","1","-f","mp3","pipe:1"]);
const server=createServer(async(req,res)=>{try{
 const u=new URL(req.url,"http://localhost");req.resume();
 if(u.pathname==="/api/auth/config")return json(res,{ok:true,ready:true,registrationReady:true});
 if(u.pathname==="/api/auth/me"||u.pathname==="/api/auth/guest/bootstrap")return json(res,{ok:true,user:{id:"ARY-TEST123456",role:"guest",guest:true,fullName:"Fixture"}});
 if(u.pathname==="/api/social/search"||u.pathname==="/api/search"){await pendingSearch?.wait;if(youtubeOnlySearch)return json(res,{ok:true,results:[{url:"https://www.youtube.com/watch?v=ABCDEFGHIJK",title:"Fixture clock",duration:243,platform:"youtube",mediaMode:"video",searchOnly:true},{url:"https://www.youtube.com/watch?v=LMNOPQRSTUV",title:"Unknown duration",duration:null,platform:"youtube",mediaMode:"video",searchOnly:true}]});return json(res,{ok:true,results:[{url:post,title:"Fixture video",platform:"tiktok",mediaMode:"video",searchOnly:true}]});}
 if(u.pathname==="/api/playlist/search"){await pendingPlaylist?.wait;return json(res,{ok:true,items:[{url:playlist,title:"Fixture playlist"}]});}
 if(u.pathname==="/api/playlist/resolve"){await pendingPlaylist?.wait;return json(res,{ok:true,title:"Fixture playlist",url:playlist,platform:"youtube",items:[{url:"https://www.youtube.com/watch?v=ABCDEFGHIJK",id:"ABCDEFGHIJK",title:"Fixture item",platform:"youtube",canInspectMp4:true,canInspectAudio:true,thumbnail:"https://i.ytimg.com/vi/ABCDEFGHIJK/hqdefault.jpg"}],hasMore:false});}
 if(u.pathname==="/api/youtube/hybrid/info")return json(res,{ok:true,providerReady:false,title:"Fixture audio",formats:[],serverMp3Available:true,serverMp4Heights:[720]});
 if(u.pathname==="/api/download"){
   const isAudio=u.searchParams.get("mode")==="audio";
   res.writeHead(200,{"content-type":isAudio?"audio/mpeg":"video/mp4","content-disposition":"attachment"});
   return res.end(isAudio?audio:video);
 }
 if(u.pathname==="/api/info"&&quick){
   const job=origin+"/api/youtube/server/";
   return json(res,{ok:true,title:"Fixture",thumbnail:"https://i.ytimg.com/vi/ABCDEFGHIJK/hqdefault.jpg",type:"video",providerReady:true,providerName:"Self-hosted yt-dlp",backend:"railway-ytdlp-scrapr-bridge",formats:[
    {mode:"video",height:720,ext:"mp4",serverJobUrl:job+"mp4/jobs"},
    {mode:"audio",ext:"mp3",serverJobUrl:job+"audio/jobs"}]});
 }
 if(u.pathname.startsWith("/api/youtube/server/")){
   if(req.method==="POST")return json(res,{id:"12345678-1234-1234-1234-123456789012",status:"ready",fileReady:true});
   const isAudio=u.pathname.includes("/audio/");
   res.writeHead(200,{"content-type":isAudio?"audio/mpeg":"video/mp4","content-disposition":"attachment"});
   return res.end(isAudio?audio:video);
 }
 if(u.pathname==="/api/info"&&(serverAudioFixture||serverMetadataFixture)){
   const source="https://www.youtube.com/watch?v=ABCDEFGHIJK";
   const download=origin+"/api/download?url="+encodeURIComponent(source)+"&mode=audio";
   return json(res,{ok:true,title:"Fixture audio",type:"audio",backend:"self-hosted-yt-dlp-ffmpeg",providerReady:true,providerName:"Self-hosted yt-dlp",formats:serverAudioFixture?[{mode:"audio",ext:"mp3",url:download,downloadUrl:download}]:[],serverMp3Available:true,serverMp4Heights:[720]});
 }
 if(u.pathname==="/api/platform/info"||u.pathname==="/api/info"){
   await pendingLink?.wait;
   if(failLink)return json(res,{ok:false,error:"File sumber tidak tersedia",code:"source_unavailable_or_restricted"},404);
   if(embedOnly)return json(res,{ok:true,platform:"tiktok",title:"Fixture embed metadata",formats:[],embedUrl:"https://www.tiktok.com/player/v1/1234567890123456789",embedId:"1234567890123456789",providerReady:true,downloadProbeChecked:true,canonicalUrl:post});
   return json(res,{ok:true,platform:"tiktok",title:"Fixture video",formats:[{mode:"video",ext:"mp4",mimeType:"video/mp4",height:720,width:1280,downloadUrl:origin+"/api/social-file?fixture=720",filesize:video.length}],type:"video",duration:2,providerReady:true});
 }
 if(u.pathname==="/api/social-file"){
   if(u.searchParams.get("probe")==="1")return json(res,{ok:true,valid:true,mimeType:"video/mp4",extension:"mp4",signature:"valid",bytes:video.length,rangeSupported:true,contentRange:"bytes 0-63/"+video.length});
   res.writeHead(200,{"content-type":"video/mp4","content-length":video.length,"x-aryanzz-media-validation":"signature-ok","connection":"close"});
   const n=Math.floor(video.length/2);res.write(video.subarray(0,n));await pendingTransfer?.wait;res.end(video.subarray(n));return;
 }
 if(u.pathname.startsWith("/api/"))return json(res,{ok:true,results:[],items:[]});
 const f=resolve(assets,u.pathname==="/"?"index.html":"."+u.pathname);if(!f.startsWith(assets)||!statSync(f).isFile())throw Error();
 res.setHeader("content-type",mime[extname(f)]||"application/octet-stream");res.end(readFileSync(f));
}catch{if(!res.headersSent)res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,"127.0.0.1",r));origin="http://127.0.0.1:"+server.address().port;
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox","--disable-dev-shm-usage"]});
try{
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true});
 await ctx.route("**/*",r=>r.request().url().startsWith(origin)||r.request().url().startsWith("blob:")?r.continue():r.abort());
 const page=await ctx.newPage();const cdp=await ctx.newCDPSession(page);await cdp.send("Network.setBypassServiceWorker",{bypass:true});
 let downloads=0;page.on("download",()=>downloads++);const errors=[];page.on("pageerror",e=>errors.push(String(e)));
 await page.goto(origin+"/",{waitUntil:"domcontentloaded"});await page.waitForFunction(()=>window.aryanzzAutoSelectPlatform&&window.ARYANZZPlaylist);await page.evaluate(async()=>{await window.aryanzzAuthReady;await window.aryanzzGuestReady});
 if(await page.locator("#aryAuthClose").isVisible())await page.locator("#aryAuthClose").click();
 await page.evaluate(()=>window.aryanzzAutoSelectPlatform("tiktok"));
 pendingLink=deferred();await page.locator("#url").fill(post);await page.locator("#analyze").click();
 await page.locator("#downloadResult .ary-link-loading-title").waitFor();
 assert.match(await page.locator("#downloadResult .ary-link-loading-title").innerText(),/^Memeriksa tautan(?: TikTok)?…$/i);
 assert.match(await page.locator("#downloadResult").innerText(),/^Memeriksa tautan(?: TikTok)?…\s+Batalkan pemeriksaan$/i);
 const cancelLink=page.locator("#downloadResult").getByRole("button",{name:"Batalkan pemeriksaan",exact:true});
 assert.equal(await cancelLink.count(),1);assert.equal(await cancelLink.isVisible(),true);assert.equal(await cancelLink.isEnabled(),true);
 assert.equal(await page.locator("#linkMediaKinds").isVisible(),false,"Do not repeat pending media-kind status");
 await page.locator("#downloadResult").screenshot({path:"/tmp/quiet-link-loading.png"});
 pendingLink.release();
 const start=page.locator("#downloadResult .youtube-start");await start.waitFor({state:"visible"});
 await page.locator("#aryQuality").selectOption("720");assert.equal(await page.locator("#downloadResult .progress-track").isVisible(),false,"No idle fake progress");
 pendingTransfer=deferred();
 await start.click();await page.waitForFunction(()=>/Terunduh.*\//.test(document.querySelector("#downloadResult .download-progress-meta")?.textContent||""));
 const live=await page.locator("#downloadResult .download-progress-meta").innerText(),label=await page.locator(".ary-download-progress-label").innerText();
 assert.ok(!/provider|paralel|Total \d+%|target/i.test(live));assert.match(live,/Terunduh.*\//);assert.match(label,/Mengunduh.*%/);assert.equal(downloads,0);
 const d=page.waitForEvent("download");pendingTransfer.release();const saved=await d;assert.deepEqual(readFileSync(await saved.path()),video);assert.equal(downloads,1);
 console.log("PASS concise link check, idle, actual byte progress and exact MP4 Chrome download.");
 // Title search pending has a single status. Selecting result goes through same inspector.
 pendingSearch=deferred();await page.locator("#downloadTitleMode").click();await page.evaluate(()=>window.aryanzzAutoSelectPlatform("tiktok"));await page.locator("#titleSearch").fill("Fixture video");await page.locator("#titleSearchBtn").click();
 await page.locator("#titleSearchResults .ary-quiet-loading").waitFor();assert.equal(await page.locator("#titleSearchResults .ary-quiet-loading").innerText(),"Mencari video…");assert.equal(await page.locator("#titleSearchHelp").isVisible(),false);pendingSearch.release();
 await page.locator("#titleSearchResults").getByRole("button",{name:"Periksa tautan & unduh"}).waitFor();
 assert.equal(await page.locator("#titleSearchHelp").isVisible(),true);
 pendingLink=deferred();await page.locator("#titleSearchResults").getByRole("button",{name:"Periksa tautan & unduh"}).click();
 await page.locator("#downloadResult .ary-link-loading-title").waitFor();pendingLink.release();await start.waitFor();
 console.log("PASS title loading, real result and shared link checker.");
 // Playlist search and resolution expose one status, no redundant intro while pending.
 await page.locator("#downloadPlaylistMode").click();await page.evaluate(()=>window.aryanzzAutoSelectPlatform("youtube"));
 pendingPlaylist=deferred();await page.locator("#playlistQuery").fill("Fixture playlist");await page.locator("#playlistSearchForm button").click();
 await page.locator("#playlistStatus.ary-quiet-loading").waitFor();assert.equal(await page.locator("#playlistStatus").innerText(),"Mencari playlist…");assert.equal(await page.locator("#playlistModePanel > p.muted").isVisible(),false);
 pendingPlaylist.release();await page.getByRole("button",{name:"Lihat semua item"}).waitFor();pendingPlaylist=deferred();await page.getByRole("button",{name:"Lihat semua item"}).click();
 await page.locator("#playlistStatus.ary-quiet-loading").waitFor();assert.equal(await page.locator("#playlistStatus").innerText(),"Memeriksa playlist…");pendingPlaylist.release();await page.getByRole("button",{name:"Periksa MP4"}).waitFor();assert.equal(await page.locator("#playlistStatus").getAttribute("class").then(x=>x.includes("ary-quiet-loading")),false);
 console.log("PASS playlist title and URL resolution, visible actual result and MP4 action.");

 quick=true;

 const checkDownload=async(button,bytes)=>{
  const [saved]=await Promise.all([page.waitForEvent("download",{timeout:15000}),button.click({timeout:9000})]);
  assert.deepEqual(readFileSync(await saved.path()),bytes);
  console.log("Saved",saved.suggestedFilename());
 };
 await page.getByRole("button",{name:"Periksa MP4",exact:true}).click();
 await start.waitFor();
 await checkDownload(start,video);
 assert.equal(await page.locator("[data-aryanzz-retry-download]").count(),0);
 assert.equal(ctx.pages().length,1);
 const colors=await page.locator(".youtube-thumb-download,.youtube-provider-state").evaluateAll(nodes=>nodes.map(n=>getComputedStyle(n).background));
 assert.match(colors[0],/255, 219, 192/);assert.match(colors[1],/71, 62, 72/);
 youtubeOnlySearch=true;pendingSearch=null;
 await page.locator("#downloadTitleMode").click();await page.evaluate(()=>window.aryanzzAutoSelectPlatform("all"));
 await page.locator("#titleSearch").fill("Fixture clock");await page.locator("#titleSearchBtn").click();
 await page.locator("#titleSearchResults button.primary").first().click();
 await start.waitFor();
 await page.locator("#aryMode").selectOption("audio");
 await checkDownload(start,audio);
 assert.equal(await page.locator("[data-aryanzz-retry-download]").count(),0);
 assert.equal(ctx.pages().length,1);
 assert.equal(downloads,3);
 quick=false;youtubeOnlySearch=false;
 // Failed check never shows download success or a stuck spinner.
 await page.locator("#downloadLinkMode").click();await page.evaluate(()=>window.aryanzzAutoSelectPlatform("tiktok"));failLink=true;pendingLink=deferred();await page.locator("#url").fill(post);await page.locator("#analyze").click();await page.locator(".ary-link-loading-title").waitFor();pendingLink.release();await page.waitForFunction(()=>!document.querySelector(".ary-link-loading-title")&&!document.querySelector("#analyze").disabled);assert.equal(await page.locator("#downloadResult .youtube-start").count(),0);assert.equal(downloads,3);
 console.log("PASS failed inspection leaves no download or stuck spinner.");
 // Metadata-only result has a quiet bounded status, not a black foreign iframe.
 embedOnly=true;failLink=false;pendingLink=null;
 await page.locator("#analyze").click();
 await page.getByRole("button",{name:"Periksa ulang tautan"}).waitFor();
 assert.equal(await page.locator("#downloadResult iframe,#downloadResult video,#downloadResult .youtube-start").count(),0);
 assert.equal(await page.locator("#downloadResult a[target='_blank']").count(),0);
 console.log("PASS embed-only TikTok shows an honest retry without black iframe or fake download.");
 // A single partial notice and the full source duration; unknown is not 0:00.
 youtubeOnlySearch=true;pendingSearch=null;
 await page.locator("#downloadTitleMode").click();await page.evaluate(()=>window.aryanzzAutoSelectPlatform("all"));
 await page.locator("#titleSearch").fill("Fixture clock");await page.locator("#titleSearchBtn").click();
 await page.locator("#titleSearchResults .v674-search-partial-notice").waitFor();
 assert.equal(await page.locator("#titleSearchResults .v674-search-partial-notice").count(),1);
 const help=await page.locator("#titleSearchHelp").innerText(),notice=await page.locator(".v674-search-partial-notice").innerText();
 assert.notEqual(help,notice);assert.match(await page.locator("#titleSearchResults .v674-search-result").first().innerText(),/4:03/);
 assert.ok(!(await page.locator("#titleSearchResults .v674-search-result").nth(1).innerText()).includes("0:00"));
 console.log("PASS whole-duration 4:03, unknown duration and single YouTube-only notice.");
 // Metadata flags cannot imply a downloadable audio file, while a real backend descriptor can.
 await page.locator("#downloadLinkMode").click();await page.evaluate(()=>window.aryanzzAutoSelectPlatform("youtube"));
 const audioSource="https://www.youtube.com/watch?v=ABCDEFGHIJK";
 serverMetadataFixture=true;
 await page.locator("#url").fill(audioSource);await page.locator("#analyze").click();
 await page.waitForFunction(()=>!document.querySelector(".ary-link-loading-title")&&!document.querySelector("#analyze").disabled);
 assert.equal(await page.locator("#downloadResult .youtube-start").count(),0);
 serverMetadataFixture=false;serverAudioFixture=true;
 await page.locator("#analyze").click();await page.locator("#aryMode").waitFor();
 assert.equal(await page.locator("#aryMode").inputValue(),"audio");
 assert.equal(await page.locator("#aryQuality").isVisible(),false);
 assert.equal(await page.locator("#aryAudioBitrate").isVisible(),true);
 assert.equal(await page.locator("#downloadResult .youtube-start").isEnabled(),true);
 assert.equal(await page.locator("#aryMode option[value=video]").isDisabled(),true);
 console.log("PASS metadata-only flags cannot advertise MP4/MP3; real server MP3 descriptor shows bitrate and hides video quality.");
 await checkDownload(start,audio);
 assert.equal(downloads,4);
 assert.equal(ctx.pages().length,1);
 assert.equal(await page.locator("[data-aryanzz-retry-download]").count(),0);
 assert.deepEqual(errors,[]);await ctx.close();
}finally{pendingLink?.release();pendingSearch?.release();pendingPlaylist?.release();pendingTransfer?.release();await browser.close();await new Promise(r=>server.close(r));}
