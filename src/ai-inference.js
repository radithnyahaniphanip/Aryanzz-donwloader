/* Workers AI result normalization and resilient low-latency fallback.
   Never expose reasoning_content, provider secrets, or the raw error to users. */
export function aiResponseText(data){
 if(typeof data==="string")return data.trim();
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
  data?.finish_reason,data?.result?.finish_reason];
 return values.find(v=>typeof v==="string"&&v.trim())||null;
}
export function aiErrorCategory(error){
 const code=String(error?.code||error?.status||"");
 const message=String(error?.message||"").toLowerCase();
 // Respect explicit HTTP status before provider wording. "Capacity
 // exceeded" on HTTP 503 is not an exhausted account quota: it is eligible
 // for a bounded model failover. Only 429 and billing/quota indicators are
 // hard quota stops.
 if(["401","403"].includes(code))return "AUTH";
 if(code==="429")return "QUOTA";
 if(code==="410"||code==="5028"||code==="404")return "MODEL";
 if(code==="503"||code==="502"||code==="504")return "CAPACITY";
 if(/unauthor|permission|forbidden|api key|credential/.test(message))return "AUTH";
 if(/rate.?limit|quota|insufficient.?balance|neuron|payment|billing|account.?limit.?exceed/.test(message))return "QUOTA";
 if(/deprecated|not found|unknown model|unsupported model|model not|gone/.test(message))return "MODEL";
 if(/busy|overload|capacity|timeout|temporar|service unavailable|resource.?exhausted/.test(message))return "CAPACITY";
 return "INFERENCE";
}
// A specific model may be disabled even when other Cloudflare Workers AI
// models on the same account remain available. Do not retry account-wide quota.
const RETRYABLE=new Set(["CAPACITY","MODEL","INFERENCE","AUTH"]);
export async function runChatInference(env,primary,options,{fallback="@cf/google/gemma-4-26b-a4b-it",fast=false}={}){
 if(!env?.AI?.run)throw Object.assign(new Error("AI_BINDING_MISSING"),{code:"AI_BINDING_MISSING",category:"AUTH"});
 const requested=Math.max(200,Number(options?.max_completion_tokens||options?.max_tokens||700));
 // Avoid unnecessarily huge output reservations that some supported engines
 // reject; original high effort was asking for 8,550 tokens on every response.
 const outputLimit=Math.max(1000,Math.min(fast?3200:6000,requested+(fast?180:350)));
 const input={...options,max_completion_tokens:outputLimit,stream:false};
 delete input.max_tokens;
 const first=primary||fallback;
 if(fast&&first==="@cf/zai-org/glm-4.7-flash")input.chat_template_kwargs={...input.chat_template_kwargs,enable_thinking:false};
 let firstErr=null;
 try{
  const raw=await env.AI.run(first,input);
  const text=aiResponseText(raw);
  if(text)return {text,model:first,fallback:false,finishReason:aiFinishReason(raw)};
  firstErr=new Error("MODEL_EMPTY_OUTPUT");
 }catch(error){firstErr=error;}
 const reason=aiErrorCategory(firstErr);
 if(!fallback||first===fallback||!RETRYABLE.has(reason)){
  const error=new Error("AI_PRIMARY_"+reason);error.category=reason;throw error;
 }
 // Fail over once to the explicitly authorized, documented Workers AI text
 // model. Never scrape a website, fake premium output, or retry account quota.
 try{
  const {chat_template_kwargs:_reasoningSetting,...fallbackInput}=input;
  const alternative=await env.AI.run(fallback,{
   ...fallbackInput,max_completion_tokens:Math.min(4200,outputLimit),temperature:0.4
  });
  const text=aiResponseText(alternative);
  if(text)return {text,model:fallback,fallback:true,fallbackReason:reason,finishReason:aiFinishReason(alternative)};
  const err=new Error("AI_EMPTY_AFTER_FALLBACK");err.category="INFERENCE";throw err;
 }catch(error){
  const second=aiErrorCategory(error);
  // A third distinct, owner-approved Workers AI text model can recover when
  // both the selected premium engine and its normal backup are unavailable.
  // Never retry an exhausted/billing-limited account; each provider call may
  // incur cost and therefore the retry chain is strictly bounded.
  if(second!=="QUOTA"&&RETRYABLE.has(second)){
   const tertiary=["@cf/zai-org/glm-4.7-flash","@cf/openai/gpt-oss-20b"]
    .find(engine=>engine!==first&&engine!==fallback);
   if(tertiary){
    try{
     const {chat_template_kwargs:_reasoningSetting,...safeInput}=input;
     const raw=await env.AI.run(tertiary,{...safeInput,
      max_completion_tokens:Math.min(3200,outputLimit),temperature:0.35});
     const text=aiResponseText(raw);
     if(text)return {text,model:tertiary,fallback:true,
      fallbackReason:reason+"; backup "+second,finishReason:aiFinishReason(raw)};
    }catch(last){
     const third=aiErrorCategory(last);
     const failed=new Error("AI_ALL_TEXT_PROVIDERS_FAILED");
     failed.category=third;throw failed;
    }
   }
  }
  const err=new Error("AI_FALLBACK_"+second);
  err.category=second;
  throw err;
 }
}
