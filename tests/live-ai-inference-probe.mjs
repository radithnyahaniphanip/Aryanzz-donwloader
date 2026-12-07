/* Production QA: test the actual unique Workers AI engines with synthetic
 * text only. Never print credentials, account IDs or provider response bodies.
 * The separate authenticated probe creates one disposable test account only
 * when ARYANZZ_LIVE_AUTH_QA=yes, then requests normal self-service deletion.
 */
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {AI_PROFILES} from "../src/ai-models.js";
import {aiResponseText} from "../src/ai-inference.js";
const account=process.env.CLOUDFLARE_ACCOUNT_ID,token=process.env.CLOUDFLARE_API_TOKEN;
const engines=[...new Set(AI_PROFILES.map(p=>p.engine))];
let failures=0;
if(account&&token){
 for(const engine of engines){
  try{
   const res=await fetch("https://api.cloudflare.com/client/v4/accounts/"+encodeURIComponent(account)+"/ai/run/"+engine,{method:"POST",signal:AbortSignal.timeout(25000),headers:{authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify({messages:[{role:"user",content:"Reply with a short friendly greeting in Indonesian."}],max_tokens:160,max_completion_tokens:160,temperature:0.3,...(/^@cf\/openai\/gpt-oss-/.test(engine)?{reasoning_effort:"low"}:{})})});
   const data=await res.json().catch(()=>null);
   const answer=aiResponseText(data?.result);
   const ok=res.ok&&data?.success!==false&&!!answer;
   console.log("LIVE ENGINE",engine,"HTTP",res.status,ok?"PASS":"FAIL", "errorCode",String(data?.errors?.[0]?.code||"none").slice(0,16));
   if(!ok)failures++;
  }catch{console.log("LIVE ENGINE",engine,"TIMEOUT_OR_NETWORK");failures++;}
 }
}else{console.log("LIVE ENGINE SKIPPED: missing Cloudflare API credentials.");failures++;}
if(process.env.ARYANZZ_LIVE_AUTH_QA==="yes"){
 const origin=new URL(process.env.WORKER_URL||"https://aryanzz-donwloader.aryanz.workers.dev").origin;
 const jar=new Map();
 async function request(route,method="GET",body){
  const headers={origin,accept:"application/json","cache-control":"no-store"};
  if(jar.size)headers.cookie=[...jar].map(([k,v])=>k+"="+v).join("; ");
  if(body!==undefined)headers["content-type"]="application/json";
  const res=await fetch(origin+route,{method,headers,signal:AbortSignal.timeout(65000),redirect:"manual",cache:"no-store",...(body===undefined?{}:{body:JSON.stringify(body)})});
  for(const raw of res.headers.getSetCookie?.()||[]){const part=raw.split(";")[0],idx=part.indexOf("=");if(idx>0){if(part.slice(idx+1))jar.set(part.slice(0,idx),part.slice(idx+1));else jar.delete(part.slice(0,idx));}}
  const data=await res.json().catch(()=>({}));
  return {status:res.status,data};
 }
 let claimed=false;
 try{
  const guest=await request("/api/auth/guest/bootstrap");assert.equal(guest.status,200);assert.equal(guest.data.user.role,"guest");
  const password="QA!"+randomBytes(16).toString("hex")+"zZ";
  const claim=await request("/api/auth/guest/claim","POST",{fullName:"ARYANZZ AI QA TEST",password,passwordConfirm:password});
  assert.equal(claim.status,200);assert.equal(claim.data.user.role,"member");assert.equal(claim.data.user.id,guest.data.user.id);claimed=true;
  const walletBefore=await request("/api/ai/wallet");
  const chat=await request("/api/ai/chat","POST",{
   message:"Jelaskan manfaat membaca buku dalam dua kalimat.",model:"shiro",effort:"low",provider:"auto"
  });
  const walletAfter=await request("/api/ai/wallet");
  const expectedBalance=Number(walletBefore.data.balance)-Number(chat.data.spent||0);
  const chatOk=walletBefore.status===200&&walletAfter.status===200&&chat.status===200&&
   walletBefore.data.membership?.active!==true&&chat.data.identity==="Shiro ARYANZZ"&&
   Number(chat.data.spent)>0&&Number(walletAfter.data.balance)===expectedBalance;
  console.log("LIVE SHIRO CREDIT-ONLY CHAT","HTTP",chat.status,chatOk?"PASS":"FAIL",
   "spent",Number(chat.data.spent||0),"membershipActive",!!walletBefore.data.membership?.active);
  if(!chatOk)failures++;
 }catch{console.log("LIVE BASIC CHAT: synthetic signup or chat probe failed.");failures++;}
 finally{
  if(claimed)try{
   const prep=await request("/api/auth/account/delete/prepare","POST",{});
   assert.equal(prep.status,200);assert.match(prep.data.challenge,/^[a-f0-9]{64}$/);
   await new Promise(resolve=>setTimeout(resolve,5100));
   const done=await request("/api/auth/account/delete/confirm","POST",{challenge:prep.data.challenge});
   assert.equal(done.status,200);assert.equal(done.data.deleted,true);console.log("LIVE QA synthetic account cleanup PASS");
  }catch{console.log("LIVE QA cleanup not confirmed; owner may need to remove the labeled synthetic account.");failures++;}
 }
}else console.log("LIVE SHIRO CREDIT-ONLY CHAT SKIPPED: synthetic account creation not enabled.");
if(failures)process.exitCode=1;
