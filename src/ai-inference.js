/* Workers AI result normalization and resilient low-latency fallback.
   Never expose reasoning_content, provider secrets, or the raw error to users. */
export function aiResponseText(data){
 if(typeof data==="string")return data.trim();
 if(data?.success===false||data?.error||data?.result?.error)return "";
 const values=[data?.response,data?.result?.response,data?.output_text,data?.text,data?.result?.text];
 for(const v of values)if(typeof v==="string"&&v.trim())return v.trim();
 const message=data?.choices?.[0]?.message||data?.result?.choices?.[0]?.message;
 const content=message?.content;
 if(typeof content==="string"&&content.trim())return content.trim();
 if(Array.isArray(content)){
  const text=content.filter(c=>["text","output_text"].includes(c?.type)&&typeof c.text==="string").map(c=>c.text).join("\n").trim();
  if(text)return text;
 }
 const output=Array.isArray(data?.output)?data.output:Array.isArray(data?.result?.output)?data.result.output:[];
 return output.filter(x=>x?.type==="message")
  .flatMap(x=>Array.isArray(x.content)?x.content:[])
  .filter(x=>x?.type==="output_text"&&typeof x.text==="string").map(x=>x.text).join("\n").trim();
}
export function aiFinishReason(data){
 const values=[data?.choices?.[0]?.finish_reason,data?.result?.choices?.[0]?.finish_reason,
  data?.finish_reason,data?.result?.finish_reason,data?.incomplete_details?.reason,data?.result?.incomplete_details?.reason];
 return values.find(v=>typeof v==="string"&&v.trim())||null;
}
// A blocked or tool-call response is not a complete text answer. Never recover
// a safety stop by sending the same request to another model.
export function assertTextCompletion(data){
 const reason=String(aiFinishReason(data)||"").toLowerCase();
 if(["content_filter","safety","blocked","refusal","recitation","prohibited_content"].includes(reason))
  throw Object.assign(Error("AI_RESPONSE_BLOCKED"),{category:"SAFETY"});
 if(["tool_calls","function_call","error","cancelled","canceled"].includes(reason))
  throw Object.assign(Error("AI_NON_TEXT_COMPLETION"),{category:"INFERENCE"});
}
export function aiErrorCategory(error){
 if(["AUTH","QUOTA","MODEL","CAPACITY","INFERENCE","SAFETY"].includes(error?.category))return error.category;
 const code=String(error?.status||error?.statusCode||error?.code||"");
 const message=String(error?.message||"").toLowerCase();
 if(["401","403"].includes(code)||/unauthor|permission|forbidden|api key|credential/.test(message))return "AUTH";
 if(["402","429","RESOURCE_EXHAUSTED"].includes(code)||/rate.?limit|quota|insufficient.?balance|neuron|payment|billing/.test(message))return "QUOTA";
 if(code==="410"||code==="5028"||/deprecated|not found|unknown model|unsupported model|model not|gone/.test(message))return "MODEL";
 if(["408","500","502","503","504","DEADLINE_EXCEEDED"].includes(code)||/busy|overload|capacity|timeout|temporar|service unavailable/.test(message))return "CAPACITY";
 return "INFERENCE";
}
// Some bindings return structured errors instead of rejecting the promise.
function checkInferenceResult(data){
 if(data?.success!==false&&!data?.error&&!data?.result?.error)return;
 const raw=data?.error||data?.result?.error||data?.errors?.[0]||{};
 throw Object.assign(Error(typeof raw==="string"?raw:String(raw.message||"Provider inference failed")),{code:raw.code,status:raw.status});
}
// A specific model may be disabled even when other Cloudflare Workers AI
// models on the same account remain available. Do not retry account-wide quota.
const RETRYABLE=new Set(["CAPACITY","MODEL","INFERENCE","AUTH"]);
// A deadline bounds the application wait, not the provider's remote work.
// Do not retry an expired invocation: the upstream may still incur cost.
export async function withInferenceDeadline(work,ms=25000){
 let timer;
 try{return await Promise.race([Promise.resolve().then(work),new Promise((_,reject)=>{
  timer=setTimeout(()=>reject(Object.assign(Error("AI_INFERENCE_TIMEOUT"),{code:"AI_INFERENCE_TIMEOUT",category:"CAPACITY"})),ms);
 })]);}finally{clearTimeout(timer);}
}
export function isInferenceTimeout(error){return error?.code==="AI_INFERENCE_TIMEOUT";}
export function basicGreeting(text){
 const value=String(text||"").trim().toLowerCase().replace(/[!?.]+$/,"").trim();
 if(/^(?:halo|hai|haii|hallo|hello|hi|hey|hei)(?:\s+(?:ai|aryanzz|aryanzz ai|shiro|shiro aryanzz))?$/.test(value))
  return /^(?:hello|hi|hey)\b/.test(value)?"Hello! I'm Shiro ARYANZZ. How can I help you today?":"Halo! Aku Shiro ARYANZZ. Ada yang bisa kubantu hari ini?";
 return null;
}
export async function runChatInference(env,primary,options,{fallback="@cf/google/gemma-4-26b-a4b-it",fast=false,strictBudget=false,timeoutMs=25000}={}){
 if(!env?.AI?.run)throw Object.assign(new Error("AI_BINDING_MISSING"),{code:"AI_BINDING_MISSING",category:"AUTH"});
 const requestedValue=Number(options?.max_completion_tokens||options?.max_tokens||700);
 const requested=Math.max(200,Number.isFinite(requestedValue)?Math.floor(requestedValue):700);
 // Avoid unnecessarily huge output reservations that some supported engines
 // reject; original high effort was asking for 8,550 tokens on every response.
 // Explicit tier budgets are honored on the primary path; legacy callers retain conservative limits.
 const outputLimit=strictBudget?Math.max(200,Math.min(12000,requested)):Math.max(1000,Math.min(fast?3200:6000,requested+(fast?180:350)));
 const input={...options,max_completion_tokens:outputLimit,stream:false};
 delete input.max_tokens;
 const first=primary||fallback;
 const expires=Date.now()+timeoutMs;
 const remaining=()=>Math.max(1,expires-Date.now());
 // GPT-OSS Workers AI run schema documents max_tokens; supply the same
 // ceiling under both names for compatibility across binding versions.
 if(/^@cf\/openai\/gpt-oss-/.test(first)){input.max_tokens=outputLimit;input.reasoning_effort??=fast?"low":"medium";}
 if(fast&&first==="@cf/zai-org/glm-4.7-flash")input.chat_template_kwargs={...input.chat_template_kwargs,enable_thinking:false};
 let firstErr=null;
 try{
  const raw=await withInferenceDeadline(()=>env.AI.run(first,input),remaining());
  checkInferenceResult(raw);assertTextCompletion(raw);
  const text=aiResponseText(raw);
  if(text)return {text,model:first,fallback:false,finishReason:aiFinishReason(raw)};
  firstErr=new Error("MODEL_EMPTY_OUTPUT");
 }catch(error){firstErr=error;}
 if(isInferenceTimeout(firstErr))throw firstErr;
 if(Date.now()>=expires)throw Object.assign(Error("AI_INFERENCE_TIMEOUT"),{code:"AI_INFERENCE_TIMEOUT",category:"CAPACITY"});
 const reason=aiErrorCategory(firstErr);
 if(!fallback||first===fallback||!RETRYABLE.has(reason)){
  const error=new Error("AI_PRIMARY_"+reason);error.category=reason;throw error;
 }
 // Fail over once to the explicitly authorized, documented Workers AI text
 // model. Never scrape a website, fake premium output, or retry account quota.
 try{
  const {chat_template_kwargs:_reasoningSetting,reasoning_effort:_nativeEffort,...fallbackInput}=input;
  const alternative=await withInferenceDeadline(()=>env.AI.run(fallback,{
   ...fallbackInput,max_tokens:Math.min(4200,outputLimit),max_completion_tokens:Math.min(4200,outputLimit),temperature:0.4
  }),remaining());
  checkInferenceResult(alternative);assertTextCompletion(alternative);
  const text=aiResponseText(alternative);
  if(text)return {text,model:fallback,fallback:true,fallbackReason:reason,finishReason:aiFinishReason(alternative)};
  const err=new Error("AI_EMPTY_AFTER_FALLBACK");err.category="INFERENCE";throw err;
 }catch(error){
  if(isInferenceTimeout(error))throw error;
  const err=new Error("AI_FALLBACK_"+aiErrorCategory(error));
  err.category=aiErrorCategory(error);
  throw err;
 }
}


// Stream only public answer deltas, never provider reasoning or metadata.
export async function runLiveChat(env,engine,options,onDelta,{timeoutMs=25000}={}){
 const deadline=Date.now()+timeoutMs;
 const remaining=()=>Math.max(1,deadline-Date.now());
 const input={...options,stream:true};
 if(/^@cf\/openai\/gpt-oss-/.test(engine)){input.max_tokens=input.max_completion_tokens||input.max_tokens||1000;input.reasoning_effort??="low";}
 const raw=await withInferenceDeadline(()=>env.AI.run(engine,input),remaining());
 const stream=raw?.body?.getReader?raw.body:raw;
 if(!stream?.getReader)throw Object.assign(new Error("AI_STREAM_UNAVAILABLE"),{category:"INFERENCE"});
 const reader=stream.getReader(),decoder=new TextDecoder();
 let buffer="",answer="",finishReason=null,completed=false;
 const line=async value=>{
  if(!value.startsWith("data:"))return;
  const payload=value.slice(5).trim();
  if(payload==="[DONE]"){completed=true;return;}
  if(!payload)return;
  let event;try{event=JSON.parse(payload);}catch{throw Error("AI_STREAM_INVALID_EVENT");}
  checkInferenceResult(event);try{assertTextCompletion(event);}catch(error){throw Object.assign(Error("AI_STREAM_NON_ANSWER"),{category:error.category});}
  const choice=event.choices?.[0]||event.result?.choices?.[0];
  const content=choice?choice.delta?.content:(event.response??event.result?.response);
  const delta=Array.isArray(content)?content.filter(c=>["text","output_text"].includes(c?.type)&&typeof c.text==="string").map(c=>c.text).join(""):content;
  if(typeof delta==="string"&&delta){
   if(answer.length+delta.length>60000)throw Error("AI_OUTPUT_TOO_LONG");
   answer+=delta;await onDelta(delta);
  }
  const reason=aiFinishReason(event);
  if(reason){
   finishReason=reason;
   completed=true;
  }
 };
 try{
  while(true){
   if(Date.now()>=deadline)throw Object.assign(Error("AI_INFERENCE_TIMEOUT"),{code:"AI_INFERENCE_TIMEOUT",category:"CAPACITY"});
   const {done,value}=await withInferenceDeadline(()=>reader.read(),remaining());if(done)break;
   buffer+=decoder.decode(value,{stream:true});
   if(buffer.length>1000000)throw Error("AI_STREAM_BUFFER_LIMIT");
   let split;while((split=buffer.indexOf("\n"))>=0){const next=buffer.slice(0,split).replace(/\r$/,"");buffer=buffer.slice(split+1);await line(next);}
   if(completed)break;
  }
  buffer+=decoder.decode();if(buffer.trim()&&!completed)await line(buffer.trim());
  if(!answer.trim()||!completed)throw Error("AI_STREAM_INCOMPLETE");
  return {text:answer.trim(),model:engine,provider:"aryanzz",fallback:false,finishReason};
 }finally{void reader.cancel().catch(()=>{});reader.releaseLock();}
}
