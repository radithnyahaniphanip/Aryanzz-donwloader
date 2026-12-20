import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const src=readFileSync(new URL("../public/downloader.js",import.meta.url),"utf8");
const piece=(first,next)=>{const a=src.indexOf(first);const b=src.indexOf(next,a+first.length);assert.ok(a>=0&&b>a);return src.slice(a,b)};
const state=()=>{const classes=new Set(),attrs=new Map(),track={classList:{add:t=>classes.add(t),remove:t=>classes.delete(t),toggle:(t,on)=>on?classes.add(t):classes.delete(t)},setAttribute:(k,v)=>attrs.set(k,v),removeAttribute:k=>attrs.delete(k),dataset:{},parentElement:{}};return {track,attrs,classes,bar:{style:{},parentElement:track},status:{dataset:{}},meta:{}}};
const snapshot=[];
let fakeFetch=async()=>{throw new Error("Unexpected fetch");};
const ctx={Number,Date,Math,URL,DOMException,fetch:(...a)=>fakeFetch(...a),sampleDownloadRate:()=>({rate:1024}),formatDownloadSize:n=>n+" B",formatDownloadRate:n=>n+" B/s",formatDownloadEta:n=>n+"s",safeUrl:v=>new URL(v),platformEntryForUrl:()=>true,platformIdForUrl:()=>"youtube",safeFilename:v=>v,downloadTimeoutSignal:()=>undefined,activeDownloadController:null,setTimeout:fn=>{fn()},remember:()=>{},addReadyDownloadLink:(container,href,file)=>snapshot.push([href,file])};
vm.createContext(ctx);
vm.runInContext(piece("  function updateDownloadProgress(","  function duration(")+piece("  function handoffDownloadToChrome(","  async function downloadSocialRanges(")+piece("  async function downloadSelfHostedFile(","  async function downloadServerMp4(")+";globalThis.updateDownloadProgress=updateDownloadProgress;globalThis.handoff=handoffDownloadToChrome;globalThis.server=downloadSelfHostedFile;",ctx);
const v=state();const run=o=>ctx.updateDownloadProgress(v.bar,v.status,v.meta,o);
run({stage:"Video",received:999,total:1000,base:0,span:38});
assert.match(v.status.textContent,/99% tahap ini/);
assert.equal(v.attrs.get("aria-valuenow"),"38");
assert.match(v.meta.textContent,/999 B \/ 1000 B/);
assert.doesNotMatch(v.meta.textContent,/Total|100%/);
run({stage:"Video",received:1000,total:1000});
assert.match(v.status.textContent,/Data tahap ini diterima · file belum siap/);
assert.equal(v.attrs.get("aria-valuenow"),"95");
assert.match(v.meta.textContent,/1000 B \/ 1000 B/);
run({stage:"Audio",received:20,total:0});
assert.ok(v.classes.has("is-indeterminate"));
assert.ok(!v.attrs.has("aria-valuenow"));
assert.doesNotMatch(v.status.textContent,/%/);
ctx.handoff({}, "/file", "media.mp4",v.bar,v.status,v.meta);
assert.equal(v.track.hidden,true);assert.ok(!v.attrs.has("aria-valuenow"));
assert.match(v.meta.textContent,/tidak dapat melihat progres atau memastikan file tersimpan/);
const server=state(), observed=[];
const responses=[{id:"job",status:"queued"},{status:"queued",progress:0},{status:"processing",progress:37},{status:"ready",fileReady:true}];
fakeFetch=async()=>{observed.push([server.status.textContent,server.attrs.get("aria-valuenow")]);return {ok:true,json:async()=>responses.shift()};};
await ctx.server("https://www.youtube.com/watch?v=test","audio",480,server.bar,server.status,server.meta,{},320);
assert.ok(observed.some(([s,p])=>s==="Menunggu antrean server…"&&p===undefined));
assert.ok(observed.some(([s,p])=>s==="Memproses MP3 di server…"&&p==="37"));
assert.equal(server.track.hidden,true);
assert.deepEqual(snapshot.at(-1),["/api/youtube/server/audio/jobs/job/file","aryanzz-media.mp3"]);
const failed=state(), before=snapshot.length;
const broken=[{id:"job",status:"queued"},{status:"failed",error:"Source rejected"}];
fakeFetch=async()=>({ok:true,json:async()=>broken.shift()});
await assert.rejects(ctx.server("https://www.youtube.com/watch?v=test","video",1080,failed.bar,failed.status,failed.meta),/Source rejected/);
assert.equal(snapshot.length,before);
assert.match(src,/querySelectorAll\("\[data-ary-mp3-manual-save\],\[data-aryanzz-retry-download\]"\)/);
console.log("MP4/MP3 progress: measured bytes, unknown totals, queue, failed jobs and Chrome handoff passed.");


let saved=0;
Object.assign(ctx,{Blob,Uint8Array,TypeError,navigator:{deviceMemory:4},browserMediaContentType:()=>{},
  saveBrowserBlob:async()=>{saved++},finishDownloadStats:()=>{},readBrowserChunk:reader=>reader.read()});
vm.runInContext(piece("  async function downloadStreamToBlob(","  function handoffDownloadToChrome(")
  +piece("  async function readSocialMp3Input(","    async function downloadFile(url, mode, quality, bar, progressText, info={}, requestedAudioFormat")
  +";globalThis.buffered=downloadStreamToBlob;globalThis.audioInput=readSocialMp3Input;",ctx);
const transferState=state();
const mockResponse=(status,length,partial=false,drop=false)=>new Response(new ReadableStream({
  pull(controller){
    if(this.sent){if(drop)controller.error(new TypeError("network error"));else controller.close();return;}
    this.sent=true;controller.enqueue(new Uint8Array(partial||drop?4:length));
  }
}),{status,headers:{"content-length":length,"content-type":"audio/mpeg",
  "x-aryanzz-media-validation":"signature-ok",...(partial?{"content-range":"bytes 0-3/8"}:{})}});
const buffered=()=>ctx.buffered("/file",8,"audio.mp3","audio/mpeg","audio",
  transferState.bar,transferState.status,transferState.meta,{}, {requireSignature:true,verifyExpectedSize:true});
const audioInput=()=>ctx.audioInput(new URL("https://example.test/file"),8,transferState.bar,transferState.status,transferState.meta);
for(const respond of [()=>mockResponse(206,4,true),()=>mockResponse(200,4),()=>mockResponse(200,8,false,true)]){
  fakeFetch=async()=>respond();
  for(const invoke of [buffered,audioInput])await assert.rejects(invoke(),{code:"MEDIA_VALIDATION_FAILED"});
}
assert.equal(saved,0);
fakeFetch=async()=>mockResponse(200,8);
assert.equal((await buffered()).size,8);
assert.equal((await audioInput()).length,8);
assert.equal(saved,1);
console.log("Partial responses, size mismatches and interrupted streams are rejected before saving or conversion.");
