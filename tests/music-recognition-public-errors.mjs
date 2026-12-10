import assert from "node:assert/strict";
import worker from "../src/index.js";

const origin="https://aryanzz.example";
const audio=new Uint8Array(204),view=new DataView(audio.buffer);
for(const [offset,word] of [[0,"RIFF"],[8,"WAVE"],[12,"fmt "],[36,"data"]])
 audio.set(new TextEncoder().encode(word),offset);
for(const [offset,value] of [[4,196],[16,16],[24,8000],[28,8000],[40,160]])view.setUint32(offset,value,true);
for(const [offset,value] of [[20,1],[22,1],[32,1],[34,8]])view.setUint16(offset,value,true);
audio.fill(128,44); // Synthetic 20 ms PCM silence, no personal audio.
const form=()=>{const data=new FormData();data.append("file",new Blob([audio],{type:"audio/wav"}),"silence.wav");return data;};
const cfg={AUDD_API_TOKEN:"fixture-only",PLATFORM_API_ORIGIN:"https://extractor.invalid",PLATFORM_API_TOKEN:"fixture-only"};
const recognition={AUDD_API_TOKEN:"fixture-only"};
const recognize="/api/music/recognize",scan="/api/music/scan-video";
let i=0;
const request=(path,env,options={})=>worker.fetch(new Request(origin+path,{method:options.method||"POST",
 headers:{origin:options.origin||origin,"cf-connecting-ip":options.ip||"192.0.2."+(++i),...(options.headers||{})},
 ...(options.method==="OPTIONS"?{}:{body:options.body??form()})
}),env);
const json=(payload,status=200)=>new Response(JSON.stringify(payload),{status,headers:{"content-type":"application/json"}});
const sentinel="Synthetic private diagnostic: AUDD_API_TOKEN developer setup";
const denied=(code="900")=>json({status:"error",error:{error_code:code,error_message:sentinel}});
const noLeak=async(response,status=502)=>{
 assert.equal(response.status,status);
 const data=await response.json();
 assert.equal(data.ok,false);
 assert.equal(data.code,"recognition_unavailable");
 assert.equal(data.retryable,false);
 assert.deepEqual(Object.keys(data).sort(),["code","error","ok","retryable"]);
 assert.doesNotMatch(data.error,/token|secret|billing|audd|shazam|dashboard|diagnostic|900|extractor/i);
 return data;
};
const initialFetch=globalThis.fetch;
const calls=[];
let serve=()=>{throw Error("Unexpected outbound call");};
globalThis.fetch=async(url,init)=>{calls.push(String(url));return serve(String(url),init);};
try{
 const preflight=await request(recognize,recognition,{method:"OPTIONS"});
 assert.equal(preflight.status,204);
 assert.equal((await request(recognize,recognition,{origin:"https://elsewhere.invalid"})).status,403);
 assert.equal(calls.length,0);
 await noLeak(await request(recognize,{}),503);
 await noLeak(await request(scan,{}),503);
 assert.equal(calls.length,0);

 serve=url=>{assert.equal(url,"https://api.audd.io/");return denied();};
 const direct=await noLeak(await request(recognize,recognition));
 serve=url=>{assert.equal(url,"https://enterprise.audd.io/");return denied();};
 assert.deepEqual(await noLeak(await request(scan,recognition)),direct);
 serve=()=>json({status:"error",message:sentinel,error:{error_code:999,error_message:sentinel}},500);
 assert.deepEqual(await noLeak(await request(recognize,recognition)),direct);

 serve=href=>href==="https://extractor.invalid/api/music/recognize"?json({ok:false,error:sentinel}):denied();
 assert.deepEqual(await noLeak(await request(recognize,cfg)),direct);
 serve=href=>href==="https://extractor.invalid/api/music/scan"?json({ok:false,error:sentinel}):denied();
 assert.deepEqual(await noLeak(await request(scan,cfg)),direct);
 serve=href=>{assert.equal(href,"https://extractor.invalid/api/music/sample");return json({error:sentinel},502);};
 await noLeak(await request(recognize,cfg,{headers:{"content-type":"application/json"},body:JSON.stringify({
  url:"https://www.youtube.com/watch?v=demo123",startSeconds:0
 })}),503);

 const sampleTrack={title:"Synthetic test track",artist:"Fixture artist"};
 serve=href=>href==="https://extractor.invalid/api/music/recognize"?
  json({ok:true,match:true,result:sampleTrack,debug:sentinel,error:sentinel}):denied();
 const fallback=await (await request(recognize,cfg)).json();
 assert.equal(fallback.provider,"Shazam");assert.deepEqual(fallback.result,sampleTrack);
 assert.doesNotMatch(JSON.stringify(fallback),/diagnostic|AUDD_API_TOKEN/);
 serve=href=>href==="https://extractor.invalid/api/music/scan"?
  json({ok:true,match:true,scannedChunks:1,tracks:[{...sampleTrack,offset:"00:00"}],debug:sentinel}):denied();
 const scanFallback=await (await request(scan,cfg)).json();
 assert.equal(scanFallback.provider,"Shazam fallback");
 assert.equal(scanFallback.tracks[0].offset,"00:00");
 assert.doesNotMatch(JSON.stringify(scanFallback),/diagnostic|AUDD_API_TOKEN/);
 serve=()=>json({status:"success",result:sampleTrack});
 const success=await (await request(recognize,recognition)).json();
 assert.equal(success.match,true);assert.equal(success.result.title,sampleTrack.title);
 serve=()=>json({status:"success",result:null});
 assert.equal((await (await request(recognize,recognition)).json()).match,false);

 const before=calls.length;
 for(let j=0;j<8;j++)assert.equal((await request(recognize,{}, {ip:"192.0.2.90"})).status,503);
 assert.equal((await request(recognize,{}, {ip:"192.0.2.90"})).status,429);
 assert.equal(calls.length,before);
 console.log("PASS Worker recognition preflight, rate cap, private AudD 900/fallback errors, and normal success with only local synthetic upstream stubs.");
}finally{globalThis.fetch=initialFetch;}
