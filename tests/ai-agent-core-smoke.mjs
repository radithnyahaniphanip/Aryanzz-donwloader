import assert from "node:assert/strict";
import {
 createAgentToolRegistry,
 normalizeAgentPlan,
 runAgentPlan
} from "../src/ai-agent-core.js";

let reads=0,writes=0;
const registry=createAgentToolRegistry([
 {id:"repository.inspect",risk:"read",description:"Read repository metadata",execute:async input=>{
  reads++;return {name:input.name,files:3};
 }},
 {id:"repository.propose_patch",risk:"write",description:"Create a patch branch",execute:async input=>{
  writes++;return {branch:input.branch};
 }}
]);
const plan={
 id:"task-001",
 goal:"Inspect a repository and prepare a patch",
 steps:[
  {id:"inspect",tool:"repository.inspect",input:{name:"demo"}},
  {id:"patch",tool:"repository.propose_patch",input:{branch:"agent/demo"}}
 ]
};

const tooManySteps=[...plan.steps,...Array.from({length:7},(_,index)=>({
 id:"extra-"+index,tool:"repository.inspect",input:{name:"extra"}
}))];
assert.throws(()=>normalizeAgentPlan({...plan,steps:tooManySteps},registry),/AGENT_PLAN_STEP_COUNT_INVALID/);
assert.throws(()=>normalizeAgentPlan({...plan,steps:[{id:"unknown",tool:"shell.exec",input:{}}]},registry),/AGENT_TOOL_NOT_REGISTERED/);
assert.throws(()=>normalizeAgentPlan({...plan,extra:"ignored?"},registry),/AGENT_PLAN_UNKNOWN_FIELD/);
assert.throws(()=>normalizeAgentPlan({...plan,steps:[{id:"same",tool:"repository.inspect",input:{}},{id:"same",tool:"repository.inspect",input:{}}]},registry),/AGENT_STEP_ID_INVALID/);
assert.throws(()=>normalizeAgentPlan({...plan,steps:[{id:"bad",tool:"repository.inspect",input:{constructor:{prototype:{polluted:true}}}}]},registry),/AGENT_INPUT_INVALID_KEY/);

const approvalEvents=[];
const waiting=await runAgentPlan(plan,registry,{onEvent:event=>approvalEvents.push(event)});
assert.equal(waiting.status,"needs_approval");
assert.deepEqual(waiting.pendingApprovalStepIds,["patch"]);
assert.equal(reads,0,"No step should run before the plan's write actions are approved.");
assert.equal(writes,0);
assert.equal(approvalEvents[0].type,"approval_required");

const preview=await runAgentPlan(plan,registry,{dryRun:true,approvedStepIds:["patch"]});
assert.equal(preview.status,"planned");
assert.equal(reads,0,"Dry run must not call tools.");
assert.equal(writes,0);

const events=[];
const completed=await runAgentPlan(plan,registry,{
 approvedStepIds:["patch"],
 context:{accountId:"test-account"},
 onEvent:event=>events.push(event)
});
assert.equal(completed.status,"completed");
assert.equal(completed.completed.length,2);
assert.deepEqual(completed.completed[0].output,{name:"demo",files:3});
assert.deepEqual(completed.completed[1].output,{branch:"agent/demo"});
assert.equal(reads,1);
assert.equal(writes,1);
assert.deepEqual(events.map(event=>event.type),[
 "plan_started","step_started","step_completed","step_started","step_completed","plan_finished"
]);
assert.ok(events.every(event=>!Object.hasOwn(event,"output")),"Progress events must not leak tool results.");

let downstream=0;
const failingRegistry=createAgentToolRegistry([
 {id:"repo.fail",risk:"read",execute:async()=>{throw Object.assign(Error("private detail"),{code:"AGENT_TEST_FAILURE"});}},
 {id:"repo.next",risk:"read",execute:async()=>{downstream++;return {ok:true};}}
]);
const failed=await runAgentPlan({
 id:"task-failure",goal:"Stop after the first failed step",
 steps:[
  {id:"fail",tool:"repo.fail",input:{}},
  {id:"next",tool:"repo.next",input:{}}
 ]
},failingRegistry);
assert.equal(failed.status,"failed");
assert.equal(failed.failures[0].code,"AGENT_TEST_FAILURE");
assert.equal(downstream,0,"A failed step must stop dependent work by default.");

const cancelled=await runAgentPlan({
 id:"task-cancelled",goal:"Respect cancellation",
 steps:[{id:"read",tool:"repository.inspect",input:{name:"demo"}}]
},registry,{signal:AbortSignal.abort()});
assert.equal(cancelled.status,"cancelled");

assert.throws(()=>createAgentToolRegistry([
 {id:"repo.inspect",risk:"read",execute:async()=>({})},
 {id:"repo.inspect",risk:"write",execute:async()=>({})}
]),/AGENT_TOOL_DUPLICATE/);
const writeCannotDisableApproval=createAgentToolRegistry([
 {id:"repo.write",risk:"write",requiresApproval:false,execute:async()=>({ok:true})}
]);
const writeGate=await runAgentPlan({
 id:"task-write-gate",goal:"A tool cannot disable its own approval requirement",
 steps:[{id:"write",tool:"repo.write",input:{}}]
},writeCannotDisableApproval);
assert.equal(writeGate.status,"needs_approval");
assert.deepEqual(writeGate.pendingApprovalStepIds,["write"]);
assert.throws(()=>createAgentToolRegistry([
 {id:"repo.read",risk:"admin",execute:async()=>({})}
]),/AGENT_TOOL_DEFINITION_INVALID/);
assert.throws(()=>createAgentToolRegistry([
 {id:"repo.read",risk:"read",execute:"not a function"}
]),/AGENT_TOOL_DEFINITION_INVALID/);

const timeoutRegistry=createAgentToolRegistry([
 {id:"repo.slow",risk:"read",timeoutMs:1000,execute:async(_input,{signal})=>new Promise(resolve=>{
  signal.addEventListener("abort",()=>resolve({stopped:true}),{once:true});
 })}
]);
const timed=await runAgentPlan({
 id:"task-timeout",goal:"A timed-out tool is interrupted",
 steps:[{id:"slow",tool:"repo.slow",input:{}}]
},timeoutRegistry);
assert.equal(timed.status,"failed");
assert.equal(timed.failures[0].code,"AGENT_TOOL_TIMEOUT");

const abortController=new AbortController();
const abortRegistry=createAgentToolRegistry([
 {id:"repo.wait",risk:"read",execute:async(_input,{signal})=>new Promise(resolve=>{
  signal.addEventListener("abort",()=>resolve({stopped:true}),{once:true});
 })}
]);
const pendingRun=runAgentPlan({
 id:"task-abort",goal:"An active tool receives cancellation",
 steps:[{id:"wait",tool:"repo.wait",input:{}}]
},abortRegistry,{signal:abortController.signal});
setTimeout(()=>abortController.abort(),10);
assert.equal((await pendingRun).status,"cancelled");

console.log("PASS Shiro agent core: registered tools only, bounded plans, approval gate, dry-run, progress, cancellation, safe failures.");
