// Portable Node 22+ SQLite checkpoint runner for independent read-only steps.
// Not a scheduler or chat endpoint. Use a persistent local disk and trusted
// server-side callers; never expose owner IDs or registry construction to clients.
import {DatabaseSync} from "node:sqlite";
import {randomUUID} from "node:crypto";
import {normalizeAgentPlan,runAgentPlan} from "./ai-agent-core.js";

const LEASE_MS=180000,MAX_ATTEMPTS=3;
const idPattern=/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/;
function validId(value){
 if(typeof value!=="string"||!idPattern.test(value))throw Error("AGENT_JOB_ID_INVALID");
 return value;
}
function checkedPlan(raw,registry){
 const plan=normalizeAgentPlan(raw,registry);
 if(plan.steps.some(s=>s.risk!=="read"||s.requiresApproval))throw Error("AGENT_JOB_READ_ONLY");
 return {id:plan.id,goal:plan.goal,steps:plan.steps.map(s=>({id:s.id,tool:s.tool,input:s.input}))};
}
function publicRow(row){
 if(!row)return null;
 return {id:row.id,status:row.status,nextStep:row.next_step,totalSteps:row.total_steps,
  attempts:row.attempts,lastError:row.last_error,updatedAt:row.updated_at};
}
export function openShiroJobStore(filename,{clock=Date.now}={}){
 const db=new DatabaseSync(filename);
 db.exec("PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;");
 db.exec("CREATE TABLE IF NOT EXISTS shiro_read_jobs (id TEXT PRIMARY KEY, owner TEXT NOT NULL, request_key TEXT NOT NULL, plan_json TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('queued','running','completed','failed','cancelled')), next_step INTEGER NOT NULL DEFAULT 0, total_steps INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, lease_token TEXT, lease_until INTEGER, last_error TEXT, updated_at INTEGER NOT NULL, UNIQUE(owner,request_key));");
 const get=(owner,id)=>db.prepare("SELECT * FROM shiro_read_jobs WHERE owner=? AND id=?").get(validId(owner),validId(id));
 return {
  enqueue(owner,key,raw,registry){
   validId(owner);validId(key);
   const plan=checkedPlan(raw,registry),json=JSON.stringify(plan);
   if(Buffer.byteLength(json)>64000)throw Error("AGENT_JOB_PLAN_TOO_LARGE");
   db.prepare("INSERT INTO shiro_read_jobs(id,owner,request_key,plan_json,status,total_steps,updated_at) VALUES(?,?,?,?,'queued',?,?) ON CONFLICT(owner,request_key) DO NOTHING").run(randomUUID(),owner,key,json,plan.steps.length,clock());
   const row=db.prepare("SELECT * FROM shiro_read_jobs WHERE owner=? AND request_key=?").get(owner,key);
   if(row.plan_json!==json)throw Error("AGENT_JOB_IDEMPOTENCY_CONFLICT");
   return publicRow(row);
  },
  get(owner,id){return publicRow(get(owner,id));},
  // Only a trusted authenticated server caller may select the owner.
  // Limit each sweep and let atomic claim() arbitrate competing workers.
  ready(owner,limit=4){
   validId(owner);
   const count=Number.isInteger(limit)?Math.max(1,Math.min(8,limit)):4;
   const now=clock();
   db.prepare("UPDATE shiro_read_jobs SET status='failed',last_error='AGENT_JOB_RETRY_EXHAUSTED',lease_token=NULL,lease_until=NULL,updated_at=? WHERE owner=? AND status='running' AND lease_until<=? AND attempts>=?").run(now,owner,now,MAX_ATTEMPTS);
   return db.prepare("SELECT id FROM shiro_read_jobs WHERE owner=? AND attempts<? AND next_step<total_steps AND (status='queued' OR (status='running' AND lease_until<=?)) ORDER BY updated_at,id LIMIT ?").all(owner,MAX_ATTEMPTS,now,count).map(row=>row.id);
  },
  claim(owner,id){
   validId(owner);validId(id);
   const now=clock(),token=randomUUID();
   // Exhausted expired leases become terminal instead of retrying forever.
   db.prepare("UPDATE shiro_read_jobs SET status='failed',last_error='AGENT_JOB_RETRY_EXHAUSTED',lease_token=NULL,lease_until=NULL,updated_at=? WHERE owner=? AND id=? AND status='running' AND lease_until<=? AND attempts>=?").run(now,owner,id,now,MAX_ATTEMPTS);
   const row=db.prepare("UPDATE shiro_read_jobs SET status='running',lease_token=?,lease_until=?,attempts=attempts+1,updated_at=? WHERE owner=? AND id=? AND next_step<total_steps AND attempts<? AND (status='queued' OR (status='running' AND lease_until<=?)) RETURNING *").get(token,now+LEASE_MS,now,owner,id,MAX_ATTEMPTS,now);
   if(!row)return null;
   return {id:row.id,token,plan:JSON.parse(row.plan_json),index:row.next_step};
  },
  checkpoint(owner,id,token,index,{ok,code}){
   validId(owner);validId(id);validId(token);
   const now=clock();
   const error=/^[A-Z0-9_]{3,48}$/.test(String(code||""))?String(code):"AGENT_STEP_FAILED";
   const result=ok?
    db.prepare("UPDATE shiro_read_jobs SET next_step=next_step+1,status=CASE WHEN next_step+1=total_steps THEN 'completed' ELSE 'queued' END,attempts=0,lease_token=NULL,lease_until=NULL,last_error=NULL,updated_at=? WHERE owner=? AND id=? AND status='running' AND lease_token=? AND next_step=? AND lease_until>?").run(now,owner,id,token,index,now):
    db.prepare("UPDATE shiro_read_jobs SET status=CASE WHEN attempts>=? THEN 'failed' ELSE 'queued' END,lease_token=NULL,lease_until=NULL,last_error=?,updated_at=? WHERE owner=? AND id=? AND status='running' AND lease_token=? AND next_step=? AND lease_until>?").run(MAX_ATTEMPTS,error,now,owner,id,token,index,now);
   return Number(result.changes)===1;
  },
  cancel(owner,id){
   validId(owner);validId(id);
   const result=db.prepare("UPDATE shiro_read_jobs SET status='cancelled',lease_token=NULL,lease_until=NULL,updated_at=? WHERE owner=? AND id=? AND status IN ('queued','running')").run(clock(),owner,id);
   return Number(result.changes)===1;
  },
  remove(owner,id){
   validId(owner);validId(id);
   return Number(db.prepare("DELETE FROM shiro_read_jobs WHERE owner=? AND id=? AND status IN ('completed','failed','cancelled')").run(owner,id).changes)===1;
  },
  close(){db.close();}
 };
}

// One independent step per call. A process restart can resume after its
// lease expires. At-least-once reads are possible after a crash; no write tools.
// No result body is persisted or fed to later steps in this foundation.
export async function runShiroJobTick(store,owner,id,registry,{signal}={}){
 if(signal?.aborted)return {state:"not_started",job:store.get(owner,id)};
 const claim=store.claim(owner,id);
 if(!claim)return {state:"not_claimed",job:store.get(owner,id)};
 let result;
 try{
  const plan=checkedPlan(claim.plan,registry);
  const step=plan.steps[claim.index];
  if(!step)throw Error("AGENT_JOB_STEP_MISSING");
  result=await runAgentPlan({id:plan.id,goal:plan.goal,steps:[step]},registry,{signal,context:{ownerId:owner,jobId:id}});
 }catch{
  result={status:"failed",failures:[{code:"AGENT_JOB_PLAN_UNAVAILABLE"}]};
 }
 const committed=store.checkpoint(owner,id,claim.token,claim.index,{
  ok:result.status==="completed",code:result.failures?.[0]?.code||(result.status==="cancelled"?"AGENT_CANCELLED":"AGENT_STEP_FAILED")
 });
 return {state:committed?"checkpointed":"lease_lost",job:store.get(owner,id)};
}


// A bounded scheduling cycle. No interval is started by importing this module.
// The caller supplies the authenticated owner and a server-owned registry.
// Only one step per selected job; never drains an unlimited queue.
export async function runShiroJobSweep(store,owner,registry,{signal,maxJobs=4,maxMs=15000}={}){
 validId(owner);
 const limit=Number.isInteger(maxJobs)?Math.max(1,Math.min(8,maxJobs)):4;
 const budget=Number.isFinite(maxMs)?Math.max(1000,Math.min(30000,maxMs)):15000;
 if(signal?.aborted)return {processed:0,results:[],stopped:"cancelled"};
 const deadline=AbortSignal.timeout(budget);
 const boundedSignal=signal?AbortSignal.any([signal,deadline]):deadline;
 const ids=store.ready(owner,limit),results=[];
 for(const id of ids){
  if(boundedSignal.aborted)break;
  results.push(await runShiroJobTick(store,owner,id,registry,{signal:boundedSignal}));
 }
 return {processed:results.length,results,stopped:signal?.aborted?"cancelled":deadline.aborted?"deadline":"batch_complete"};
}
