// Runtime-neutral, server-side text routing. No credentials or provider endpoints.
// Call only with authorized, explicitly configured provider adapters.
const limits=Object.freeze({chat:900,reasoning:2200,coding:6000,research:2600,video:4000});
export function normalizePrompt(value){
 return String(value??"").trim().replace(/^[«“‘"]([\s\S]*)[»”’"]$/u,"$1").trim();
}
export function taskKind(value){
 const s=normalizePrompt(value);
 if(/^(?:(?:tolong|coba)\s+)*(?:buat(?:kan|in)?|bikin(?:kan|in)?|generate|create|bangun|rancang)\s+(?:(?:aku|saya|sebuah|satu)\s+)*(?:video|animasi|film)\b/i.test(s))return "video";
 if(/\b(?:website|situs web|coding|debug|source code|backend|frontend|react|next\.js|full.?stack|programming|buat aplikasi)\b/i.test(s))return "coding";
 if(/\b(?:riset|research|berita terbaru|cari sumber|penelitian)\b/i.test(s))return "research";
 if(/\b(?:analisis mendalam|penalaran|buktikan|matematika)\b/i.test(s))return "reasoning";
 return "chat";
}
// Budget in Unicode code points, not claimed to be exact token counts.
// Retain the newest complete exchanges; never silently trim the current user message.
export function prepareMessages({system,history=[],message,maxChars=18000}){
 if(typeof system!=="string"||!system.trim()||typeof message!=="string"||!message.trim()||!Array.isArray(history)||!Number.isInteger(maxChars)||maxChars<512||maxChars>100000)throw Error("INVALID_CONTEXT");
 const size=s=>Array.from(s).length;
 let budget=maxChars-size(system)-size(message)-32;
 if(budget<0)throw Error("CONTEXT_TOO_LARGE");
 const turns=[];let pending=null;
 for(const m of history.slice(-100)){
  if(!m||typeof m.content!=="string"||!m.content.trim())continue;
  if(m.role==="user")pending={role:"user",content:m.content};
  else if(m.role==="assistant"&&pending){turns.push([pending,{role:"assistant",content:m.content}]);pending=null;}
 }
 const retained=[];
 for(let i=turns.length-1;i>=0;i--){
  const cost=turns[i].reduce((sum,m)=>sum+size(m.content)+16,0);
  if(cost>budget)break;
  retained.unshift(...turns[i]);budget-=cost;
 }
 return {messages:[{role:"system",content:system},...retained,{role:"user",content:message}],omittedTurns:turns.length-retained.length/2};
}
export function outputBudget(kind,requested){
 const ceiling=limits[kind]??limits.chat;
 return Number.isFinite(requested)?Math.max(64,Math.min(ceiling,Math.floor(requested))):ceiling;
}
function category(error){
 const status=Number(error?.status??error?.statusCode);
 if(error?.code==="ABORTED"||error?.name==="AbortError")return "ABORTED";
 if(error?.code==="TIMEOUT"||error?.name==="TimeoutError"||status===408||status===504)return "TIMEOUT";
 if(status===429||error?.category==="QUOTA")return "QUOTA";
 if([401,403,402].includes(status)||["AUTH","BILLING"].includes(error?.category))return "AUTH";
 if([500,502,503].includes(status)||error?.category==="CAPACITY")return "CAPACITY";
 if(error?.category==="MODEL"||status===404)return "MODEL";
 return "UNKNOWN";
}
const fault=(code,extra={})=>Object.assign(Error(code),{code,...extra});
export function createRouter({providers,allowPaid=false,maxAttempts=3,clock=Date.now}={}){
 if(!Array.isArray(providers)||!Number.isInteger(maxAttempts)||maxAttempts<1||maxAttempts>6||typeof clock!=="function")throw Error("INVALID_ROUTER");
 const ids=new Set();
 const available=providers.filter(p=>{
  if(!p||typeof p.id!=="string"||!p.id||ids.has(p.id)||typeof p.run!=="function"||!Array.isArray(p.tasks)||!Number.isInteger(p.maxChars)||p.maxChars<512||p.maxChars>100000)throw Error("INVALID_PROVIDER");
  ids.add(p.id);
  // Unknown cost is not free. Existing paid adapters require explicit owner permission.
  return p.enabled===true&&(p.cost==="free"||(allowPaid===true&&p.cost==="paid"));
 });
 const cooldown=new Map();
 function block(key,until){cooldown.set(key,until);}
 async function route({system,history,message,requestedTokens,signal,kind=taskKind(message)}){
  if(!Object.hasOwn(limits,kind))throw Error("INVALID_TASK");
  if(signal?.aborted)throw fault("ABORTED");
  const candidates=available.filter(p=>p.tasks.includes(kind)&&!(cooldown.get("id:"+p.id)>clock())&&!(cooldown.get("group:"+(p.quotaGroup??p.id))>clock()));
  // Preserve configured priority. A quotaGroup represents one real account quota.
  let attempts=0,skipped=0;
  const failures=[];
  for(const p of candidates){
   if(attempts>=maxAttempts)break;
   if(signal?.aborted)throw fault("ABORTED");
   const group="group:"+(p.quotaGroup??p.id);
   if(cooldown.get(group)>clock()||cooldown.get("id:"+p.id)>clock())continue;
   let context;
   try{context=prepareMessages({system,history,message,maxChars:p.maxChars});}
   catch(e){if(e.message==="CONTEXT_TOO_LARGE"){skipped++;continue;}throw e;}
   attempts++;
   try{
    const result=await p.run({messages:context.messages,maxTokens:outputBudget(kind,requestedTokens),kind,signal});
    if(signal?.aborted)throw fault("ABORTED");
    // A successful but partial response must not be presented as complete.
    if(typeof result?.text!=="string"||!result.text.trim())throw fault("EMPTY_RESPONSE",{category:"MODEL"});
    if(["content_filter","safety","blocked","refusal","tool_calls","function_call"].includes(result.finishReason))throw fault("NON_ANSWER");
    return {text:result.text,provider:p.id,kind,attempts,omittedTurns:context.omittedTurns,truncated:result.finishReason==="length"};
   }catch(e){
    const reason=category(e);
    // No automatic replay of unknown/timeout/aborted work: it might still be running.
    if(signal?.aborted||reason==="ABORTED")throw fault("ABORTED");
    if(reason==="TIMEOUT"||reason==="UNKNOWN")throw fault(reason,{attempts});
    const retryAfter=Number(e?.retryAfterSeconds);
    const delay=reason==="QUOTA"?(Number.isFinite(retryAfter)&&retryAfter>0?Math.min(86400,retryAfter)*1000:60000):reason==="AUTH"?300000:30000;
    block(reason==="QUOTA"?group:"id:"+p.id,clock()+delay);
    failures.push({provider:p.id,reason});
   }
  }
  throw fault(skipped&&!attempts?"CONTEXT_TOO_LARGE":"NO_ENGINE_AVAILABLE",{attempts,failures});
 }
 return {route};
}
