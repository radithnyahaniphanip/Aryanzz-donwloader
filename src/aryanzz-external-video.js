/* Owner-gated Grok Imagine Video adapter.
 * xAI video jobs are asynchronous: submit once, poll the returned request ID,
 * and return only a completed, moderation-approved HTTPS video URL.
 */
const failure=(code,category="INFERENCE")=>Object.assign(new Error(code),{category});
const statusCategory=status=>status===401||status===403?"AUTH":status===429?"QUOTA":
 status===404||status===410?"MODEL":status>=500?"CAPACITY":"INFERENCE";
export function configuredXaiVideo(env={}){
 return env.ARYANZZ_EXTERNAL_AI_ENABLED==="true"&&env.XAI_VIDEO_ENABLED==="true"&&
  !!String(env.XAI_API_KEY||"").trim();
}
export async function createXaiVideo(env,prompt,{
 duration=5,aspectRatio="16:9",resolution="720p",fetcher=fetch,
 wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)),maxWaitMs=300000,pollIntervalMs=5000
}={}){
 if(!configuredXaiVideo(env))throw failure("XAI_VIDEO_NOT_ENABLED","AUTH");
 const text=String(prompt||"").trim();
 if(!text||text.length>1200)throw failure("XAI_VIDEO_PROMPT_INVALID");
 if(!Number.isInteger(duration)||duration<1||duration>15)
  throw failure("XAI_VIDEO_DURATION_UNSUPPORTED");
 const ratio=["16:9","9:16","1:1","4:3","3:4","3:2","2:3"].includes(aspectRatio)?aspectRatio:null;
 if(!ratio)throw failure("XAI_VIDEO_RATIO_UNSUPPORTED");
 const size=["720p","1080p"].includes(resolution)?resolution:"720p";
 const model=String(env.XAI_VIDEO_MODEL||"grok-imagine-video-1.5");
 if(!/^[A-Za-z0-9_.-]{3,80}$/.test(model))throw failure("XAI_VIDEO_MODEL_INVALID","AUTH");
 const headers={authorization:"Bearer "+String(env.XAI_API_KEY),"content-type":"application/json"};
 let started;
 try{
  started=await fetcher("https://api.x.ai/v1/videos/generations",{
   method:"POST",headers,cache:"no-store",signal:AbortSignal.timeout(20000),
   body:JSON.stringify({model,prompt:text,duration,aspect_ratio:ratio,resolution:size})
  });
 }catch{throw failure("XAI_VIDEO_START_NETWORK_FAILED","CAPACITY");}
 const startBody=await started.json().catch(()=>null);
 if(!started.ok)throw failure("XAI_VIDEO_START_REJECTED_"+started.status,statusCategory(started.status));
 const requestId=String(startBody?.request_id||"");
 if(!/^[A-Za-z0-9-]{8,120}$/.test(requestId))throw failure("XAI_VIDEO_REQUEST_ID_INVALID");
 const timeout=Math.max(10000,Math.min(300000,Number(maxWaitMs)||300000));
 const interval=Math.max(1000,Math.min(8000,Number(pollIntervalMs)||4000));
 const deadline=Date.now()+timeout;
 while(Date.now()<deadline){
  let response;
  try{
   response=await fetcher("https://api.x.ai/v1/videos/"+encodeURIComponent(requestId),{
    method:"GET",headers:{authorization:headers.authorization,accept:"application/json"},
    cache:"no-store",signal:AbortSignal.timeout(12000)
   });
  }catch{throw failure("XAI_VIDEO_POLL_NETWORK_FAILED","CAPACITY");}
  const data=await response.json().catch(()=>null);
  if(!response.ok)throw failure("XAI_VIDEO_POLL_REJECTED_"+response.status,statusCategory(response.status));
  const status=String(data?.status||"").toLowerCase();
  if(status==="failed"){
   const code=String(data?.error?.code||"").toLowerCase();
   throw failure("XAI_VIDEO_GENERATION_FAILED_"+(code||"unknown"),
    /permission/.test(code)?"AUTH":/unavailable|internal/.test(code)?"CAPACITY":"INFERENCE");
  }
  if(status==="done"){
   if(data?.video?.respect_moderation===false)throw failure("XAI_VIDEO_MODERATION_REJECTED");
   let url;
   try{url=new URL(String(data?.video?.url||""));}catch{throw failure("XAI_VIDEO_RESULT_URL_INVALID");}
   if(url.protocol!=="https:"||url.username||url.password)throw failure("XAI_VIDEO_RESULT_URL_INVALID");
   return {url:url.href,model:String(data.model||model),duration:Number(data.video?.duration)||duration,
    resolution:size,requestId,moderationApproved:data.video?.respect_moderation!==false};
  }
  await wait(interval);
 }
 throw failure("XAI_VIDEO_POLL_TIMEOUT","CAPACITY");
}
