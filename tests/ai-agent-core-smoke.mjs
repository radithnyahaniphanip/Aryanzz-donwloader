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

assert.throws(()=>normalizeAgentPlan({...plan,steps:[...plan.steps,{id:"third",tool:"shell.exec",input:{command:"whoami"}}]},registry),/AGENT_PLAN_STEP_COUNT_INVALID/);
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
assert.throws(()=>createAgentToolRegistry([
 {id:"repo.write",risk:"write",requiresApproval:false,execute:async()=>({})}
]),/AGENT_TOOL_DEFINITION_INVALID/);
assert.throws(()=>createAgentToolRegistry([
 {id:"repo.read",risk:"read",execute:"not a function"}
]),/AGENT_TOOL_DEFINITION_INVALID/);

console.log("PASS Shiro agent core: registered tools only, bounded plans, approval gate, dry-run, progress, cancellation, safe failures.");
