/* One-shot public production QA. No personal accounts, external email,
 * purchases, provider billing or passwords are displayed in CI logs.
 * This creates one clearly labeled synthetic account in production D1.
 */
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
if(process.env.ARYANZZ_LIVE_AUTH_QA!=="yes")throw Error("Set ARYANZZ_LIVE_AUTH_QA=yes to acknowledge creation of one temporary QA account.");
const origin=new URL(process.env.WORKER_URL||"https://aryanzz-donwloader.aryanz.workers.dev").origin;
const jar=new Map();
const password="QA!"+randomBytes(16).toString("hex")+"zZ";
const newerPassword="Reset!"+randomBytes(16).toString("hex")+"zZ";
const label="ARYANZZ QA TEST "+new Date().toISOString().slice(0,10);
async function request(route,method="GET",body){
 const headers={origin,accept:"application/json","cache-control":"no-store"};
 if(jar.size)headers.cookie=[...jar].map(([k,v])=>k+"="+v).join("; ");
 if(body!==undefined)headers["content-type"]="application/json";
 const res=await fetch(origin+"/api/auth/"+route,{
  method,headers,redirect:"manual",cache:"no-store",...(body!==undefined?{body:JSON.stringify(body)}:{})
 });
 const cookieList=res.headers.getSetCookie?.()||[];
 for(const raw of cookieList){
  const part=raw.split(";")[0],idx=part.indexOf("=");
  if(idx<1)continue;
  const k=part.slice(0,idx),v=part.slice(idx+1);
  if(v)jar.set(k,v);else jar.delete(k);
 }
 let json;try{json=await res.json()}catch{json={ok:false,code:"NON_JSON"}}
 console.log("QA",route,"HTTP",res.status,"code",json.code||json.ok);
 return {status:res.status,data:json};
}
try{
 const config=await request("config");
 assert.equal(config.status,200);
 assert.equal(config.data.schemaColumnsReady,true,"Live D1 schema columns must be compatible");
 const guest=await request("guest/bootstrap");
 assert.equal(guest.status,200,guest.data.code||guest.data.error);
 assert.equal(guest.data.user.role,"guest");
 assert.ok(jar.has("aryanzz_device_lock")&&jar.has("aryanzz_session"),"Server session cookies are required");
 const id=guest.data.user.id;
 const claim=await request("guest/claim","POST",{fullName:label,password,passwordConfirm:password});
 assert.equal(claim.status,200,claim.data.code||claim.data.error);
 assert.equal(claim.data.user.id,id,"Guest ID must remain stable");
 assert.equal(claim.data.user.role,"member");
 assert.equal((await request("me")).data.user.id,id);
 assert.equal((await request("logout","POST",{})).status,200);
 assert.equal((await request("guest/bootstrap")).status,401,"Logout must remain logged out");
 if(config.data.captchaRequired){
  const missingToken=await request("login","POST",{identifier:id,password});
  assert.equal(missingToken.status,403,"Turnstile must protect direct API login");
  assert.equal(missingToken.data.code,"LOGIN_CAPTCHA_REQUIRED");
  console.log("PASS: real D1 account activation and CAPTCHA requirement; automated QA did not bypass the human Turnstile challenge.");
 }else{
 const login=await request("login","POST",{identifier:id,password});
 assert.equal(login.status,200,login.data.code||login.data.error);
 assert.equal(login.data.user.id,id);
 assert.equal((await request("logout","POST",{})).status,200);
 const reset=await request("reset/id/start","POST",{id});
 assert.equal(reset.status,200,reset.data.code||reset.data.error);
 assert.match(reset.data.token||"",/^[a-f0-9]{64}$/);
 const verify=await request("reset/id/verify","POST",{id,token:reset.data.token,password:newerPassword,passwordConfirm:newerPassword});
 assert.equal(verify.status,200,verify.data.code||verify.data.error);
 // Password reset credentials must be single-use on the actual production D1.
 const replay=await request("reset/id/verify","POST",{id,token:reset.data.token,password:newerPassword,passwordConfirm:newerPassword});
 assert.equal(replay.status,403,"A consumed original-device reset token must never be replayable");
 assert.equal((await request("login","POST",{identifier:id,password})).status,401,"Old password must be invalid");
 const relogin=await request("login","POST",{identifier:id,password:newerPassword});
 assert.equal(relogin.status,200,relogin.data.code||relogin.data.error);
 assert.equal(relogin.data.user.id,id);
 await request("logout","POST",{});
 console.log("PASS: real Cloudflare D1 signup -> login -> logout -> device reset -> new login. Disposable QA account remains for owner cleanup.");
 }
}catch(error){
 console.error("LIVE_AUTH_E2E_FAILED",error?.message?.slice(0,320)||String(error));
 process.exitCode=1;
}