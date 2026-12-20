import assert from "node:assert/strict";
import worker from "../src/index.js";

const videoId="aqz-KE-bpKQ";
const sourceUrl="https://www.youtube.com/watch?v="+videoId;
const backendEnv={
  PLATFORM_API_ORIGIN:"https://platform-backend.example",
  PLATFORM_API_TOKEN:"render-backend-test-token-123456789"
};
const calls=[];
const originalFetch=globalThis.fetch;

globalThis.fetch=async(input,init={})=>{
  const url=new URL(String(input));
  const headers=new Headers(init.headers||{});
  calls.push({url:url.href,method:init.method||"GET",authorization:headers.get("authorization"),range:headers.get("range"),body:init.body?JSON.parse(init.body):null});
  if(url.origin!=="https://platform-backend.example")throw new Error("Unexpected external provider request: "+url.origin);
  if(url.pathname==="/api/info"){
    return new Response(JSON.stringify({
      ok:true,title:"Render yt-dlp fixture",duration:120,extractor:"yt-dlp",
      audioAvailable:true,
      formats:[
        {mode:"video",height:180,ext:"mp4"},
        {mode:"video",height:360,ext:"mp4"},
        {mode:"video",height:720,ext:"mp4"},
        {mode:"audio",ext:"mp3"}
      ]
    }),{status:200,headers:{"content-type":"application/json"}});
  }
  if(url.pathname==="/api/download"){
    const audio=url.searchParams.get("mode")==="audio";
    const bytes=audio
      ?new Uint8Array([73,68,51,4,0,0,0,0])
      :new Uint8Array([0,0,0,8,102,116,121,112,105,115,111,109]);
    const range=headers.get("range");
    if(range){
      const match=/^bytes=(\\d+)-(\\d+)$/.exec(range);
      if(!match)return new Response(null,{status:416});
      const start=Number(match[1]),end=Math.min(bytes.length-1,Number(match[2]));
      const chunk=bytes.slice(start,end+1);
      return new Response(chunk,{status:206,headers:{
        "content-type":audio?"audio/mpeg":"video/mp4",
        "content-length":String(chunk.length),
        "content-range":`bytes ${start}-${end}/${bytes.length}`,
        "accept-ranges":"bytes",
        "content-disposition":'attachment; filename="render-fixture.'+(audio?"mp3":"mp4")+'"'
      }});
    }
    return new Response(bytes,{status:200,headers:{
      "content-type":audio?"audio/mpeg":"video/mp4",
      "content-length":String(bytes.length),
      "content-disposition":'attachment; filename="render-fixture.'+(audio?"mp3":"mp4")+'"'
    }});
  }
  throw new Error("Unexpected Render backend route: "+url.pathname);
};

try{
  const infoResponse=await worker.fetch(new Request("https://aryanzz.example/api/info",{
    method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify({url:sourceUrl,fast:true})
  }),backendEnv);
  assert.equal(infoResponse.status,200);
  const info=await infoResponse.json();
  assert.equal(info.providerName,"Self-hosted yt-dlp");
  assert.equal(info.providerReady,true);
  assert.deepEqual(info.serverMp4Heights,[180,360,720]);
  assert.equal(info.serverMp3Available,true);
  assert.equal(calls.at(-1).authorization,"Bearer "+backendEnv.PLATFORM_API_TOKEN);

  const videoProbe=new URL("https://aryanzz.example/api/download");
  videoProbe.searchParams.set("url",sourceUrl);
  videoProbe.searchParams.set("mode","video");
  videoProbe.searchParams.set("quality","720");
  videoProbe.searchParams.set("probe","1");
  const videoProbeResponse=await worker.fetch(new Request(videoProbe.href),backendEnv);
  const videoProof=await videoProbeResponse.json();
  assert.equal(videoProbeResponse.status,200);
  assert.equal(videoProof.ready,true);
  assert.equal(videoProof.mode,"video");
  assert.equal(videoProof.quality,720);

  const videoDownloadUrl=new URL(videoProbe.href);
  videoDownloadUrl.searchParams.delete("probe");
  videoDownloadUrl.searchParams.set("title","Render fixture");
  const videoResponse=await worker.fetch(new Request(videoDownloadUrl.href),backendEnv);
  assert.equal(videoResponse.status,200);
  assert.equal(videoResponse.headers.get("content-type"),"video/mp4");
  assert.match(videoResponse.headers.get("content-disposition"),/render-fixture\.mp4/);
  const videoBytes=new Uint8Array(await videoResponse.arrayBuffer());
  assert.equal(String.fromCharCode(...videoBytes.slice(4,8)),"ftyp");
  assert.equal(calls.at(-1).authorization,"Bearer "+backendEnv.PLATFORM_API_TOKEN);

  const rangedVideoResponse=await worker.fetch(new Request(videoDownloadUrl.href,{headers:{range:"bytes=0-7"}}),backendEnv);
  assert.equal(rangedVideoResponse.status,206);
  assert.equal(rangedVideoResponse.headers.get("content-range"),"bytes 0-7/12");
  assert.equal((await rangedVideoResponse.arrayBuffer()).byteLength,8);
  assert.equal(calls.at(-1).range,"bytes=0-7","The Worker must forward browser Range requests to the self-hosted backend.");

  const audioProbe=new URL("https://aryanzz.example/api/download");
  audioProbe.searchParams.set("url",sourceUrl);
  audioProbe.searchParams.set("mode","audio");
  audioProbe.searchParams.set("bitrate","320");
  audioProbe.searchParams.set("probe","1");
  const audioProbeResponse=await worker.fetch(new Request(audioProbe.href),backendEnv);
  assert.equal(audioProbeResponse.status,200);
  assert.equal((await audioProbeResponse.json()).ready,true);

  const audioDownloadUrl=new URL(audioProbe.href);
  audioDownloadUrl.searchParams.delete("probe");
  const audioResponse=await worker.fetch(new Request(audioDownloadUrl.href),backendEnv);
  assert.equal(audioResponse.status,200);
  assert.equal(audioResponse.headers.get("content-type"),"audio/mpeg");
  const audioBytes=new Uint8Array(await audioResponse.arrayBuffer());
  assert.equal(String.fromCharCode(...audioBytes.slice(0,3)),"ID3");
  const audioRequest=new URL(calls.at(-1).url);
  assert.equal(audioRequest.searchParams.get("bitrate"),"320");
  assert.equal(calls.at(-1).authorization,"Bearer "+backendEnv.PLATFORM_API_TOKEN);

  console.log("PASS self-hosted yt-dlp: Worker preflights exact MP4 quality and MP3 bitrate, then streams verified attachment responses to Chrome.");
}finally{
  globalThis.fetch=originalFetch;
}
