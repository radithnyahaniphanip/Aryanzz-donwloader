/* Server-only provider router for ARYANZZ. All upstream secrets belong in
 * Cloudflare secrets, never browser JS, D1, public responses or Git history.
 * Explicit owner enablement is required before paid upstream calls.
 */
export const PROVIDER_IDS=Object.freeze(["auto","aryanzz","openai","anthropic","gemini","groq"]);
export const providerOf=value=>PROVIDER_IDS.includes(String(value||"aryanzz"))?String(value||"aryanzz"):null;
export function providerStatus(env={}){
 const enabled=env.ARYANZZ_EXTERNAL_AI_ENABLED==="true";
 const available={
  aryanzz:!!env.AI?.run,
  openai:enabled&&!!String(env.OPENAI_API_KEY||"").trim(),
  anthropic:enabled&&!!String(env.ANTHROPIC_API_KEY||"").trim(),
  gemini:enabled&&!!String(env.GEMINI_API_KEY||"").trim(),
  groq:enabled&&!!String(env.GROQ_API_KEY||"").trim()
 };
 return {auto:Object.values(available).some(Boolean),...available};
}
// Auto selects ONE available provider for the user's actual task. No paid
// multi-model fan-out and no false claims of a combined model's intelligence.
export function selectChatProvider(env,requested,text,{allowExternal=true}={}){
 const available=providerStatus(env);
 const wanted=providerOf(requested)||null;
 if(!wanted)return null;
 if(wanted!=="auto")return wanted;
 const query=String(text||"");
 const coding=/\b(kode|coding|source.?code|javascript|typescript|python|java|html|css|debug|bug|program|fungsi|script|aplikasi|website|apk|game)\b/i.test(query);
 const analysis=/\b(analisis|analisa|riset|research|perbandingan|dokumen|dokumen panjang|data|bandingkan)\b/i.test(query);
 const order=coding?["anthropic","openai","groq","gemini","aryanzz"]:
  analysis?["gemini","openai","groq","anthropic","aryanzz"]:
  ["openai","gemini","groq","anthropic","aryanzz"];
 return order.find(p=>available[p]&&(p==="aryanzz"||allowExternal))||null;
}
export const externalImageAvailable=env=>env.ARYANZZ_EXTERNAL_IMAGE_ENABLED==="true"&&
 env.ARYANZZ_EXTERNAL_AI_ENABLED==="true"&&!!String(env.OPENAI_API_KEY||"").trim();
export const isGatewayOwner=user=>!!user&&(user.id==="ARY-ZFTLQPEX92"||user.role==="owner");
export const canUseExternal=(user,membership)=>isGatewayOwner(user)||membership?.active===true;
export const externalCreditCost=base=>Math.max(6,Math.min(500,Math.ceil(Number(base||1)*3)));

function cleanedMessages(messages,system){
 const out=[];
 if(system)out.push({role:"system",content:String(system).slice(0,5000)});
 for(const row of messages||[]){
  if(!["user","assistant"].includes(row?.role))continue;
  const content=String(row?.content||"").slice(0,7000);
  if(content.trim())out.push({role:row.role,content});
 }
 return out.slice(-18);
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
export async function callExternalChat(env,provider,conversation,{system="",maxTokens=1300}={}){
 const available=providerStatus(env);
 if(!["openai","anthropic","gemini","groq"].includes(provider)||!available[provider]){
  const e=new Error("AI_PROVIDER_NOT_CONFIGURED");e.category="AUTH";throw e;
 }
 const limit=Math.max(250,Math.min(2200,Number(maxTokens)||1300));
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
  const model=String(env.GROQ_CHAT_MODEL||"openai/gpt-oss-120b");
  if(!/^[\\w./-]{3,80}$/.test(model))throw Error("AI_MODEL_CONFIGURATION_INVALID");
  const data=await upstreamJson("https://api.groq.com/openai/v1/chat/completions",String(env.GROQ_API_KEY),
   {},{model,messages:clean,max_tokens:limit,temperature:0.4});
  const text=String(data?.choices?.[0]?.message?.content||"").trim();
  if(!text){const e=new Error("AI_PROVIDER_EMPTY");e.category="INFERENCE";throw e;}
  return {text,model:typeof data.model==="string"?data.model:model,fallback:false,provider:"groq"};
 }
 if(provider==="gemini"){
  const model=String(env.GEMINI_CHAT_MODEL||"gemini-2.5-flash");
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
  return {text,model,provider:"gemini",fallback:false};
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
