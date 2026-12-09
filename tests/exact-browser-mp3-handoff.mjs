import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
const source=readFileSync(new URL("../public/downloader.js",import.meta.url),"utf8");
const a=source.indexOf("  async function convertYoutubeAudioStreamToMp3(");
const b=source.indexOf("  async function downloadYoutubeProgressiveCandidate",a);
assert.ok(a>=0&&b>a);
const functionSource=source.slice(a,b).trim();
const fileModule=new URL("../public/exact-mp3-output.mjs",import.meta.url);
const fixture=bitrate=>{
 const args=["-v","error","-f","lavfi","-i","sine=frequency=330:duration=0.5","-ar","44100",
  "-codec:a","libmp3lame","-b:a",bitrate+"k","-f","mp3","pipe:1"];
 const proc=spawnSync("ffmpeg",args);assert.ifError(proc.error);assert.equal(proc.status,0);
 return proc.stdout;
};
const exact=fixture(320),different=fixture(128);
async function run(output,{bitrate=320,failDecode=false,abortDuringDecode=false,deviceMemory=4,build="2.0.9499-preview.1234abcd"}={}){
 let saves=0,decodes=0,encode=0;
 const cleanup=[],moduleRequests=[];
 const controller=new AbortController();
 const track={classList:{add(){},remove(){}},setAttribute(){},removeAttribute(){}};
 const progress={parentElement:null},meta={};
 const engine={
  async writeFile(){},
  async exec(args,timeout){
   if(args.includes("libmp3lame")){
    encode++;assert.equal(args[args.indexOf("-b:a")+1],bitrate+"k");
    assert.equal(args[args.indexOf("-fs")+1],String((deviceMemory<=2?24:80)*1024*1024));
    return 0;
   }
   decodes++;assert.equal(saves,0,"Chrome handoff must not precede the full decode");
   assert.deepEqual(args,["-v","error","-xerror","-err_detect","explode","-i","aryanzz-output-audio.mp3","-map","0:a:0","-f","null","-"]);
   assert.equal(timeout,120000);
   if(abortDuringDecode)controller.abort();
   if(failDecode)return 1;
   const decoded=spawnSync("ffmpeg",["-v","error","-xerror","-err_detect","explode","-i","pipe:0","-map","0:a:0","-f","null","-"],{input:output});
   assert.ifError(decoded.error);return decoded.status;
  },
  async readFile(){return output;},
  async deleteFile(file){cleanup.push(file);}
 };
 // Test the exact production function; only resolve the versioned same-origin
 // module to its byte-identical file in this disposable Node fixture.
 class LocalModuleUrl extends URL{
  constructor(path,origin){
   assert.equal(origin,"https://fixture.aryanzz.test");assert.equal(path,"/exact-mp3-output.mjs");
   super(fileModule.href);moduleRequests.push(this.searchParams);
  }
 }
 const make=new Function("document","URL","location","navigator","activeDownloadController","loadBrowserFfmpeg","formatDownloadSize","safeFilename","saveBrowserBlob",
  "return ("+functionSource+");");
 const convert=make({querySelector:()=>({content:build})},LocalModuleUrl,{origin:"https://fixture.aryanzz.test"},{deviceMemory},controller,async()=>engine,String,x=>x,
  async(blob,name)=>{
   assert.equal(decodes,1);assert.equal(blob.type,"audio/mpeg");assert.equal(name,"fixture.mp3");
   assert.deepEqual(new Uint8Array(await blob.arrayBuffer()),new Uint8Array(output));saves++;return "blob:fixture";
  });
 let error=null,result=null;
 try{result=await convert(new Uint8Array([1,2,3,4]),"wav",{title:"fixture",duration:999},
  {parentElement:track,style:{}},progress,meta,bitrate);}
 catch(failure){error=failure;}
 if(moduleRequests.length)assert.equal(moduleRequests[0].get("v"),build);
 if(encode)assert.deepEqual(cleanup,["aryanzz-input-audio.wav","aryanzz-output-audio.mp3"]);
 return {error,result,saves,decodes,encode,meta:meta.textContent};
}
let r=await run(exact);assert.equal(r.error,null);assert.equal(r.saves,1);assert.equal(r.result,"fixture.mp3");assert.match(r.meta,/320 kbps terverifikasi/);
for(const file of [different,exact.subarray(0,-1),new Uint8Array(24*1024*1024-1)]){
 r=await run(file,{deviceMemory:2});assert.equal(r.error?.code,"AUDIO_MP3_CONVERSION_FAILED");assert.equal(r.decodes,0);assert.equal(r.saves,0);
}
r=await run(exact,{failDecode:true});assert.match(r.error?.message,/didekode/);assert.equal(r.decodes,1);assert.equal(r.saves,0);
r=await run(exact,{abortDuringDecode:true});assert.equal(r.error?.name,"AbortError");assert.equal(r.saves,0);
r=await run(exact,{bitrate:64});assert.match(r.error?.message,/Bitrate/);assert.equal(r.encode,0);assert.equal(r.saves,0);
r=await run(exact,{build:"stale"});assert.match(r.error?.message,/Versi/);assert.equal(r.encode,0);assert.equal(r.saves,0);
console.log("PASS browser conversion function: versioned module, exact pre-handoff bitrate, bounded output, mandatory full decode, abort/no fallback and no early save");
const callerAt=source.indexOf("  async function downloadYouTube(");
const callerEnd=source.indexOf("  async function downloadFile(",callerAt);
assert.ok(callerAt>=0&&callerEnd>callerAt);
const makeCaller=new Function("activeDownloadController","selectDistinctYoutubeSources","downloadYoutubeProgressiveCandidate",
 "postJson","downloadFile","downloadSelfHostedFile","refreshYoutubeProviderInfo",
 "return ("+source.slice(callerAt,callerEnd).trim()+");");
const fixtureUrl="https://fixture.aryanzz.test/audio";
async function caller({browserError,publicError,firstFailureBeforeRefresh=false}={}){
 const track={url:fixtureUrl,ext:"mp3",mode:"audio"}, info={
  providerName:"Hybrid",providerReady:true,serverMp3Available:true,formats:[track]};
 let alt=0,server=0,chosen=0,candidates=0;
 const choose=makeCaller(new AbortController(),formats=>formats,async()=>{
  candidates++;
  if(firstFailureBeforeRefresh&&candidates===1)throw new Error("HTTP 403");
  throw browserError;
 },async()=>{alt++;return {providerName:"Public API",providerReady:true};},
 async(...args)=>{chosen=args[8];if(publicError)throw publicError;return "fixture.mp3";},
 async()=>{server++;throw new Error("unexpected Railway fallback");},
 async()=>({...info,formats:[{...track,url:fixtureUrl+"?latest"}]}));
 let error=null,result=null;
 try{result=await choose(fixtureUrl,"audio",0,{},{},{},info,"mp3",3,undefined,320);}
 catch(failure){error=failure;}
 return {error,result,alt,server,chosen,candidates};
}
const proofFailure=Object.assign(new Error("bitrate frame berbeda"),{code:"AUDIO_MP3_CONVERSION_FAILED"});
for(const browserError of [proofFailure,Object.assign(new Error("engine unavailable"),{code:"FFMPEG_LOAD_FAILED"}),new DOMException("Aborted","AbortError")]){
 const fail=await caller({browserError});assert.equal(fail.error,browserError);assert.equal(fail.alt+fail.server,0);
}
const refreshedFail=await caller({browserError:proofFailure,firstFailureBeforeRefresh:true});
assert.equal(refreshedFail.candidates,2);assert.equal(refreshedFail.error,proofFailure);assert.equal(refreshedFail.alt+refreshedFail.server,0);
const preserve=await caller({browserError:new Error("no usable source")});
assert.equal(preserve.chosen,320);assert.equal(preserve.result,"fixture.mp3");assert.equal(preserve.server,0);
const failAlternative=await caller({browserError:new Error("no usable source"),publicError:proofFailure});
assert.equal(failAlternative.chosen,320);assert.equal(failAlternative.error,proofFailure);assert.equal(failAlternative.server,0);
console.log("PASS existing browser caller: no fallback on proof failure/cancellation/encoder failure, preserves requested bitrate on an eligible source retry");
