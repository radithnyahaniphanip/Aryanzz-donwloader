import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {handleAuthRequest} from "../src/auth.js";
import {readFileSync} from "node:fs";
const db=new DatabaseSync(":memory:");
db.exec("PRAGMA foreign_keys = ON;");
let batchQueue=Promise.resolve();
const d1={batch(stmts){const task=batchQueue.then(async()=>{db.exec("BEGIN");try{const out=[];for(const s of stmts)out.push(await s.run());db.exec("COMMIT");return out;}catch(error){db.exec("ROLLBACK");throw error;}});batchQueue=task.catch(()=>{});return task;},
 prepare(sql){
  let args=[];
  // D1 accepts numbered ?1 placeholders, whereas node:sqlite expects plain
  // positional ? placeholders. Preserve repeated bind indexes explicitly.
  const indexes=[...sql.matchAll(/\?(\d+)/g)].map(x=>Number(x[1])-1);
  const query=sql.replace(/\?\d+/g,"?");
  const values=()=>indexes.length?indexes.map(i=>args[i]):args;
  return {
   bind(...entries){args=entries;return this;},
   async first(){return db.prepare(query).get(...values())||null;},
   async all(){return {results:db.prepare(query).all(...values())};},
   async run(){const result=db.prepare(query).run(...values());return {success:true,meta:{changes:result.changes}};}
  };
 }
};
const env={AUTH_DB:d1,AUTH_SESSION_SECRET:"a".repeat(64),ARYANZZ_D1_SCHEMA_BOOTSTRAP:"enabled"};
const cookieJar=new Map(),origin="https://aryanzz.test";
function captureCookies(response){
 for(const raw of response.headers.getSetCookie?.()||[]){
  const first=raw.split(";")[0],sep=first.indexOf("=");
  if(sep<1)continue;
  const name=first.slice(0,sep),value=first.slice(sep+1);
  if(value)cookieJar.set(name,value);else cookieJar.delete(name);
 }
}
async function send(path,method="GET",body,jar=cookieJar){
 const headers={origin,"cf-connecting-ip":"198.51.100.119"};
 if(jar.size)headers.cookie=[...jar].map(([k,v])=>k+"="+v).join("; ");
 if(body!==undefined)headers["content-type"]="application/json";
 const res=await handleAuthRequest(new Request(origin+"/api/auth/"+path,{
  method,headers,...(body!==undefined?{body:JSON.stringify(body)}:{})
 }),env);
 if(jar===cookieJar)captureCookies(res);
 return {status:res.status,body:await res.json(),headers:res.headers};
}
const config=await send("config");
assert.equal(config.status,200);
assert.equal(config.body.loginReady,true);
assert.equal(config.body.schemaReady,true);
assert.equal(config.body.registrationReady,true,"ID signup is public with no email sender required");
assert.ok(cookieJar.has("aryanzz_device_lock"),"Config issues original-device lock");
const guest=await send("guest/bootstrap");
assert.equal(guest.status,200,JSON.stringify(guest.body));
assert.equal(guest.body.user.role,"guest");
assert.ok(cookieJar.has("aryanzz_session"),"Guest bootstrap issues authenticated session");
const id=guest.body.user.id;
const firstPassword="StrongQA!Password2026",secondPassword="AnotherQA!Password2026";
const body=password=>({fullName:"Concurrency QA",username:"qa.concurrent",password,passwordConfirm:password});
const firstJar=new Map(cookieJar),secondJar=new Map(cookieJar);
const results=await Promise.all([send("guest/claim","POST",body(firstPassword),firstJar),send("guest/claim","POST",body(secondPassword),secondJar)]);
console.log("Concurrent signup statuses",results.map(r=>r.status),results.map(r=>r.body.code||"ok"));
assert.equal(results.filter(r=>r.status===200).length,1,"Only one password claim can succeed");
const winner=results[0].status===200?firstPassword:secondPassword;
const member=await send("login","POST",{identifier:"qa.concurrent",password:winner});
assert.equal(member.status,200);
await send("logout","POST",{});
const start=await send("reset/id/start","POST",{id:"qa.concurrent"});
assert.equal(start.status,200);
const oldJar=new Map(cookieJar),newJar=new Map(cookieJar);
const reset=(password,jar)=>send("reset/id/verify","POST",{id:"qa.concurrent",token:start.body.token,password,passwordConfirm:password},jar);
const [a,b]=await Promise.all([reset("ResetFirst!2026",oldJar),reset("ResetSecond!2026",newJar)]);
console.log("Concurrent reset statuses",a.status,b.status);
assert.equal([a,b].filter(r=>r.status===200).length,1,"Only one recovery token can change password");
assert.equal((await send("login","POST",{identifier:"qa.concurrent",password:a.status===200?"ResetFirst!2026":"ResetSecond!2026"})).status,200);
console.log("PASS concurrent signup and reset single writer");
// A fictional existing email member can use both existing recovery paths.
// Seed the email-only reset challenge in the isolated SQLite fixture, never
// send a production email or change a real account.
const email="race@example.invalid";
db.prepare("UPDATE auth_users SET email=? WHERE id=?").run(email,id);
await send("logout","POST",{});
const deviceReset=await send("reset/device/start","POST",{email});
assert.equal(deviceReset.status,200,JSON.stringify(deviceReset.body));
const raceReset=(path,token,password)=>send(path,"POST",{email,token,password,passwordConfirm:password},new Map(cookieJar));
const pair=await Promise.all([
 raceReset("reset/device/verify",deviceReset.body.token,"DeviceFirst!2026"),
 raceReset("reset/device/verify",deviceReset.body.token,"DeviceSecond!2026")
]);
assert.deepEqual(pair.map(r=>r.status).sort(),[200,400]);
const deviceWinner=pair[0].status===200?"DeviceFirst!2026":"DeviceSecond!2026";
assert.equal((await send("login","POST",{identifier:email,password:deviceWinner})).status,200);
await send("logout","POST",{});
const token="a".repeat(64),now=Date.now();
const tokenHash=Buffer.from(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(env.AUTH_SESSION_SECRET+"|reset-link|"+token))).toString("hex");
db.prepare("INSERT INTO auth_verifications(email,purpose,code_hash,payload_json,created_at,expires_at,attempts,last_sent_at) VALUES(?,'reset_link',?,NULL,?,?,0,?)").run(email,tokenHash,now,now+60000,now);
const emailPair=await Promise.all([
 raceReset("reset/verify",token,"EmailFirst!2026"),
 raceReset("reset/verify",token,"EmailSecond!2026")
]);
assert.deepEqual(emailPair.map(r=>r.status).sort(),[200,400]);
const emailWinner=emailPair[0].status===200?"EmailFirst!2026":"EmailSecond!2026";
assert.equal((await send("login","POST",{identifier:email,password:emailWinner})).status,200);
assert.equal((await send("me")).body.user.id,id);
console.log("PASS same account after concurrent device and email resets; no email sent.");
