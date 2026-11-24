import assert from "node:assert/strict";
import {readFileSync,statSync,mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import path from "node:path";
import {createRequire} from "node:module";
import {spawnSync} from "node:child_process";
import {creativeFallbackRoute} from "../src/ai-creative-backup.js";
const require=createRequire(import.meta.url);
const {createCreativeFallbackService,makeMusicWav,landscapePlan,paintLandscape,visualPlan,paintStudio}=require("../integrations/scrapr-bridge/creative-fallback.cjs");
const {createApp}=require("../integrations/scrapr-bridge/server.cjs");
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const temp=mkdtempSync(path.join(tmpdir(),"aryanzz-creative-test-"));
try{
 const dest=path.join(temp,"synth.wav");
 makeMusicWav(dest,"instrumen akustik santai",2);
 const data=readFileSync(dest);
 assert.ok(data.length>80000,"Original audio generator must produce actual PCM samples");
 assert.equal(data.toString("ascii",0,4),"RIFF");
 assert.equal(data.toString("ascii",8,12),"WAVE");
 assert.ok(data.subarray(44,1600).some(x=>x!==0),"Audio must contain more than silence");
 const plan=landscapePlan("Buat video pemandangan gunung dan danau");
 assert.equal(plan.theme,"mountain");
 assert.equal(landscapePlan("pantai malam").theme,"coast");
 assert.equal(landscapePlan("pantai malam").night,true);
 assert.equal(landscapePlan("kucing menari"),null);
 const studio=visualPlan("buatkan video cinematic dong, harus ada tekstur dan model juga");
 assert.equal(studio.theme,"studio3d");assert.equal(visualPlan("video 3D kucing"),null);
 const studioFile=path.join(temp,"studio.ppm");paintStudio(studioFile,studio,1,160,90);
 assert.ok(new Set(readFileSync(studioFile).subarray(14)).size>80);
 const first=path.join(temp,"scene1.ppm"),second=path.join(temp,"scene2.ppm");
 paintLandscape(first,plan,0,160,90);paintLandscape(second,plan,2,160,90);
 const image=readFileSync(first),other=readFileSync(second);
 assert.equal(image.subarray(0,14).toString(),"P6\n160 90\n255\n");
 assert.equal(image.length,14+160*90*3);
 assert.ok(!image.equals(other),"Different shots must contain different artwork");
 assert.ok(new Set(image.subarray(14)).size>60,"Landscape must contain varied colors, not a flat title card");
}finally{rmSync(temp,{recursive:true,force:true});}
const server=createApp({library:{tiktok:{snaptik:async()=>({status:true,result:{}})}},token:""});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
try{
 const origin="http://127.0.0.1:"+server.address().port;
 const health=await(await fetch(origin+"/creative/health")).json();
 assert.equal(health.realFiles,true);
 assert.equal(health.premiumVideoAI,false);
 assert.deepEqual(health.modes,["voice","music","video"]);
 assert.equal(health.landscapeAnimation,true);assert.equal(health.studio3dAnimation,true);assert.deepEqual(health.videoDurationRange,{min:1,max:120});
 const malformed=await fetch(origin+"/creative/jobs",{method:"POST",headers:{"content-type":"application/json"},
  body:JSON.stringify({kind:"invalid",prompt:"x"})});
 assert.equal(malformed.status,400);
 const unsupported=await fetch(origin+"/creative/jobs",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({kind:"video",prompt:"kucing menari"})});
 assert.equal(unsupported.status,422);
 const unknown=await fetch(origin+"/creative/jobs/00000000-0000-4000-8000-000000000099");
 assert.equal(unknown.status,404);
 // Run the real generator in CI, not merely assertions on labels or image bytes.
 const encoder=spawnSync("ffmpeg",["-version"],{encoding:"utf8"});
 const probe=spawnSync("ffprobe",["-version"],{encoding:"utf8"});
 if(encoder.status!==0||probe.status!==0){
  assert.ok(!process.env.CI,"CI must have FFmpeg and FFprobe for the actual MP4 render test");
  console.log("SKIP actual MP4 render locally: install ffmpeg and ffprobe");
 }else{
  const renderDir=mkdtempSync(path.join(tmpdir(),"aryanzz-render-test-"));
  try{
   const created=await fetch(origin+"/creative/jobs",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({kind:"video",prompt:"Buat video pemandangan pantai saat senja",ratio:"9:16",duration:17})});
   assert.equal(created.status,202);
   const job=await created.json();let state;
   for(let i=0;i<110;i++){
    await new Promise(resolve=>setTimeout(resolve,500));
    state=await(await fetch(origin+"/creative/jobs/"+job.id)).json();
    if(state.status==="ready"||state.status==="failed")break;
   }
   assert.equal(state?.status,"ready",state?.error||"MP4 renderer failed or timed out");
   const binary=await fetch(origin+"/creative/jobs/"+job.id+"/file");
   assert.equal(binary.status,200);
   assert.match(binary.headers.get("content-type"),/video\/mp4/);
   const bytes=Buffer.from(await binary.arrayBuffer());
   assert.ok(bytes.length>30000,"MP4 contains actual media");
   const partial=await fetch(origin+"/creative/jobs/"+job.id+"/file",{headers:{range:"bytes=0-1023"}});
   assert.equal(partial.status,206);assert.match(partial.headers.get("content-range"),/^bytes 0-1023\//);
   assert.equal((await partial.arrayBuffer()).byteLength,1024);
   const dest=path.join(renderDir,"video.mp4");
   const {writeFileSync}=await import("node:fs");writeFileSync(dest,bytes);
   const inspection=spawnSync("ffprobe",["-v","error","-show_streams","-show_format","-of","json",dest],{encoding:"utf8"});
   assert.equal(inspection.status,0,inspection.stderr);
   const media=JSON.parse(inspection.stdout);
   const v=media.streams.find(x=>x.codec_type==="video"),audio=media.streams.find(x=>x.codec_type==="audio");
   assert.equal(v.codec_name,"h264");assert.equal(v.width,480);assert.equal(v.height,854);
   assert.equal(audio.codec_name,"aac");assert.ok(Math.abs(Number(media.format.duration)-17)<.3);
   const frameHash=seconds=>spawnSync("ffmpeg",["-v","error","-ss",String(seconds),"-i",dest,"-frames:v","1","-f","framemd5","-"],{encoding:"utf8"});
   const first=frameHash(1),last=frameHash(9);
   assert.equal(first.status,0);assert.equal(last.status,0);
   const hash=out=>out.stdout.trim().split("\n").at(-1).split(",").at(-1).trim();
   assert.notEqual(hash(first),hash(last),"Rendered video frames must change across scenes");
   console.log("PASS actual 17s 480x854 H264/AAC landscape MP4 with different rendered frames: "+bytes.length+" bytes");
  }finally{rmSync(renderDir,{recursive:true,force:true});}
 }
}finally{await new Promise(resolve=>server.close(resolve));}
const url="https://aryanzz.local/api/ai/creative/jobs",env={SCRAPR_BRIDGE_URL:"https://scrapr.example.org"};
let reserved=0,released=0;
const owned=new Set();
const hooks={rememberJob:async id=>owned.add(id),ownsJob:async id=>owned.has(id),moderate:async()=>null,reserve:async()=>{reserved++;return true;},release:async()=>{released++;},
 scriptFromIdea:async()=> "Selamat datang. Semoga kisah hari ini membawamu menemukan semangat baru dan rasa percaya diri."};
const originalFetch=globalThis.fetch;
try{
 globalThis.fetch=async (u,options)=>{
  assert.equal(String(u),"https://scrapr.example.org/creative/jobs");
  const input=JSON.parse(options.body);
  assert.equal(input.kind,"voice");
  assert.ok(input.text.includes("Selamat datang"),"User's idea must become a usable script");
  return Response.json({ok:true,id:"11111111-1111-4111-8111-111111111111",status:"queued"},{status:202});
 };
 const result=await creativeFallbackRoute(new Request(url,{method:"POST",headers:{origin:"https://aryanzz.local","content-type":"application/json"},
  body:JSON.stringify({kind:"voice",prompt:"buat voice over semangat belajar"})}),env,hooks);
 assert.equal(result.status,202);
 assert.equal((await result.json()).script.includes("Selamat datang"),true);
 assert.equal(reserved,1);assert.equal(released,0);
 const csrf=await creativeFallbackRoute(new Request(url,{method:"POST",headers:{origin:"https://attacker.test"},
  body:JSON.stringify({kind:"music",prompt:"testing"})}),env,hooks);
 assert.equal(csrf.status,403);
 assert.equal(reserved,1);
 globalThis.fetch=async(u,options)=>{
  if(String(u).endsWith("/creative/health"))return Response.json({ok:true,landscapeAnimation:true,studio3dAnimation:true,videoDurationRange:{min:1,max:120}});
  if(String(u).endsWith("/creative/jobs")){
   const input=JSON.parse(options.body);assert.equal(input.kind,"video");assert.equal(input.ratio,"9:16");assert.equal(input.duration,37);
   return Response.json({ok:true,id:"22222222-2222-4222-8222-222222222222",status:"queued"},{status:202});
  }
  assert.equal(options.headers.range,"bytes=0-1023");
  return new Response(new Uint8Array(1024),{status:206,headers:{"content-type":"video/mp4","content-range":"bytes 0-1023/40000","content-length":"1024"}});
 };
 const landscape=await creativeFallbackRoute(new Request(url,{method:"POST",headers:{origin:"https://aryanzz.local","content-type":"application/json"},body:JSON.stringify({kind:"video",prompt:"pemandangan pantai",ratio:"9:16",duration:37})}),env,hooks);
 assert.equal(landscape.status,202);assert.equal(reserved,2);
 const invalidDuration=await creativeFallbackRoute(new Request(url,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({kind:"video",prompt:"pantai",duration:121})}),env,hooks);
 assert.equal(invalidDuration.status,422);assert.equal(reserved,2);
 const range=await creativeFallbackRoute(new Request(url+"/22222222-2222-4222-8222-222222222222/file",{headers:{range:"bytes=0-1023"}}),env,hooks);
 assert.equal(range.status,206);
 const foreign=await creativeFallbackRoute(new Request(url+"/22222222-2222-4222-8222-222222222222/file"),env,{...hooks,ownsJob:async()=>false});
 assert.equal(foreign.status,404,"another account cannot download private media");assert.equal((await range.arrayBuffer()).byteLength,1024);
 globalThis.fetch=async()=>Response.json({ok:true,landscapeAnimation:false});
 const notReady=await creativeFallbackRoute(new Request(url,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({kind:"video",prompt:"pemandangan"})}),env,hooks);
 assert.equal(notReady.status,503);assert.equal(reserved,2,"Old title-card renderer must not consume quota");
}finally{globalThis.fetch=originalFetch;}
const backend=read("src/ai-studio.js"),ui=read("public/ai-studio.js"),docker=read("integrations/scrapr-bridge/Dockerfile");
assert.ok(backend.includes('if(path.startsWith("/api/ai/creative/"))'));
assert.ok(backend.includes('"creative-fallback",3'));
assert.ok(docker.includes("espeak-ng")&&docker.includes("fonts-dejavu-core"));
assert.ok(ui.includes("offerCreativeFallback")&&ui.includes("creative/jobs/")&&ui.includes("freeLandscapeIntent")&&ui.includes('offerCreativeFallback("video",text,"",viewVersion,true)'));
assert.ok(ui.includes("tanpa kredit")&&ui.includes("bukan kualitas model video/musik AI premium"));
console.log("PASS: true WAV music samples, creative Node HTTP, account-limited Worker backup, one-idea voice script and honest no-credit UI");
