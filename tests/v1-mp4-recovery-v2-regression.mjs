import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import worker from "../src/index.js";

const source=readFileSync(new URL("../public/downloader.js",import.meta.url),"utf8");
const start=source.indexOf("async function muxYoutubeMp4(");
const end=source.indexOf("async function waitForServiceWorkerController(",start);
assert.ok(start>=0&&end>start,"Keep the YouTube adaptive mux function");
const body=source.slice(start,end).trim();
const decl=body.indexOf('const outputExt="mp4"'),firstUse=body.indexOf('progressText.textContent="Memeriksa ukuran komponen');
assert.ok(decl>=0&&decl<firstUse,"No temporal-dead-zone outputExt crash");

const audioStart=source.indexOf("function youtubeAudioForVideo(");
const audioEnd=source.indexOf("function youtubeQualityEstimate(",audioStart);
assert.ok(audioStart>=0&&audioEnd>audioStart,"Restore independent V1-compatible YouTube audio pairing");
const findAudio=new Function(source.slice(audioStart,audioEnd).trim()+"\nreturn youtubeAudioForVideo;")();
const video={mode:"video",ext:"webm",height:720,instance:"https://video.example",provider:"Piped",videoOnly:true,url:"https://video.example/v.webm"};
const candidateA={mode:"audio",ext:"m4a",instance:video.instance,provider:video.provider,url:"https://video.example/audio.m4a",bitrate:128000};
const other={...candidateA,instance:"https://different.example"};
assert.equal(findAudio(video,[other,candidateA]),candidateA,"Old V1 fallback pairs WebM video with compatible M4A audio from same instance");
assert.equal(findAudio(video,[other]),null,"Do not merge unrelated providers");
assert.equal(findAudio(video,[{...candidateA,url:""}]),null,"Do not select an unplayable audio URL");

const successes=[],attemptGroups=[];
const mkMux=(transfer=async()=>new Uint8Array(2048),load=async()=>globalThis.__mockFfmpeg)=>new Function(
  "navigator","youtubeMuxMemoryBudget","downloadResumePrefix","probeYoutubeTrack","fetchYoutubeTrack",
  "loadBrowserFfmpeg","formatDownloadSize","formatDownloadRate","inspectMp4Blob","saveBrowserBlob",
  "safeFilename","remember","clearDownloadChunks","activeDownloadController",
  body+"\nreturn muxYoutubeMp4;"
)(
  {deviceMemory:4},()=>({maxTrack:100*1024*1024,maxCombined:180*1024*1024}),
  ()=> "resume",async()=>({totalBytes:2048}),
  transfer,
  load,bytes=>bytes+" bytes",()=> "128KB/s",
  async(blob,_duration,height)=>{
    assert.equal(blob.type,"video/mp4","Never falsely label a WebM container as MP4");
    assert.equal(height,720,"Preserve the original source resolution");
    assert.equal(blob.size,4096);
  },
  async(blob,filename)=>{successes.push({blob,filename});},
  name=>name,()=>{},async()=>{},null
);
const fakeProgress=()=>({
  bar:{style:{width:"0%"},parentElement:{classList:{add(){},remove(){}},setAttribute(){}}},
  text:{textContent:"",parentElement:{}},
  meta:{textContent:"",parentElement:{}}
});
const createFfmpeg=returns=>{
  const args=[];
  const ffmpeg={
    on(){},off(){},
    async deleteFile(){},
    async writeFile(){},
    async readFile(){return new Uint8Array(4096)},
    async exec(argv){
      args.push(argv);
      return returns[Math.min(args.length-1,returns.length-1)];
    }
  };
  return {ffmpeg,args};
};
try{
  let mock=createFfmpeg([1,0]);
  globalThis.__mockFfmpeg=mock.ffmpeg;
  let p=fakeProgress();
  const filename=await mkMux()(video,candidateA,{url:"https://www.youtube.com/watch?v=abcdefghijk",title:"V1 Recovered"},p.bar,p.text,p.meta,3);
  assert.match(filename,/\.mp4$/i);
  assert.equal(mock.args.length,2,"Codec-copy failure must retry AAC audio conversion");
  assert.ok(mock.args[0].includes("-c:v")&&mock.args[0].includes("copy"));
  assert.ok(mock.args[1].includes("-c:a")&&mock.args[1].includes("aac"));
  assert.ok(mock.args[1].includes("aryanzz-video.webm"),"Retain WebM input extension for FFmpeg decoding");
  assert.ok(mock.args[1].includes("aryanzz-output.mp4"),"Encode a real MP4 container");
  attemptGroups.push(mock.args.length);

  mock=createFfmpeg([1,1,0]);globalThis.__mockFfmpeg=mock.ffmpeg;p=fakeProgress();
  const recovered=await mkMux()(video,candidateA,{url:"https://www.youtube.com/watch?v=abcdefghijk",title:"V1 Recovered"},p.bar,p.text,p.meta,3);
  assert.match(recovered,/\.mp4$/i);
  assert.equal(mock.args.length,3,"For <=1080p, try V1's H264 recovery after copy and AAC have failed");
  assert.ok(mock.args[2].includes("libx264"),"Third bounded recovery attempt reencodes video only when necessary");
  attemptGroups.push(mock.args.length);

  const ultra={...video,height:4320};
  mock=createFfmpeg([1,1,1]);globalThis.__mockFfmpeg=mock.ffmpeg;p=fakeProgress();
  await assert.rejects(mkMux()(ultra,candidateA,{url:"https://www.youtube.com/watch?v=abcdefghijk",title:"8K"},p.bar,p.text,p.meta,3),/belum bisa dikonversi/);
  assert.equal(mock.args.length,2,"No unsafe 8K reencoding on a memory-bound Android device");
}finally{delete globalThis.__mockFfmpeg}

// Failed component transfer must never start the heavy local engine.
for(const failingMode of ["video","audio"]){
  let loads=0;const attempts=[];const p=fakeProgress();
  const run=mkMux(async item=>{attempts.push(item.mode);if(item.mode===failingMode)throw Error("fixture source HTTP 403");return new Uint8Array(2048);},async()=>{loads++;throw Error("unexpected engine load");});
  await assert.rejects(run(video,candidateA,{url:"https://www.youtube.com/watch?v=abcdefghijk",title:"Authorized fixture"},p.bar,p.text,p.meta,3),/fixture source HTTP 403/);
  assert.equal(loads,0,"No orphan FFmpeg download on failed "+failingMode);
  assert.deepEqual(attempts,failingMode==="video"?["video"]:["video","audio"]);
}
const waitStart=source.indexOf("async function waitForServiceWorkerController("),waitEnd=source.indexOf("\n  // MP3 output",waitStart);
assert.ok(waitStart>=0&&waitEnd>waitStart);
const callbacks=new Map();
const serviceWorker={controller:null,ready:new Promise(()=>{}),addEventListener:(key,fn)=>callbacks.set(key,fn),removeEventListener:key=>callbacks.delete(key)};
const wait=new Function("navigator",source.slice(waitStart,waitEnd)+"\nreturn waitForServiceWorkerController;")({serviceWorker});
assert.equal(await wait(10),false,"A never-ready service worker cannot trap the download");
assert.equal(callbacks.size,0);
console.log("PASS failed-stream preflight and bounded service worker readiness");

const originalFetch=globalThis.fetch;
const searches=[];
const realUrl="https://www.tiktok.com/@tabolasound/video/7312345678901234567";
try{
  globalThis.fetch=async(input,init={})=>{
    const url=new URL(typeof input==="string"?input:input?.url||String(input));
    if(url.hostname==="www.tiktok.com"&&url.pathname==="/search/video"){
      const q=url.searchParams.get("q")||"";
      searches.push(q);
      if(q.toLowerCase()==="tabola bale")return new Response(
        "<html><body><div>DJ Tabola Bale viral song</div><a href='"+realUrl+"'>DJ Tabola Bale edit viral</a></body></html>",
        {status:200,headers:{"content-type":"text/html"}});
      return new Response("<html></html>",{status:200,headers:{"content-type":"text/html"}});
    }
    if(url.hostname==="www.tikwm.com")return new Response("Public index blocked",{status:403});
    return new Response("",{status:200,headers:{"content-type":"text/html"}});
  };
  const response=await worker.fetch(new Request("https://aryanzz.local/api/social/search",{
    method:"POST",headers:{"content-type":"application/json","cf-connecting-ip":"203.0.113.72"},
    body:JSON.stringify({platform:"tiktok",query:"DJ tabola bale",mediaType:"video"})
  }),{});
  assert.equal(response.status,200);
  const data=await response.json();
  assert.equal(data.ok,true);
  assert.ok(searches.includes("DJ tabola bale")&&searches.includes("tabola bale"),"Retried TikTok public-title search using the old exact title");
  assert.ok(data.results.some(item=>item.url===realUrl&&item.platform==="tiktok"),"Genuine TikTok video from the original platform must appear");
  assert.ok(data.results.every(item=>item.verified===false&&item.searchOnly===true),"Result discovery must never pretend it has verified downloadable MP4");
}finally{globalThis.fetch=originalFetch}
console.log("Recovered V1: AAC/H264 MP4 fallback and DJ-prefix TikTok title discovery passed",attemptGroups);
