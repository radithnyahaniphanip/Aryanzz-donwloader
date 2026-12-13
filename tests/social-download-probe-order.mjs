import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";
const js=fs.readFileSync(process.argv[2]||new URL("../public/downloader.js",import.meta.url),"utf8");
const a=js.indexOf("    function socialProbePriority("),b=js.indexOf("    async function downloadFile(",a);
assert.ok(a>=0&&b>a);
const ready=vm.runInNewContext(js.slice(a,b)+"\nreadySocialProbes");
const candidate=(height=1080,videoOnly=false,ext="mp4")=>({height,videoOnly,ext});
const deferred=()=>{let resolve,reject;const task=new Promise((r,j)=>{resolve=r;reject=j});return {task,resolve,reject};};
const probe=(candidate,task)=>({candidate,task});
const valid=(candidate)=>({candidate,check:{valid:true}});
const deadline=p=>Promise.race([p,new Promise((_,reject)=>{const t=setTimeout(()=>reject(new Error("Waiting for slow equivalent source")),120);t.unref();})]);
{
 const slow=candidate(),fast=candidate(),s=deferred();
 const result=ready([probe(slow,s.task),probe(fast,Promise.resolve(valid(fast)))],"video","mp3");
 assert.equal((await deadline(result.next())).value.candidate,fast);
 await result.return();
 s.resolve(valid(slow));
}
{
 const preferred=candidate(1080),lower=candidate(720),split=candidate(1080,true),s=deferred();
 const result=ready([probe(preferred,s.task),probe(split,Promise.resolve(valid(split))),probe(lower,Promise.resolve(valid(lower)))],"video","mp3");
 const p=result.next();s.resolve(valid(preferred));
 assert.equal((await p).value.candidate,preferred);
 assert.equal((await result.next()).value.candidate,split);
 assert.equal((await result.next()).value.candidate,lower);
 assert.equal((await result.next()).done,true);
}
{
 const original=candidate(0,false,"mp3"),alt=candidate(0,false,"m4a"),s=deferred();
 const result=ready([probe(original,s.task),probe(alt,Promise.resolve(valid(alt)))],"audio","mp3");
 assert.equal((await deadline(result.next())).value.candidate,alt);
 s.resolve(valid(original));assert.equal((await result.next()).value.candidate,original);
}
{
 const original=candidate(0,false,"m4a"),alt=candidate(0,false,"webm"),s=deferred();
 const result=ready([probe(original,s.task),probe(alt,Promise.resolve(valid(alt)))],"audio","m4a");
 s.reject(new Error("provider rejected"));
 assert.equal((await result.next()).value.candidate,original);
 assert.equal((await result.next()).value.check.valid,true);
}
assert.ok(js.includes("for await(const result of readySocialProbes(probeTasks,mode,requestedAudioFormat))"));
assert.ok(js.includes('if(!result.check?.valid)'));
assert.ok(js.includes("convertYoutubeAudioStreamToMp3(input,result.check.extension,info,bar,progressText,progressMeta,audioBitrate)"));
console.log("PASS: verified same-quality race, MP4 order, MP3 conversion priority, original-format preference and rejection.");


{
 const firstGoodButBroken={mode:"video",height:1080,ext:"mp4",downloadUrl:'https://test.example/api/social-file?case=first'},
       fallback={...firstGoodButBroken,downloadUrl:'https://test.example/api/social-file?case=second'},
       lower={...firstGoodButBroken,height:720,downloadUrl:'https://test.example/api/social-file?case=lower'};
 const stop=js.indexOf("  function addAudioDiscovery",b);
 assert.ok(stop>b);
 function exercise(abort=false,alwaysFail=false) {
   const calls=[],saved=[],inspected=[];
   const fn=vm.runInNewContext(js.slice(a,stop)+"\ndownloadFile",{
     URL,DOMException,location:{origin:"https://test.example"},activeDownloadController:null,
     safeUrl:s=>new URL(s),safeFilename:s=>s,downloadTimeoutSignal:()=>undefined,
     fetch:async u=>{inspected.push(new URL(u).searchParams.get("case")); return {ok:true,json:async()=>({valid:true,extension:"mp4",bytes:40000})}},
     canStageExactMp4:()=>true,
     downloadStreamToBlob:async (u,bytes,filename,mime,mode,bar,txt,meta,box,opts)=>{
       const id=new URL(u).searchParams.get("case");
       calls.push([id,opts.exactHeight,opts.verifyExpectedSize]);
       if(id==="first"||alwaysFail)throw (abort?new DOMException("Cancelled","AbortError"):new Error("Transfer incomplete"));
     },
     handoffDownloadToChrome:()=>{throw new Error("Must not send an unvalidated fallback to Chrome");},
     resetDownloadRate:()=>{},remember:(u,filename)=>saved.push(filename)
   });
   const done=fn("https://tiktok.com/example","video",1080,{style:{},parentElement:{}},{},{title:"QA",formats:[firstGoodButBroken,fallback,lower]},"mp3",{});
   return {calls,saved,inspected,done};
 }
 const run=exercise();
 assert.equal(await run.done,"QA.mp4");
 assert.deepEqual(run.calls,[["first",1080,true],["second",1080,true]]);
 assert.deepEqual(run.saved,["QA.mp4"]);
 assert.ok(!run.inspected.includes("lower"));
 const aborted=exercise(true);
 await assert.rejects(aborted.done,{name:"AbortError"});
 assert.equal(aborted.calls.length,1);
 assert.equal(aborted.saved.length,0);
 const failed=exercise(false,true);
 await assert.rejects(failed.done,{code:"VIDEO_SOURCE_UNAVAILABLE"});
 assert.equal(failed.calls.length,2);
 assert.equal(failed.saved.length,0);
 console.log("PASS: complete-transfer failure retries exact 1080p, cancellation stops immediately, exhaustion does not save.");
}
