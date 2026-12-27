import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../public/downloader.js',import.meta.url),'utf8');
const read=source.slice(source.indexOf('  async function readBrowserChunk('),source.indexOf('  function mp4FourCC'));
const controller=new AbortController();
const get=runInNewContext(read+'\nreadBrowserChunk',{setTimeout,clearTimeout,DOMException,activeDownloadController:controller});
let cancelled=0;
const stalled={read:()=>new Promise(()=>{}),cancel:()=>{cancelled++;return Promise.resolve();}};
await assert.rejects(()=>get(stalled,20),e=>e.code==='TRANSFER_IDLE_TIMEOUT');
assert.equal(cancelled,1);
const abrupt=get(stalled,1000);controller.abort();
await assert.rejects(()=>abrupt,e=>e.name==='AbortError');
assert.equal(cancelled,2);
const fresh=runInNewContext(read+'\nreadBrowserChunk',{setTimeout,clearTimeout,DOMException,activeDownloadController:null});
const bytes=new Uint8Array([1,2,3]);
assert.equal((await fresh({read:()=>Promise.resolve({done:false,value:bytes})},20)).value,bytes);
assert.equal((await fresh({read:()=>Promise.resolve({done:true})},20)).done,true);
console.log('PASS idle timeout, cancel while stalled, normal chunks and EOF');

const slice=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
const internals=read+slice("  function boundedResumeOperation(","  function openDownloadResumeDb")+
  slice("  async function fetchWithHeaderTimeout(","  async function fetchYoutubeTrackRanges")+
  slice("  async function fetchYoutubeTrack(item","  async function muxYoutubeMp4");
const mockBytes=Uint8Array.of(1,2,3,4,5,6,7,8),calls=[],progress=[];
const make=(mockFetch,ctrl=null)=>new Function("activeDownloadController","fetch","browserHybridMediaUrl","formatDownloadSize","updateDownloadProgress","setTimeout","clearTimeout","fetchYoutubeTrackRanges",internals+"\nreturn {boundedResumeOperation,fetchWithHeaderTimeout,fetchYoutubeTrack};")(
  ctrl,async(input,init)=>{calls.push(input);return mockFetch(input,init)},url=>new URL(url),String,
  (_b,_p,_m,x)=>progress.push(x.received),
  (fn,ms)=>setTimeout(fn,ms===25000?20:ms===30000?25:ms),clearTimeout,
  ()=>{throw Error("Unexpected range path")});
const expectHeaders={headers:{"content-type":"video/mp4","content-length":"8"}};
const run=f=>f.fetchYoutubeTrack({mode:"video",url:"https://fixture.invalid/owned.mp4",ext:"mp4",height:240},
  {title:"Authorized fixture",url:"https://fixture.invalid/owned"},100,{},{},{},"Tahap 1/3",0,38,1,{totalBytes:8});
const never=()=>new Promise(()=>{});
assert.equal(await make(never).boundedResumeOperation(never,"fallback",null,15),"fallback");
const storageCtrl=new AbortController(),storage=make(never,storageCtrl).boundedResumeOperation(never,"cancelled",storageCtrl.signal,2000);
storageCtrl.abort();assert.equal(await storage,"cancelled");
assert.deepEqual(await run(make(()=>new Response(mockBytes,expectHeaders))),mockBytes);
assert.deepEqual(progress,[0,8]);assert.equal(calls.length,1);
await assert.rejects(run(make(()=>new Response(mockBytes.subarray(0,4),expectHeaders))),e=>e.code==="MEDIA_VALIDATION_FAILED");
calls.length=0;progress.length=0;
await assert.rejects(run(make(input=>{
  if(String(input).startsWith("https://fixture.invalid/owned.mp4"))throw new TypeError("CORS blocked");
  assert.match(String(input),/^\/api\/youtube\/hybrid\/file\?/);
  return new Response(JSON.stringify({error:"Provider unavailable"}),{status:502,headers:{"content-type":"application/json"}});
})),/Tahap 1\/3 tidak bisa diambil \(HTTP 502\)/);
assert.equal(calls.length,2,"One existing transfer fallback after CORS rejection; no second alternative or retry.");
assert.equal(progress.length,0,"502 error body must never be counted as media bytes.");
calls.length=0;progress.length=0;
assert.deepEqual(await run(make(input=>{
  if(String(input).startsWith("https://fixture.invalid/owned.mp4"))throw new TypeError("CORS blocked");
  assert.match(String(input),/^\/api\/youtube\/hybrid\/file\?/);
  return new Response(mockBytes,expectHeaders);
})),mockBytes);
assert.equal(calls.length,2,"Existing fallback succeeds only when exact bytes actually arrive.");
assert.deepEqual(progress,[0,8]);

await assert.rejects(run(make(()=>new Response(new ReadableStream({start(c){c.enqueue(mockBytes.subarray(0,2))}}),expectHeaders))),e=>e.code==="TRANSFER_IDLE_TIMEOUT");
let slowCalls=0;
await assert.rejects(run(make((_u,i)=>new Promise((_resolve,reject)=>{slowCalls++;i.signal.addEventListener("abort",()=>reject(i.signal.reason))}))),e=>e.code==="TRANSFER_HEADER_TIMEOUT");
assert.equal(slowCalls,1,"A source header stall must not queue another transfer behind it.");
const cancelCtrl=new AbortController();
let ready=false;
const pending=run(make(()=>new Response(new ReadableStream({start(){ready=true}}),expectHeaders),cancelCtrl));
while(!ready)await new Promise(r=>setTimeout(r,1));
cancelCtrl.abort();await assert.rejects(pending,e=>e.name==="AbortError");
console.log("PASS adaptive cache fallback, exact bytes, truncated track, stalled body/header and prompt cancellation.");

// A successful preflight must survive the boundary between selection and transfer.
const item={mode:"video",url:"https://fixture.invalid/owned.mp4",ext:"mp4",height:240};
const checkTrack=runInNewContext(slice("  async function probeYoutubeTrack(","  async function fetchYoutubeTrack(")+"\nprobeYoutubeTrack",{
 browserHybridMediaUrl:url=>new URL(url),downloadTimeoutSignal:()=>undefined,
 fetch:async()=>Response.json({ok:true,status:206,signatureValid:true,totalBytes:8})
});
const proof=await checkTrack(item,{});
assert.equal(proof.ok,true);assert.equal(proof.signatureValid,true);
let parts=0;
const transfer=new Function("browserHybridMediaUrl","fetchYoutubeTrackRanges","activeDownloadController",internals+"\nreturn fetchYoutubeTrack;")(
 url=>new URL(url),(target,size)=>{assert.match(target,/^\/api\/youtube\/hybrid\/file\?/);assert.equal(size,8);parts++;return mockBytes},null);
assert.deepEqual(await transfer(item,{},100,{},{},{},"Video",0,38,1,proof),mockBytes);
assert.equal(parts,1);
console.log("PASS verified 206 probe reaches ranged track transfer");
