import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {verifyAiVideoStitchAuthorization} from "../src/ai-video-stitch-proxy.js";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
const {verifyWorkerProof,createVideoStitchService}=require("../integrations/scrapr-bridge/ai-video-stitch.cjs");
for(const file of ["src/ai-video-stitch-proxy.js","src/ai-studio.js","integrations/scrapr-bridge/ai-video-stitch.cjs","integrations/scrapr-bridge/server.cjs"])
 execFileSync(process.execPath,["--check",new URL("../"+file,import.meta.url).pathname],{stdio:"pipe"});
const source=file=>readFileSync(new URL("../"+file,import.meta.url),"utf8");
assert.ok(source("src/ai-studio.js").includes('path==="/api/ai/video/stitch/verify"'));
assert.ok(source("integrations/scrapr-bridge/server.cjs").includes('trustedProxy:!!token'));
assert.ok(source("src/ai-video-stitch-proxy.js").includes('authorizationToken=randomToken()'));
const sql=new DatabaseSync(":memory:");
sql.exec("PRAGMA foreign_keys=ON;CREATE TABLE auth_users(id TEXT PRIMARY KEY,role TEXT);INSERT INTO auth_users VALUES('ARY-TEST-VIDEO','member');");
const d1={
 prepare(query){let args=[];const order=[...query.matchAll(/\?(\d+)/g)].map(m=>Number(m[1])-1);
  const stmt=query.replace(/\?\d+/g,"?");
  const values=()=>order.length?order.map(i=>args[i]):args;
  return {bind(...v){args=v;return this;},async run(){const r=sql.prepare(stmt).run(...values());return {meta:{changes:r.changes}};},
   async first(){return sql.prepare(stmt).get(...values())||null;},async all(){return {results:sql.prepare(stmt).all(...values())};}};
 }};
const token="a".repeat(64);
const sha=input=>createHash("sha256").update(input).digest("hex");
const urls=["https://media.r2.dev/a.mp4","https://media.r2.dev/b.mp4","https://media.r2.dev/c.mp4"],duration=60,ratio="9:16";
const payload=sha(JSON.stringify([urls,ratio,duration]));
const origin="https://aryanzz-donwloader.aryanz.workers.dev";
const makeReq=(key=token,videoUrls=urls)=>new Request(origin+"/api/ai/video/stitch/verify",{
 method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({authorizationToken:key,urls:videoUrls,ratio,duration})
});
try{
 await d1.prepare("CREATE TABLE ai_video_stitch_authorizations(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,token_hash TEXT NOT NULL UNIQUE,payload_hash TEXT NOT NULL,expires_at INTEGER NOT NULL,consumed_at INTEGER,created_at INTEGER NOT NULL,FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE)").run();
 await d1.prepare("INSERT INTO ai_video_stitch_authorizations VALUES (?1,?2,?3,?4,?5,NULL,?6)")
  .bind("job-1","ARY-TEST-VIDEO",sha(token),payload,Date.now()+120000,Date.now()).run();
 let response=await verifyAiVideoStitchAuthorization(makeReq(token,urls.slice().reverse()),{AUTH_DB:d1});
 assert.equal(response.status,403,"The proof must be bound to video URL order and payload");
 response=await verifyAiVideoStitchAuthorization(makeReq(),{AUTH_DB:d1});
 assert.equal(response.status,200,"Valid one-use authorization should succeed");
 assert.equal((await response.json()).authorized,true);
 response=await verifyAiVideoStitchAuthorization(makeReq(),{AUTH_DB:d1});
 assert.equal(response.status,403,"Replay must be blocked atomically");
 response=await verifyAiVideoStitchAuthorization(makeReq("b".repeat(64)),{AUTH_DB:d1});
 assert.equal(response.status,403,"Unknown tokens must not authorize");
 const record=sql.prepare("SELECT consumed_at FROM ai_video_stitch_authorizations WHERE id='job-1'").get();
 assert.ok(record.consumed_at);
 let calls=0;
 assert.equal(await verifyWorkerProof({authorizationToken:token,urls,ratio,duration},{
  fetcher:async(_endpoint,options)=>{calls++;const requestBody=JSON.parse(options.body);
   assert.equal(requestBody.authorizationToken,token);assert.deepEqual(requestBody.urls,urls);
   assert.equal(options.redirect,"error");return new Response(JSON.stringify({ok:true,authorized:true}),{status:200});}
 }),true);
 assert.equal(calls,1);
 assert.equal(await verifyWorkerProof({authorizationToken:"short",urls,ratio,duration},{fetcher:async()=>{throw Error("Must not call")}}),false);
 assert.equal(await verifyWorkerProof({authorizationToken:token,urls,ratio,duration},{fetcher:async()=>new Response(JSON.stringify({ok:false}),{status:403})}),false);
 const service=createVideoStitchService({verifyProof:async()=>false});
 assert.equal(service.proofEnabled,true);
}finally{sql.close();}
console.log("PASS: one-use signed-to-payload video bridge proof, no-token mode, invalid/replayed video stitch authorization");
