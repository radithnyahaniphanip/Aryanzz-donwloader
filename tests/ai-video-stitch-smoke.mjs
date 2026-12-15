import assert from "node:assert/strict";
import {handleAiVideoStitch} from "../src/ai-video-stitch.js";
const threadId="11111111-1111-4111-8111-111111111111";
const messageIds=["22222222-2222-4222-8222-222222222221","22222222-2222-4222-8222-222222222222"];
const user={id:"ARY-TEST123"};
const MARKER="ARYANZZ_MEDIA_V1:";
const messages=new Map(messageIds.map((id,index)=>[id,{
 role:"assistant",
 content:MARKER+JSON.stringify({kind:"video",url:"https://clip"+(index+1)+".r2.dev/generated.mp4",duration:15,ratio:"16:9",createdAt:Date.now()})
}]));
const jobs=new Map(),savedMessages=new Map();
const db={prepare(sql){
 let args=[];
 return {
  bind(...values){args=values;return this;},
  async run(){
   if(sql.includes("INSERT INTO ai_video_stitch_jobs")){
    jobs.set(args[0],{id:args[0],user_id:args[1],thread_id:args[2],prompt:args[3],duration:args[4],ratio:args[5],created_at:args[6],expires_at:args[7]});
   }
   if(sql.includes("INSERT OR IGNORE INTO ai_messages")){
    if(!savedMessages.has(args[0]))savedMessages.set(args[0],{id:args[0],thread_id:args[1],role:"assistant",content:args[2],created_at:args[3]});
   }
   if(sql.includes("DELETE FROM ai_video_stitch_jobs"))jobs.delete(args[0]);
   return {meta:{changes:1}};
  },
  async first(){
   if(sql.includes("SELECT id FROM ai_threads"))return args[0]===threadId&&args[1]===user.id?{id:threadId}:null;
   if(sql.includes("SELECT role,content FROM ai_messages"))return args[1]===threadId?messages.get(args[0])||null:null;
   if(sql.includes("SELECT id,thread_id,prompt,duration,ratio,expires_at FROM ai_video_stitch_jobs")){
    const job=jobs.get(args[0]);return job&&job.user_id===args[1]?job:null;
   }
   return null;
  },
  async all(){return {results:[]};}
 };
},
async batch(statements){
 const results=[];for(const statement of statements)results.push(await statement.run());return results;
}
};
const env={SCRAPR_BRIDGE_URL:"https://bridge.example.test",SCRAPR_BRIDGE_TOKEN:"t".repeat(40)};
const originalFetch=globalThis.fetch;
let bridgeCalls=0,submitted=null,queueFull=false;
globalThis.fetch=async(url,options={})=>{
 bridgeCalls++;
 assert.equal(new Headers(options.headers).get("authorization"),"Bearer "+env.SCRAPR_BRIDGE_TOKEN);
 if(url.endsWith("/ai/video/stitch")&&options.method==="POST"){
  submitted=JSON.parse(options.body);
  return new Response(JSON.stringify({ok:true,jobId:threadId,status:"queued",queuePosition:2,progress:0,stage:"Menunggu giliran FFmpeg"}),{status:202});
 }
 if(url.endsWith("/ai/video/stitch/"+threadId+"/file"))
  return new Response(Buffer.alloc(2048,7),{status:200,headers:{"content-type":"video/mp4","content-length":"2048"}});
 if(url.endsWith("/ai/video/stitch/"+threadId))
  return new Response(JSON.stringify({ok:true,jobId:threadId,status:"ready",progress:100,stage:"MP4 siap",fileReady:true,size:12}),{status:200});
 if(url.endsWith("/ai/video/stitch/health"))
  return new Response(JSON.stringify({ok:true,ready:true,capacity:{queueAvailable:!queueFull,activeJobs:1,queuedJobs:queueFull?2:1},features:{aiVideoStitch:true,ffmpeg:true,ffprobe:true},limits:{maxDurationSeconds:120,maxSegments:8,maxSegmentSeconds:15}}),{status:200});
 throw new Error("Unexpected bridge URL "+url);
};
try{
 const body={threadId,messageIds,ratio:"16:9",duration:30,prompt:"Buat video dokumenter 30 detik tentang laut"};
 const created=await handleAiVideoStitch(new Request("https://aryanzz.test/api/ai/video/stitch",{
  method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)
 }),env,db,user);
 assert.equal(created.status,202);
 const createdData=await created.json();
 assert.equal(createdData.jobId,threadId);
 assert.equal(createdData.status,"queued");assert.equal(createdData.queuePosition,2);
 assert.equal(jobs.get(threadId).expires_at-jobs.get(threadId).created_at,7*24*60*60*1000);
 assert.deepEqual(submitted.urls,[...messages.values()].map(x=>JSON.parse(x.content.slice(MARKER.length)).url));
 assert.equal(submitted.duration,30);
 assert.equal(jobs.get(threadId).prompt,body.prompt);
 assert.equal(jobs.get(threadId).duration,30);assert.equal(jobs.get(threadId).ratio,"16:9");
 assert.deepEqual(submitted.clipDurations,[15,15]);
 assert.equal(bridgeCalls,1);

 const status=await handleAiVideoStitch(new Request("https://aryanzz.test/api/ai/video/stitch?job="+threadId),env,db,user);
 assert.equal(status.status,200);
 const statusData=await status.json();
 assert.equal(statusData.status,"ready");assert.equal(statusData.historySaved,true);
 const saved=savedMessages.get(threadId);assert.ok(saved,"the final MP4 must be persisted as an assistant message");
 const savedMeta=JSON.parse(saved.content.slice(MARKER.length));
 assert.equal(savedMeta.kind,"video");assert.equal(savedMeta.stitched,true);
 assert.equal(savedMeta.duration,30);assert.equal(savedMeta.ratio,"16:9");assert.equal(savedMeta.permanent,false);
 assert.match(savedMeta.url,/video\/stitch\?job=.*file=1&inline=1/);
 assert.equal(savedMeta.prompt,body.prompt);

 const file=await handleAiVideoStitch(new Request("https://aryanzz.test/api/ai/video/stitch?job="+threadId+"&file=1&inline=1"),env,db,user);
 assert.equal(file.status,200);
 assert.equal(file.headers.get("content-type"),"video/mp4");
 assert.match(file.headers.get("content-disposition"),/^inline/);
 assert.equal((await file.arrayBuffer()).byteLength,2048);

 const otherUser=await handleAiVideoStitch(new Request("https://aryanzz.test/api/ai/video/stitch?job="+threadId),env,db,{id:"ARY-OTHER"});
 assert.equal(otherUser.status,404,"another account cannot inspect or download the stitch job");

 const invalid=await handleAiVideoStitch(new Request("https://aryanzz.test/api/ai/video/stitch",{
  method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({...body,messageIds:[messageIds[0]]})
 }),env,db,user);
 assert.equal(invalid.status,400,"the segment count must match the requested duration");
 assert.equal(bridgeCalls,3,"invalid requests never reach the bridge");
 const mismatch=await handleAiVideoStitch(new Request("https://aryanzz.test/api/ai/video/stitch",{
  method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({...body,duration:29})
 }),env,db,user);
 assert.equal(mismatch.status,409,"segment metadata must sum to the requested duration");
 const ratioMismatch=await handleAiVideoStitch(new Request("https://aryanzz.test/api/ai/video/stitch",{
  method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({...body,ratio:"4:3"})
 }),env,db,user);
 assert.equal(ratioMismatch.status,409,"every saved segment must use the requested ratio");
 const unavailable=await handleAiVideoStitch(new Request("https://aryanzz.test/api/ai/video/stitch",{
  method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)
 }),{SCRAPR_BRIDGE_URL:"https://bridge.example.test"},db,user);
 assert.equal(unavailable.status,503,"missing bridge token must fail closed");
 const health=await handleAiVideoStitch(new Request("https://aryanzz.test/api/ai/video/stitch?health=1"),env,db,user);
 assert.equal(health.status,200,"the Worker must wake and authenticate the bridge before any paid video segment is generated");
 const healthData=await health.json();assert.equal(healthData.ready,true);
 assert.equal(healthData.limits.maxDurationSeconds,120);
 assert.equal(bridgeCalls,4,"health preflight, submit, status and file download must all pass through the authenticated bridge");
 queueFull=true;
 const busyHealth=await handleAiVideoStitch(new Request("https://aryanzz.test/api/ai/video/stitch?health=1"),env,db,user);
 assert.equal(busyHealth.status,429,"a full FFmpeg queue must block paid segment generation at preflight");
 assert.equal((await busyHealth.json()).code,"AI_STITCH_BUSY");
 assert.equal(bridgeCalls,5);
 const healthUnavailable=await handleAiVideoStitch(new Request("https://aryanzz.test/api/ai/video/stitch?health=1"),
  {SCRAPR_BRIDGE_URL:"https://bridge.example.test"},db,user);
 assert.equal(healthUnavailable.status,503,"missing bridge token must block preflight before video generation");
 console.log("PASS authenticated FFmpeg health preflight, account-scoped stitch submission/status/MP4 proxy, and invalid/foreign-job rejection");
}finally{globalThis.fetch=originalFetch;}
