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
 const headers={origin,"cf-connecting-ip":"198.51.100.72"};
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
const initialPassword="StrongQA!Account2026";
const claim=await send("guest/claim","POST",{fullName:"ARYANZZ QA",username:"qa.glass",password:initialPassword,passwordConfirm:initialPassword,deviceHash:"f".repeat(64)});
assert.equal(claim.status,200,JSON.stringify(claim.body));
assert.equal(claim.body.user.id,id,"ID remains unchanged upon activation");
assert.equal(claim.body.user.role,"member");
assert.equal(claim.body.user.username,"qa.glass");
assert.equal(claim.body.user.email,"","Internal synthetic email must not be misrepresented as a mailbox");
const afterClaim=await send("me");
assert.equal(afterClaim.body.user.username,"qa.glass");
assert.equal(afterClaim.body.user.id,id,"Activated session usable immediately");
await send("logout","POST",{});
const login=await send("login","POST",{identifier:"QA.GLASS",password:initialPassword,deviceHash:"f".repeat(64)});
assert.equal(login.status,200,JSON.stringify(login.body));
assert.equal(login.body.user.id,id);
await send("logout","POST",{});
const wrongBrowser=await send("reset/id/start","POST",{id:"qa.glass"},new Map());
assert.equal(wrongBrowser.status,403,"ID by itself cannot reset a password");
const start=await send("reset/id/start","POST",{id:"qa.glass"});
assert.equal(start.status,200,JSON.stringify(start.body));
assert.equal(start.body.userId,id);
assert.match(start.body.token,/^[a-f0-9]{64}$/);
const newPassword="StrongerQA!Password2026";
const rejectWrongToken=await send("reset/id/verify","POST",{id:"qa.glass",token:"f".repeat(64),password:newPassword,passwordConfirm:newPassword});
assert.equal(rejectWrongToken.status,403,"Forged reset token is rejected");
const verify=await send("reset/id/verify","POST",{id:"qa.glass",token:start.body.token,password:newPassword,passwordConfirm:newPassword});
assert.equal(verify.status,200,JSON.stringify(verify.body));
const reuse=await send("reset/id/verify","POST",{id:"qa.glass",token:start.body.token,password:newPassword,passwordConfirm:newPassword});
assert.equal(reuse.status,403,"Reset token is single use");
const oldLogin=await send("login","POST",{identifier:id,password:initialPassword,deviceHash:"f".repeat(64)});
assert.equal(oldLogin.status,401,"Old password invalidated");
const newLogin=await send("login","POST",{identifier:id,password:newPassword,deviceHash:"f".repeat(64)});
assert.equal(newLogin.status,200,JSON.stringify(newLogin.body));
const restored=await send("me");
assert.equal(restored.body.user.id,id,"Re-login after reset produces valid session");
// A valid explicit logout must never be reversed by the guest bootstrap path.
await send("logout","POST",{});
const afterLogout=await send("guest/bootstrap");
assert.equal(afterLogout.status,401,"Guest bootstrap must not silently reauthenticate logged-out members");
assert.equal(afterLogout.body.code,"ACCOUNT_LOGIN_REQUIRED");
assert.equal((await send("login","POST",{identifier:id,password:newPassword})).status,200);
// New devices have an auto-issued guest ID. A successful member login must
// rebind that guest's device lock, without creating a second member account.
const secondJar=new Map();
async function secondDevice(path,method="GET",body){
 const headers={origin,"cf-connecting-ip":"198.51.100.73"};
 if(secondJar.size)headers.cookie=[...secondJar].map(([k,v])=>k+"="+v).join("; ");
 if(body!==undefined)headers["content-type"]="application/json";
 const res=await handleAuthRequest(new Request(origin+"/api/auth/"+path,{
  method,headers,...(body!==undefined?{body:JSON.stringify(body)}:{})
 }),env);
 for(const raw of res.headers.getSetCookie?.()||[]){
  const [k,v]=raw.split(";")[0].split("=");
  if(v)secondJar.set(k,v);else secondJar.delete(k);
 }
 return {status:res.status,body:await res.json()};
}
await secondDevice("config");
const secondGuest=await secondDevice("guest/bootstrap");
assert.equal(secondGuest.body.user.role,"guest");
assert.notEqual(secondGuest.body.user.id,id);
const secondLogin=await secondDevice("login","POST",{identifier:id,password:newPassword});
assert.equal(secondLogin.status,200,JSON.stringify(secondLogin.body));
assert.equal(secondLogin.body.user.id,id);
const secondRefresh=await secondDevice("guest/bootstrap");
assert.equal(secondRefresh.status,200,"Member login should survive subsequent guest bootstrap");
assert.equal(secondRefresh.body.user.id,id);
assert.equal(secondRefresh.body.user.role,"member");
await secondDevice("logout","POST",{});
assert.equal((await secondDevice("guest/bootstrap")).status,401,"Logout on second browser must remain logged out");
const frontend=readFileSync(new URL("../public/auth-gate.js",import.meta.url),"utf8");
const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
const guestScript=readFileSync(new URL("../public/guest-access.js",import.meta.url),"utf8");
assert.ok(frontend.includes('post("/api/auth/reset/id/start"')&&frontend.includes('post("/api/auth/reset/id/verify"'));
assert.ok(html.includes("Nama pengguna atau email"));
assert.ok(!guestScript.includes('document.cookie = "aryanzz_device_lock="'),"Never overwrite HttpOnly lock cookie from JS");
console.log("PASS: D1 guest -> ID account -> authenticated login -> logout -> original-device reset -> new login");

await import("./auth-concurrent-regression.mjs");
