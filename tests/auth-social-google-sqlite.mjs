import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {handleAuthRequest} from "../src/auth.js";
import {readFileSync} from "node:fs";
const db=new DatabaseSync(":memory:");
db.exec("PRAGMA foreign_keys = ON;");
const d1={
 async batch(stmts){db.exec("BEGIN");try{const out=[];for(const s of stmts)out.push(await s.run());db.exec("COMMIT");return out;}catch(e){db.exec("ROLLBACK");throw e;}},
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
const env={AUTH_DB:d1,AUTH_SESSION_SECRET:"a".repeat(64),ARYANZZ_D1_SCHEMA_BOOTSTRAP:"enabled",AUTH_SOCIAL_GOOGLE_ENABLED:"true",AUTH_SOCIAL_PUBLISHABLE_KEY:"sb_publishable_test"};
const cookieJar=new Map(),origin="https://aryanzz-donwloader.aryanz.workers.dev";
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
 if(jar===cookieJar)captureCookies(res);else for(const raw of res.headers.getSetCookie()){const [name,value]=raw.split(";")[0].split("=");if(value)jar.set(name,value);else jar.delete(name);}
 return {status:res.status,body:res.status===303?null:await res.json(),headers:res.headers};
}
let profile={id:"1d6ae4cb-f48a-4ca2-8a1c-8b71ca000001",email:"google@example.test",email_confirmed_at:"2026-12-27",identities:[{provider:"google",identity_data:{email:"google@example.test",email_verified:true,full_name:"Google QA"}}]};
let challenge="",network=0;
globalThis.fetch=async (url,options)=>{
 network++;
 const u=new URL(url);
 assert.equal(u.origin,"https://pvyronpfhuirngqvmuhy.supabase.co");
 if(u.pathname==="/auth/v1/token"){
   const body=JSON.parse(options.body);
   assert.equal(body.auth_code,"test-code");
   const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(body.code_verifier));
   assert.equal(Buffer.from(digest).toString("base64url"),challenge);
   return Response.json({access_token:"temporary-mock-token"});
 }
 assert.equal(u.pathname,"/auth/v1/user");
 assert.equal(options.headers.Authorization,"Bearer temporary-mock-token");
 return Response.json(profile);
};
async function start(jar=cookieJar,intent="login",password=""){
 const res=await send("social/start","POST",{provider:"google",intent,password},jar);
 assert.equal(res.status,200,JSON.stringify(res.body));
 const url=new URL(res.body.url);assert.equal(url.origin,"https://pvyronpfhuirngqvmuhy.supabase.co");
 assert.equal(url.searchParams.get("redirect_to"),origin+"/api/auth/social/callback");
 assert.equal(url.searchParams.get("code_challenge_method"),"s256");
 challenge=url.searchParams.get("code_challenge");
 assert.match(challenge,/^[A-Za-z0-9_-]{43}$/);assert.ok(jar.has("aryanzz_social_flow"));
 return res;
}
const config=await send("config");assert.equal(config.body.socialProviders.google,true);
const guest=await send("guest/bootstrap");assert.equal(guest.body.user.role,"guest");
const id=guest.body.user.id;await start();
const captured=new Map(cookieJar);
const forged=new Map(cookieJar);forged.set("aryanzz_device_lock","f".repeat(64));
assert.match((await send("social/callback?code=test-code","GET",undefined,forged)).headers.get("location"),/social=expired$/);
assert.equal(network,0);
const first=await send("social/callback?code=test-code");assert.match(first.headers.get("location"),/social=success$/);
const me=await send("me");assert.equal(me.body.user.id,id);assert.equal(me.body.user.email,profile.email);assert.equal(me.body.user.googleConnected,true);
assert.match((await send("social/callback?code=test-code","GET",undefined,captured)).headers.get("location"),/social=expired$/);
assert.equal(network,2);
await send("logout","POST",{});await start();
assert.match((await send("social/callback?code=test-code")).headers.get("location"),/social=success$/);
assert.equal((await send("me")).body.user.id,id);
const second=new Map();await send("config","GET",undefined,second);const secondGuest=await send("guest/bootstrap","GET",undefined,second);
await start(second);assert.match((await send("social/callback?code=test-code","GET",undefined,second)).headers.get("location"),/social=success$/);
assert.equal((await send("me","GET",undefined,second)).body.user.id,id);assert.notEqual(secondGuest.body.user.id,id);
// Unverified Google must not create an account; same email but a different subject cannot merge.
const third=new Map();await send("config","GET",undefined,third);const thirdGuest=await send("guest/bootstrap","GET",undefined,third);
profile={...profile,id:"1d6ae4cb-f48a-4ca2-8a1c-8b71ca000002",identities:[{provider:"google",identity_data:{email:profile.email,email_verified:false}}]};
await start(third);assert.match((await send("social/callback?code=test-code","GET",undefined,third)).headers.get("location"),/social=unverified$/);
profile.identities[0].identity_data.email_verified=true;
await start(third);assert.match((await send("social/callback?code=test-code","GET",undefined,third)).headers.get("location"),/social=existing$/);
assert.equal((await send("me","GET",undefined,third)).body.user.id,thirdGuest.body.user.id);
assert.equal((await send("me","GET",undefined,third)).body.user.role,"guest");
// Existing account linking requires a password and preserves local membership identity.
const fourth=new Map();await send("config","GET",undefined,fourth);const fourthGuest=await send("guest/bootstrap","GET",undefined,fourth);
const password="SecureLegacy123!";
const claim=await send("guest/claim","POST",{fullName:"Old Member",username:"legacy.qa",password,passwordConfirm:password,deviceHash:"a".repeat(64)},fourth);
assert.equal(claim.body.user.id,fourthGuest.body.user.id);
assert.equal((await send("social/start","POST",{provider:"google",intent:"link",password:"wrong"},fourth)).status,401);
profile={id:"1d6ae4cb-f48a-4ca2-8a1c-8b71ca000003",email:"other@example.test",email_confirmed_at:"2026-12-27",identities:[{provider:"google",identity_data:{email:"other@example.test",email_verified:true,full_name:"Linked QA"}}]};
await start(fourth,"link",password);assert.match((await send("social/callback?code=test-code","GET",undefined,fourth)).headers.get("location"),/social=connected$/);
assert.equal((await send("me","GET",undefined,fourth)).body.user.id,fourthGuest.body.user.id);
await send("logout","POST",{},fourth);await start(fourth);
assert.match((await send("social/callback?code=test-code","GET",undefined,fourth)).headers.get("location"),/social=success$/);
assert.equal((await send("me","GET",undefined,fourth)).body.user.id,fourthGuest.body.user.id);
assert.equal(db.prepare("SELECT COUNT(*) n FROM auth_social_identities").get().n,2);
console.log("PASS Google PKCE mocked provider: verified signup, original guest ID, replay/cross-device rejection, account collision, second-device login, password-confirmed legacy linking and separate account IDs.");
