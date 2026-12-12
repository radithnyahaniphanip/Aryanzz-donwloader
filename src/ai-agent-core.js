/*
 * Safe orchestration core for Shiro's future Universal Agent.
 *
 * This module does not invent tools, grant permissions, or execute model-authored
 * code. Callers must register real server-side adapters. Write/external actions
 * require explicit approval before any step in the plan is executed.
 */
const TOOL_ID=/^[a-z][a-z0-9._-]{1,63}$/;
const PLAN_ID=/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/;
const MAX_STEPS=8;
const MAX_INPUT_BYTES=20000;
const MAX_TOOL_TIMEOUT=120000;
const FORBIDDEN_KEYS=new Set(["__proto__","prototype","constructor"]);

function isRecord(value){
 if(!value||typeof value!=="object"||Array.isArray(value))return false;
 const proto=Object.getPrototypeOf(value);
 return proto===Object.prototype||proto===null;
}
function cloneSafeJson(value,state={bytes:0,depth:0},depth=0){
 if(depth>8)throw new Error("AGENT_INPUT_TOO_DEEP");
 if(value===null||typeof value==="boolean")return value;
 if(typeof value==="string"){
  state.bytes+=value.length;
  if(value.length>12000||state.bytes>MAX_INPUT_BYTES)throw new Error("AGENT_INPUT_TOO_LARGE");
  return value;
 }
 if(typeof value==="number"){
  if(!Number.isFinite(value))throw new Error("AGENT_INPUT_INVALID_NUMBER");
  state.bytes+=16;
  return value;
 }
 if(Array.isArray(value)){
  if(value.length>50)throw new Error("AGENT_INPUT_ARRAY_TOO_LARGE");
  return value.map(item=>cloneSafeJson(item,state,depth+1));
 }
 if(!isRecord(value))throw new Error("AGENT_INPUT_INVALID_OBJECT");
 const keys=Object.keys(value);
 if(keys.length>40)throw new Error("AGENT_INPUT_OBJECT_TOO_LARGE");
 const result=Object.create(null);
 for(const key of keys){
  if(FORBIDDEN_KEYS.has(key)||key.length>100)throw new Error("AGENT_INPUT_INVALID_KEY");
  state.bytes+=key.length;
  if(state.bytes>MAX_INPUT_BYTES)throw new Error("AGENT_INPUT_TOO_LARGE");
  result[key]=cloneSafeJson(value[key],state,depth+1);
 }
 return result;
}
function getTool(registry,id){
 return registry instanceof Map?registry.get(id):registry?.[id];
}
function event(onEvent,data){
 try{onEvent?.(Object.freeze(data));}catch{}
}
function safeErrorCode(error){
 const code=String(error?.code||"AGENT_STEP_FAILED");
 return /^[A-Z0-9_]{3,48}$/.test(code)?code:"AGENT_STEP_FAILED";
}

/**
 * Register only real, server-owned tool adapters.
 * risk: "read" is non-mutating; "write" and "external" always require approval.
 */
export function createAgentToolRegistry(definitions=[]){
 if(!Array.isArray(definitions)||definitions.length>40)throw new Error("AGENT_TOOL_REGISTRY_INVALID");
 const registry=new Map();
 for(const definition of definitions){
  if(!isRecord(definition)||!TOOL_ID.test(String(definition.id||""))||
   typeof definition.execute!=="function"||!["read","write","external"].includes(definition.risk))
   throw new Error("AGENT_TOOL_DEFINITION_INVALID");
  const id=String(definition.id);
  if(registry.has(id))throw new Error("AGENT_TOOL_DUPLICATE");
  const timeoutMs=Math.max(1000,Math.min(MAX_TOOL_TIMEOUT,Number(definition.timeoutMs)||30000));
  registry.set(id,Object.freeze({
   id,
   description:String(definition.description||"").slice(0,240),
   risk:definition.risk,
   requiresApproval:definition.risk!=="read"||definition.requiresApproval===true,
   timeoutMs,
   execute:definition.execute
  }));
 }
 return registry;
}

/**
 * Validate an untrusted model-produced plan against the registered tool list.
 * Approval policy is derived from the server-owned registry, never the model.
 */
export function normalizeAgentPlan(raw,registry,{maxSteps=MAX_STEPS}={}){
 let value=raw;
 if(typeof raw==="string"){
  if(raw.length>30000)throw new Error("AGENT_PLAN_TOO_LARGE");
  try{value=JSON.parse(raw);}catch{throw new Error("AGENT_PLAN_INVALID_JSON");}
 }
 if(!isRecord(value))throw new Error("AGENT_PLAN_INVALID");
 if(Object.keys(value).some(key=>!["id","goal","steps"].includes(key)))throw new Error("AGENT_PLAN_UNKNOWN_FIELD");
 const id=String(value.id||"");
 const goal=String(value.goal||"").trim();
 if(!PLAN_ID.test(id)||!goal||goal.length>600)throw new Error("AGENT_PLAN_INVALID_HEADER");
 const stepLimit=Number.isInteger(maxSteps)?Math.max(1,Math.min(MAX_STEPS,maxSteps)):MAX_STEPS;
 if(!Array.isArray(value.steps)||value.steps.length<1||value.steps.length>stepLimit)
  throw new Error("AGENT_PLAN_STEP_COUNT_INVALID");
 const seen=new Set();
 const steps=value.steps.map((step,index)=>{
  if(!isRecord(step)||Object.keys(step).some(key=>!["id","tool","input"].includes(key)))
   throw new Error("AGENT_STEP_INVALID");
  const stepId=String(step.id||"");
  const toolId=String(step.tool||"");
  if(!PLAN_ID.test(stepId)||seen.has(stepId))throw new Error("AGENT_STEP_ID_INVALID");
  seen.add(stepId);
  const tool=getTool(registry,toolId);
  if(!tool||typeof tool.execute!=="function")throw new Error("AGENT_TOOL_NOT_REGISTERED");
  const input=isRecord(step.input)?cloneSafeJson(step.input):step.input===undefined?Object.create(null):null;
  if(input===null)throw new Error("AGENT_STEP_INPUT_INVALID");
  return Object.freeze({
   id:stepId,tool:toolId,input,index,
   risk:tool.risk,
   requiresApproval:tool.requiresApproval
  });
 });
 return Object.freeze({id,goal,steps:Object.freeze(steps)});
}

/**
 * Execute a validated plan sequentially.
 * No action runs until every write/external step has an explicit approval.
 * Results stay in the returned server-side object; progress events contain no
 * tool output, credentials, file contents, or hidden model reasoning.
 */
export async function runAgentPlan(rawPlan,registry,{
 approvedStepIds=[],
 dryRun=false,
 signal=null,
 context={},
 onEvent=()=>{},
 stopOnFailure=true
}={}){
 const plan=normalizeAgentPlan(rawPlan,registry);
 const approved=new Set(Array.isArray(approvedStepIds)?approvedStepIds.filter(x=>typeof x==="string").slice(0,MAX_STEPS):[]);
 const pending=plan.steps.filter(step=>step.requiresApproval&&!approved.has(step.id)).map(step=>step.id);
 if(pending.length){
  event(onEvent,{type:"approval_required",planId:plan.id,stepIds:pending});
  return {status:"needs_approval",plan,completed:[],pendingApprovalStepIds:pending};
 }
 if(dryRun){
  event(onEvent,{type:"plan_ready",planId:plan.id,stepCount:plan.steps.length});
  return {status:"planned",plan,completed:[],pendingApprovalStepIds:[]};
 }
 const completed=[],failures=[];
 event(onEvent,{type:"plan_started",planId:plan.id,stepCount:plan.steps.length});
 for(let index=0;index<plan.steps.length;index++){
  const step=plan.steps[index];
  if(signal?.aborted){
   event(onEvent,{type:"plan_cancelled",planId:plan.id,completed:completed.length});
   return {status:"cancelled",plan,completed,failures};
  }
  const tool=getTool(registry,step.tool);
  event(onEvent,{type:"step_started",planId:plan.id,stepId:step.id,tool:step.tool,index:index+1,total:plan.steps.length});
  let timer,timedOut=false;
  const controller=new AbortController();
  let rejectAbort;
  const aborted=new Promise((_,reject)=>{rejectAbort=reject;});
  const relayAbort=()=>{
   controller.abort();
   rejectAbort(Object.assign(new Error("AGENT_CANCELLED"),{code:"AGENT_CANCELLED"}));
  };
  if(signal?.aborted)relayAbort();
  else signal?.addEventListener?.("abort",relayAbort,{once:true});
  try{
   const timeout=new Promise((_,reject)=>{
    timer=setTimeout(()=>{
     timedOut=true;
     controller.abort();
     reject(Object.assign(new Error("AGENT_TOOL_TIMEOUT"),{code:"AGENT_TOOL_TIMEOUT"}));
    },tool.timeoutMs);
   });
   const pending=[Promise.resolve().then(()=>tool.execute(step.input,{...context,signal:controller.signal,planId:plan.id,stepId:step.id})),timeout];
   if(signal?.addEventListener)pending.push(aborted);
   const output=await Promise.race(pending);
   if(output?.ok===false)throw Object.assign(new Error("AGENT_TOOL_REPORTED_FAILURE"),{code:"AGENT_TOOL_REPORTED_FAILURE"});
   completed.push({stepId:step.id,tool:step.tool,output});
   event(onEvent,{type:"step_completed",planId:plan.id,stepId:step.id,index:index+1,total:plan.steps.length});
  }catch(error){
   if(signal?.aborted&&!timedOut){
    event(onEvent,{type:"plan_cancelled",planId:plan.id,completed:completed.length});
    return {status:"cancelled",plan,completed,failures};
   }
   const failure={stepId:step.id,tool:step.tool,code:safeErrorCode(error)};
   failures.push(failure);
   event(onEvent,{type:"step_failed",planId:plan.id,...failure,index:index+1,total:plan.steps.length});
   if(stopOnFailure)break;
  }finally{
   if(timer)clearTimeout(timer);
   signal?.removeEventListener?.("abort",relayAbort);
  }
 }
 const status=failures.length?"failed":"completed";
 event(onEvent,{type:"plan_finished",planId:plan.id,status,completed:completed.length,failed:failures.length});
 return {status,plan,completed,failures,pendingApprovalStepIds:[]};
}
