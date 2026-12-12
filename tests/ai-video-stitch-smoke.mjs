import assert from "node:assert/strict";
import {handleAiVideoStitch} from "../src/ai-video-stitch.js";
const threadId="11111111-1111-4111-8111-111111111111";
const messageIds=["22222222-2222-4222-8222-222222222221","22222222-2222-4222-8222-222222222222"];
const user={id:"ARY-TEST123"};
const MARKER="ARYANZZ_MEDIA_V1:";
const messages=new Map(messageIds.map((id,index)=>[id,{
 role:"assistant",
 content:MARKER+JSON.stringify({kind:"video",url:"https://clip"+(index+1)+".r2.dev/generated.mp4",createdAt:Date.now()})
}]));
const jobs=new Map();
const db={prepare(sql){
 let args=[];
 return {
  bind(...values){args=values;return this;},
  async run(){
   if(sql.includes("INSERT INTO ai_video_stitch_jobs")){
    jobs.set(args[0],{id:args[0],user_id:args[1],thread_id:args[2],created_at:args[3],expires_at:args[4]});
   }
   if(sql.includes("DELETE FROM ai_video_stitch_jobs"))jobs.delete(args[0]);
   return {meta:{changes:1}};
  },
  async first(){
   if(sql.includes("SELECT id FROM ai_threads"))return args[0]===threadId&&args[1]===user.id?{id:threadId}:null;
   if(sql.includes("SELECT role,content FROM ai_messages"))return args[1]===threadId?messages.get(args[0])||null:null;
   if(sql.includes("SELECT id,expires_at FROM ai_video_stitch_jobs")){
    const job=jobs.get(args[0]);return job&&job.user_id===args[1]?{id:job.id,expires_at:job.expires_at}:null;
   }
   return null;
  },
  async all(){return {results:[]};}
 };
}};
const env={SCRAPR_BRIDGE_URL:"https://bridge.example.test",SCRAPR_BRIDGE_TOKEN:"t".repeat(40)};
const originalFetch=globalThis.fetch;
let bridgeCalls=0,submitted=null;
globalThis.fetch=async(url,options={})=>{
 bridgeCalls++;
 assert.equal(new Headers(options.headers).get("authorization"),"Bearer "+env.SCRAPR_BRIDGE_TOKEN);
 if(url.endsWith("/ai/video/stitch")&&options.method==="POST"){
  submitted=JSON.parse(options.body);
  return new Response(JSON.stringify({ok:true,jobId:threadId,status:"processing",progress:0,stage:"Menyiapkan klip"}),{status:202});
 }
 if(url.endsWith("/ai/video/stitch/"+threadId+"/file"))
  return new Response(Buffer.from("verified-mp4"),{status:200,headers:{"content-type":"video/mp4","content-length":"12"}});
 if(url.endsWith("/ai/video/stitch/"+threadId))
  return new Response(JSON.stringify({ok:true,jobId:threadId,status:"ready",progress:100,stage:"MP4 siap",fileReady:true,size:12}),{status:200});
 throw new Error("Unexpected bridge URL "+url);
};
try{
 const body={threadId,messageIds,ratio:"16:9",duration:30};
 const created=await handleAiVideoStitch(new Request("https://aryanzz.test/api/ai/video/stitch",{
  method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)
 }),env,db,user);
 assert.equal(created.status,202);
 const createdData=await created.json();
 assert.equal(createdData.jobId,threadId);
 assert.deepEqual(submitted.urls,[...messages.values()].map(x=>JSON.parse(x.content.slice(MARKER.length)).url));
 assert.equal(submitted.duration,30);
 assert.equal(bridgeCalls,1);

 const status=await handleAiVideoStitch(new Request("https://aryanzz.test/api/ai/video/stitch?job="+threadId),env,db,user);
 assert.equal(status.status,200);
 assert.equal((await status.json()).status,"ready");

 const file=await handleAiVideoStitch(new Request("https://aryanzz.test/api/ai/video/stitch?job="+threadId+"&file=1&inline=1"),env,db,user);
 assert.equal(file.status,200);
 assert.equal(file.headers.get("content-type"),"video/mp4");
 assert.match(file.headers.get("content-disposition"),/^inline/);
 assert.equal(Buffer.from(await file.arrayBuffer()).toString(),"verified-mp4");

 const otherUser=await handleAiVideoStitch(new Request("https://aryanzz.test/api/ai/video/stitch?job="+threadId),env,db,{id:"ARY-OTHER"});
 assert.equal(otherUser.status,404,"another account cannot inspect or download the stitch job");

 const invalid=await handleAiVideoStitch(new Request("https://aryanzz.test/api/ai/video/stitch",{
  method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({...body,messageIds:[messageIds[0]]})
 }),env,db,user);
 assert.equal(invalid.status,400,"the segment count must match the requested duration");
 assert.equal(bridgeCalls,3,"invalid requests never reach the bridge");
 console.log("PASS account-scoped video stitch submission, status, MP4 proxy, and invalid/foreign-job rejection");
}finally{globalThis.fetch=originalFetch;}

// Exercise the real FFmpeg bridge with local synthetic media, no model or network.
{
 const {createRequire}=await import("node:module");
 const require=createRequire(import.meta.url);
 const {execFileSync}=require("node:child_process"),{createServer}=require("node:http"),
  {mkdtemp,readFile,writeFile,rm}=require("node:fs/promises"),{tmpdir}=require("node:os"),
  {join}=require("node:path"),dns=require("node:dns/promises");
 const {createVideoStitchService}=require("../integrations/scrapr-bridge/ai-video-stitch.cjs");
 const dir=await mkdtemp(join(tmpdir(),"shiro-stitch-audio-test-"));
 const oldFetch=globalThis.fetch,oldLookup=dns.lookup,oldTmp=process.env.TMPDIR;
 const audioByClip=[370,0,690],colors=["red","green","blue"],files=[];
 let server;
 try{
  process.env.TMPDIR=dir;
  for(let i=0;i<3;i++){
   const file=join(dir,"source-"+i+".mp4"), hz=audioByClip[i];
   execFileSync("ffmpeg",["-nostdin","-v","error","-f","lavfi","-i","color=c="+colors[i]+":s=160x90:r=30:d=1",
    ...(hz?["-f","lavfi","-i","sine=frequency="+hz+":sample_rate=44100:duration="+(i===2?"0.45":"1"),"-c:a","aac"]:[]),
    "-c:v","libx264","-threads","1","-pix_fmt","yuv420p",file]);
   files.push(await readFile(file));
  }
  const urls=files.map((_,i)=>"https://fixture.r2.dev/source-"+i+".mp4");
  dns.lookup=async host=>{
   assert.equal(host,"fixture.r2.dev");
   return [{address:"192.0.2.40",family:4}];
  };
  globalThis.fetch=async value=>{
   const i=urls.indexOf(String(value));assert.ok(i>=0);
   return new Response(files[i],{headers:{"content-type":"video/mp4"}});
  };
  const bridge=createVideoStitchService({
   verifyProof:async payload=>payload.authorizationToken==="b".repeat(64)&&payload.duration===3
  });
  server=createServer((req,res)=>void bridge.handle(req,res,new URL(req.url,"http://stitch.test")));
  await new Promise((resolve,reject)=>server.once("error",reject).listen(0,"127.0.0.1",resolve));
  const root="http://127.0.0.1:"+server.address().port+"/ai/video/stitch";
  const created=await oldFetch(root,{method:"POST",body:JSON.stringify({
   urls,duration:3,ratio:"16:9",authorizationToken:"b".repeat(64)
  })});
  assert.equal(created.status,202);
  const {jobId}=await created.json();
  let state;
  for(let i=0;i<180;i++){
   state=await (await oldFetch(root+"/"+jobId)).json();
   if(state.status!=="processing")break;
   await new Promise(resolve=>setTimeout(resolve,100));
  }
  assert.equal(state.status,"ready",state.error);
  const response=await oldFetch(root+"/"+jobId+"/file");
  assert.equal(response.status,200);
  const output=join(dir,"joined.mp4");
  await writeFile(output,Buffer.from(await response.arrayBuffer()));
  const info=JSON.parse(execFileSync("ffprobe",["-v","error","-show_entries",
   "format=duration:stream=codec_name,sample_rate,channels","-of","json",output],{encoding:"utf8"}));
  assert.ok(Math.abs(Number(info.format.duration)-3)<.06,"audio must not extend the joined video");
  assert.ok(info.streams.some(s=>s.codec_name==="aac"&&s.channels===2&&s.sample_rate==="48000"));
  function inspect(ss){
   const pcm=execFileSync("ffmpeg",["-nostdin","-v","error","-ss",String(ss),"-i",output,
    "-t","0.15","-vn","-ar","8000","-ac","1","-f","s16le","-"]);
   assert.equal(pcm.length,2400);
   let energy=0,cross=0,previous=0;
   for(let i=0;i<pcm.length;i+=2){
    const value=pcm.readInt16LE(i);energy+=value*value;
    if(i&&value>=0&&previous<0)cross++;
    previous=value;
   }
   return {rms:Math.sqrt(energy/(pcm.length/2)),hz:cross/.15};
  }
  const first=inspect(.2),missing=inspect(1.2),last=inspect(2.15),tail=inspect(2.7);
  assert.ok(first.rms>200&&Math.abs(first.hz-370)<20,"first source tone retained");
  assert.ok(missing.rms<30,"clip without a sound track is silent");
  assert.ok(last.rms>200&&Math.abs(last.hz-690)<20,"last source tone retained after silence");
  assert.ok(tail.rms<30,"short source audio padded instead of stretching video");
  console.log("PASS real FFmpeg H.264/AAC stitch, ordered tones, silent clip and short audio");
 }finally{
  globalThis.fetch=oldFetch;dns.lookup=oldLookup;
  if(oldTmp===undefined)delete process.env.TMPDIR;else process.env.TMPDIR=oldTmp;
  if(server)await new Promise(resolve=>server.close(resolve));
  await rm(dir,{recursive:true,force:true});
 }
}
