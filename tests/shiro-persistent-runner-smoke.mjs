import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createPublicRepositoryWorkflow} from "../src/shiro-job-workflows.js";
import {createAgentToolRegistry} from "../src/ai-agent-core.js";
import {openShiroJobStore,runShiroJobSweep,runShiroJobTick} from "../src/shiro-persistent-runner.js";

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


 // Sweep is only a bounded one-shot cycle over a trusted owner's read jobs.
 const firstSweepJob=store.enqueue("sweep-alice","oldest",plan,registry);
 now+=1;
 const secondSweepJob=store.enqueue("sweep-alice","next",plan,registry);
 const foreignSweepJob=store.enqueue("sweep-bob","foreign",plan,registry);
 const beforeSweepCalls=calls;
 const cancelledSignal=AbortSignal.abort();
 const aborted=await runShiroJobSweep(store,"sweep-alice",registry,{signal:cancelledSignal});
 assert.deepEqual(aborted,{processed:0,results:[],stopped:"cancelled"});
 assert.equal(calls,beforeSweepCalls);
 assert.equal(store.get("sweep-alice",firstSweepJob.id).status,"queued");

 const capped=await runShiroJobSweep(store,"sweep-alice",registry,{maxJobs:1});
 assert.equal(capped.processed,1);
 assert.equal(capped.stopped,"batch_complete");
 assert.equal(capped.results[0].job.id,firstSweepJob.id);
 assert.equal(store.get("sweep-alice",firstSweepJob.id).nextStep,1);
 assert.equal(store.get("sweep-alice",secondSweepJob.id).nextStep,0);
 assert.equal(store.get("sweep-bob",foreignSweepJob.id).nextStep,0);
 assert.equal(calls,beforeSweepCalls+1);

 const nextSweep=await runShiroJobSweep(store,"sweep-alice",registry);
 assert.equal(nextSweep.processed,2);
 assert.equal(store.get("sweep-alice",firstSweepJob.id).status,"completed");
 assert.equal(store.get("sweep-alice",secondSweepJob.id).nextStep,1);
 assert.equal(store.get("sweep-bob",foreignSweepJob.id).nextStep,0);
 assert.equal(calls,beforeSweepCalls+3);
 assert.ok(!JSON.stringify(nextSweep).includes("privateOutput"));

 const nineJobs=Array.from({length:9},(_,i)=>store.enqueue("sweep-cap","job-"+i,plan,registry));
 const hardCap=await runShiroJobSweep(store,"sweep-cap",registry,{maxJobs:999});
 assert.equal(hardCap.processed,8);
 assert.equal(nineJobs.filter(j=>store.get("sweep-cap",j.id).nextStep===1).length,8);
 assert.equal(nineJobs.filter(j=>store.get("sweep-cap",j.id).nextStep===0).length,1);

 const expiredSweepJob=store.enqueue("sweep-lease","expired",plan,registry);
 const expiredSweepLease=other.claim("sweep-lease",expiredSweepJob.id);
 assert.ok(expiredSweepLease);
 assert.equal((await runShiroJobSweep(store,"sweep-lease",registry)).processed,0);
 now+=180001;
 const reclaimedSweep=await runShiroJobSweep(store,"sweep-lease",registry);
 assert.equal(reclaimedSweep.processed,1);
 assert.equal(reclaimedSweep.results[0].job.nextStep,1);
 assert.equal(other.checkpoint("sweep-lease",expiredSweepJob.id,expiredSweepLease.token,0,{ok:true}),false);
 console.log("PASS bounded SQLite sweep: abort, owner isolation, batch size, one step per job, and expired lease recovery");


 // Explicit, bounded public evidence capture survives a store restart.
 const workflow=createPublicRepositoryWorkflow({reader:async(_env,url)=>({
  kind:"github-repository",url,title:"Public example",description:"Test",defaultBranch:"main",stars:12,updatedAt:"2026-12-12",text:"x".repeat(4000),privateOutput:"not projected"
 })});
 const urls=["https://github.com/octocat/Hello-World","https://github.com/octocat/Hello-World/blob/main/README.md"];
 const reportJob=workflow.enqueue(store,"report-owner","report1",urls,{captureResults:true});
 assert.throws(()=>workflow.enqueue(store,"report-owner","report1",urls),/IDEMPOTENCY_CONFLICT/);
 assert.throws(()=>workflow.enqueue(store,"report-owner","bad",["https://example.test/private"],{captureResults:true}),/GITHUB_URL_INVALID/);
 assert.equal((await workflow.sweep(store,"report-owner")).processed,1);
 assert.equal(workflow.report(store,"report-owner",reportJob.id).evidence.length,1);
 assert.equal(workflow.report(store,"foreign-owner",reportJob.id),null);
 store.close();store=openShiroJobStore(file,options);
 await workflow.sweep(store,"report-owner");
 const report=workflow.report(store,"report-owner",reportJob.id);
 assert.equal(report.job.status,"completed");
 assert.equal(report.evidence.length,2);
 assert.equal(report.evidence[0].excerpt.length,2500);
 assert.equal(report.evidence[0].excerptTruncated,true);
 assert.equal(report.evidence[1].source,urls[1]);
 assert.ok(!JSON.stringify(report).includes("privateOutput"));
 assert.equal(store.remove("report-owner",reportJob.id),true);
 assert.equal(store.results("report-owner",reportJob.id),null);
 const noCapture=workflow.enqueue(store,"report-owner","no-capture",[urls[0]]);
 await workflow.sweep(store,"report-owner");
 assert.deepEqual(store.results("report-owner",noCapture.id),[]);
 const stale=workflow.enqueue(store,"report-owner","stale",[urls[0]],{captureResults:true});
 const lease=store.claim("report-owner",stale.id);
 now+=180001;
 const current=other.claim("report-owner",stale.id);
 assert.equal(store.checkpoint("report-owner",stale.id,lease.token,0,{ok:true,artifact:{fake:true}}),false);
 assert.deepEqual(store.results("report-owner",stale.id),[]);
 assert.throws(()=>other.checkpoint("report-owner",stale.id,current.token,0,{ok:true,artifact:"x".repeat(16001)}),/ARTIFACT_TOO_LARGE/);
 assert.equal(store.get("report-owner",stale.id).nextStep,0);
 assert.deepEqual(store.results("report-owner",stale.id),[]);
 assert.equal(other.checkpoint("report-owner",stale.id,current.token,0,{ok:true,artifact:{verified:true}}),true);
 assert.deepEqual(store.results("report-owner",stale.id),[{stepIndex:0,value:{verified:true}}]);
 console.log("PASS resumable public repository evidence: opt-in, restart, owner isolation, size limit, atomic checkpoint and stale lease fencing");
 console.log("PASS SQLite persistent runner: restart, ownership, idempotency, lease fencing, bounded retries, cancellation, terminal removal and read-only policy");
}finally{
 other?.close();store?.close();rmSync(dir,{recursive:true,force:true});
}
