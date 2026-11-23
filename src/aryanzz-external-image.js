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
