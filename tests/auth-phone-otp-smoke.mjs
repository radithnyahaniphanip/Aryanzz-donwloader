import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {handleAuthRequest} from "../src/auth.js";
import {normalizeIdPhone,smsOtpConfigured} from "../src/phone-otp.js";

for(const [number,expected] of [
  ["081234567890","+6281234567890"],["6281234567890","+6281234567890"],
  ["+6281234567890","+6281234567890"],["0215550099",""],["+12025550128",""],["hello",""]
])assert.equal(normalizeIdPhone(number),expected,"Phone normalization");
assert.equal(smsOtpConfigured({}),false);

const db=new DatabaseSync(":memory:");db.exec("PRAGMA foreign_keys=ON");
const d1={prepare(sql){
 let args=[];
 const positions=[...sql.matchAll(/\?(\d+)/g)].map(m=>Number(m[1])-1);
 const statement=sql.replace(/\?\d+/g,"?");
 const params=()=>positions.length?positions.map(i=>args[i]):args;
 return {bind(...values){args=values;return this;},
  async first(){return db.prepare(statement).get(...params())||null;},
  async all(){return {results:db.prepare(statement).all(...params())};},
  async run(){return {meta:{changes:db.prepare(statement).run(...params()).changes}};}};
}};
const env={AUTH_DB:d1,AUTH_SESSION_SECRET:"b".repeat(64),
 ARYANZZ_D1_SCHEMA_BOOTSTRAP:"enabled",
 TWILIO_ACCOUNT_SID:"AC"+"a".repeat(32),
 TWILIO_AUTH_TOKEN:"secret-token-from-test-please-ignore",
 TWILIO_VERIFY_SERVICE_SID:"VA"+"b".repeat(32)};
const origin="https://aryanzz.example",cookies=new Map();
const originalFetch=globalThis.fetch;let sent=0,checked=0;
globalThis.fetch=async(url,options)=>{
 assert.ok(url.startsWith("https://verify.twilio.com/v2/Services/VA"));
 assert.equal(options.method,"POST");
 assert.match(options.headers.authorization,/^Basic /);
 const body=new URLSearchParams(options.body);
 assert.equal(body.get("To"),"+6281234567890");
 if(url.endsWith("/Verifications")){
  assert.equal(body.get("Channel"),"sms");sent++;
  return new Response(JSON.stringify({status:"pending"}),{status:201});
 }
 if(url.endsWith("/VerificationCheck")){
  checked++;
  return new Response(JSON.stringify({status:body.get("Code")==="123456"?"approved":"pending"}),{status:200});
 }
 throw Error("Unexpected provider path");
};
async function send(path,method="GET",body,jar=cookies){
 const headers={origin,"cf-connecting-ip":"198.51.100.123"};
 if(jar.size)headers.cookie=[...jar].map(([k,v])=>k+"="+v).join("; ");
 if(body!==undefined)headers["content-type"]="application/json";
 const response=await handleAuthRequest(new Request(origin+"/api/auth/"+path,{
  method,headers,...(body!==undefined?{body:JSON.stringify(body)}:{})
 }),env);
 if(jar===cookies)for(const setCookie of response.headers.getSetCookie?.()||[]){
   const [k,v]=setCookie.split(";")[0].split("=");
   if(v)jar.set(k,v);else jar.delete(k);
 }
 return {status:response.status,data:await response.json()};
}
try{
 const config=await send("config");
 assert.equal(config.data.phoneOtpReady,true);
 const guest=await send("guest/bootstrap");
 assert.equal(guest.status,200,JSON.stringify(guest.data));
 const id=guest.data.user.id;
 const phone="081234567890",password="PhoneQA!Safe2026";
 const payload={fullName:"SMS member",phone,password,passwordConfirm:password};
 const started=await send("phone/register/start","POST",payload);
 assert.equal(started.status,200,JSON.stringify(started.data));
 assert.equal(sent,1,"provider must receive one send call");
 const repeated=await send("phone/register/start","POST",payload);
 assert.equal(repeated.status,429,"server must enforce resend cooldown");
 assert.equal(sent,1);
 const foreign=await send("phone/register/verify","POST",{phone,code:"123456"},new Map());
 assert.ok([401,403].includes(foreign.status),"unbound device cannot approve code");
 assert.equal(checked,0,"unbound device must not call provider");
 const wrong=await send("phone/register/verify","POST",{phone,code:"000000"});
 assert.equal(wrong.status,400);assert.equal(checked,1);
 const approved=await send("phone/register/verify","POST",{phone,code:"123456"});
 assert.equal(approved.status,200,JSON.stringify(approved.data));
 assert.equal(approved.data.user.id,id,"same guest ID must be promoted");
 assert.equal(approved.data.user.role,"member");
 const entry=db.prepare("SELECT user_id,phone_e164 FROM auth_verified_phones").get();
 assert.equal(entry.user_id,id);assert.equal(entry.phone_e164,"+6281234567890");
 assert.equal((await send("me")).data.user.id,id);
 await send("logout","POST",{});
 const logged=await send("login","POST",{identifier:phone,password});
 assert.equal(logged.status,200,JSON.stringify(logged.data));
 assert.equal(logged.data.user.id,id);
 assert.ok([401,403].includes((await send("phone/register/verify","POST",{phone,code:"123456"})).status),"approved code is not reusable");
 const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
 const ui=readFileSync(new URL("../public/auth-gate.js",import.meta.url),"utf8");
 assert.ok(html.includes('value="phone"')&&html.includes('id="aryRegPhone"'));
 assert.ok(ui.includes('remoteConfig.publicEmailRegistrationReady===true'),"email OTP availability must come from server config");
 assert.ok(ui.includes('remoteConfig.phoneOtpReady===true'),"SMS OTP only enabled by server");
 assert.ok(ui.includes("/api/auth/phone/register/start")&&ui.includes("/api/auth/phone/register/verify"));
 console.log("PASS: phone OTP real provider API shape (mocked), cooldown, original-device binding, 1-use approval, phone login, email OTP flag");
}finally{globalThis.fetch=originalFetch;db.close();}
