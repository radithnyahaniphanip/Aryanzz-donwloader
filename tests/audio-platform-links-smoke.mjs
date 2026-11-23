import assert from "node:assert/strict";
import {readFileSync,mkdirSync,writeFileSync} from "node:fs";
import {dirname} from "node:path";
import {createRequire} from "node:module";
import {EventEmitter} from "node:events";
import {PassThrough} from "node:stream";
import http from "node:http";
import {PLATFORM_CATALOG} from "../src/platform-catalog.js";
const require=createRequire(import.meta.url);
const {createYoutubeAudioService,validatedPublicAudioUrl,mp3HeaderValid,PUBLIC_AUDIO_HOSTS}=
  require("../integrations/scrapr-bridge/youtube-audio.cjs");
const read=file=>readFileSync(new URL("../"+file,import.meta.url),"utf8");
const ui=read("public/downloader.js"),client=read("public/audio-direct-mp3.js");
const worker=read("src/scrapr-integration.js"),server=read("integrations/scrapr-bridge/server.cjs");
const catalogAudio=PLATFORM_CATALOG.filter(p=>p.mediaModes?.includes("audio"));
const onlyAudio=catalogAudio.filter(p=>p.mediaModes.length===1);
assert.ok(catalogAudio.length>=65,"At least 65 catalogue platforms support some audio");
assert.ok(onlyAudio.length>=29,"All pure-audio platforms must be represented");
for(const domain of ["soundcloud.com","bandcamp.com","archive.org","audiomack.com","mixcloud.com","spreaker.com","podbean.com"]){
  assert.ok(PUBLIC_AUDIO_HOSTS.includes(domain));
  assert.ok(validatedPublicAudioUrl("https://"+domain+"/valid/public-track"),"Public audio host "+domain+" must be eligible");
}
for(const url of [
  "https://open.spotify.com/track/0123456789012345678901",
  "https://music.apple.com/us/album/music/12345678",
  "https://www.deezer.com/track/123456",
  "https://tidal.com/track/1234",
  "https://127.0.0.1/internal/secret",
  "http://soundcloud.com/public/test",
  "https://evil.soundcloud.com.attacker.example/test",
  "https://soundcloud.com/",
  "https://soundcloud.com/account/settings",
  "https://user:password@soundcloud.com/valid/track"
])assert.equal(validatedPublicAudioUrl(url),null,"Reject DRM/unsafe/unlisted audio URL "+url);
assert.ok(ui.includes('const audioOnlyCatalog=!!catalogPlatform?.mediaModes?.includes("audio")'),"A metadata-only audio link gets a dedicated result");
assert.ok(ui.includes("addAudioDiscovery(box,info.title"),"Audio-only providers retain a title search fallback");
assert.ok(ui.includes('window.ARYANZZAudioMP3.download(url.href,start,mp3Status'),
  "MP3 button sends public source directly to audio server with an in-page save panel");
assert.ok(ui.includes('mp3Meter.value=value')&&ui.includes('mp3Panel.hidden=false'),
  "MP3 job must report true progress in the pasted-link page");
assert.ok(ui.includes('if(mode.value==="audio"&&audioFormat.value==="mp3"&&hasMp3Server)'),"MP3 avoids video-mode extraction");
assert.ok(client.includes('const endpoint=id?API:"/api/scrapr/public/audio"'),"Client selects public-audio and YouTube jobs appropriately");
assert.ok(client.includes("⬇ Simpan MP3"),"File link remains clickable after download initiation");
assert.ok(worker.includes('"/api/scrapr/public/audio/"')&&worker.includes('"/public/audio/jobs"'),"Worker exposes same-origin public audio job route");
assert.ok(server.includes('path.startsWith("/public/audio/")'),"Railway accepts public audio jobs");
assert.ok(mp3HeaderValid(Buffer.from("ID3\u0004\u0000\u0000")), "ID3 header is valid");
function mockSpawn(_command,args){
 const child=new EventEmitter();
 child.stdout=new PassThrough();child.stderr=new PassThrough();child.kill=()=>{};
 queueMicrotask(()=>{
  try{
   const output=args[args.indexOf("-o")+1].replace("%(ext)s","mp3");
   mkdirSync(dirname(output),{recursive:true});
   writeFileSync(output,Buffer.concat([Buffer.from("ID3\u0004\u0000\u0000"),Buffer.alloc(1024)]));
   child.stdout.write("Creative Commons Test Track\n");
   child.emit("close",0);
  }catch(e){child.stderr.write(String(e));child.emit("close",1)}
 });
 return child;
}
const app=createYoutubeAudioService({spawn:mockSpawn});
const serverHttp=http.createServer((req,res)=>{
 Promise.resolve(app.handle(req,res,new URL(req.url,"http://internal"))).then(handled=>{
  if(handled===false&&!res.headersSent){res.writeHead(404);res.end();}
 }).catch(error=>{if(!res.headersSent){res.writeHead(500);res.end(String(error))}});
});
await new Promise(resolve=>serverHttp.listen(0,"127.0.0.1",resolve));
const root="http://127.0.0.1:"+serverHttp.address().port;
try{
 const invalid=await fetch(root+"/public/audio/jobs",{method:"POST",
  headers:{"content-type":"application/json"},body:JSON.stringify({sourceUrl:"https://open.spotify.com/track/1234567890123456789012",bitrate:192})});
 assert.equal(invalid.status,400,"No Spotify DRM download job");
 const valid=await fetch(root+"/public/audio/jobs",{method:"POST",
  headers:{"content-type":"application/json"},body:JSON.stringify({sourceUrl:"https://soundcloud.com/example/creative-commons-track",bitrate:192})});
 assert.equal(valid.status,202,"Public SoundCloud request should enqueue an MP3 job");
 const initial=await valid.json();
 assert.match(initial.id,/^[a-f0-9-]{36}$/);
 let result;
 for(let i=0;i<50;i++){
  result=await (await fetch(root+"/public/audio/jobs/"+initial.id)).json();
  if(result.status==="ready")break;
  if(result.status==="failed")throw Error(result.error);
  await new Promise(resolve=>setTimeout(resolve,5));
 }
 assert.equal(result.fileReady,true,"MP3 server must actually produce bytes before marking ready");
 const mp3=await fetch(root+"/public/audio/jobs/"+initial.id+"/file",{headers:{range:"bytes=0-15"}});
 assert.equal(mp3.status,206);
 assert.match(mp3.headers.get("content-type"),/audio\/mpeg/);
 assert.equal(mp3HeaderValid(Buffer.from(await mp3.arrayBuffer())),true);
 assert.match(mp3.headers.get("content-disposition"),/^attachment;.*\.mp3/);
 const playable=await fetch(root+"/public/audio/jobs/"+initial.id+"/file?inline=1",{headers:{range:"bytes=0-15"}});
 assert.equal(playable.status,206,"Full-length player can seek an inline MP3");
 assert.match(playable.headers.get("content-disposition"),/^inline;/);
 assert.match(playable.headers.get("content-type"),/audio\/mpeg/);
 assert.equal(mp3HeaderValid(Buffer.from(await playable.arrayBuffer())),true);
 assert.ok(client.includes('href+"?inline=1"'),"Native player must use inline mode, not the Chrome save endpoint");
 assert.ok(worker.includes('stream&&u.searchParams.get("inline")==="1"'),"Worker forwards only the sanitized inline playback flag");
}finally{
 app.close();await new Promise(resolve=>serverHttp.close(resolve));
}
console.log("Audio link platform matrix: "+catalogAudio.length+" audio-capable entries, "+onlyAudio.length+" audio-only, safe public MP3 job, protected-store fallback: PASS");
