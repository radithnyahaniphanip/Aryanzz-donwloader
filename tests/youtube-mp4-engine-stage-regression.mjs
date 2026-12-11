import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync(new URL("../public/downloader.js",import.meta.url),"utf8");
const from=source.indexOf("  async function muxYoutubeMp4("),to=source.indexOf("  async function waitForServiceWorkerController",from);
const mux=source.slice(from,to);
assert.ok(from>=0&&to>from);
const run=new Function("scenario",`return (async()=>{
 const calls=[];const activeDownloadController={signal:{aborted:false}};
 const navigator={deviceMemory:4},youtubeMuxMemoryBudget=()=>({maxTrack:250,maxCombined:300});
 const downloadResumePrefix=()=>'',formatDownloadSize=String;
 const directMediaSignatureMatches=bytes=>bytes?.[0]===1;
 const probeYoutubeTrack=async i=>{calls.push("probe:"+i.mode);return scenario==="no-probe"?null:{totalBytes:100};};
 const fetchYoutubeTrack=async i=>{
  calls.push("fetch:"+i.mode);
  if(i.mode==="video"&&scenario==="video-http"||i.mode==="audio"&&scenario==="audio-http")throw Error("HTTP 403");
  if(i.mode==="audio"&&scenario==="cancel")activeDownloadController.signal.aborted=true;
  return Uint8Array.of(i.mode==="audio"&&scenario==="audio-invalid"?0:1);
 };
 const loadBrowserFfmpeg=async()=>{calls.push("ffmpeg");throw Error("TEST_STOP_AFTER_LOAD");};
 ${mux}
 try{await muxYoutubeMp4({mode:"video",ext:"mp4"},{mode:"audio",ext:"m4a"},{},{parentElement:null},{},{},3);}
 catch(error){return {calls,error:error.message};}
})()`);
for(const [scenario,tail,message] of [
 ["video-http",["fetch:video"],/HTTP 403/],
 ["audio-http",["fetch:video","fetch:audio"],/HTTP 403/],
 ["audio-invalid",["fetch:video","fetch:audio"],/Signature audio/],
 ["cancel",["fetch:video","fetch:audio"],/dibatalkan/],
 ["ok",["fetch:video","fetch:audio","ffmpeg"],/TEST_STOP_AFTER_LOAD/],
 ["no-probe",["fetch:video","fetch:audio","ffmpeg"],/TEST_STOP_AFTER_LOAD/]
]){
 const result=await run(scenario);
 assert.deepEqual(result.calls,["probe:video","probe:audio",...tail],scenario);
 assert.match(result.error,message);
}
assert.match(source,/finally \{\s+clearEngineStatus\(\);\s+if\(activeDownloadController===runController\)/);
assert.match(source,/if\(engineStatus&&activeDownloadController===controller&&!controller\?\.signal\.aborted\)/);
assert.doesNotMatch(source,/await navigator\.serviceWorker\.ready/);
console.log("PASS MP4 stage order: bad or cancelled source never starts FFmpeg; engine status is reset on exit.");
