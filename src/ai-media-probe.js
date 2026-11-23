/* Verify paid AI media is actually reachable before finalizing ARYANZZ Credits.
   Fetch only public HTTPS destinations; never download the full MP3/MP4 on the Worker. */
import {validatePublicUrl} from "./ai-website-reader.js";

const mediaError=code=>Object.assign(new Error(code),{code,category:"MEDIA"});
const badType=type=>/\b(text\/html|application\/json|text\/plain|application\/xml)\b/i.test(type||"");
export async function verifyGeneratedMedia(rawUrl,kind,{fetcher=fetch,timeoutMs=5000}={}){
 const accepted=kind==="video"?/^(video\/|application\/octet-stream)/i:/^(audio\/|application\/octet-stream)/i;
 let current=validatePublicUrl(rawUrl);
 if(!current||current.protocol!=="https:")throw mediaError("AI_MEDIA_URL_INVALID");
 // Some signed provider links deny HEAD and Range requests yet permit normal GET.
 // The last GET is cancelled as soon as headers arrive to avoid downloading the file.
 for(const method of ["HEAD","GET_RANGE","GET"]){
  let url=current;
  for(let hop=0;hop<3;hop++){
   const controller=new AbortController();
   const timer=setTimeout(()=>controller.abort(),Math.max(1000,Math.min(8000,timeoutMs)));
   let response;
   try{
    response=await fetcher(url.href,{method:method==="HEAD"?"HEAD":"GET",redirect:"manual",signal:controller.signal,
     ...(method==="GET_RANGE"?{headers:{"range":"bytes=0-0"}}:{})});
   }catch(error){
    if(method!=="GET")break;
    throw mediaError("AI_MEDIA_LINK_UNREACHABLE");
   }finally{clearTimeout(timer);}
   if(response.status>=300&&response.status<400){
    const destination=response.headers.get("location");
    const next=destination?validatePublicUrl(new URL(destination,url).href):null;
    await response.body?.cancel?.().catch(()=>{});
    if(!next||next.protocol!=="https:")throw mediaError("AI_MEDIA_REDIRECT_UNSAFE");
    url=next;continue;
   }
   const type=(response.headers.get("content-type")||"").toLowerCase().split(";")[0].trim();
   const length=Number(response.headers.get("content-length")||"1");
   const ok=response.ok&&!badType(type)&&length!==0&&(!type||accepted.test(type));
   await response.body?.cancel?.().catch(()=>{});
   if(ok)return {ok:true,kind,contentType:type||"unknown"};
   if(method!=="GET")break;
   throw mediaError("AI_MEDIA_LINK_NOT_PLAYABLE");
  }
 }
 throw mediaError("AI_MEDIA_LINK_UNVERIFIED");
}


/* Generated R2 object URLs can become readable shortly AFTER inference returns.
 * Retry only HEAD/one-byte GET verification, never env.AI.run itself (which can
 * incur a second upstream charge). Keep retries bounded and do not retry unsafe
 * destinations or redirects. The calling route still refunds internal credits
 * on the final failure. */
export async function verifyGeneratedMediaReady(rawUrl,kind,{
 fetcher=fetch,timeoutMs=3500,attempts=2,delayMs=650,
 wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
}={}){
 const count=Math.max(1,Math.min(3,Number.isInteger(attempts)?attempts:2));
 for(let attempt=0;attempt<count;attempt++){
  try{return await verifyGeneratedMedia(rawUrl,kind,{fetcher,timeoutMs});}
  catch(error){
   const temporary=["AI_MEDIA_LINK_UNREACHABLE","AI_MEDIA_LINK_NOT_PLAYABLE","AI_MEDIA_LINK_UNVERIFIED"].includes(String(error?.code||""));
   if(!temporary||attempt===count-1)throw error;
   await wait(Math.max(0,Math.min(2000,delayMs*(attempt+1))));
  }
 }
 throw mediaError("AI_MEDIA_LINK_UNVERIFIED");
}
