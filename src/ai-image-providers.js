/* Cloudflare Workers AI text-to-image providers.
 * FLUX.1 accepts JSON, while FLUX.2 Klein requires a serialized multipart
 * body even for text-only prompts. Keep the original user prompt unchanged.
 */
import {aiErrorCategory} from "./ai-inference.js";
export const FAST_IMAGE_MODEL="@cf/black-forest-labs/flux-1-schnell";
export const IMAGE_FALLBACK_MODEL="@cf/black-forest-labs/flux-2-klein-4b";
export const IMAGE_PREMIUM_MODEL="@cf/black-forest-labs/flux-2-klein-9b";

function imageBytes(output){
 const value=String(output?.image||output?.result?.image||"").trim();
 if(!/^[A-Za-z0-9+/]+={0,2}$/.test(value)||value.length<200)throw Error("AI_IMAGE_EMPTY");
 if(value.startsWith("iVBORw0KGgo"))return {base64:value,format:"png",mimeType:"image/png"};
 if(value.startsWith("/9j/"))return {base64:value,format:"jpeg",mimeType:"image/jpeg"};
 // Cloudflare sometimes returns WebP encoded bytes, not JPEG.
 if(value.startsWith("UklGR"))return {base64:value,format:"webp",mimeType:"image/webp"};
 throw Error("AI_IMAGE_INVALID_FORMAT");
}
async function renderCloudflareImage(ai,engine,prompt,steps){
 if(engine===FAST_IMAGE_MODEL){
  const result=await ai.run(engine,{prompt,steps});
  return imageBytes(result);
 }
 const form=new FormData();
 form.append("prompt",prompt);form.append("width","1024");form.append("height","768");
 const request=new Response(form);
 const result=await ai.run(engine,{multipart:{body:request.body,contentType:request.headers.get("content-type")}});
 return imageBytes(result);
}
export async function generateImageWithFallback(ai,prompt,{premium=false,steps=4}={}){
 if(!ai?.run)throw Error("AI_BINDING_MISSING");
 const primary=premium?IMAGE_PREMIUM_MODEL:FAST_IMAGE_MODEL;
 const fallback=premium?FAST_IMAGE_MODEL:IMAGE_FALLBACK_MODEL;
 try{
  const output=await renderCloudflareImage(ai,primary,prompt,steps);
  return {...output,engine:primary,usingFallback:false};
 }catch(error){
  const category=aiErrorCategory(error);
  if(category==="QUOTA")throw Object.assign(new Error("AI_IMAGE_QUOTA"),{category});
  try{
   const output=await renderCloudflareImage(ai,fallback,prompt,steps);
   return {...output,engine:fallback,usingFallback:true,fallbackReason:category};
  }catch(other){
   const second=aiErrorCategory(other);
   throw Object.assign(new Error("AI_IMAGE_BOTH_PROVIDERS_FAILED"),{category:second});
  }
 }
}
