/* External image adapter. Owner-only, opt-in and server-secret gated.
 * Text prompt is sent unchanged to the official OpenAI Images API; this does
 * not copy images or scrape ChatGPT's consumer website.
 */
export function configuredOpenAIImage(env){
 return env.ARYANZZ_EXTERNAL_AI_ENABLED==="true" &&
  env.ARYANZZ_EXTERNAL_IMAGE_ENABLED==="true" &&
  !!String(env.OPENAI_API_KEY||"").trim();
}
function upstreamError(code){
 const error=new Error("OPENAI_IMAGE_UPSTREAM_FAILED");
 error.category=code===429?"QUOTA":code===401||code===403?"AUTH":
  code===404||code===410?"MODEL":code>=500?"CAPACITY":"INFERENCE";
 return error;
}
function imageFromBase64(value){
 const base64=String(value||"").trim();
 if(base64.length<200||!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)){
  const error=new Error("IMAGE_OUTPUT_EMPTY");error.category="INFERENCE";throw error;
 }
 if(base64.startsWith("iVBORw0KGgo"))return {base64,mimeType:"image/png",format:"png"};
 if(base64.startsWith("/9j/"))return {base64,mimeType:"image/jpeg",format:"jpeg"};
 if(base64.startsWith("UklGR"))return {base64,mimeType:"image/webp",format:"webp"};
 const error=new Error("IMAGE_OUTPUT_UNRECOGNIZED");error.category="INFERENCE";throw error;
}
export async function createOpenAIImage(env,prompt){
 if(!configuredOpenAIImage(env)){
  const error=new Error("OPENAI_IMAGE_NOT_ENABLED");error.category="AUTH";throw error;
 }
 const model=String(env.OPENAI_IMAGE_MODEL||"gpt-image-2");
 if(!/^[\w.-]{3,80}$/.test(model))throw Error("OPENAI_IMAGE_MODEL_INVALID");
 let response;
 try{
  response=await fetch("https://api.openai.com/v1/images/generations",{
   method:"POST",headers:{"authorization":"Bearer "+String(env.OPENAI_API_KEY),"content-type":"application/json"},
   body:JSON.stringify({model,prompt:String(prompt||"").slice(0,1200),size:"1024x1024",quality:"medium",output_format:"png",n:1}),
   signal:AbortSignal.timeout(90000),cache:"no-store"
  });
 }catch(error){
  const issue=new Error("OPENAI_IMAGE_NETWORK_FAILED");issue.category="CAPACITY";throw issue;
 }
 if(!response.ok)throw upstreamError(response.status);
 const body=await response.json().catch(()=>null);
 const data=body?.data?.[0];
 const image=imageFromBase64(data?.b64_json);
 return {...image,provider:"openai",engine:body?.model||model,usingFallback:false};
}

export function configuredXaiImage(env){
 return env.ARYANZZ_EXTERNAL_AI_ENABLED==="true"&&env.XAI_IMAGE_ENABLED==="true"&&
  !!String(env.XAI_API_KEY||"").trim();
}
function xaiImageUpstreamError(status){
 const error=new Error("XAI_IMAGE_UPSTREAM_FAILED");
 error.category=status===429?"QUOTA":status===401||status===403?"AUTH":
  status===404||status===410?"MODEL":status>=500?"CAPACITY":"INFERENCE";
 return error;
}
export async function createXaiImage(env,prompt,{aspectRatio=null}={}){
 if(!configuredXaiImage(env)){
  const error=new Error("XAI_IMAGE_NOT_ENABLED");error.category="AUTH";throw error;
 }
 const model=String(env.XAI_IMAGE_MODEL||env.XAI_CHAT_MODEL||"grok-4.7");
 if(!/^[\w.-]{3,80}$/.test(model))throw Error("XAI_IMAGE_MODEL_INVALID");
 const ratio=["16:9","9:16","1:1","4:3","3:4","3:2","2:3"].includes(aspectRatio)?aspectRatio:null;
 const input=String(prompt||"").trim().slice(0,1200)+(ratio?"\nPlease compose the generated image in a "+ratio+" aspect ratio.":"");
 let response;
 try{
  response=await fetch("https://api.x.ai/v1/responses",{
   method:"POST",headers:{authorization:"Bearer "+String(env.XAI_API_KEY),"content-type":"application/json"},
   body:JSON.stringify({model,input,tools:[{type:"image_generation",action:"generate"}],store:false}),
   signal:AbortSignal.timeout(120000),cache:"no-store"
  });
 }catch{
  const error=new Error("XAI_IMAGE_NETWORK_FAILED");error.category="CAPACITY";throw error;
 }
 if(!response.ok)throw xaiImageUpstreamError(response.status);
 const body=await response.json().catch(()=>null);
 const call=Array.isArray(body?.output)?body.output.find(item=>item?.type==="image_generation_call"&&item.result):null;
 if(!call)throw Object.assign(new Error("XAI_IMAGE_OUTPUT_EMPTY"),{category:"INFERENCE"});
 const image=imageFromBase64(call.result);
 return {...image,provider:"xai",engine:typeof body?.model==="string"?body.model:model,
  usingFallback:false,generatedPrompt:typeof call.prompt==="string"?call.prompt:null};
}
