import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import worker from "../src/index.js";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const backend=read("src/index.js");
const downloader=read("public/downloader.js");

function extractFunction(source,startNeedle,endNeedle){
  const start=source.indexOf(startNeedle);
  const end=source.indexOf(endNeedle,start);
  assert.ok(start>=0&&end>start,"Expected function range: "+startNeedle);
  return source.slice(start,end).trim();
}

// Distinct YouTube player clients can return the same CDN path with different
// signatures/expiry query values. Keep each real URL as an independent candidate.
const workerDedupeSource=extractFunction(backend,"function dedupeHybridFormats(","async function hybridFetchJson(");
const workerDedupe=new Function(workerDedupeSource+"\nreturn dedupeHybridFormats;")();
const browserDedupeSource=extractFunction(downloader,"function browserDedupeFormats(","async function browserProviderJson(");
const browserDedupe=new Function(browserDedupeSource+"\nreturn browserDedupeFormats;")();
const signedFormats=["sig-a","sig-b","sig-c"].map(sig=>({
  mode:"video",height:720,ext:"mp4",instance:"https://www.youtube.com",
  url:"https://rr8-sh-ojnp05-ci.googlevideo.com/videoplayback?itag=22&sig="+sig
}));
assert.equal(workerDedupe(signedFormats).length,3,"Worker must preserve distinct signed Googlevideo URLs");
assert.equal(browserDedupe(signedFormats).length,3,"Browser refresh must preserve distinct signed Googlevideo URLs");

// Exercise the actual Worker endpoint: the initial InnerTube/googlevideo URL
// returns 403, then the Worker re-resolves the same video and uses a verified
// same-quality Piped stream. Repeat for audio so MP3 conversion can consume it.
const videoId="abcdefghijk";
const initialVideo="https://rr8-sh-ojnp05-ci.googlevideo.com/videoplayback?id="+videoId+"&itag=22&expire=1";
const initialAudio="https://rr8-sh-ojnp05-ci.googlevideo.com/videoplayback?id="+videoId+"&itag=140&expire=1";
const freshVideo="https://pipedproxy.ducks.party/video.mp4?itag=22&id="+videoId+"&signature=refreshed-video";
const freshAudio="https://pipedproxy.ducks.party/audio.m4a?itag=140&id="+videoId+"&signature=refreshed-audio";
const originalFetch=globalThis.fetch;
const calls={denied:0,video:0,audio:0,player:0};
try{
  globalThis.fetch=async(input,init={})=>{
    const url=new URL(typeof input==="string"?input:input?.url||String(input));
    if(url.hostname==="raw.githubusercontent.com"||url.hostname==="api.invidious.io")
      return new Response("directory temporarily unavailable",{status:503});
    if(url.hostname==="www.youtube.com"&&url.pathname==="/youtubei/v1/player"){
      calls.player++;
      return Response.json({playabilityStatus:{status:"ERROR",reason:"No player stream in test"}});
    }
    if(url.hostname==="pipedapi.ducks.party"&&url.pathname==="/streams/"+videoId){
      return Response.json({
        title:"Regression test source",duration:90,
        videoStreams:[{url:freshVideo,format:"MPEG_4",mimeType:"video/mp4",quality:"720p",height:720,width:1280,videoOnly:false,bitrate:1200000}],
        audioStreams:[{url:freshAudio,format:"M4A",mimeType:"audio/mp4",quality:"M4A",bitrate:128000}]
      });
    }
    if(url.hostname==="rr8-sh-ojnp05-ci.googlevideo.com"){
      calls.denied++;
      return new Response("Forbidden",{status:403,headers:{"content-type":"text/plain"}});
    }
    if(url.hostname==="pipedproxy.ducks.party"){
      const audio=url.pathname.endsWith(".m4a");
      if(audio)calls.audio++;else calls.video++;
      const bytes=new Uint8Array([0,0,0,16,102,116,121,112,105,115,111,109,0,0,2,0]);
      const range=new Headers(init.headers||{}).get("range");
      if(range){
        return new Response(bytes,{status:206,headers:{
          "content-type":audio?"audio/mp4":"video/mp4",
          "content-length":"16","content-range":"bytes 0-15/128","accept-ranges":"bytes"
        }});
      }
      const full=new Uint8Array(128);full.set(bytes);
      return new Response(full,{status:200,headers:{
        "content-type":audio?"audio/mp4":"video/mp4","content-length":"128","accept-ranges":"bytes"
      }});
    }
    return new Response("not found",{status:404});
  };

  const makeProbe=({url,ext,mode,height})=>{
    const target=new URL("https://aryanzz.local/api/youtube/hybrid/file");
    target.searchParams.set("url",url);
    target.searchParams.set("ext",ext);
    target.searchParams.set("title","regression-test");
    target.searchParams.set("instance","https://www.youtube.com");
    target.searchParams.set("probe","1");
    target.searchParams.set("videoId",videoId);
    target.searchParams.set("height",String(height||0));
    target.searchParams.set("mode",mode);
    return new Request(target.href);
  };

  const videoResponse=await worker.fetch(makeProbe({url:initialVideo,ext:"mp4",mode:"video",height:720}),{});
  assert.equal(videoResponse.status,200,"A 403 InnerTube stream should trigger a same-quality provider refresh");
  const videoProof=await videoResponse.json();
  assert.equal(videoProof.ok,true);
  assert.equal(videoProof.signatureValid,true,"The replacement must pass MP4 byte-signature validation");
  assert.equal(videoProof.resolvedUrl,freshVideo,"Return the exact refreshed URL so Chrome does not reuse the expired CDN URL");
  assert.equal(videoProof.resolvedProvider,"Piped");
  assert.equal(videoProof.totalBytes,128);

  const audioResponse=await worker.fetch(makeProbe({url:initialAudio,ext:"m4a",mode:"audio",height:0}),{});
  assert.equal(audioResponse.status,200,"A 403 audio stream should trigger the same provider refresh");
  const audioProof=await audioResponse.json();
  assert.equal(audioProof.ok,true);
  assert.equal(audioProof.signatureValid,true,"The replacement audio must pass M4A container validation");
  assert.equal(audioProof.resolvedUrl,freshAudio);
  assert.equal(audioProof.resolvedProvider,"Piped");
  assert.equal(audioProof.totalBytes,128);
  assert.ok(calls.denied>=4,"Both original streams should be rejected before fallback");
  assert.ok(calls.video>0&&calls.audio>0,"The refreshed provider must supply both video and audio files");
  assert.ok(calls.player>=3,"A provider refresh must request fresh YouTube metadata");
}finally{
  globalThis.fetch=originalFetch;
}

// The browser must send the video ID, exact height, and mode to the Worker,
// then use the verified replacement URL returned by the preflight response.
assert.ok(downloader.includes('+"&videoId="+encodeURIComponent(info.videoId||"")+"&height="+encodeURIComponent(Number(item.height)||0)+"&mode="+encodeURIComponent(item.mode||"video")'),
  "Mux preflight must include exact source identity, height and mode");
assert.ok(downloader.includes('const sourceMode=selected.mode==="video"?"video":mode;')&&
  downloader.includes('+"&videoId="+encodeURIComponent(info.videoId||"")+"&height="+encodeURIComponent(Number(selected.height)||0)+"&mode="+encodeURIComponent(sourceMode)'),
  "Direct MP4/MP3 preflight must include exact source identity, height and mode");
assert.ok(downloader.includes("resolvedUrl:check.resolvedUrl||")&&downloader.includes("resolvedInstance:check.resolvedInstance||"),
  "Adaptive mux preflight must retain the refreshed URL and trusted instance");
assert.ok(downloader.includes("resolvedParams.set(\"url\",resolved.href)")&&downloader.includes("resolvedParams.set(\"instance\",resolvedInstance)"),
  "Chrome handoff must use the exact URL that passed the source probe");
assert.ok(downloader.includes("/api/youtube/hybrid/browser-file?")&&downloader.includes("waitForServiceWorkerController")&&downloader.includes("browserStream=true"),
  "Keep the Service Worker browser-network fallback after Worker-side public-provider refresh");
assert.ok(downloader.includes("3,12")&&downloader.includes("HTTP (?:403|404|410|429|5")&&downloader.includes("expired|signature/i.test(item)"),
  "Try a bounded set of same-quality provider URLs and refresh after expired/denied streams");

console.log("YouTube MP4/MP3 403 recovery regression passed: signed URL rotation, exact-quality fallback, byte validation and refreshed Chrome handoff.");
