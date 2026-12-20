import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {scraprYoutubeInfo,handleScraprYoutubeRoute,youtubeVideoId} from "../src/scrapr-youtube.js";
import worker from "../src/index.js";

const videoId="dQw4w9WgXcQ";
const jobId="11111111-2222-3333-4444-555555555555";
const env={SCRAPR_BRIDGE_URL:"https://scrapr-node-production.up.railway.app",SCRAPR_BRIDGE_TOKEN:"unit-test-token-12345678901234567890",SCRAPR_BRIDGE_ENABLED:"true"};

assert.equal(youtubeVideoId("https://www.youtube.com/watch?v="+videoId),videoId);
assert.equal(youtubeVideoId("https://youtu.be/"+videoId),videoId);
assert.equal(youtubeVideoId("https://www.youtube.com/shorts/"+videoId),videoId);
assert.equal(youtubeVideoId("https://evil.example/watch?v="+videoId),"");
assert.equal(youtubeVideoId("https://youtube.com/watch?v=bad"),"");
assert.equal(youtubeVideoId("http://localhost/watch?v="+videoId),"");

const dockerfile=await readFile(new URL("../integrations/scrapr-bridge/Dockerfile",import.meta.url),"utf8");
const mp4Source=await readFile(new URL("../integrations/scrapr-bridge/youtube-mp4.cjs",import.meta.url),"utf8");
const audioSource=await readFile(new URL("../integrations/scrapr-bridge/youtube-audio.cjs",import.meta.url),"utf8");
assert.match(dockerfile,/yt-dlp-ejs/);
assert.match(mp4Source,/--js-runtimes","node/);
assert.match(audioSource,/--js-runtimes","node/);
const {actualHeights}=await import("../integrations/scrapr-bridge/youtube-mp4.cjs");
const only360={height:360,ext:"mp4",format_id:"18",vcodec:"h264",acodec:"aac"};
const with180={height:180,ext:"webm",format_id:"source-180",vcodec:"vp9",acodec:"none"};
assert.deepEqual(actualHeights({formats:[only360]}),[360],"Do not invent 180p when the source only has 360p");
assert.deepEqual(actualHeights({formats:[with180]}),[],"Video-only 180p still needs an audio stream");
assert.deepEqual(actualHeights({formats:[with180,only360]}),[180,360],"Expose 180p only from real source formats");


const originalFetch=globalThis.fetch;
let calls=[];
globalThis.fetch=async(input,init={})=>{
  const url=new URL(String(input));
  const headers=new Headers(init.headers||{});
  calls.push({url:url.href,method:init.method||"GET",authorization:headers.get("authorization"),range:headers.get("range"),body:init.body?JSON.parse(init.body):null});
  if(url.origin==="https://platform-backend.example"&&url.pathname==="/api/info"){
    return new Response(JSON.stringify({ok:true,title:"Render yt-dlp fixture",duration:120,thumbnail:"https://i.ytimg.com/vi/"+videoId+"/hqdefault.jpg",extractor:"yt-dlp",audioAvailable:true,formats:[{mode:"video",height:180,ext:"mp4"},{mode:"video",height:360,ext:"mp4"},{mode:"video",height:720,ext:"mp4"},{mode:"audio",ext:"mp3"}]}),{status:200,headers:{"content-type":"application/json"}});
  }
  if(url.origin==="https://platform-backend.example"&&url.pathname==="/api/download"){
    const audio=url.searchParams.get("mode")==="audio";
    const bytes=audio?new Uint8Array([73,68,51,4,0,0,0,0]):new Uint8Array([0,0,0,8,102,116,121,112,105,115,111,109]);
    return new Response(bytes,{status:200,headers:{"content-type":audio?"audio/mpeg":"video/mp4","content-length":String(bytes.length),"content-disposition":'attachment; filename="render-fixture.'+(audio?"mp3":"mp4")+'"'}});
  }
  if(url.pathname==="/youtube/mp4/qualities"){
    return new Response(JSON.stringify({ok:true,id:videoId,title:"Demo video",duration:120,thumbnail:"https://i.ytimg.com/vi/"+videoId+"/hqdefault.jpg",heights:[180,360,720,720,123],maximumHeight:720}),{status:200,headers:{"content-type":"application/json"}});
  }
  if(url.pathname==="/youtube/audio/health"){
    return new Response(JSON.stringify({ok:true,format:"mp3",maxDurationSeconds:1800,maxFileMB:65}),{status:200,headers:{"content-type":"application/json"}});
  }
  if(url.pathname==="/youtube/mp4/jobs"&&init.method==="POST"){
    return new Response(JSON.stringify({ok:true,id:jobId,status:"processing",progress:0,fileReady:false}),{status:202,headers:{"content-type":"application/json"}});
  }
  if(url.pathname==="/youtube/audio/jobs"&&init.method==="POST"){
    return new Response(JSON.stringify({ok:true,id:jobId,status:"queued",progress:0,fileReady:false}),{status:202,headers:{"content-type":"application/json"}});
  }
  if(url.pathname==="/youtube/mp4/jobs/"+jobId){
    return new Response(JSON.stringify({ok:true,id:jobId,status:"ready",progress:100,fileReady:true,actualHeight:720}),{status:200,headers:{"content-type":"application/json"}});
  }
  if(url.pathname==="/youtube/audio/jobs/"+jobId){
    return new Response(JSON.stringify({ok:true,id:jobId,status:"ready",progress:100,fileReady:true,bytes:1024}),{status:200,headers:{"content-type":"application/json"}});
  }
  if(url.pathname==="/youtube/mp4/jobs/"+jobId+"/file"){
    return new Response(new Uint8Array([0,0,0,4,102,116,121,112]),{status:206,headers:{"content-type":"video/mp4","content-length":"8","content-range":"bytes 0-7/100","accept-ranges":"bytes","content-disposition":"attachment; filename*=UTF-8''demo-720p.mp4"}});
  }
  if(url.pathname==="/youtube/audio/jobs/"+jobId+"/file"){
    return new Response(new Uint8Array([73,68,51,4,0,0,0,0]),{status:200,headers:{"content-type":"audio/mpeg","content-length":"8","accept-ranges":"bytes","content-disposition":"attachment; filename*=UTF-8''demo.mp3"}});
  }
  throw new Error("Unexpected Railway route: "+url.pathname);
};

try {
  const info=await scraprYoutubeInfo("https://www.youtube.com/watch?v="+videoId,env);
  assert.equal(info.providerName,"Self-hosted yt-dlp");
  assert.equal(info.providerReady,true);
  assert.deepEqual(info.serverMp4Heights,[180,360,720]);
  assert.equal(info.serverMp3Available,true);
  assert.ok(info.formats.some(item=>item.mode==="video"&&item.height===720&&item.ext==="mp4"));
  assert.ok(info.formats.some(item=>item.mode==="audio"&&item.ext==="mp3"));
  assert.ok(calls.every(call=>call.authorization==="Bearer "+env.SCRAPR_BRIDGE_TOKEN));

  const mp4Start=await handleScraprYoutubeRoute(new Request("https://aryanzz.example/api/youtube/server/mp4/jobs",{
    method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify({url:"https://youtu.be/"+videoId,height:180})
  }),env);
  assert.equal(mp4Start.status,202);
  assert.equal((await mp4Start.json()).id,jobId);
  assert.deepEqual(calls.at(-1).body,{videoId,height:180});

  const audioStart=await handleScraprYoutubeRoute(new Request("https://aryanzz.example/api/youtube/server/audio/jobs",{
    method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify({url:"https://youtu.be/"+videoId,bitrate:192})
  }),env);
  assert.equal(audioStart.status,202);
  assert.equal((await audioStart.json()).status,"queued");
  assert.deepEqual(calls.at(-1).body,{videoId,bitrate:192});

  const invalid=await handleScraprYoutubeRoute(new Request("https://aryanzz.example/api/youtube/server/mp4/jobs",{
    method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify({url:"https://evil.example/video/"+videoId,height:720})
  }),env);
  assert.equal(invalid.status,400);

  const invalidQuality=await handleScraprYoutubeRoute(new Request("https://aryanzz.example/api/youtube/server/mp4/jobs",{
    method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify({url:"https://youtu.be/"+videoId,height:999})
  }),env);
  assert.equal(invalidQuality.status,400);

  const status=await handleScraprYoutubeRoute(new Request("https://aryanzz.example/api/youtube/server/mp4/jobs/"+jobId),env);
  assert.equal(status.status,200);
  assert.equal((await status.json()).fileReady,true);

  const file=await handleScraprYoutubeRoute(new Request("https://aryanzz.example/api/youtube/server/mp4/jobs/"+jobId+"/file",{headers:{range:"bytes=0-7"}}),env);
  assert.equal(file.status,206);
  assert.equal(file.headers.get("content-type"),"video/mp4");
  assert.equal(file.headers.get("content-range"),"bytes 0-7/100");
  assert.equal(calls.at(-1).range,"bytes=0-7");
  assert.equal((await file.arrayBuffer()).byteLength,8);

  const audioFile=await handleScraprYoutubeRoute(new Request("https://aryanzz.example/api/youtube/server/audio/jobs/"+jobId+"/file"),env);
  assert.equal(audioFile.status,200);
  assert.equal(audioFile.headers.get("content-type"),"audio/mpeg");
  assert.equal((await audioFile.arrayBuffer()).byteLength,8);

  const noToken=await handleScraprYoutubeRoute(new Request("https://aryanzz.example/api/youtube/server/mp4/jobs",{
    method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({url:"https://youtu.be/"+videoId,height:720})
  }),{SCRAPR_BRIDGE_URL:env.SCRAPR_BRIDGE_URL});
  assert.equal(noToken.status,503);

  const backendEnv={PLATFORM_API_ORIGIN:"https://platform-backend.example",PLATFORM_API_TOKEN:"render-backend-test-token-123456789"};
  const workerInfo=await worker.fetch(new Request("https://aryanzz.example/api/info",{
    method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({url:"https://www.youtube.com/watch?v="+videoId})
  }),backendEnv);
  assert.equal(workerInfo.status,200);
  const workerData=await workerInfo.json();
  assert.equal(workerData.providerName,"Self-hosted yt-dlp");
  assert.equal(workerData.serverMp3Available,true);
  assert.deepEqual(workerData.serverMp4Heights,[180,360,720]);
  assert.equal(calls.at(-1).url,"https://platform-backend.example/api/info");
  assert.equal(calls.at(-1).authorization,"Bearer "+backendEnv.PLATFORM_API_TOKEN,"Worker must authenticate to the self-hosted Render backend, not the legacy bridge.");
  const videoProbeUrl=new URL("https://aryanzz.example/api/download");
  videoProbeUrl.searchParams.set("url","https://www.youtube.com/watch?v="+videoId);
  videoProbeUrl.searchParams.set("mode","video");videoProbeUrl.searchParams.set("quality","720");videoProbeUrl.searchParams.set("probe","1");
  const videoProbeResponse=await worker.fetch(new Request(videoProbeUrl.href),backendEnv);
  const videoProof=await videoProbeResponse.json();
  assert.equal(videoProbeResponse.status,200);assert.equal(videoProof.ready,true);assert.equal(videoProof.mode,"video");assert.equal(videoProof.quality,720);
  assert.equal(calls.at(-1).url,"https://platform-backend.example/api/info","Download preflight must verify real formats before Chrome handoff.");
  const videoDownloadUrl=new URL(videoProbeUrl.href);videoDownloadUrl.searchParams.delete("probe");videoDownloadUrl.searchParams.set("title","Render fixture");
  const videoDownload=await worker.fetch(new Request(videoDownloadUrl.href),backendEnv);
  assert.equal(videoDownload.status,200);assert.equal(videoDownload.headers.get("content-type"),"video/mp4");
  assert.match(videoDownload.headers.get("content-disposition"),/render-fixture\.mp4/);
  assert.equal(new Uint8Array(await videoDownload.arrayBuffer())[4],102);
  assert.equal(new URL(calls.at(-1).url).pathname,"/api/download");
  assert.equal(calls.at(-1).authorization,"Bearer "+backendEnv.PLATFORM_API_TOKEN);
  const audioProbeUrl=new URL("https://aryanzz.example/api/download");
  audioProbeUrl.searchParams.set("url","https://www.youtube.com/watch?v="+videoId);
  audioProbeUrl.searchParams.set("mode","audio");audioProbeUrl.searchParams.set("bitrate","320");audioProbeUrl.searchParams.set("probe","1");
  const audioProbeResponse=await worker.fetch(new Request(audioProbeUrl.href),backendEnv);
  assert.equal(audioProbeResponse.status,200);assert.equal((await audioProbeResponse.json()).ready,true);
  const audioDownloadUrl=new URL(audioProbeUrl.href);audioDownloadUrl.searchParams.delete("probe");
  const audioDownload=await worker.fetch(new Request(audioDownloadUrl.href),backendEnv);
  assert.equal(audioDownload.status,200);assert.equal(audioDownload.headers.get("content-type"),"audio/mpeg");
  assert.equal(new URL(calls.at(-1).url).searchParams.get("bitrate"),"320","The requested 320 kbps MP3 bitrate must reach the Render backend.");
  assert.equal(calls.at(-1).authorization,"Bearer "+backendEnv.PLATFORM_API_TOKEN);
} finally {
  globalThis.fetch=originalFetch;
}

console.log("Explicitly enabled legacy bridge unit fixture: YouTube yt-dlp metadata, authenticated jobs, progress and ranged MP4/MP3 proxy PASS");
