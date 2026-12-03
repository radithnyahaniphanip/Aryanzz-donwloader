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
// A stream access refusal after successful metadata must not trigger codec retries.
let streamCalls=0;
const deniedSpawn=(program,args)=>{
  assert.equal(program,"yt-dlp");
  const child=new EventEmitter();child.stdout=new PassThrough();child.stderr=new PassThrough();child.kill=()=>{};
  setImmediate(()=>{
    if(args.includes("-o")){
      streamCalls++;
      child.stderr.write("ERROR: HTTP Error 403: Forbidden");child.emit("close",1);
    }else{
      child.stdout.write(JSON.stringify({id:new URL(args.at(-1)).searchParams.get("v"),title:"Test",duration:60,formats:[
        {format_id:"18",ext:"mp4",height:360,vcodec:"avc1",acodec:"mp4a"}
      ]}));child.emit("close",0);
    }
  });return child;
};
const denied=createYoutubeMp4Service({spawn:deniedSpawn});
const deniedServer=http.createServer(async(req,res)=>{if(await denied.handle(req,res,new URL(req.url,"http://localhost"))===false){res.writeHead(404);res.end();}});
await new Promise(resolve=>deniedServer.listen(0,"127.0.0.1",resolve));
try{
  const origin="http://127.0.0.1:"+deniedServer.address().port;
  const started=await fetch(origin+"/youtube/mp4/jobs",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({videoId:"abcdefghijk",height:360})});
  assert.equal(started.status,202);
  const job=await started.json();let state;
  for(let i=0;i<40;i++){state=await(await fetch(origin+"/youtube/mp4/jobs/"+job.id)).json();if(state.status==="failed")break;await new Promise(resolve=>setTimeout(resolve,10));}
  assert.equal(state.status,"failed");assert.equal(state.errorCode,"YOUTUBE_STREAM_ACCESS_DENIED");
  assert.equal(streamCalls,1,"A source refusal must not be retried through another codec");
}finally{denied.close();await new Promise(resolve=>deniedServer.close(resolve));}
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
assert.ok(client.includes("downloadServerMp4")&&client.includes("/api/scrapr/youtube/mp4/qualities?id=")&&
  client.includes('const root="/api/scrapr/youtube/mp4"')&&client.includes('state.status==="ready"&&state.fileReady===true')&&
  client.includes('headers:{range:"bytes=0-0",accept:"video/mp4"}')&&client.includes("fileProbe.status!==206"),
  "The public downloader must connect the validated server MP4 job and stream its completed file to Chrome");
assert.ok(!client.includes("Railway"),"The backend vendor name must never appear in the user-facing downloader");
assert.ok(mp4Service.includes('conversion:"remux"') && mp4Service.includes('conversion:"recode"') &&
  mp4Service.includes('["--recode-video","mp4"]') && mp4Service.includes('timeout:210000'),
  "MP4 jobs must try exact-height remux first and then FFmpeg MP4 recoding for incompatible high-resolution codecs");
assert.ok(client.includes("youtubeAdaptiveMp4Safe")&&client.includes("downloadYoutubeProgressiveCandidate")&&client.includes("muxYoutubeMp4"),
  "The browser uses device-aware local muxing and verified progressive MP4 streams");
assert.ok(client.includes('height==="no-upscale"')===false);
assert.ok(client.includes('if(!hasAnyFormat&&!imageGallery){')&&client.includes("Pemutaran tetap tersedia melalui pemutar YouTube resmi."),
  "No-stream YouTube links retain an official playback fallback");
console.log("ARYANZZ YouTube MP4 backend isolation and verified browser fallback tests passed.");
