// Ordinary QA requests use the same declared-age endpoint as a visitor.
// Opt-in via --import or imported by browser test; never sends the cookie to another origin.
const originalFetch=globalThis.fetch.bind(globalThis);
const target=new URL(process.env.WORKER_URL||"https://aryanzz-donwloader.aryanz.workers.dev").origin;
const sessions=new Map();
export async function getAgeTestCookie(origin=target){
 origin=new URL(origin).origin;
 if(!sessions.has(origin))sessions.set(origin,(async()=>{
  const r=await originalFetch(origin+"/api/age/declare",{method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify({age:21}),cache:"no-store",signal:AbortSignal.timeout(20000)});
  if(r.status===404)return null;
  if(!r.ok)throw Error("Age QA declaration failed with HTTP "+r.status);
  const line=r.headers.getSetCookie?.().find(x=>x.startsWith("__Host-aryanzz_eligibility="))||r.headers.get("set-cookie");
  if(!line?.startsWith("__Host-aryanzz_eligibility="))throw Error("Age QA cookie missing");
  const [name,value]=line.split(";")[0].split("=");return {name,value,origin};
 })());
 return sessions.get(origin);
}
export async function newEligibleContext(browser,options,origin=target){
 const ctx=await browser.newContext(options);const c=await getAgeTestCookie(origin);
 if(c)await ctx.addCookies([{name:c.name,value:c.value,url:c.origin+"/",httpOnly:true,secure:true,sameSite:"Lax"}]);
 return ctx;
}
globalThis.fetch=async(input,init={})=>{
 const url=new URL(typeof input==="string"||input instanceof URL?input:input.url);
 if(url.origin!==target||url.pathname==="/api/age/declare")return originalFetch(input,init);
 const headers=new Headers(init.headers??(input instanceof Request?input.headers:undefined)),existing=headers.get("cookie")||"";
 if(!existing.includes("__Host-aryanzz_eligibility=")){
  const c=await getAgeTestCookie(target);if(c)headers.set("cookie",[existing,c.name+"="+c.value].filter(Boolean).join("; "));
 }
 return originalFetch(input,{...init,headers});
};
