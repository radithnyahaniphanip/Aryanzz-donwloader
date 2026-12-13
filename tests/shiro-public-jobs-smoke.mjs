import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {handlePublicJobs,validatePublicJobTargets} from "../src/shiro-public-jobs.js";
const sqlite=new DatabaseSync(":memory:");
sqlite.exec("PRAGMA foreign_keys=ON; CREATE TABLE auth_users(id TEXT PRIMARY KEY); CREATE TABLE ai_threads(id TEXT PRIMARY KEY,user_id TEXT REFERENCES auth_users(id)); INSERT INTO auth_users VALUES('alice'),('bob');");
const thread="11111111-1111-4111-8111-111111111111";
sqlite.prepare("INSERT INTO ai_threads VALUES(?,?)").run(thread,"alice");
// D1-compatible async adapter; executes the real SQL on SQLite.
const db={prepare(sql){
 const order=[],query=sql.replace(/\?(\d+)/g,(_,n)=>{order.push(Number(n)-1);return "?";});
 const make=args=>({
 bind(...args){return make(args)},
 async run(){return {meta:{changes:Number(sqlite.prepare(query).run(...order.map(i=>args[i])).changes)}}},
 async first(){return sqlite.prepare(query).get(...order.map(i=>args[i]))||null},
 async all(){return {results:sqlite.prepare(query).all(...order.map(i=>args[i]))}}
 });return make([]);}};
const origin="https://example.com",url=origin+"/api/ai/agent/public-jobs";
const urls=["https://github.com/octocat/Hello-World","https://github.com/octocat/Hello-World/blob/main/README.md"];
let now=100000000,calls=0;
const read=async(_env,url)=>{calls++;return {kind:"github-repository",url,title:"Example",text:"public text",defaultBranch:"main"};};
const request=(body,owner="alice",options={})=>handlePublicJobs(new Request(url,body?{method:"POST",headers:{"content-type":"application/json",origin:options.origin??origin},body:JSON.stringify(body)}:{method:"GET"}),db,{id:owner},{reader:options.reader||read,clock:()=>now});
const post=async(...args)=>{const response=await request(...args);return {status:response.status,...await response.json()};};
assert.equal(validatePublicJobTargets(["https://example.com"]),null);
assert.equal(validatePublicJobTargets([urls[0],urls[0]]),null);
assert.equal((await post({action:"create",threadId:thread,urls},"bob")).status,409);
assert.equal((await post({action:"create",threadId:thread,urls},"alice",{origin:"https://evil.example"})).status,403);
const created=await post({action:"create",threadId:thread,urls});
assert.equal(created.status,201);const id=created.job.id;
assert.equal((await post({action:"tick",id},"bob")).status,404);
assert.equal(calls,0);
const first=await post({action:"tick",id});assert.equal(first.job.nextStep,1);assert.equal(first.job.state,"queued");
const list=await handlePublicJobs(new Request(url+"?threadId="+thread),db,{id:"alice"});assert.equal((await list.json()).jobs[0].results.length,1);
const foreign=await handlePublicJobs(new Request(url+"?threadId="+thread),db,{id:"bob"});assert.deepEqual((await foreign.json()).jobs,[]);
const final=await post({action:"tick",id});assert.equal(final.job.state,"completed");assert.equal(final.job.results.length,2);
await post({action:"tick",id});assert.equal(calls,2);
const c=await post({action:"create",threadId:thread,urls});
let release,started;
const ready=new Promise(resolve=>{started=resolve;});
const pending=post({action:"tick",id:c.job.id},"alice",{reader:async(_env,url)=>{started();await new Promise(resolve=>{release=resolve;});return read(_env,url);}});
await ready;
assert.equal((await post({action:"tick",id:c.job.id})).job.state,"running");
await post({action:"cancel",id:c.job.id});release();
const stopped=await pending;assert.equal(stopped.job.state,"cancelled");assert.equal(stopped.job.results.length,0);
const f=await post({action:"create",threadId:thread,urls});
for(let i=0;i<3;i++){const attempt=await post({action:"tick",id:f.job.id},"alice",{reader:async()=>{throw Error("network");}});assert.equal(attempt.job.state,i===2?"failed":"queued");}
sqlite.prepare("DELETE FROM ai_threads WHERE id=?").run(thread);
assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM shiro_public_jobs").get().n,0);
sqlite.close();
console.log("PASS authenticated public job SQL lifecycle: ownership, origin, resume, exclusive claim, cancellation, retries, cascade deletion");
