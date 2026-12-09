import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {scraprYoutubeInfo,handleScraprYoutubeRoute,youtubeVideoId} from "../src/scrapr-youtube.js";
import worker from "../src/index.js";

const videoId="dQw4w9WgXcQ";
const jobId="11111111-2222-3333-4444-555555555555";
const env={SCRAPR_BRIDGE_URL:"https://scrapr-node-production.up.railway.app",SCRAPR_BRIDGE_TOKEN:"unit-test-token-12345678901234567890"};

assert.equal(youtubeVideoId("https://www.youtube.com/watch?v="+videoId),videoId);
assert.equal(youtubeVideoId("https://youtu.be/"+videoId),videoId);
assert.equal(youtubeVideoId("https://www.youtube.com/shorts/"+videoId),videoId);
assert.equal(youtubeVideoId("https://evil.example/watch?v="+videoId),"");
assert.equal(youtubeVideoId("https://youtube.com/watch?v=bad"),"");
assert.equal(youtubeVideoId("http://localhost/watch?v="+videoId),"");

const dockerfile=await readFile(new URL("../integrations/scrapr-bridge/Dockerfile",import.meta.url),"utf8");
const mp4Source=await readFile(new URL("../integrations/scrapr-bridge/youtube-mp4.cjs",import.meta.url),"utf8");
const audioSource=await readFile(new URL("../integrations/scrapr-bridge/youtube-audio.cjs",import.meta.url),"utf8");
const releaseWorkflow=await readFile(new URL("../.github/workflows/deploy-cloudflare.yml",import.meta.url),"utf8");
assert.match(releaseWorkflow,/name: Verify live Railway MP4 and MP3 transfers \(required release gate\)[\s\S]*?if: always\(\) && \(\(github\.event_name == 'push' && github\.ref == 'refs\/heads\/main'\) \|\| github\.event_name == 'workflow_dispatch'\)/,
  "The live production Railway transfer gate must run for production releases or explicit manual dispatch, not every PR.");
assert.match(dockerfile,/yt-dlp-ejs/);
assert.match(mp4Source,/--js-runtimes","node/);
assert.match(audioSource,/--js-runtimes","node/);
const {actualHeights}=await import("../integrations/scrapr-bridge/youtube-mp4.cjs");
const only360={height:360,ext:"mp4",format_id:"18",vcodec:"h264",acodec:"aac"};
const with180={height:180,ext:"webm",format_id:"source-180",vcodec:"vp9",acodec:"none"};
assert.deepEqual(actualHeights({formats:[only360]}),[360],"Do not invent 180p when the source only has 360p");
assert.deepEqual(actualHeights({formats:[with180]}),[],"Video-only 180p still needs an audio stream");
assert.deepEqual(actualHeights({formats:[with180,only360]}),[180,360],"Expose 180p only from real source formats");
assert.match(audioSource,/const RATES=new Set\(\[128,192,256,320\]\)/);
assert.match(audioSource,/bitrates:\[\.\.\.RATES\]\.sort/);


const originalFetch=globalThis.fetch;
let calls=[];
let mockAudioBitrates=[128,192,256,320];
globalThis.fetch=async(input,init={})=>{
  const url=new URL(String(input));
  const headers=new Headers(init.headers||{});
  calls.push({url:url.href,method:init.method||"GET",authorization:headers.get("authorization"),range:headers.get("range"),body:init.body?JSON.parse(init.body):null});
  if(url.pathname==="/youtube/mp4/qualities"){
    return new Response(JSON.stringify({ok:true,id:videoId,title:"Demo video",duration:120,thumbnail:"https://i.ytimg.com/vi/"+videoId+"/hqdefault.jpg",heights:[180,360,720,720,123],maximumHeight:720}),{status:200,headers:{"content-type":"application/json"}});
  }
  if(url.pathname==="/youtube/audio/health"){
    const health={ok:true,format:"mp3",maxDurationSeconds:1800,maxFileMB:65};
    if(Array.isArray(mockAudioBitrates))health.bitrates=mockAudioBitrates;
    return new Response(JSON.stringify(health),{status:200,headers:{"content-type":"application/json"}});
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
  assert.deepEqual(info.serverMp3Bitrates,[128,192,256,320]);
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

  const workerInfo=await worker.fetch(new Request("https://aryanzz.example/api/info",{
    method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({url:"https://www.youtube.com/watch?v="+videoId})
  }),env);
  assert.equal(workerInfo.status,200);
  const workerData=await workerInfo.json();
  assert.equal(workerData.providerName,"Self-hosted yt-dlp");
  assert.equal(workerData.serverMp3Available,true);
  assert.deepEqual(workerData.serverMp3Bitrates,[128,192,256,320]);

  // Older live bridges do not advertise bitrates; never expose 320 kbps to them.
  mockAudioBitrates=null;
  const legacyInfo=await scraprYoutubeInfo("https://www.youtube.com/watch?v="+videoId,env);
  assert.deepEqual(legacyInfo.serverMp3Bitrates,[128,192,256]);
} finally {
  globalThis.fetch=originalFetch;
}

console.log("Railway YouTube yt-dlp metadata, authenticated jobs, progress and ranged MP4/MP3 proxy PASS");
