import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {handleAuthRequest} from "../src/auth.js";
import {readFileSync} from "node:fs";
const db=new DatabaseSync(":memory:");
db.exec("PRAGMA foreign_keys=ON");
const d1={prepare(sql){
 let args=[];
 const positions=[...sql.matchAll(/\?(\d+)/g)].map(m=>Number(m[1])-1);
 const q=sql.replace(/\?\d+/g,"?");
 const parameters=()=>positions.length?positions.map(i=>args[i]):args;
 return {bind(...v){args=v;return this;},
  async first(){return db.prepare(q).get(...parameters())||null;},
  async all(){return {results:db.prepare(q).all(...parameters())};},
  async run(){return {meta:{changes:db.prepare(q).run(...parameters()).changes}};}};
}};
const env={AUTH_DB:d1,AUTH_SESSION_SECRET:"b".repeat(64),ARYANZZ_D1_SCHEMA_BOOTSTRAP:"enabled",
 RESEND_API_KEY:"test_resend_key",AUTH_EMAIL_FROM:"ARYANZZ <onboarding@resend.dev>",AUTH_EMAIL_TEST_RECIPIENT:"qa-approved@resend-example.test"};
const origin="https://aryanzz.example",jar=new Map();
const fetchOriginal=globalThis.fetch;
let sentEmails=[];
globalThis.fetch=async(url,options)=>{
 assert.equal(url,"https://api.resend.com/emails");
 assert.equal(options.headers.authorization,"Bearer test_resend_key");
 const message=JSON.parse(options.body);
 sentEmails.push(message);
 return new Response(JSON.stringify({id:"test-email"}),{status:200,headers:{"content-type":"application/json"}});
};
async function send(path,method="GET",body,cookies=jar){
 const headers={origin,"cf-connecting-ip":"198.51.100.81"};
 if(cookies.size)headers.cookie=[...cookies].map(([k,v])=>k+"="+v).join("; ");
 if(body!==undefined)headers["content-type"]="application/json";
 const res=await handleAuthRequest(new Request(origin+"/api/auth/"+path,{
  method,headers,...(body!==undefined?{body:JSON.stringify(body)}:{})
 }),env);
 if(cookies===jar)for(const value of res.headers.getSetCookie?.()||[]){
  const [key,valuePart]=value.split(";")[0].split("=");
  if(valuePart)jar.set(key,valuePart);else jar.delete(key);
 }
 return {status:res.status,data:await res.json()};
}
try{
 const config=await send("config");
 assert.equal(config.status,200);
 assert.equal(config.data.loginReady,true);
 assert.equal(config.data.registrationReady,true);
 assert.equal(config.data.idRegistrationReady,true);
 assert.equal(config.data.emailSandboxMode,true);
 assert.equal(config.data.publicEmailRegistrationReady,false,"onboarding@resend.dev not production sender");
 const guest=await send("guest/bootstrap");
 assert.equal(guest.status,200,JSON.stringify(guest.data));
 assert.equal(guest.data.user.role,"guest");
 const id=guest.data.user.id;
 const email="qa-approved@resend-example.test",password="EmailQA!Safe2026";
 const publicAttempt=await send("register/start","POST",{email:"public-signup@example.com",fullName:"Public member",password,passwordConfirm:password});
 assert.equal(publicAttempt.status,403);
 assert.equal(publicAttempt.data.code,"EMAIL_SANDBOX_ONLY");
 assert.equal(sentEmails.length,0,"Do not attempt Resend sandbox emails for unapproved public recipients");
 let start=await send("register/start","POST",{email,fullName:"QA email member",password,passwordConfirm:password});
 assert.equal(start.status,200,JSON.stringify(start.data));
 assert.equal(sentEmails.length,1);
 const code=sentEmails[0].html.match(/>(\d{6})<\/div>/)?.[1];
 assert.match(code||"",/^\d{6}$/);
 const offDevice=await send("register/verify","POST",{email,code,deviceHash:"f".repeat(64)},new Map());
 assert.equal(offDevice.status,401,"OTP cannot promote an ID without matching original session");
 const invalid=await send("register/verify","POST",{email,code:"000000"});
 assert.equal(invalid.status,400);
 const verify=await send("register/verify","POST",{email,code});
 assert.equal(verify.status,200,JSON.stringify(verify.data));
 assert.equal(verify.data.user.id,id,"Email verification retains original guest ID");
 assert.equal(verify.data.user.role,"member");
 assert.equal(verify.data.user.email,email);
 assert.equal((await send("me")).data.user.id,id);
 assert.equal((await send("logout","POST",{})).status,200);
 const reLogin=await send("login","POST",{identifier:email,password});
 assert.equal(reLogin.status,200,JSON.stringify(reLogin.data));
 assert.equal(reLogin.data.user.id,id);
 await send("logout","POST",{});
 const reset=await send("reset/device/start","POST",{email});
 assert.equal(reset.status,200,JSON.stringify(reset.data));
 const changedPassword="EmailQA!NewSafe2026";
 const updated=await send("reset/device/verify","POST",{email,token:reset.data.token,password:changedPassword,passwordConfirm:changedPassword});
 assert.equal(updated.status,200,JSON.stringify(updated.data));
 assert.equal((await send("login","POST",{identifier:id,password})).status,401);
 const newest=await send("login","POST",{identifier:id,password:changedPassword});
 assert.equal(newest.status,200,JSON.stringify(newest.data));
 assert.equal(newest.data.user.id,id);
 const ui=readFileSync(new URL("../public/auth-gate.js",import.meta.url),"utf8");
 const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
 assert.ok(ui.includes('function selectedRegisterMethod()'));
 assert.ok(ui.includes('config.emailSandboxMode'));
 assert.ok(ui.includes('config.publicEmailRegistrationReady===true'));
 assert.ok(html.includes('id="aryRegMethod"'));
 console.log("PASS: Resend OTP email signup keeps guest ID, blocks forged device, login, device reset, password rotation, and login again");
}finally{globalThis.fetch=fetchOriginal;db.close();}
