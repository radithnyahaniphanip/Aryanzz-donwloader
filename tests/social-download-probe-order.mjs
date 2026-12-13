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
