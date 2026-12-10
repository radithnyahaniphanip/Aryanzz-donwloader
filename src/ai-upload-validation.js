// Bounded request ingestion and declared format checks, not an antivirus scan.
export const AI_CHAT_BODY_LIMIT=4*1024*1024;
export const AI_VISION_BODY_LIMIT=8500000;
export const AI_PHOTO_BATCH_LIMIT=2850000;

export async function readAiUploadJson(request,maxBytes){
 if(Number(request.headers.get("content-length")||0)>maxBytes)return {tooLarge:true};
 const reader=request.body?.getReader();
 if(!reader)return {};
 const decoder=new TextDecoder("utf-8",{fatal:true});
 let text="",bytes=0;
 try{
  for(;;){
   const {done,value}=await reader.read();
   if(done)break;
   bytes+=value.byteLength;
   if(bytes>maxBytes){
    void reader.cancel().catch(()=>{});
    return {tooLarge:true};
   }
   text+=decoder.decode(value,{stream:true});
  }
  const body=JSON.parse(text+decoder.decode());
  return body&&typeof body==="object"&&!Array.isArray(body)?{body,bytes}:{};
 }catch{
  void reader.cancel().catch(()=>{});
  return {};
 }finally{reader.releaseLock();}
}

const documentName=/^[^/\\\x00-\x1f]{1,120}\.(?:txt|md|csv|json|js|ts|py|java|html|css|xml|sql|log|ya?ml|docx|xlsx|pptx|odt|ods|odp|pdf)$/i;
const bundleName=/^[2-5] dokumen$/;
function base64Value(value){
 return typeof value==="string"&&value.length>0&&value.length%4===0&&/^[A-Za-z0-9+/]+={0,2}$/.test(value);
}
export function validateAiChatDocument(file){
 if(!file||typeof file!=="object"||Array.isArray(file)||typeof file.name!=="string"||
  typeof file.content!=="string"||file.content.length>12000)return {valid:false};
 // The browser combines 2–5 Office/text selections into one plain-text
 // snapshot. It does not upload a ZIP, many binaries, or an executable.
 if(bundleName.test(file.name))
  return {valid:file.mimeType==="text/plain"&&(file.base64===undefined||file.base64==="")&&file.content.trim().length>0,isPdf:false};
 if(!documentName.test(file.name))return {valid:false};
 const isPdf=/\.pdf$/i.test(file.name);
 if(isPdf!==(file.mimeType==="application/pdf"))return {valid:false};
 if(isPdf){
  const data=file.base64;
  return {valid:typeof data==="string"&&data.length<=4*Math.ceil((2*1024*1024)/3)&&
   data.startsWith("JVBERi0")&&base64Value(data)&&(data.length/4*3-(data.endsWith("==")?2:data.endsWith("=")?1:0))<=2*1024*1024,isPdf:true};
 }
 return {valid:(file.base64===undefined||file.base64==="")&&file.content.length>0,isPdf:false};
}
export function isAiPhotoDataUrl(image){
 if(typeof image!=="string"||image.length>460000)return false;
 const match=/^data:image\/(png|jpeg|webp);base64,(.+)$/.exec(image);
 if(!match||!base64Value(match[2]))return false;
 const prefix=atob(match[2].slice(0,16));
 if(match[1]==="jpeg")return prefix.startsWith("\xff\xd8\xff");
 if(match[1]==="png")return prefix.startsWith("\x89PNG\r\n\x1a\n");
 return prefix.startsWith("RIFF")&&prefix.slice(8,12)==="WEBP";
}
