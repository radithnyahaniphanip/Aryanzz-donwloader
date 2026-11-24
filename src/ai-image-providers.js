/* Cloudflare Workers AI text-to-image providers.
 * FLUX.1 accepts JSON, while FLUX.2 Klein requires a serialized multipart
 * body even for text-only prompts. Keep the original user prompt unchanged.
 */
import {aiErrorCategory} from "./ai-inference.js";
export const FAST_IMAGE_MODEL="@cf/black-forest-labs/flux-1-schnell";
export const IMAGE_FALLBACK_MODEL="@cf/black-forest-labs/flux-2-klein-4b";
export const IMAGE_PREMIUM_MODEL="@cf/black-forest-labs/flux-2-klein-9b";

// Workers AI returns both JSON base64 images and binary ReadableStreams,
// depending on the model and binding version. Never treat binary as empty JSON.
const MAX_IMAGE_BYTES=8*1024*1024;
function imageMime(bytes){
 if(bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71&&
    bytes[4]===13&&bytes[5]===10&&bytes[6]===26&&bytes[7]===10)
  return {format:"png",mimeType:"image/png"};
 if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)
  return {format:"jpeg",mimeType:"image/jpeg"};
 if(bytes[0]===82&&bytes[1]===73&&bytes[2]===70&&bytes[3]===70&&
    bytes[8]===87&&bytes[9]===69&&bytes[10]===66&&bytes[11]===80)
  return {format:"webp",mimeType:"image/webp"};
 throw Object.assign(new Error("AI_IMAGE_INVALID_FORMAT"),{category:"INFERENCE"});
}
function encodeImageBytes(bytes){
 if(bytes.byteLength<64||bytes.byteLength>MAX_IMAGE_BYTES)
  throw Object.assign(new Error("AI_IMAGE_SIZE_INVALID"),{category:"INFERENCE"});
 const type=imageMime(bytes);
 let binary="";
 for(let i=0;i<bytes.length;i+=32768)
  binary+=String.fromCharCode(...bytes.subarray(i,i+32768));
 return {...type,base64:btoa(binary)};
}
async function streamImageBytes(stream){
 const reader=stream.getReader(),parts=[];
 let length=0;
 try{
  while(true){
   const {value,done}=await reader.read();if(done)break;
   const part=value instanceof Uint8Array?value:new Uint8Array(value);
   length+=part.byteLength;
   if(length>MAX_IMAGE_BYTES)throw Object.assign(new Error("AI_IMAGE_TOO_LARGE"),{category:"INFERENCE"});
   parts.push(part);
  }
 }catch(error){await reader.cancel().catch(()=>{});throw error;}finally{reader.releaseLock();}
 const combined=new Uint8Array(length);let offset=0;
 for(const part of parts){combined.set(part,offset);offset+=part.length;}
 return encodeImageBytes(combined);
}
async function imageBytes(output){
 if(output?.body?.getReader)return streamImageBytes(output.body);
 if(output?.getReader)return streamImageBytes(output);
 if(output instanceof ArrayBuffer)return encodeImageBytes(new Uint8Array(output));
 if(ArrayBuffer.isView(output))return encodeImageBytes(
  new Uint8Array(output.buffer,output.byteOffset,output.byteLength));
 const value=output?.image??output?.result?.image??output?.data?.[0]?.b64_json??output?.result??output;
 if(value!==output&&typeof value!=="string")return imageBytes(value);
 if(typeof value!=="string")throw Object.assign(new Error("AI_IMAGE_EMPTY"),{category:"INFERENCE"});
 const raw=value.replace(/^data:image\/(?:png|jpeg|webp);base64,/i,"").replace(/\s+/g,"");
 if(!/^[A-Za-z0-9+/]+={0,2}$/.test(raw)||raw.length<100||raw.length>MAX_IMAGE_BYTES*1.4)
  throw Object.assign(new Error("AI_IMAGE_EMPTY"),{category:"INFERENCE"});
 const header=Uint8Array.from(atob(raw.slice(0,Math.ceil(20/4)*4)),c=>c.charCodeAt(0));
 return {...imageMime(header),base64:raw};
}
// Read dimensions from the returned file header, not the requested payload.
export function readImageDimensions(bytes,format){
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 let width=0,height=0;
 const tag=(i,n)=>String.fromCharCode(...bytes.subarray(i,i+n));
 if(format==="png"&&bytes.length>=24&&v.getUint32(8)===13&&tag(12,4)==="IHDR"){
  width=v.getUint32(16);height=v.getUint32(20);
 }else if(format==="jpeg"){
  let i=2;
  while(i+3<bytes.length){
   if(bytes[i++]!==255)break;
   while(bytes[i]===255)i++;
   const marker=bytes[i++];
   if(marker===217||marker===218)break;
   if(marker===1||(marker>=208&&marker<=215))continue;
   if(i+2>bytes.length)break;
   const length=v.getUint16(i);
   if(length<2||i+length>bytes.length)break;
   if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)&&length>=8){
    height=v.getUint16(i+3);width=v.getUint16(i+5);break;
   }
   i+=length;
  }
 }else if(format==="webp"){
  let i=12;
  while(i+8<=bytes.length){
   const kind=tag(i,4),length=v.getUint32(i+4,true),start=i+8;
   if(length>bytes.length-start)break;
   if(kind==="VP8X"&&length>=10){
    width=1+bytes[start+4]+256*bytes[start+5]+65536*bytes[start+6];
    height=1+bytes[start+7]+256*bytes[start+8]+65536*bytes[start+9];break;
   }
   if(kind==="VP8L"&&length>=5&&bytes[start]===47){
    const bits=v.getUint32(start+1,true);
    width=1+(bits&16383);height=1+((bits>>>14)&16383);break;
   }
   if(kind==="VP8 "&&length>=10&&bytes[start+3]===157&&bytes[start+4]===1&&bytes[start+5]===42){
    width=v.getUint16(start+6,true)&16383;height=v.getUint16(start+8,true)&16383;break;
   }
   i=start+length+(length%2);
  }
 }
 return width>0&&height>0?{width,height}:null;
}
function verifyImageDimensions(output,requested){
 const bytes=Uint8Array.from(atob(output.base64),c=>c.charCodeAt(0));
 const actualDimensions=readImageDimensions(bytes,output.format);
 if(requested&&(!actualDimensions||actualDimensions.width!==requested.width||actualDimensions.height!==requested.height)){
  throw Object.assign(new Error("AI_IMAGE_DIMENSION_MISMATCH"),{category:"INFERENCE"});
 }
 return {...output,actualDimensions,dimensionsVerified:!!actualDimensions};
}

// References are supplied as bounded data URLs, never fetched from remote URLs.
export function parseImageReferences(value){
 if(value===undefined||value===null)return [];
 if(!Array.isArray(value)||value.length>4)throw Error("AI_IMAGE_REFERENCE_COUNT");
 return value.map(raw=>{
  if(typeof raw!=="string"||raw.length>750000)throw Error("AI_IMAGE_REFERENCE_SIZE");
  const m=raw.match(/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
  if(!m)throw Error("AI_IMAGE_REFERENCE_FORMAT");
  const bytes=Uint8Array.from(atob(m[2]),c=>c.charCodeAt(0));
  const type=imageMime(bytes);
  const size=readImageDimensions(bytes,type.format);
  if(type.format!==m[1]||!size||size.width>512||size.height>512||bytes.length>512*1024)
   throw Error("AI_IMAGE_REFERENCE_SIZE");
  return {bytes,...type};
 });
}
async function renderCloudflareImage(ai,engine,prompt,steps,dimensions=null,references=[]){
 if(engine===FAST_IMAGE_MODEL){
  const result=await ai.run(engine,{prompt,steps});
  return imageBytes(result);
 }
 const form=new FormData();
 form.append("prompt",prompt);form.append("width",String(dimensions?.width||1024));form.append("height",String(dimensions?.height||768));
 references.forEach((ref,index)=>form.append("input_image_"+index,new Blob([ref.bytes],{type:ref.mimeType}),"reference-"+index+"."+ref.format));
 const request=new Response(form);
 const result=await ai.run(engine,{multipart:{body:request.body,contentType:request.headers.get("content-type")}});
 return imageBytes(result);
}
export async function generateImageWithFallback(ai,prompt,{premium=false,steps=4,dimensions=null,references=[]}={}){
 if(!ai?.run)throw Error("AI_BINDING_MISSING");
 const constrained=!!dimensions||references.length>0;
 const primary=premium?IMAGE_PREMIUM_MODEL:constrained?IMAGE_FALLBACK_MODEL:FAST_IMAGE_MODEL;
 // Schnell cannot accept dimensions. Never silently substitute its default
 // aspect ratio for an explicit requested ratio, or escalate to premium.
 const fallback=constrained?(premium?IMAGE_FALLBACK_MODEL:null):premium?FAST_IMAGE_MODEL:IMAGE_FALLBACK_MODEL;
 try{
  const output=await renderCloudflareImage(ai,primary,prompt,steps,dimensions,references);
  return {...verifyImageDimensions(output,dimensions),engine:primary,usingFallback:false};
 }catch(error){
  const category=aiErrorCategory(error);
  if(category==="QUOTA")throw Object.assign(new Error("AI_IMAGE_QUOTA"),{category});
  if(!fallback||!["CAPACITY","MODEL","INFERENCE"].includes(category))throw Object.assign(new Error("AI_IMAGE_UNAVAILABLE"),{category});
  try{
   const output=await renderCloudflareImage(ai,fallback,prompt,steps,dimensions,references);
   return {...verifyImageDimensions(output,dimensions),engine:fallback,usingFallback:true,fallbackReason:category};
  }catch(other){
   const second=aiErrorCategory(other);
   throw Object.assign(new Error("AI_IMAGE_BOTH_PROVIDERS_FAILED"),{category:second});
  }
 }
}
