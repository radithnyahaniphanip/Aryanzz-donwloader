/* Production diagnostic: precisely one no-payment, low-cost guest chat request. */
import assert from "node:assert/strict";
const base=String(process.env.WORKER_URL||"https://aryanzz-donwloader.aryanz.workers.dev").replace(/\/+$/,"");
const bootstrap=await fetch(base+"/api/auth/guest/bootstrap",{cache:"no-store"});
assert.equal(bootstrap.status,200,"Guest test session must bootstrap");
const cookies=(bootstrap.headers.getSetCookie?.()||[bootstrap.headers.get("set-cookie")])
 .filter(Boolean).map(x=>x.split(";")[0]).join("; ");
assert.ok(cookies.includes("aryanzz_session="),"Missing session cookie");
const controller=new AbortController();
const clock=setTimeout(()=>controller.abort(),60000);
try{
 const res=await fetch(base+"/api/ai/chat",{method:"POST",signal:controller.signal,
  headers:{cookie:cookies,"content-type":"application/json",accept:"application/json"},
  body:JSON.stringify({message:"Berapa 2 ditambah 3? Jawab singkat dengan angka.",model:"topus",effort:"low",web:false})});
 const data=await res.json().catch(()=>({}));
 const diagnostic={httpStatus:res.status,code:data.code||null,category:data.category||null,
  model:data.engine||null,usingFallback:data.usingFallback||false,answerPresent:!!data?.message?.content,
  returnedFree:!!data?.free};
 console.log("[AI_LIVE_INFERENCE_PROBE]",JSON.stringify(diagnostic));
 if(!res.ok){
  console.log("[AI_LIVE_INFERENCE_PROBE] Provider unavailable (not marking public chat as working): "+String(data.error||"unknown").slice(0,180));
  process.exitCode=1;
 }else{
  assert.ok(String(data.message?.content||"").includes("5"),"Model response should contain the result 5");
  assert.ok(data.threadId&&data.free,"Guest reply must be saved and free allowance tracked");
  console.log("PASS real ARYANZZ Topus inference (model answered and free quota tracked)");
 }
}finally{clearTimeout(clock);}
