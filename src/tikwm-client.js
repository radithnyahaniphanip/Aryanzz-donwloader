export function createTikwmClient({
  fetchImpl=(...args)=>fetch(...args),
  now=()=>Date.now(),
  sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms)),
  minIntervalMs=1200,
  retryDelayMs=1400,
  cacheTtlMs=60000,
  maxCacheEntries=128
}={}){
  let queue=Promise.resolve();
  let nextRequestAt=0;
  const inFlight=new Map();
  const cache=new Map();

  return async function fetchTikwmData(rawUrl,timeoutMs=10000){
    const key=String(rawUrl||"").trim();
    if(!key)throw new Error("TikTok URL tidak tersedia untuk TikWM.");

    const cached=cache.get(key);
    if(cached&&cached.expiresAt>now()){
      cache.delete(key);
      cache.set(key,cached);
      return cached.data;
    }
    if(cached)cache.delete(key);

    const existing=inFlight.get(key);
    if(existing)return existing;

    const operation=queue.then(async()=>{
      const queuedCache=cache.get(key);
      if(queuedCache&&queuedCache.expiresAt>now())return queuedCache.data;
      if(queuedCache)cache.delete(key);

      const wait=Math.max(0,nextRequestAt-now());
      if(wait)await sleep(wait);
      nextRequestAt=now()+Math.max(0,minIntervalMs);

      const request=async()=>{
        const endpoint=new URL("https://www.tikwm.com/api/");
        endpoint.searchParams.set("url",key);
        endpoint.searchParams.set("hd","1");
        const response=await fetchImpl(endpoint.href,{
          headers:{
            accept:"application/json",
            "user-agent":"Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36"
          },
          signal:AbortSignal.timeout(timeoutMs),
          cache:"no-store"
        });
        const payload=await response.json().catch(()=>null);
        const message=String(payload?.msg||payload?.message||"respons tidak berisi data media").slice(0,120);
        if(!response.ok||!payload||Number(payload.code)!==0||!payload.data||typeof payload.data!=="object"){
          const error=new Error("TikWM HTTP "+response.status+": "+message);
          if(/free api limit.{0,32}10000 request.{0,12}1 day|daily (?:api )?limit|daily quota/i.test(message))
            error.code="TIKWM_DAILY_LIMIT";
          else if(response.status===429||/rate.?limit|too many requests|free api limit.{0,32}1 request\s*\/\s*second/i.test(message))
            error.code="TIKWM_RATE_LIMIT";
          throw error;
        }
        return payload.data;
      };

      let data;
      try{
        data=await request();
      }catch(error){
        if(error?.code!=="TIKWM_RATE_LIMIT")throw error;
        await sleep(Math.max(0,retryDelayMs));
        nextRequestAt=now()+Math.max(0,minIntervalMs);
        data=await request();
      }

      const hasMedia=(
        (Array.isArray(data.images)&&data.images.length>0)
        ||(Array.isArray(data.media)&&data.media.some(group=>Array.isArray(group?.variants)&&group.variants.length>0))
        ||(Array.isArray(data.downloads)&&data.downloads.length>0)
        ||["hdplay","play","wmplay"].some(field=>typeof data[field]==="string"&&/^https:\/\//i.test(data[field]))
      );
      // Do not cache a successful metadata response that contains no media.
      // Photo Mode can become available through a later provider response.
      if(hasMedia){
        cache.set(key,{data,expiresAt:now()+Math.max(0,cacheTtlMs)});
        while(cache.size>Math.max(1,maxCacheEntries)){
          cache.delete(cache.keys().next().value);
        }
      }
      return data;
    });

    queue=operation.then(()=>undefined,()=>undefined);
    inFlight.set(key,operation);
    try{
      return await operation;
    }finally{
      if(inFlight.get(key)===operation)inFlight.delete(key);
    }
  };
}

export const fetchTikwmData=createTikwmClient();
