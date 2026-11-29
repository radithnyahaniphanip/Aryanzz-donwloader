import assert from "node:assert/strict";
import http from "node:http";
import {EventEmitter} from "node:events";
import {PassThrough} from "node:stream";
import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
const require=createRequire(import.meta.url);
const {createYoutubeMp4Service,idValid,heightValid,actualHeights,metadataAccessIssue,downloadAccessIssue}=
  require("../integrations/scrapr-bridge/youtube-mp4.cjs");
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
assert.equal(idValid("dQw4w9WgXcQ"),true);
assert.equal(idValid("http://127.0.0.1"),false);
assert.equal(idValid("abc"),false);
assert.equal(heightValid(1080),true);
assert.equal(heightValid(9999),false);
assert.equal(metadataAccessIssue("Sign in to confirm you are not a bot").code,"YOUTUBE_SERVER_VERIFICATION_REQUIRED");
assert.equal(metadataAccessIssue("Sign in to confirm your age").code,"YOUTUBE_SOURCE_RESTRICTED");
assert.equal(metadataAccessIssue("HTTP Error 429: Too Many Requests").retryAfterSeconds,300);
assert.equal(metadataAccessIssue("HTTP Error 403: Forbidden").code,"YOUTUBE_METADATA_ACCESS_DENIED");
assert.equal(downloadAccessIssue("ERROR: HTTP Error 403: Forbidden").code,"YOUTUBE_STREAM_ACCESS_DENIED");
assert.equal(downloadAccessIssue("ERROR: HTTP Error 429: Too Many Requests").retryable,true);
assert.equal(downloadAccessIssue("Sign in to confirm you are not a bot").retryAfterSeconds,90);
assert.equal(downloadAccessIssue("This video is private").retryable,false);
assert.deepEqual(actualHeights({formats:[
  {ext:"mp4",height:720,vcodec:"avc1",acodec:"none"},
  {ext:"mp4",height:1080,vcodec:"avc1",acodec:"none"},
  {ext:"m4a",vcodec:"none",acodec:"mp4a"}
]}),[720,1080],"Only actual video heights with compatible M4A can be downloaded");
assert.deepEqual(actualHeights({formats:[
  {ext:"mp4",height:4320,vcodec:"avc1",acodec:"none"}
]}),[],"8K without compatible audio must never be falsely advertised");
assert.deepEqual(actualHeights({formats:[
  {ext:"webm",height:2160,vcodec:"vp9",acodec:"none"},
  {ext:"webm",vcodec:"none",acodec:"opus"}
]}),[2160],"2K WebM video plus a separate Opus audio stream must be advertised for a real MP4 conversion fallback");
const app=createYoutubeMp4Service();
const server=http.createServer(async(req,res)=>{
  const result=await app.handle(req,res,new URL(req.url,"http://localhost"));
  if(result===false){res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const origin="http://127.0.0.1:"+server.address().port;
try{
  const health=await (await fetch(origin+"/youtube/mp4/health")).json();
  assert.equal(health.ok,true);
  assert.equal(health.maxConcurrentJobs,1);
  const invalid=await fetch(origin+"/youtube/mp4/qualities?id=not-a-youtube-id");
  assert.equal(invalid.status,400);
  const invalidJob=await fetch(origin+"/youtube/mp4/jobs",{method:"POST",
    headers:{"content-type":"application/json"},
    body:JSON.stringify({videoId:"https://127.0.0.1",height:8000})});
  assert.equal(invalidJob.status,400);
  const missing=await fetch(origin+"/youtube/mp4/jobs/00000000-0000-4000-8000-000000000000");
  assert.equal(missing.status,404);
}finally{
  app.close();
  await new Promise(resolve=>server.close(resolve));
}
// A YouTube server-verification response must open a short global cooldown.
let clock=1_000_000,spawnCalls=0;
const fakeSpawn=(program,args)=>{
  assert.equal(program,"yt-dlp");
  spawnCalls++;
  const child=new EventEmitter();
  child.stdout=new PassThrough();child.stderr=new PassThrough();child.kill=()=>{};
  setImmediate(()=>{
    if(spawnCalls===1){
      child.stderr.write("ERROR: Sign in to confirm you are not a bot");
      child.emit("close",1);
      return;
    }
    const videoId=new URL(args.at(-1)).searchParams.get("v");
    child.stdout.write(JSON.stringify({id:videoId,title:"Public test video",duration:60,formats:[
      {format_id:"18",ext:"mp4",height:360,vcodec:"avc1",acodec:"mp4a"}
    ]}));
    child.emit("close",0);
  });
  return child;
};
const cooldown=createYoutubeMp4Service({spawn:fakeSpawn,now:()=>clock});
const cooldownServer=http.createServer(async(req,res)=>{
  const handled=await cooldown.handle(req,res,new URL(req.url,"http://localhost"));
  if(handled===false){res.writeHead(404);res.end();}
});
await new Promise(resolve=>cooldownServer.listen(0,"127.0.0.1",resolve));
const cooldownOrigin="http://127.0.0.1:"+cooldownServer.address().port;
try{
  const first=await fetch(cooldownOrigin+"/youtube/mp4/qualities?id=dQw4w9WgXcQ");
  const firstData=await first.json();
  assert.equal(first.status,503);
  assert.equal(firstData.code,"YOUTUBE_SERVER_VERIFICATION_REQUIRED");
  assert.equal(firstData.retryAfterSeconds,90);
  assert.equal(first.headers.get("retry-after"),"90","Clients should receive a standard Retry-After header");
  const second=await fetch(cooldownOrigin+"/youtube/mp4/qualities?id=abcdefghijk");
  const secondData=await second.json();
  assert.equal(second.status,503,"A server-level YouTube verification barrier applies across video IDs");
  assert.ok(secondData.retryAfterSeconds>0&&secondData.retryAfterSeconds<=90);
  assert.equal(spawnCalls,1,"Do not repeatedly query YouTube during its verification cooldown");
  const job=await fetch(cooldownOrigin+"/youtube/mp4/jobs",{method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify({videoId:"abcdefghijk",height:360})});
  assert.equal(job.status,503,"Direct job creation must preserve the same source-verification status");
  assert.equal(spawnCalls,1);
  clock+=91_000;
  const recovered=await fetch(cooldownOrigin+"/youtube/mp4/qualities?id=abcdefghijk");
  const recoveredData=await recovered.json();
  assert.equal(recovered.status,200,"The source can be checked again after cooldown");
  assert.deepEqual(recoveredData.heights,[360]);
  assert.equal(spawnCalls,2);
}finally{
  cooldown.close();
  await new Promise(resolve=>cooldownServer.close(resolve));
}
const bridge=read("integrations/scrapr-bridge/server.cjs");
const docker=read("integrations/scrapr-bridge/Dockerfile");
const worker=read("src/scrapr-integration.js");
const client=read("public/downloader.js");
const mp4Service=read("integrations/scrapr-bridge/youtube-mp4.cjs");
assert.ok(bridge.includes('createYoutubeMp4Service')&&bridge.includes('path.startsWith("/youtube/mp4/")'));
assert.ok(docker.includes("yt-dlp")&&docker.includes("ffmpeg")&&docker.includes("youtube-mp4.cjs"));
assert.ok(worker.includes("handleScraprYoutubeMp4")&&worker.includes('stream=matched[2]==="file"'));
assert.ok(worker.includes("response.body,{status:response.status"),"Cloudflare should stream file responses, not buffer whole HD MP4");
assert.ok(worker.includes("YOUTUBE_HD_BUCKETS"),"Rate-limit public metadata and job creation");
assert.ok(client.includes("addRailwayYoutubeMp4Panel"));
assert.ok(mp4Service.includes('conversion:"remux"') && mp4Service.includes('conversion:"recode"') &&
  mp4Service.includes('["--recode-video","mp4"]') && mp4Service.includes('timeout:210000'),
  "MP4 jobs must try exact-height remux first and then FFmpeg MP4 recoding for incompatible high-resolution codecs");
assert.ok(client.includes("/api/scrapr/youtube/mp4/qualities?id="));
assert.ok(client.includes("/api/scrapr/youtube/mp4/jobs"));
assert.ok(client.includes("retryAfterSeconds")&&client.includes("coba lagi setelah sekitar ")&&client.includes("state.errorCode")&&client.includes("state.retryable"),
  "MP4 UI should show the actual YouTube verification cooldown instead of asking users to retry blindly");
assert.ok(client.includes('height==="no-upscale"')===false);
assert.ok(client.includes('if(!hasAnyFormat&&!imageGallery){')&&client.includes("addRailwayYoutubeMp4Panel(box,url.href"),"Railway MP4 must be visible on pasted YouTube links, even when hybrid provider has no formats");
console.log("ARYANZZ Railway HD MP4: real heights, server jobs, worker stream, strict input and UI tests passed.");
