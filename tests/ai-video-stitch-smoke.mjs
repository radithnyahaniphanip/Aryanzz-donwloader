import assert from "node:assert/strict";
import {handleAiVideoStitch} from "../src/ai-video-stitch.js";
const threadId="11111111-1111-4111-8111-111111111111";
const messageIds=["22222222-2222-4222-8222-222222222221","22222222-2222-4222-8222-222222222222"];
const user={id:"ARY-TEST123"};
const MARKER="ARYANZZ_MEDIA_V1:";
const messages=new Map(messageIds.map((id,index)=>[id,{
 role:"assistant",
 content:MARKER+JSON.stringify({kind:"video",url:"https://clip"+(index+1)+".r2.dev/generated.mp4",duration:index===0?20:10,ratio:"16:9",createdAt:Date.now()})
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
 assert.deepEqual(submitted.clipDurations,[20,10]);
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
 const mismatch=await handleAiVideoStitch(new Request("https://aryanzz.test/api/ai/video/stitch",{
  method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({...body,duration:31})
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
 console.log("PASS account-scoped video stitch submission, status, MP4 proxy, and invalid/foreign-job rejection");
}finally{globalThis.fetch=originalFetch;}
