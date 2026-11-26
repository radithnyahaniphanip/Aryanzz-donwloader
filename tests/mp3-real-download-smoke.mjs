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
const html=read("public/index.html"),worker=read("src/scrapr-integration.js"),music=read("public/music-finder-players.js");
const backend=read("integrations/scrapr-bridge/server.cjs"),docker=read("integrations/scrapr-bridge/Dockerfile");
assert.equal(audioValidId("dQw4w9WgXcQ"),true);
assert.equal(audioValidId("https://127.0.0.1/private"),false);
assert.equal(mp3HeaderValid(Buffer.from("ID3\u0004\u0000\u0000")) ,true);
assert.ok(!ui.includes('searchType?.querySelectorAll(\'option[value="audio"]\').forEach(node=>node.remove())'),"Audio search must not be removed at runtime");
assert.ok(ui.includes('window.aryanzzFindAudioByTitle=(query,platform=selected)')&&!ui.includes('setPlatform("youtube",{preserveLink:true,preserveOutput:true})'),"Audio search preserves the originally selected platform");
assert.ok(ui.includes('window.ARYANZZAudioMP3?.downloadSmart?.(')&&ui.includes('searchTimeoutMs=searchType?.value==="audio"?(selected==="all"?55000:30000)'),"Title search respects original platform and bounded audio timeout");
assert.ok((downloader.includes('window.ARYANZZAudioMP3?.downloadSmart?.(')||downloader.includes('window.ARYANZZAudioMP3.downloadSmart(')||downloader.includes('audioEngine?.downloadSmart?.('))&&downloader.includes('⬇ Download MP3')&&downloader.includes("ARYANZZAudioMP3?.addFallback"),"Link inspection offers the real MP3 controller and fallback");
assert.ok(html.includes('src="/audio-direct-mp3.js?v=__ARYANZZ_VERSION__"')&&html.includes('<option value="audio">Audio / MP3</option>'),"Audio UI and script are loaded");
assert.ok(mp3.includes('"/jobs"')&&mp3.includes('"/file"')&&mp3.includes('if(!complete)throw Error'),"MP3 downloads must wait until the server generated a real file");
assert.ok(worker.includes("handleScraprYoutubeAudio")&&worker.includes("audio/mpeg"),"Worker relays MP3 instead of rebranding MP4");
assert.ok(backend.includes("createYoutubeAudioService")&&docker.includes("youtube-audio.cjs"),"Railway Docker includes the MP3 generator");
assert.ok(mp3.includes('if(autoSave)a.click()')&&mp3.includes('ary-direct-mp3-save'),
 "Keep a same-origin save link visible when Chrome suppresses delayed automatic downloads.");
for(const host of ["facebook.com","fb.watch","x.com","twitter.com","threads.net","pinterest.com","reddit.com","snackvideo.com","capcut.com","bilibili.com"])
 assert.ok(mp3.includes('"'+host+'"')&&worker.includes('"'+host+'"'),"Frontend and Worker must allow the same public audio host: "+host);
assert.ok(backend.includes('"facebook.com"')&&backend.includes('"threads.net"')&&backend.includes('"bilibili.com"'),
 "Railway must validate the same public social audio domains as the Worker.");
assert.ok(music.includes('downloadSmart')&&music.includes('autoSave')&&!music.includes('open.spotify.com')&&!music.includes('target="_blank"'),
 "Music Finder must play and save audio inside ARYANZZ without external platform redirects.");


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
}finally{instance.close();await new Promise(resolve=>server.close(resolve))}
// A transient Googlevideo 403 gets one fresh metadata/download attempt with the same public client.
let retryAttempts=0,retryArgs=[];
function retry403Spawn(command,args){
 retryAttempts++;retryArgs.push(args.slice());
 if(retryAttempts===1){
  const child=new EventEmitter();child.stdout=new PassThrough();child.stderr=new PassThrough();child.kill=()=>{};
  queueMicrotask(()=>{child.stderr.write("ERROR: unable to download video data: HTTP Error 403: Forbidden");child.emit("close",1);});
  return child;
 }
 return fakeSpawn(command,args);
}
const retryInstance=createYoutubeAudioService({spawn:retry403Spawn});
const retryServer=http.createServer((req,res)=>{Promise.resolve(retryInstance.handle(req,res,new URL(req.url,"http://test.local"))).then(handled=>{
 if(handled===false&&!res.headersSent){res.writeHead(404);res.end();}
}).catch(error=>{res.writeHead(500);res.end(String(error));});});
await new Promise(resolve=>retryServer.listen(0,"127.0.0.1",resolve));
const retryBase="http://127.0.0.1:"+retryServer.address().port;
try{
 const start=await fetch(retryBase+"/youtube/audio/jobs",{method:"POST",headers:{"content-type":"application/json"},
  body:JSON.stringify({videoId:"dQw4w9WgXcQ",bitrate:192})});
 assert.equal(start.status,202);
 const created=await start.json();let state=null;
 for(let i=0;i<40;i++){
  state=await(await fetch(retryBase+"/youtube/audio/jobs/"+created.id)).json();
  if(state.fileReady||state.status==="failed")break;
  await new Promise(resolve=>setTimeout(resolve,5));
 }
 assert.equal(state.fileReady,true,"One transient CDN 403 should recover through a fresh same-client extraction");
 assert.equal(retryAttempts,2,"Retry the transient stream 403 exactly once");
 assert.equal(retryArgs[1].includes("--extractor-args"),false,"Do not switch YouTube clients or evade login restrictions");
}finally{
 retryInstance.close();
 await new Promise(resolve=>retryServer.close(resolve));
}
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
  body:JSON.stringify({sourceUrl:"https://www.facebook.com/watch/?v=1234567890",bitrate:128})});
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
console.log("ARYANZZ MP3-only server, UI, Cloudflare proxy and valid audio file smoke passed.");
