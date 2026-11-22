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
export function aiErrorCategory(error){
 const code=String(error?.code||error?.status||"");
 const message=String(error?.message||"").toLowerCase();
 if(["401","403"].includes(code)||/unauthor|permission|forbidden|api key|credential/.test(message))return "AUTH";
 if(code==="429"||/rate.?limit|quota|exceed|insufficient.?balance|neuron|payment|billing/.test(message))return "QUOTA";
 if(/deprecated|not found|unknown model|unsupported model|model not/.test(message))return "MODEL";
 if(code==="503"||/busy|overload|capacity|timeout|temporar|service unavailable/.test(message))return "CAPACITY";
 return "INFERENCE";
}
const RETRYABLE=new Set(["CAPACITY","MODEL","INFERENCE"]);
export async function runChatInference(env,primary,options,{fallback="@cf/google/gemma-4-26b-a4b-it"}={}){
 if(!env?.AI?.run)throw Object.assign(new Error("AI_BINDING_MISSING"),{code:"AI_BINDING_MISSING"});
 const requested=Math.max(200,Number(options?.max_completion_tokens||options?.max_tokens||700));
 const outputLimit=requested<=1000?Math.max(1100,requested+400):Math.max(1700,requested+700);
 const input={...options,max_completion_tokens:outputLimit,stream:false};
 delete input.max_tokens;
 const first=primary||fallback;
 let firstErr=null;
 try{
  const raw=await env.AI.run(first,input);
  const text=aiResponseText(raw);
  if(text)return {text,model:first,fallback:false};
  firstErr=new Error("MODEL_EMPTY_OUTPUT");
 }catch(e){firstErr=e;}
 const reason=aiErrorCategory(firstErr);
 if(first===fallback||!fallback||!RETRYABLE.has(reason)){
  const error=new Error("AI_PRIMARY_"+reason);error.category=reason;throw error;
 }
 try{
  const alternative=await env.AI.run(fallback,{
   ...input,max_completion_tokens:Math.max(1900,outputLimit),temperature:0.45
  });
  const text=aiResponseText(alternative);
  if(text)return {text,model:fallback,fallback:true};
  const err=new Error("AI_EMPTY_AFTER_FALLBACK");err.category="INFERENCE";throw err;
 }catch(e){
  const err=new Error("AI_FALLBACK_"+aiErrorCategory(e));err.category=aiErrorCategory(e);
  throw err;
 }
}
