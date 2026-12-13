import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createAgentToolRegistry} from "../src/ai-agent-core.js";
import {openShiroJobStore,runShiroJobTick} from "../src/shiro-persistent-runner.js";

const dir=mkdtempSync(join(tmpdir(),"shiro-job-")),file=join(dir,"jobs.sqlite");
let now=1000,store,other,calls=0;
const options={clock:()=>now};
const registry=createAgentToolRegistry([
 {id:"test.read",risk:"read",execute:async()=>{calls++;return {privateOutput:"never stored"};}},
 {id:"test.fail",risk:"read",execute:async()=>{throw Error("private failure");}},
 {id:"test.write",risk:"write",execute:async()=>assert.fail("Write executed")}
]);
const plan={id:"test-plan",goal:"Two independent reads",steps:[
 {id:"first",tool:"test.read",input:{}},{id:"second",tool:"test.read",input:{}}
]};
try{
 store=openShiroJobStore(file,options);other=openShiroJobStore(file,options);
 const job=store.enqueue("alice","request-1",plan,registry);
 assert.equal(other.enqueue("alice","request-1",plan,registry).id,job.id);
 assert.throws(()=>store.enqueue("alice","request-1",{...plan,goal:"Different"},registry),/IDEMPOTENCY_CONFLICT/);
 assert.equal(other.get("bob",job.id),null);
 assert.equal(other.claim("bob",job.id),null);
 assert.equal(other.cancel("bob",job.id),false);
 assert.throws(()=>store.enqueue("alice","write",{...plan,steps:[{id:"write",tool:"test.write",input:{}}]},registry),/READ_ONLY/);

 const first=await runShiroJobTick(store,"alice",job.id,registry);
 assert.equal(first.job.nextStep,1);assert.equal(first.job.status,"queued");assert.equal(calls,1);
 store.close();store=openShiroJobStore(file,options);
 const second=await runShiroJobTick(store,"alice",job.id,registry);
 assert.equal(second.job.status,"completed");assert.equal(second.job.nextStep,2);assert.equal(calls,2);
 assert.equal((await runShiroJobTick(other,"alice",job.id,registry)).state,"not_claimed");
 assert.equal(calls,2);
 assert.ok(!JSON.stringify(second).includes("privateOutput"));

 const recovery=store.enqueue("alice","recovery",plan,registry);
 const old=store.claim("alice",recovery.id);
 assert.equal(other.claim("alice",recovery.id),null);
 now+=180001;
 const replacement=other.claim("alice",recovery.id);
 assert.ok(replacement);assert.notEqual(old.token,replacement.token);
 assert.equal(store.checkpoint("alice",recovery.id,old.token,0,{ok:true}),false);
 assert.equal(other.checkpoint("alice",recovery.id,replacement.token,0,{ok:true}),true);
 assert.equal(store.get("alice",recovery.id).nextStep,1);

 const failed=store.enqueue("alice","failure",{...plan,steps:[{id:"failure",tool:"test.fail",input:{}}]},registry);
 for(let i=1;i<=3;i++){
  const result=await runShiroJobTick(store,"alice",failed.id,registry);
  assert.equal(result.job.attempts,i);
  assert.equal(result.job.status,i===3?"failed":"queued");
 }
 assert.equal(other.claim("alice",failed.id),null);
 assert.equal(store.get("alice",failed.id).lastError,"AGENT_STEP_FAILED");

 const expired=store.enqueue("alice","expired",plan,registry);
 for(let i=0;i<3;i++){assert.ok(store.claim("alice",expired.id));now+=180001;}
 assert.equal(other.claim("alice",expired.id),null);
 assert.equal(store.get("alice",expired.id).status,"failed");

 const cancelled=store.enqueue("alice","cancel",plan,registry);
 const active=store.claim("alice",cancelled.id);
 assert.equal(other.cancel("alice",cancelled.id),true);
 assert.equal(store.checkpoint("alice",cancelled.id,active.token,0,{ok:true}),false);
 assert.equal(other.claim("alice",cancelled.id),null);
 assert.equal(store.get("alice",cancelled.id).status,"cancelled");
 assert.equal(other.remove("bob",cancelled.id),false);
 assert.equal(other.remove("alice",cancelled.id),true);
 assert.equal(store.get("alice",cancelled.id),null);
 assert.equal(store.remove("alice",recovery.id),false);

 console.log("PASS SQLite persistent runner: restart, ownership, idempotency, lease fencing, bounded retries, cancellation, terminal removal and read-only policy");
}finally{
 other?.close();store?.close();rmSync(dir,{recursive:true,force:true});
}
