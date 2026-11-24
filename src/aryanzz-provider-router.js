/* Server-only provider router for ARYANZZ. All upstream secrets belong in
 * Cloudflare secrets, never browser JS, D1, public responses or Git history.
 * Explicit owner enablement is required before paid upstream calls.
 */
import {schoolSubject} from "./ai-study-verification.js";
export const PROVIDER_IDS=Object.freeze(["auto","aryanzz","openai","anthropic","gemini","groq","openrouter","ensemble"]);
export const providerOf=value=>PROVIDER_IDS.includes(String(value||"aryanzz"))?String(value||"aryanzz"):null;
export function providerStatus(env={}){
 const enabled=env.ARYANZZ_EXTERNAL_AI_ENABLED==="true";
 const available={
  aryanzz:!!env.AI?.run,
  openai:enabled&&!!String(env.OPENAI_API_KEY||"").trim(),
  anthropic:enabled&&!!String(env.ANTHROPIC_API_KEY||"").trim(),
  gemini:enabled&&!!String(env.GEMINI_API_KEY||"").trim(),
  groq:enabled&&!!String(env.GROQ_API_KEY||"").trim(),
  openrouter:enabled&&!!String(env.OPENROUTER_API_KEY||"").trim()
 };
 const configured=Object.entries(available).filter(([key,value])=>value&&key!=="aryanzz").length;
 return {auto:Object.values(available).some(Boolean),ensemble:configured>=2,...available};
}
// Auto selects ONE available provider for the user's actual task. No paid
// multi-model fan-out and no false claims of a combined model's intelligence.
export function selectChatProvider(env,requested,text,{allowExternal=true,allowed=null}={}){
 const available=providerStatus(env);
 const wanted=providerOf(requested)||null;
 if(!wanted)return null;
 if(wanted!=="auto")return wanted;
 const query=String(text||"");
 const coding=/\b(kode|coding|source.?code|javascript|typescript|python|java|html|css|debug|bug|program|script|aplikasi|website|apk|game)\b/i.test(query)||
  /\b(?:fungsi|function|method)\s+(?:javascript|python|koding|kode|program|js|api)\b/i.test(query);
 // "fungsi dan manfaat model" is an explanation request, not coding.
 const analysis=/\b(analisis|analisa|riset|research|perbandingan|dokumen|dokumen panjang|data|bandingkan)\b/i.test(query);
 const subject=schoolSubject(query);
 const explainProduct=/\b(aryanzz|mode(?:l)?|tingkat kemampuan)\b/i.test(query)&&
  /\b(jelaskan|fungsi|manfaat|pengertian|arti|makna|kelebihan|kegunaan|bagaimana)\b/i.test(query);
 // Use an already authorized external model for schoolwork, with Gemini
 // available for free-quota school tasks; never silently invoke paid
 // OpenAI/Claude for users without membership/owner access.
 const order=coding?["anthropic","openai","groq","gemini","openrouter","aryanzz"]:
  subject==="matematika"?["openai","gemini","groq","aryanzz","openrouter","anthropic"]:
  subject==="ipa"?["gemini","openai","groq","aryanzz","openrouter","anthropic"]:
  subject==="pai"||subject==="bahasa"||subject==="ips"||explainProduct?
   ["gemini","openai","groq","aryanzz","openrouter","anthropic"]:
  analysis?["gemini","openai","groq","openrouter","anthropic","aryanzz"]:
  ["aryanzz","groq","gemini","openrouter","openai","anthropic"];
 return order.find(p=>available[p]&&(p==="aryanzz"||allowExternal)&&(!allowed||allowed.includes(p)))||null;
}
// Free users can reach only the explicitly configured lower-cost providers.
 // OpenAI/Anthropic are never silently charged to the owner for a free guest.
export function allowedChatProviders(env,user,membership){
 const st=providerStatus(env),ownerOrPaid=canUseExternal(user,membership);
 const freeEnabled=env.ARYANZZ_FREE_EXTERNAL_CHAT_ENABLED==="true";
 const external=ownerOrPaid?["openai","anthropic","groq","gemini","openrouter"]:
  freeEnabled?["groq","gemini","openrouter"]:[];
 return ["aryanzz",...external].filter(id=>st[id]);
}
export const externalImageAvailable=env=>env.ARYANZZ_EXTERNAL_IMAGE_ENABLED==="true"&&
 env.ARYANZZ_EXTERNAL_AI_ENABLED==="true"&&!!String(env.OPENAI_API_KEY||"").trim();
export const isGatewayOwner=user=>!!user&&(user.id==="ARY-ZFTLQPEX92"||user.role==="owner");
export const canUseExternal=(user,membership)=>isGatewayOwner(user)||membership?.active===true;
export const externalCreditCost=base=>Math.max(6,Math.min(500,Math.ceil(Number(base||1)*3)));

export function cleanedMessages(messages,system){
 // Preserve system directions and current task; never drop the system when
 // trimming long conversations to the last 18 messages.
 const history=[];
 for(const row of messages||[]){
  if(!["user","assistant"].includes(row?.role))continue;
  const content=String(row?.content||"");
  // The last user message can include source/file context. Preserve the
  // question at the start and closing context at the end of oversized input.
  const bounded=content.length>20000?content.slice(0,17000)+"\n[Bagian tengah konteks dipangkas]\n"+content.slice(-3000):content;
  if(bounded.trim())history.push({role:row.role,content:bounded});
 }
 const rules=String(system||"");
 const instructions=rules.length>24000?rules.slice(0,12000)+"\n"+rules.slice(-12000):rules;
 const recent=history.slice(system?-17:-18);
 return system?[{role:"system",content:instructions},...recent]:recent;
}
function providerProblem(response){
 const error=new Error("AI_UPSTREAM_FAILED");
 error.status=response.status;
 error.category=response.status===429?"QUOTA":
  response.status===401||response.status===403?"AUTH":
  response.status===404||response.status===410?"MODEL":
  response.status===503||response.status===502?"CAPACITY":"INFERENCE";
 return error;
}
function timeoutSignal(){
 return AbortSignal.timeout(32000);
}
async function upstreamJson(url,apiKey,headers,body,{bearer=true}={}){
 let response;
 try{
  response=await fetch(url,{
   method:"POST",
   headers:{...headers,"content-type":"application/json",...(bearer?{"authorization":"Bearer "+apiKey}:{})},
   body:JSON.stringify(body),cache:"no-store",signal:timeoutSignal()
  });
 }catch(error){const e=new Error("AI_UPSTREAM_NETWORK");e.category="CAPACITY";throw e;}
 if(!response.ok)throw providerProblem(response);
 const json=await response.json().catch(()=>null);
 if(!json||typeof json!=="object"){
  const e=new Error("AI_UPSTREAM_BAD_JSON");e.category="INFERENCE";throw e;
 }
 return json;
}
export async function callExternalChat(env,provider,conversation,{system="",maxTokens=1300,freeOnly=false}={}){
 const available=providerStatus(env);
 if(!["openai","anthropic","gemini","groq","openrouter"].includes(provider)||!available[provider]){
  const e=new Error("AI_PROVIDER_NOT_CONFIGURED");e.category="AUTH";throw e;
 }
 const limit=Math.max(250,Math.min(6200,Number(maxTokens)||1300));
 const clean=cleanedMessages(conversation,system);
 if(!clean.some(x=>x.role==="user")){
  const e=new Error("AI_PROVIDER_INPUT_INVALID");e.category="INFERENCE";throw e;
 }
 if(provider==="openai"){
  const model=String(env.OPENAI_CHAT_MODEL||"gpt-4.1-mini");
  if(!/^[\w.-]{3,80}$/.test(model))throw Error("AI_MODEL_CONFIGURATION_INVALID");
  const data=await upstreamJson("https://api.openai.com/v1/responses",String(env.OPENAI_API_KEY),
   {},{model,input:clean,max_output_tokens:limit,store:false});
  const text=String(data.output_text||"").trim()||(
   (Array.isArray(data.output)?data.output:[]).filter(x=>x?.type==="message")
    .flatMap(x=>Array.isArray(x.content)?x.content:[])
    .filter(x=>x?.type==="output_text"&&typeof x?.text==="string")
    .map(x=>x.text).join("\n").trim());
  if(!text){const e=new Error("AI_PROVIDER_EMPTY");e.category="INFERENCE";throw e;}
  return {text,model:typeof data.model==="string"?data.model:model,fallback:false,provider:"openai"};
 }
 if(provider==="groq"){
  // GroqCloud provides text generation. Video/image/audio creation routes to
  // dedicated ARYANZZ media engines and must never be falsely attributed here.
  const model=String(env.GROQ_CHAT_MODEL||"openai/gpt-oss-20b");
  if(!/^[\w./-]{3,80}$/.test(model))throw Error("AI_MODEL_CONFIGURATION_INVALID");
  const data=await upstreamJson("https://api.groq.com/openai/v1/chat/completions",String(env.GROQ_API_KEY),
   {},{model,messages:clean,max_tokens:limit,temperature:0.4});
  const text=String(data?.choices?.[0]?.message?.content||"").trim();
  if(!text){const e=new Error("AI_PROVIDER_EMPTY");e.category="INFERENCE";throw e;}
  return {text,model:typeof data.model==="string"?data.model:model,fallback:false,provider:"groq",finishReason:data?.choices?.[0]?.finish_reason||null};
 }
 if(provider==="openrouter"){
  // Free Models Router never selects a paid model. Owner can override only
  // when explicitly configured with another model id in server environment.
  const model=freeOnly?"openrouter/free":String(env.OPENROUTER_CHAT_MODEL||"openrouter/free");
  if(!/^[A-Za-z0-9_./:-]{3,100}$/.test(model))throw Error("AI_MODEL_CONFIGURATION_INVALID");
  const data=await upstreamJson("https://openrouter.ai/api/v1/chat/completions",String(env.OPENROUTER_API_KEY),
   {"HTTP-Referer":"https://aryanzz-donwloader.aryanz.workers.dev","X-Title":"ARYANZZ AI"},
   {model,messages:clean,max_tokens:limit,temperature:0.4});
  const value=data?.choices?.[0]?.message?.content;
  const text=typeof value==="string"?value.trim():Array.isArray(value)?
   value.filter(x=>x?.type==="text"&&typeof x.text==="string").map(x=>x.text).join("\n").trim():"";
  if(!text){const e=new Error("AI_PROVIDER_EMPTY");e.category="INFERENCE";throw e;}
  return {text,model:typeof data.model==="string"?data.model:model,fallback:false,provider:"openrouter",finishReason:data?.choices?.[0]?.finish_reason||null};
 }
 if(provider==="gemini"){
  const model=String(env.GEMINI_CHAT_MODEL||"gemini-3.1-flash-lite");
  if(!/^[\w.-]{3,80}$/.test(model))throw Error("AI_MODEL_CONFIGURATION_INVALID");
  const body={
   contents:clean.filter(x=>x.role!=="system").map(x=>({role:x.role==="assistant"?"model":"user",parts:[{text:x.content}]})),
   systemInstruction:{parts:[{text:clean.filter(x=>x.role==="system").map(x=>x.content).join("\n")||"Kamu ARYANZZ AI."}]},
   generationConfig:{maxOutputTokens:limit,temperature:0.4}
  };
  const url="https://generativelanguage.googleapis.com/v1beta/models/"+encodeURIComponent(model)+":generateContent";
  const data=await upstreamJson(url,String(env.GEMINI_API_KEY),{"x-goog-api-key":String(env.GEMINI_API_KEY)},body,{bearer:false});
  const text=(Array.isArray(data.candidates)?data.candidates:[])
   .flatMap(x=>Array.isArray(x?.content?.parts)?x.content.parts:[])
   .filter(x=>typeof x?.text==="string").map(x=>x.text).join("\n").trim();
  if(!text){const e=new Error("AI_PROVIDER_EMPTY");e.category="INFERENCE";throw e;}
  return {text,model,provider:"gemini",fallback:false,finishReason:data.candidates?.[0]?.finishReason==="MAX_TOKENS"?"max_tokens":null};
 }
 const model=String(env.ANTHROPIC_CHAT_MODEL||"claude-sonnet-4-6");
 if(!/^[\w.-]{3,80}$/.test(model))throw Error("AI_MODEL_CONFIGURATION_INVALID");
 const messages=clean.filter(x=>x.role!=="system");
 const systemText=clean.filter(x=>x.role==="system").map(x=>x.content).join("\n");
 const data=await upstreamJson("https://api.anthropic.com/v1/messages",String(env.ANTHROPIC_API_KEY),
  {"anthropic-version":"2023-06-01"},
  {model,max_tokens:limit,system:systemText,messages});
 const text=(Array.isArray(data.content)?data.content:[])
  .filter(x=>x?.type==="text"&&typeof x.text==="string").map(x=>x.text).join("\n").trim();
 if(!text){const e=new Error("AI_PROVIDER_EMPTY");e.category="INFERENCE";throw e;}
 return {text,model:typeof data.model==="string"?data.model:model,fallback:false,provider:"anthropic"};
}

/** Sequential cross-provider recovery: 429 must try another configured,
 * authorized provider, not hammer the exhausted upstream. */
export async function runFederatedChat(env,preferred,conversation,{system="",maxTokens=1300,
 allowed=[],local=null,ensemble=false,freeOnly=false,validate=null,maxAttempts=6}={}){
 const configured=allowed.filter(x=>providerStatus(env)[x]&&x!=="auto"&&x!=="ensemble");
 if(!configured.length)throw Object.assign(new Error("AI_PROVIDER_NOT_CONFIGURED"),{category:"AUTH"});
 const freeFirst=["groq","gemini","openrouter","aryanzz","openai","anthropic"];
 const ordered=[preferred,...freeFirst,...configured].filter((x,i,a)=>
  configured.includes(x)&&a.indexOf(x)===i);
 const invoke=async id=>{
  const result=id==="aryanzz"?
   (typeof local==="function"?await local():Promise.reject(Object.assign(new Error("WORKERS_AI_MISSING"),{category:"AUTH"}))):
   await callExternalChat(env,id,conversation,{system,maxTokens,freeOnly});
  if(typeof validate==="function"&&!validate(result))
   throw Object.assign(new Error("AI_INCOMPLETE_PROVIDER_REPLY"),{category:"INFERENCE"});
  return result;
 };
 let failures=[],completed=[];
 if(ensemble){
  // Only existing authorized ensemble requests may prefer OpenAI + Gemini.
  // Free-only accounts keep their existing free-provider pair and pricing.
  const targets=!freeOnly&&configured.includes("openai")&&configured.includes("gemini")?
   ["openai","gemini"]:ordered.filter(x=>x!=="aryanzz"&&(!freeOnly||!["openai","anthropic"].includes(x))).slice(0,2);
  if(targets.length===2){
   const rows=await Promise.allSettled(targets.map(invoke));
   completed=rows.flatMap((row,i)=>row.status==="fulfilled"?[{provider:targets[i],...row.value}]:[]);
   failures=rows.flatMap((row,i)=>row.status==="rejected"?[{provider:targets[i],category:row.reason?.category||"INFERENCE"}]:[]);
   if(completed.length===2){
    // Cross-review visible answers, never claim access to other models' hidden
    // reasoning or produce a fictitious "combined neural network".
    try{
     const final=await callExternalChat(env,completed[0].provider,[
       {role:"user",content:"Pertanyaan pengguna:\\n"+String(conversation.at(-1)?.content||"").slice(0,3500)+
         "\\n\\nJawaban A:\\n"+completed[0].text.slice(0,3800)+
         "\\n\\nJawaban B:\\n"+completed[1].text.slice(0,3800)+
         "\\n\\nBuat SATU jawaban final yang akurat. Periksa perbedaan, pertahankan fakta yang didukung sumber, dan sebutkan ketidakpastian. Jangan mengklaim semua model sepakat kalau tidak."}
      ],{system,maxTokens:Math.min(5500,maxTokens),freeOnly});
     if(typeof validate==="function"&&!validate(final))throw Object.assign(new Error("AI_SYNTHESIS_INCOMPLETE"),{category:"INFERENCE"});
     return {...final,provider:"ensemble",contributors:completed.map(x=>x.provider),fallback:false};
    }catch(error){ /* Return real answer rather than fabricate a synthesis. */ }
    return {...completed[0],contributors:[completed[0].provider],fallback:true,
      fallbackReason:"SYNTHESIS_UNAVAILABLE"};
   }
   if(completed.length===1)return {...completed[0],contributors:[completed[0].provider],fallback:true,
    fallbackReason:"SECOND_PROVIDER_UNAVAILABLE"};
  }
 }
 // Bound validation fallbacks for equations, so malformed upstream answers
 // do not fan out through every configured (possibly billable) provider.
 const attempts=Math.max(1,Math.min(6,Number(maxAttempts)||6));
 for(const id of ordered.filter(id=>!completed.some(x=>x.provider===id)).slice(0,attempts)){
  try{const result=await invoke(id);return {...result,provider:id,
   contributors:[id],fallback:id!==preferred||failures.length>0,
   fallbackReason:failures.length?failures[0].category:null};}
  catch(error){failures.push({provider:id,category:error?.category||"INFERENCE"});}
 }
 const category=failures.some(x=>x.category==="QUOTA")?"QUOTA":
  failures.some(x=>x.category==="AUTH")?"AUTH":"CAPACITY";
 throw Object.assign(new Error("AI_PROVIDERS_EXHAUSTED"),{category,attempts:failures.length});
}
