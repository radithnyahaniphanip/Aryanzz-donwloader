import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {EventEmitter} from "node:events";
import {PassThrough} from "node:stream";
import http from "node:http";
import {dirname} from "node:path";
const require=createRequire(import.meta.url);
const {createYoutubeAudioService,audioValidId,mp3HeaderValid}=require("../integrations/scrapr-bridge/youtube-audio.cjs");
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const ui=read("public/v674.js"),downloader=read("public/downloader.js"),mp3=read("public/audio-direct-mp3.js");
const html=read("public/index.html"),worker=read("src/scrapr-integration.js");
const backend=read("integrations/scrapr-bridge/server.cjs"),docker=read("integrations/scrapr-bridge/Dockerfile");
assert.equal(audioValidId("dQw4w9WgXcQ"),true);
assert.equal(audioValidId("https://127.0.0.1/private"),false);
assert.equal(mp3HeaderValid(Buffer.from("ID3\u0004\u0000\u0000")) ,true);
assert.ok(read("integrations/scrapr-bridge/youtube-audio.cjs").includes("new Set([128,192,256,320])")&&worker.includes("[128,192,256,320]"),"All visible MP3 bitrate options, including 320 kbps, are accepted by both the Worker and audio engine");
assert.ok(!ui.includes('searchType?.querySelectorAll(\'option[value="audio"]\').forEach(node=>node.remove())'),"Audio search must not be removed at runtime");
assert.ok(ui.includes('window.aryanzzFindAudioByTitle=(query,platform=selected)')&&!ui.includes('setPlatform("youtube",{preserveLink:true,preserveOutput:true})'),"Audio search preserves the originally selected platform");
const audioRenderStart=ui.indexOf('if(searchType?.value==="audio"){');
const audioRenderEnd=ui.indexOf('const card=document.createElement("article");card.className="v674-search-result',audioRenderStart);
const audioRender=ui.slice(audioRenderStart,audioRenderEnd);
assert.ok(audioRender.includes("const verifiedMp3=item.verified===true") && audioRender.includes('String(item.extension||"").toLowerCase()==="mp3"') && audioRender.includes("!!item.downloadUrl") && audioRender.includes("sameSource"),"Audio search only offers a verified same-source MP3 file or an explicitly eligible source job");
assert.ok(audioRender.includes("const sourceMp3=!item.searchOnly") &&
 audioRender.includes("const needsSourceCheck=!downloadAllowed&&item.searchOnly&&targetPlatform!==\"spotify\"") &&
 audioRender.includes("const canCreateSourceMp3=!downloadAllowed&&needsSourceCheck&&sameSource") &&
 audioRender.includes('canCreateSourceMp3?"⬇ Buat MP3"') &&
 audioRender.includes("if(verifiedMp3||sourceMp3||canCreateSourceMp3)action.addEventListener") &&
 audioRender.includes('createSearchMp3(item,action,feedback,targetPlatform)') &&
 ui.includes('async function createSearchMp3') &&
 ui.includes('window.ARYANZZAudioMP3?.downloadSmart?.(') &&
 ui.includes('handoffSearchResult(item,"audio")') &&
 ui.includes('window.ARYANZZMediaIntent={url:canonical,mode:requested}'),
 "Search-only YouTube audio candidates create an MP3 from the selected source; other candidates enter the checker with explicit audio intent");
assert.ok(audioRender.includes('String(item.platform||"").toLowerCase()==="spotify"') && audioRender.includes("Spotify menyediakan pemutar resmi di ARYANZZ") && audioRender.includes("tidak menyediakan file MP3 penuh untuk diunduh") && audioRender.includes("embed resmi"),"Spotify title results stay in the official ARYANZZ player and never promise a direct MP3");
assert.ok(!audioRender.includes("target=\"_blank\"")&&!audioRender.includes("Buka sumber resmi"),"Audio title search never opens an external source page");
assert.ok(ui.includes('window.ARYANZZAudioMP3?.downloadSmart?.(')&&ui.includes('searchTimeoutMs=searchType?.value==="audio"?(selected==="all"?55000:30000)'),"Title search respects original platform and bounded audio timeout");
assert.ok(downloader.includes('audioEngine?.downloadSmart?.(')&&downloader.includes('⬇ Download MP3')
  &&downloader.includes("ARYANZZAudioMP3.addFallback(out,url,")
  &&!downloader.includes('window.ARYANZZAudioMP3?.addFallback?.(box,url.href'),
  "Authorized MP3 sources retain the real controller/fallback while YouTube never exposes an unverified MP3 fallback");
const spotifyStart=downloader.indexOf('if(selectedPlatform==="spotify"&&info?.embedUrl){');
const spotifyEnd=downloader.indexOf("const isTikTokResolvedPhotoPost",spotifyStart);
assert.ok(spotifyStart>=0&&spotifyEnd>spotifyStart&&!downloader.slice(spotifyStart,spotifyEnd).includes("downloadSmart"),"Spotify is excluded from direct MP3 download actions");
assert.ok(html.includes('src="/audio-direct-mp3.js?v=__ARYANZZ_VERSION__"')&&html.includes('<option value="audio">Audio / MP3</option>'),"Audio UI and script are loaded");
assert.ok(mp3.includes('"/jobs"')&&mp3.includes('"/file"')&&mp3.includes('if(!complete)throw Error'),"MP3 downloads must wait until the server generated a real file");
assert.ok(worker.includes("handleScraprYoutubeAudio")&&worker.includes("audio/mpeg"),"Worker relays MP3 instead of rebranding MP4");
assert.ok(backend.includes("createYoutubeAudioService")&&docker.includes("youtube-audio.cjs"),"Railway Docker includes the MP3 generator");

function fakeSpawn(_command,args){
 const process=new EventEmitter();process.stdout=new PassThrough();process.stderr=new PassThrough();
 process.kill=()=>{};
 queueMicrotask(()=>{
  try{
   const filename=args[args.indexOf("-o")+1].replace("%(ext)s","mp3");
   mkdirSync(dirname(filename),{recursive:true});
   writeFileSync(filename,Buffer.concat([Buffer.from("ID3\u0004\u0000\u0000"),Buffer.alloc(640)]));
   process.emit("close",0);
  }catch(error){process.stderr.write(String(error));process.emit("close",1)}
 });
 return process;
}
const instance=createYoutubeAudioService({spawn:fakeSpawn});
const server=http.createServer((req,res)=>{Promise.resolve(instance.handle(req,res,new URL(req.url,"http://test.local"))).then(handled=>{
 if(handled===false&&!res.headersSent){res.writeHead(404);res.end();}
}).catch(e=>{res.writeHead(500);res.end(String(e))})});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const base="http://127.0.0.1:"+server.address().port;
try{
 const health=await (await fetch(base+"/youtube/audio/health")).json();
 assert.equal(health.mode,"audio-only");
 const invalid=await fetch(base+"/youtube/audio/jobs",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({videoId:"https://example.com/",bitrate:192})});
 assert.equal(invalid.status,400);
 const nullBody=await fetch(base+"/youtube/audio/jobs",{method:"POST",headers:{"content-type":"application/json"},body:"null"});
 assert.equal(nullBody.status,400);
 const started=await fetch(base+"/youtube/audio/jobs",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({videoId:"dQw4w9WgXcQ",bitrate:192})});
 assert.equal(started.status,202);
 const job=await started.json();assert.match(job.id,/^[a-f0-9-]{36}$/);
 let result=null;
 for(let i=0;i<25;i++){
  const response=await fetch(base+"/youtube/audio/jobs/"+job.id);
  result=await response.json();if(result.fileReady)break;
  await new Promise(resolve=>setTimeout(resolve,5));
 }
 assert.equal(result.fileReady,true,"Test MP3 job should have generated a file");
 const audio=await fetch(base+"/youtube/audio/jobs/"+job.id+"/file");
 assert.equal(audio.status,200);
 assert.match(audio.headers.get("content-type"),/audio\/mpeg/);
 assert.equal(mp3HeaderValid(new Uint8Array(await audio.arrayBuffer())),true);
 const tail=await fetch(base+"/youtube/audio/jobs/"+job.id+"/file",{headers:{range:"bytes=-8"}});
 assert.equal(tail.status,206);assert.equal((await tail.arrayBuffer()).byteLength,8);
 const clipped=await fetch(base+"/youtube/audio/jobs/"+job.id+"/file",{headers:{range:"bytes=0-999999"}});
 assert.equal(clipped.status,206);assert.equal((await clipped.arrayBuffer()).byteLength,result.bytes);
 const outside=await fetch(base+"/youtube/audio/jobs/"+job.id+"/file",{headers:{range:"bytes=999999-"}});
 assert.equal(outside.status,416);assert.equal(outside.headers.get("content-range"),"bytes */"+result.bytes);
}finally{instance.close();await new Promise(resolve=>server.close(resolve))}
// YouTube's server-verification barrier should pause only YouTube MP3 jobs.
let clock=2_000_000,attempts=0;
function verificationSpawn(command,args){
 attempts++;
 if(attempts>1)return fakeSpawn(command,args);
 const child=new EventEmitter();child.stdout=new PassThrough();child.stderr=new PassThrough();child.kill=()=>{};
 queueMicrotask(()=>{child.stderr.write("ERROR: Sign in to confirm you are not a bot");child.emit("close",1);});
 return child;
}
const cooldownInstance=createYoutubeAudioService({spawn:verificationSpawn,now:()=>clock});
const cooldownServer=http.createServer((req,res)=>{Promise.resolve(cooldownInstance.handle(req,res,new URL(req.url,"http://test.local"))).then(handled=>{
 if(handled===false&&!res.headersSent){res.writeHead(404);res.end();}
}).catch(error=>{res.writeHead(500);res.end(String(error));});});
await new Promise(resolve=>cooldownServer.listen(0,"127.0.0.1",resolve));
const cooldownBase="http://127.0.0.1:"+cooldownServer.address().port;
try{
 const start=await fetch(cooldownBase+"/youtube/audio/jobs",{method:"POST",headers:{"content-type":"application/json"},
  body:JSON.stringify({videoId:"dQw4w9WgXcQ",bitrate:192})});
 assert.equal(start.status,202);
 const firstJob=await start.json();let failed=null;
 for(let i=0;i<30;i++){
  failed=await(await fetch(cooldownBase+"/youtube/audio/jobs/"+firstJob.id)).json();
  if(failed.status==="failed"||failed.fileReady)break;
  await new Promise(resolve=>setTimeout(resolve,5));
 }
 assert.equal(failed.status,"failed");
 assert.equal(failed.code,"YOUTUBE_SERVER_VERIFICATION_REQUIRED");
 assert.equal(failed.retryAfterSeconds,90);
 assert.match(failed.error,/Tunggu sekitar 90 detik/);
 // The circuit is YouTube-specific: recognized public audio sources still work.
 const publicStart=await fetch(cooldownBase+"/public/audio/jobs",{method:"POST",headers:{"content-type":"application/json"},
  body:JSON.stringify({sourceUrl:"https://soundcloud.com/artist/public-track",bitrate:128})});
 assert.equal(publicStart.status,202,"Other public audio platforms must not inherit YouTube's cooldown");
 const publicJob=await publicStart.json();let publicState=null;
 for(let i=0;i<30;i++){
  publicState=await(await fetch(cooldownBase+"/public/audio/jobs/"+publicJob.id)).json();
  if(publicState.fileReady||publicState.status==="failed")break;
  await new Promise(resolve=>setTimeout(resolve,5));
 }
 assert.equal(publicState.fileReady,true);
 const blocked=await fetch(cooldownBase+"/youtube/audio/jobs",{method:"POST",headers:{"content-type":"application/json"},
  body:JSON.stringify({videoId:"abcdefghijk",bitrate:192})});
 const blockedData=await blocked.json();
 assert.equal(blocked.status,503);
 assert.equal(blockedData.code,"YOUTUBE_SERVER_VERIFICATION_REQUIRED");
 assert.equal(blocked.headers.get("retry-after"),"90");
 assert.equal(attempts,2,"Do not call yt-dlp again while YouTube verification cooldown is active");
 clock+=91_000;
 const recoveredStart=await fetch(cooldownBase+"/youtube/audio/jobs",{method:"POST",headers:{"content-type":"application/json"},
  body:JSON.stringify({videoId:"abcdefghijk",bitrate:192})});
 assert.equal(recoveredStart.status,202,"YouTube may be checked again after cooldown");
 const recoveredJob=await recoveredStart.json();let recovered=null;
 for(let i=0;i<30;i++){
  recovered=await(await fetch(cooldownBase+"/youtube/audio/jobs/"+recoveredJob.id)).json();
  if(recovered.fileReady||recovered.status==="failed")break;
  await new Promise(resolve=>setTimeout(resolve,5));
 }
 assert.equal(recovered.fileReady,true);
 assert.equal(attempts,3);
}finally{
 cooldownInstance.close();
 await new Promise(resolve=>cooldownServer.close(resolve));
}
// Simulate a second job queued while the first job awaits its source response.
let releaseFirst,queuedCalls=0;
const queuedSpawn=()=>{
  queuedCalls++;
  const child=new EventEmitter();child.stdout=new PassThrough();child.stderr=new PassThrough();child.kill=()=>{};
  releaseFirst=()=>{child.stderr.write("ERROR: Sign in to confirm you are not a bot");child.emit("close",1);};
  return child;
};
const queuedService=createYoutubeAudioService({spawn:queuedSpawn});
const queuedServer=http.createServer((req,res)=>{Promise.resolve(queuedService.handle(req,res,new URL(req.url,"http://test.local"))).catch(()=>{res.writeHead(500);res.end();});});
await new Promise(resolve=>queuedServer.listen(0,"127.0.0.1",resolve));
try{
  const base="http://127.0.0.1:"+queuedServer.address().port;
  const start=id=>fetch(base+"/youtube/audio/jobs",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({videoId:id,bitrate:128})});
  const first=await start("abcdefghijk");assert.equal(first.status,202);
  const second=await start("dQw4w9WgXcQ");assert.equal(second.status,202);
  const job=await second.json();assert.equal(job.status,"queued");
  releaseFirst();let state;
  for(let i=0;i<40;i++){state=await(await fetch(base+"/youtube/audio/jobs/"+job.id)).json();if(state.status==="failed")break;await new Promise(resolve=>setTimeout(resolve,5));}
  assert.equal(state.status,"failed");assert.equal(state.code,"YOUTUBE_SERVER_VERIFICATION_REQUIRED");assert.equal(queuedCalls,1);
}finally{queuedService.close();await new Promise(resolve=>queuedServer.close(resolve));}
console.log("ARYANZZ MP3-only server, UI, Cloudflare proxy and valid audio file smoke passed.");
