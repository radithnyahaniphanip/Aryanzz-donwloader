export function createTikwmClient({
  fetchImpl=(...args)=>fetch(...args),
  now=()=>Date.now(),
  sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms)),
  minIntervalMs=1200,
  retryDelayMs=1300
}={}){
  let queue=Promise.resolve();
  let nextRequestAt=0;
  const inFlight=new Map();

  return async function fetchTikwmData(rawUrl,timeoutMs=10000){
    const key=String(rawUrl||"").trim();
    if(!key)throw new Error("TikTok URL tidak tersedia untuk TikWM.");

    const existing=inFlight.get(key);
    if(existing)return existing;

    const operation=queue.then(async()=>{
      const wait=Math.max(0,nextRequestAt-now());
      if(wait)await sleep(wait);
      nextRequestAt=now()+minIntervalMs;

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
        const message=String(payload?.msg||payload?.message||"respons tidak berisi data media").slice(0,100);
        if(!response.ok||!payload||Number(payload.code)!==0||!payload.data||typeof payload.data!=="object"){
          const error=new Error("TikWM HTTP "+response.status+": "+message);
          if(response.status===429||/free api limit.{0,24}1 request\s*\/\s*second|rate.?limit|too many requests/i.test(message))
            error.code="TIKWM_RATE_LIMIT";
          throw error;
        }
        return payload.data;
      };

      try{
        return await request();
      }catch(error){
        if(error?.code!=="TIKWM_RATE_LIMIT")throw error;
        await sleep(retryDelayMs);
        nextRequestAt=now()+minIntervalMs;
        return request();
      }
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
