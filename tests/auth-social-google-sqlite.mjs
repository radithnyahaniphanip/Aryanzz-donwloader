import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {handleAuthRequest,moderationGate} from "../src/auth.js";
import worker from "../src/index.js";
import {MembershipStore} from "../src/membership-store.js";
let handler=handleAuthRequest;
import {readFileSync} from "node:fs";
const db=new DatabaseSync(":memory:");
db.exec("PRAGMA foreign_keys = ON;");
let cascadeConsumes=0;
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
   async first(){
     const before=db.prepare("SELECT total_changes() AS n").get().n;
     const row=db.prepare(query).get(...values())||null;
     if(/^DELETE FROM auth_social_flows WHERE flow_hash=/i.test(sql)&&row){
       assert.equal(db.prepare("SELECT total_changes() AS n").get().n-before,2,"Deleting the flow also deletes the provider child");
       cascadeConsumes++;
     }
     return row;
   },
   async all(){return {results:db.prepare(query).all(...values())};},
   async run(){
     const before=db.prepare("SELECT total_changes() AS n").get().n;
     const result=db.prepare(query).run(...values());
     const affected=db.prepare("SELECT total_changes() AS n").get().n-before;
     // D1 reports database changes, potentially including foreign-key cascades.
     // Simulate that observed production difference for the single-use flow.
     const changes=/^DELETE FROM auth_social_flows WHERE flow_hash=/i.test(sql)?affected:result.changes;
     if(changes!==result.changes)console.log("Fixture: direct rows",result.changes,"including cascades",changes);
     return {success:true,meta:{changes}};
   }
  };
 }
};
const env={AUTH_DB:d1,AUTH_SESSION_SECRET:"a".repeat(64),ARYANZZ_D1_SCHEMA_BOOTSTRAP:"enabled",AUTH_SOCIAL_GOOGLE_ENABLED:"true",AUTH_SOCIAL_GITHUB_ENABLED:"true",AUTH_SOCIAL_FACEBOOK_ENABLED:"true",AUTH_SOCIAL_DISCORD_ENABLED:"true",AUTH_SOCIAL_AZURE_ENABLED:"true",AUTH_SOCIAL_CONFIRMED_PROVIDERS:"google,github,gitlab,twitch,bitbucket",AUTH_SOCIAL_PUBLISHABLE_KEY:"sb_publishable_test"};
// Real private DO code, memory storage. No payment provider call or charge.
const paymentFixture=new Map();
const membershipStore=new MembershipStore({storage:{get:async key=>paymentFixture.get(key)}},{});
let paymentUnavailable=false;
env.MEMBERSHIP_STORE={idFromName:name=>name,get:()=>({fetch:request=>paymentUnavailable?Promise.resolve(Response.json({ok:false},{status:503})):membershipStore.fetch(request)})};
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
 const headers={origin,"cf-connecting-ip":jar===cookieJar?"198.51.100.72":String(jar.get("test-ip")||"198.51.100.73")};
 if(jar.size)headers.cookie=[...jar].map(([k,v])=>k+"="+v).join("; ");
 if(body!==undefined)headers["content-type"]="application/json";
 const res=await handler(new Request(origin+"/api/auth/"+path,{
  method,headers,...(body!==undefined?{body:JSON.stringify(body)}:{})
 }),env);
 if(jar===cookieJar)captureCookies(res);else for(const raw of res.headers.getSetCookie()){const [name,value]=raw.split(";")[0].split("=");if(value)jar.set(name,value);else jar.delete(name);}
 return {status:res.status,body:res.status===303?null:await res.json(),headers:res.headers};
}
let profile={id:"1d6ae4cb-f48a-4ca2-8a1c-8b71ca000001",email:"google@example.test",email_confirmed_at:"2026-12-27",identities:[{provider:"google",identity_data:{email:"google@example.test",email_verified:true,full_name:"Google QA"}}]};
let challenge="",network=0,facebookActive=false,newProvidersActive=false,statusUnavailable=false,tokenStatus=200,tokenTransient=0;
globalThis.fetch=async (url,options)=>{
 const u=new URL(url);
 if(u.pathname==="/auth/v1/settings"){if(statusUnavailable)throw Error("simulated upstream unavailable");return Response.json({external:{google:true,github:true,facebook:facebookActive,discord:true,azure:true,gitlab:newProvidersActive,twitch:newProvidersActive,bitbucket:newProvidersActive}});}
 network++;
 assert.equal(u.origin,"https://pvyronpfhuirngqvmuhy.supabase.co");
 if(u.pathname==="/auth/v1/token"){
   const body=JSON.parse(options.body);
   assert.equal(body.auth_code,"test-code");
   const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(body.code_verifier));
   assert.equal(Buffer.from(digest).toString("base64url"),challenge);
   if(tokenTransient-->0)throw new TypeError("simulated network loss");
   assert.equal(options.redirect,"manual","OAuth credentials may never follow a redirect");
   return tokenStatus===200?Response.json({access_token:"temporary-mock-token"}):Response.json({error:"fixture_error"},{status:tokenStatus});
 }
 assert.equal(u.pathname,"/auth/v1/user");
 assert.equal(options.headers.Authorization,"Bearer temporary-mock-token");
 return Response.json(profile);
};
async function start(jar=cookieJar,intent="login",password="",provider="google"){
 const res=await send("social/start","POST",{provider,intent,password},jar);
 assert.equal(res.status,200,JSON.stringify(res.body));
 const url=new URL(res.body.url);assert.equal(url.origin,"https://pvyronpfhuirngqvmuhy.supabase.co");
 assert.equal(url.searchParams.get("redirect_to"),origin+"/api/auth/social/callback");
 assert.equal(url.searchParams.get("code_challenge_method"),"s256");
 if(provider==="azure")assert.equal(url.searchParams.get("scopes"),"email");
 if(provider==="discord")assert.equal(url.searchParams.get("scopes"),"identify email");
 challenge=url.searchParams.get("code_challenge");
 assert.match(challenge,/^[A-Za-z0-9_-]{43}$/);assert.ok(jar.has("aryanzz_social_flow"));assert.equal(jar.get("__Host-aryanzz_social_flow"),jar.get("aryanzz_social_flow"));
 return res;
}
const cfConfig=readFileSync(new URL("../wrangler.toml",import.meta.url),"utf8");
for(const provider of ["GITLAB","TWITCH","BITBUCKET"])assert.ok(!cfConfig.includes("AUTH_SOCIAL_"+provider+"_ENABLED"),"Extra providers must not allocate Workers bindings.");
const config=await send("config");assert.deepEqual(config.body.socialProviders,{google:true,github:true,facebook:false,discord:true,azure:true,gitlab:false,twitch:false,bitbucket:false});
const guest=await send("guest/bootstrap");assert.equal(guest.body.user.role,"guest");
const id=guest.body.user.id;await start();
const captured=new Map(cookieJar);
const forged=new Map(cookieJar);forged.set("aryanzz_device_lock","f".repeat(64));
assert.match((await send("social/callback?code=test-code","GET",undefined,forged)).headers.get("location"),/social=session$/);
assert.equal(network,0);
cookieJar.delete("__Host-aryanzz_social_flow"); // An in-flight pre-update legacy cookie still works.
const first=await send("social/callback?code=test-code");assert.match(first.headers.get("location"),/social=success$/);
const me=await send("me");assert.equal(me.body.user.id,id);assert.equal(me.body.user.email,profile.email);assert.equal(me.body.user.googleConnected,true);
assert.equal(me.body.user.socialProvider,"google");assert.match(me.body.user.rememberedProfileKey,/^[a-f0-9]{64}$/);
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
const fourth=new Map([["test-ip","198.51.100.74"]]);await send("config","GET",undefined,fourth);const fourthGuest=await send("guest/bootstrap","GET",undefined,fourth);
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
const fifth=new Map([["test-ip","198.51.100.75"]]);await send("config","GET",undefined,fifth);await send("guest/bootstrap","GET",undefined,fifth);
assert.equal((await send("social/start","POST",{provider:"facebook"},fifth)).status,503,"Inactive provider must not offer fake OAuth.");
for(const provider of ["gitlab","twitch","bitbucket"])assert.equal((await send("social/start","POST",{provider},fifth)).status,503,"Inactive additional provider must not offer OAuth.");
assert.equal((await send("social/start","POST",{provider:"unknown"},fifth)).status,400);
profile.identities=[{provider:"github",identity_data:{email:profile.email,email_verified:true}}];
await start(fifth,"login","","github");
assert.match((await send("social/callback?code=test-code","GET",undefined,fifth)).headers.get("location"),/social=success$/);
assert.equal((await send("me","GET",undefined,fifth)).body.user.id,fourthGuest.body.user.id,"Same verified Supabase subject keeps Downloader identity across providers.");
// Provider mismatches rejected even with valid verified identity.
const sixth=new Map([["test-ip","198.51.100.76"]]);await send("config","GET",undefined,sixth);await send("guest/bootstrap","GET",undefined,sixth);
await start(sixth);assert.match((await send("social/callback?code=test-code","GET",undefined,sixth)).headers.get("location"),/social=unverified$/);
assert.equal(db.prepare("SELECT COUNT(*) n FROM auth_social_identities").get().n,2);
// Fresh module simulates a new isolate after provider activation.
facebookActive=true;handler=(await import("../src/auth.js?facebook-active")).handleAuthRequest;
const seventh=new Map([["test-ip","198.51.100.77"]]);const status=await send("config","GET",undefined,seventh);assert.equal(status.body.socialProviders.facebook,true);const fbGuest=await send("guest/bootstrap","GET",undefined,seventh);
profile={id:"1d6ae4cb-f48a-4ca2-8a1c-8b71ca000004",email:"fb@example.test",email_confirmed_at:"2026-12-27",identities:[{provider:"facebook",identity_data:{email:"fb@example.test",email_verified:true,full_name:"Facebook QA"}}]};
await start(seventh,"login","","facebook");assert.match((await send("social/callback?code=test-code","GET",undefined,seventh)).headers.get("location"),/social=success$/);
assert.equal((await send("me","GET",undefined,seventh)).body.user.id,fbGuest.body.user.id);
assert.equal(db.prepare("SELECT COUNT(*) n FROM auth_social_identities").get().n,3);
for(const [provider,n] of [["discord",5],["azure",6]]){
 const jar=new Map([["test-ip","198.51.100."+(77+n)]]);
 await send("config","GET",undefined,jar);const g=await send("guest/bootstrap","GET",undefined,jar);
 profile={id:"1d6ae4cb-f48a-4ca2-8a1c-8b71ca00000"+n,email:provider+"@example.test",email_confirmed_at:"2026-12-27",identities:[{provider,identity_data:{email:provider+"@example.test",email_verified:true,full_name:provider+" QA"}}]};
 await start(jar,"login","",provider);
 assert.match((await send("social/callback?code=test-code","GET",undefined,jar)).headers.get("location"),/social=success$/);
 assert.equal((await send("me","GET",undefined,jar)).body.user.id,g.body.user.id);
}
assert.equal(db.prepare("SELECT COUNT(*) n FROM auth_social_identities").get().n,5);
newProvidersActive=true;handler=(await import("../src/auth.js?new-providers-active")).handleAuthRequest;
for(const [provider,n] of [["gitlab",7],["twitch",8],["bitbucket",9]]){
 const jar=new Map([["test-ip","198.51.100."+(77+n)]]);
 assert.equal((await send("config","GET",undefined,jar)).body.socialProviders[provider],true);
 const g=await send("guest/bootstrap","GET",undefined,jar);
 profile={id:"1d6ae4cb-f48a-4ca2-8a1c-8b71ca00000"+n,email:provider+"@example.test",email_confirmed_at:"2026-12-27",identities:[{provider,identity_data:{email:provider+"@example.test",email_verified:false,full_name:provider+" QA"}}]};
 if(provider==="gitlab"){
   await start(jar,"login","",provider);
   const before=network;
   newProvidersActive=false;
   assert.equal((await send("config","GET",undefined,jar)).body.socialProviders[provider],false,"A newly disabled provider is not cached as available.");
   assert.match((await send("social/callback?code=test-code","GET",undefined,jar)).headers.get("location"),/social=unavailable$/);
   assert.equal(network,before,"Disabled live-only provider never exchanges OAuth token.");
   newProvidersActive=true;
   await start(jar,"login","",provider);
   statusUnavailable=true;
   assert.equal((await send("config","GET",undefined,jar)).body.socialProviders[provider],false,"Confirmed fallback must never enable live-only providers in an outage.");
   assert.equal((await send("social/start","POST",{provider},jar)).status,503);
   assert.match((await send("social/callback?code=test-code","GET",undefined,jar)).headers.get("location"),/social=unavailable$/);
   assert.equal(network,before,"Settings outage never exchanges OAuth token.");
   assert.equal((await send("me","GET",undefined,jar)).body.user.role,"guest");
   statusUnavailable=false;
 }
 const begun=await start(jar,"login","",provider);
 assert.equal(new URL(begun.body.url).searchParams.get("provider"),provider);
 assert.match((await send("social/callback?code=test-code","GET",undefined,jar)).headers.get("location"),/social=unverified$/);
 assert.equal((await send("me","GET",undefined,jar)).body.user.role,"guest");
 profile.identities[0].identity_data.email_verified=true;
 await start(jar,"login","",provider);
 assert.match((await send("social/callback?code=test-code","GET",undefined,jar)).headers.get("location"),/social=success$/);
 const verifiedMe=(await send("me","GET",undefined,jar)).body.user;
 assert.equal(verifiedMe.id,g.body.user.id);
 assert.equal(verifiedMe.socialProvider,provider);assert.match(verifiedMe.rememberedProfileKey,/^[a-f0-9]{64}$/);
 assert.notEqual(verifiedMe.rememberedProfileKey,me.body.user.rememberedProfileKey,"Different verified accounts must never share a remembered-profile key");
}
assert.equal(db.prepare("SELECT COUNT(*) n FROM auth_social_identities").get().n,8);
// Failed callbacks always return to Profile and never establish an account.
const failures=new Map([["test-ip","198.51.100.94"]]);
const fg=await send("guest/bootstrap","GET",undefined,failures);
const failureCount=db.prepare("SELECT COUNT(*) n FROM auth_social_identities").get().n;
async function checkFailure(query,result){
 const response=await send("social/callback"+query,"GET",undefined,failures);
 assert.equal(response.status,303);assert.equal(response.headers.get("location"),origin+"/tools/my-profile?social="+result);
 assert.equal((await send("me","GET",undefined,failures)).body.user.role,"guest");
 assert.equal((await send("me","GET",undefined,failures)).body.user.id,fg.body.user.id);
 assert.equal(db.prepare("SELECT COUNT(*) n FROM auth_social_identities").get().n,failureCount);
}
await checkFailure("?code=test-code","session");
await start(failures);await checkFailure("?error=access_denied","cancelled");
await start(failures);await checkFailure("?error=server_error","provider");
await start(failures);await checkFailure("","exchange");
await start(failures);tokenStatus=400;await checkFailure("?code=test-code","exchange");
await start(failures);tokenStatus=503;await checkFailure("?code=test-code","unavailable");
tokenStatus=200;
console.log("PASS 6 failure routes return to Profile; guest session remains unchanged; no identity provisioned.");
// Real exported Worker entry point, age gate enabled just as production.
// Provider calls remain fixture-only; no live user or identity is created.
const liveEnv={...env,ARYANZZ_PUBLIC_ORIGIN:origin,ASSETS:{fetch:async()=>new Response("<html>fixture</html>",{headers:{"content-type":"text/html"}})}};
let requestNumber=0;
async function entry(path,method="GET",body,jar){
 const headers={"cf-connecting-ip":"192.0.2."+(++requestNumber),cookie:[...jar].map(([k,v])=>k+"="+v).join("; ")};
 if(method==="POST")headers.origin=origin;
 if(body!==undefined)headers["content-type"]="application/json";
 // Cross-site top-level GET callback omits Origin as a real browser does.
 if(path.startsWith("/api/auth/social/callback")){headers["sec-fetch-mode"]="navigate";headers["sec-fetch-site"]="cross-site";headers["sec-fetch-dest"]="document";}
 const response=await worker.fetch(new Request(origin+path,{method,headers,...(body!==undefined?{body:JSON.stringify(body)}:{})}),liveEnv);
 for(const raw of response.headers.getSetCookie()){const [name,value]=raw.split(";")[0].split("=");if(value)jar.set(name,value);else jar.delete(name);}
 return {status:response.status,headers:response.headers,body:response.status===303?null:(response.headers.get("content-type")||"").includes("text/html")?await response.text():await response.json()};
}
const mobile=new Map();
assert.equal((await entry("/api/age/declare","POST",{age:21},mobile)).status,200);
assert.equal((await entry("/api/auth/config","GET",undefined,mobile)).status,200);
const mobileGuest=await entry("/api/auth/guest/bootstrap","GET",undefined,mobile);
assert.equal(mobileGuest.body.user.role,"guest");assert.equal(mobileGuest.body.user.age,21);
const started=await entry("/api/auth/social/start","POST",{provider:"google",intent:"login"},mobile);
assert.equal(started.status,200);
challenge=new URL(started.body.url).searchParams.get("code_challenge");
assert.match(started.headers.getSetCookie().find(c=>c.startsWith("__Host-aryanzz_social_flow=")),/Path=\/; HttpOnly; Secure; SameSite=Lax/);
assert.equal(mobile.get("__Host-aryanzz_social_flow"),mobile.get("aryanzz_social_flow"));
profile={id:"1d6ae4cb-f48a-4ca2-8a1c-8b71ca000021",email:"mobile-rotation@example.test",email_confirmed_at:"2026-12-27",identities:[{provider:"google",identity_data:{email:"mobile-rotation@example.test",email_verified:true,full_name:"Mobile QA"}}]};
const untouched=new Map(mobile),callsBefore=network,callback="/api/auth/social/callback?code=test-code";
const isolated=new Map(mobile);isolated.delete("aryanzz_social_flow");isolated.delete("__Host-aryanzz_social_flow");
const noFlow=await entry(callback,"GET",undefined,isolated);assert.equal(noFlow.status,303);assert.match(noFlow.headers.get("location"),/social=session$/);
const noAge=new Map(mobile);noAge.delete("__Host-aryanzz_eligibility");
const ageReturn=await entry(callback,"GET",undefined,noAge);
assert.equal(ageReturn.status,303);assert.equal(ageReturn.headers.get("location"),origin+"/tools/my-profile?social=age");
assert.equal(noAge.has("__Host-aryanzz_social_flow"),false);assert.equal(noAge.has("aryanzz_social_flow"),false);
const ageDocument=await entry("/tools/my-profile?social=age","GET",undefined,noAge);assert.equal(ageDocument.status,428);assert.match(ageDocument.headers.get("content-type"),/text\/html/);
assert(!ageDocument.body.includes("test-code"),"OAuth code must not appear in eligibility form.");
const underAge=new Map();assert.equal((await entry("/api/age/declare","POST",{age:16},underAge)).status,403);
const minorReturn=await entry(callback,"GET",undefined,underAge);assert.equal(minorReturn.status,303);assert.equal(minorReturn.headers.get("location"),origin+"/tools/my-profile?social=age");
const blockedDoc=await entry("/tools/my-profile?social=age","GET",undefined,underAge);assert.equal(blockedDoc.status,403);assert.match(blockedDoc.headers.get("content-type"),/text\/html/);
const conflict=new Map(mobile);conflict.set("aryanzz_social_flow","b".repeat(64));
assert.match((await entry(callback,"GET",undefined,conflict)).headers.get("location"),/social=session$/);
const noLock=new Map(mobile);noLock.delete("aryanzz_device_lock");
assert.match((await entry(callback,"GET",undefined,noLock)).headers.get("location"),/social=session$/);
const noSession=new Map(mobile);noSession.delete("aryanzz_session");
assert.match((await entry(callback,"GET",undefined,noSession)).headers.get("location"),/social=session$/);
const foreign=new Map();assert.equal((await entry("/api/age/declare","POST",{age:22},foreign)).status,200);
const otherGuest=await entry("/api/auth/guest/bootstrap","GET",undefined,foreign);
assert.notEqual(otherGuest.body.user.id,mobileGuest.body.user.id);
const stolen=new Map(mobile);stolen.set("aryanzz_session",foreign.get("aryanzz_session"));
assert.match((await entry(callback,"GET",undefined,stolen)).headers.get("location"),/social=session$/);
assert.equal(network,callsBefore,"No provider exchange before cookie/session and age validation.");
// A legitimate new session, issued for the same bound guest while external
// login is open, must not be mistaken for a stolen account.
const priorToken=mobile.get("aryanzz_session");mobile.delete("aryanzz_session");
const renewed=await entry("/api/auth/guest/bootstrap","GET",undefined,mobile);
assert.equal(renewed.body.user.id,mobileGuest.body.user.id);assert.notEqual(mobile.get("aryanzz_session"),priorToken);
// Android-style hand-off with only the host-scoped state cookie preserved.
mobile.delete("aryanzz_social_flow");
const returned=await entry(callback,"GET",undefined,mobile);
assert.equal(returned.status,303);assert.match(returned.headers.get("location"),/social=success$/);
assert.equal(mobile.has("__Host-aryanzz_social_flow"),false);
const logged=await entry("/api/auth/me","GET",undefined,mobile);
assert.equal(logged.body.user.id,mobileGuest.body.user.id);assert.equal(logged.body.user.role,"member");assert.equal(logged.body.user.age,21);
assert.match((await entry(callback,"GET",undefined,untouched)).headers.get("location"),/social=expired$/);
assert.equal(network,callsBefore+2);
assert.equal((await entry("/api/auth/me","GET",undefined,foreign)).body.user.role,"guest");
console.log("PASS actual exported Worker with age gate: Chrome cross-site GET, rotated same-guest session, host cookie only; rejects missing state/device/age/session, conflicting state, foreign account and replay.");
// Simultaneous redirects with the exact same valid state must not exchange
// the provider code twice. One claim succeeds, the other is rejected.
const concurrent=new Map([["test-ip","198.51.100.111"]]);
const concurrentGuest=await send("guest/bootstrap","GET",undefined,concurrent);
profile={id:"1d6ae4cb-f48a-4ca2-8a1c-8b71ca000022",email:"concurrent@example.test",email_confirmed_at:"2026-12-27",identities:[{provider:"google",identity_data:{email:"concurrent@example.test",email_verified:true,full_name:"Concurrent QA"}}]};
await start(concurrent);
const peer=new Map(concurrent),beforeConcurrent=network;
const concurrentResults=await Promise.all([
 send("social/callback?code=test-code","GET",undefined,concurrent),
 send("social/callback?code=test-code","GET",undefined,peer)
]);
assert.deepEqual(concurrentResults.map(r=>new URL(r.headers.get("location")).searchParams.get("social")).sort(),["expired","success"]);
assert.equal(network-beforeConcurrent,2,"Exactly one token + identity exchange");
const winner=concurrentResults[0].headers.get("location").endsWith("success")?concurrent:peer;
assert.equal((await send("me","GET",undefined,winner)).body.user.id,concurrentGuest.body.user.id);
assert.ok(cascadeConsumes>=10,"Successful parent deletions with provider cascades exercised");
console.log("PASS",cascadeConsumes,"cascade-backed claims and simultaneous callback single-use");
// Retry an interrupted connection to the same token endpoint at most once.
// Confirm an explicit code rejection and a redirect never trigger a retry.
const retryJar=new Map([["test-ip","198.51.100.112"]]);
const retryGuest=await send("guest/bootstrap","GET",undefined,retryJar);
profile={id:"1d6ae4cb-f48a-4ca2-8a1c-8b71ca000023",email:"retry@example.test",email_confirmed_at:"2026-12-27",identities:[{provider:"google",identity_data:{email:"retry@example.test",email_verified:true,full_name:"Retry QA"}}]};
await start(retryJar);
let before=network;tokenTransient=1;
assert.match((await send("social/callback?code=test-code","GET",undefined,retryJar)).headers.get("location"),/social=success$/);
assert.equal(network-before,3,"One failed connection, one token exchange, one verified identity request");
assert.equal((await send("me","GET",undefined,retryJar)).body.user.id,retryGuest.body.user.id);
const deniedJar=new Map([["test-ip","198.51.100.113"]]);await send("guest/bootstrap","GET",undefined,deniedJar);
await start(deniedJar);tokenTransient=2;before=network;
assert.match((await send("social/callback?code=test-code","GET",undefined,deniedJar)).headers.get("location"),/social=unavailable$/);assert.equal(network-before,2);
tokenTransient=0;await start(deniedJar);tokenStatus=400;before=network;
assert.match((await send("social/callback?code=test-code","GET",undefined,deniedJar)).headers.get("location"),/social=exchange$/);assert.equal(network-before,1);
await start(deniedJar);tokenStatus=302;before=network;
assert.match((await send("social/callback?code=test-code","GET",undefined,deniedJar)).headers.get("location"),/social=unavailable$/);assert.equal(network-before,1);
tokenStatus=200;
console.log("PASS bounded transport retry, explicit rejection, and redirect refusal.");
// Production regression 14:06 WIB: a real provider returns verified
// identity while a previously registered device is logged out. No guest
// session is expected; preserve the member and require its original password.
const oldDevice=new Map([["test-ip","198.51.100.121"]]);
const oldGuest=await send("guest/bootstrap","GET",undefined,oldDevice);
const oldPassword="ExistingMember!2026";
const oldClaim=await send("guest/claim","POST",{fullName:"Existing Member QA",username:"qa.linkmember",password:oldPassword,passwordConfirm:oldPassword},oldDevice);
assert.equal(oldClaim.status,200);
const oldId=oldGuest.body.user.id;
// Historical paid/expired receipts preserve the original membership ID.
paymentFixture.set("orders:"+oldId,[{id:"paid-fixture",status:"paid",paidAt:Date.now()-86400000}]);
await send("logout","POST",{},oldDevice);
assert.equal((await send("guest/bootstrap","GET",undefined,oldDevice)).body.code,"ACCOUNT_LOGIN_REQUIRED");
profile={id:"1d6ae4cb-f48a-4ca2-8a1c-8b71ca000031",email:"member-link@example.test",email_confirmed_at:"2026-12-27",identities:[{provider:"google",identity_data:{email:"member-link@example.test",email_verified:true,full_name:"Existing Member QA"}}]};
await start(oldDevice);
const beforeLink=db.prepare("SELECT COUNT(*) n FROM auth_social_identities").get().n;
const pending=await send("social/callback?code=test-code","GET",undefined,oldDevice);
assert.match(pending.headers.get("location"),/social=link_required$/);
assert.ok(oldDevice.get("__Host-aryanzz_social_link"));
assert.equal((await send("me","GET",undefined,oldDevice)).status,401,"Provider verification alone does not authenticate the old member");
assert.equal(db.prepare("SELECT COUNT(*) n FROM auth_social_identities").get().n,beforeLink);
const replayTicket=new Map(oldDevice),alien=new Map([["test-ip","198.51.100.122"]]);
await send("guest/bootstrap","GET",undefined,alien);alien.set("__Host-aryanzz_social_link",oldDevice.get("__Host-aryanzz_social_link"));
const stolenTicket=await send("login","POST",{password:oldPassword,linkSocial:true},alien);
assert.equal(stolenTicket.status,409,"Even a stolen ticket and password cannot link from another device");
assert.equal((await send("login","POST",{password:"Incorrect!123",linkSocial:true},oldDevice)).status,401);
const attached=await send("login","POST",{password:oldPassword,linkSocial:true},oldDevice);
assert.equal(attached.status,200,JSON.stringify(attached.body));assert.equal(attached.body.user.id,oldId);assert.equal(attached.body.linkedSocial,true);
assert.equal(oldDevice.has("__Host-aryanzz_social_link"),false);
assert.equal((await send("me","GET",undefined,oldDevice)).body.user.id,oldId);
assert.equal(db.prepare("SELECT COUNT(*) n FROM auth_social_identities").get().n,beforeLink+1);
assert.equal((await send("login","POST",{password:oldPassword,linkSocial:true},replayTicket)).status,409,"Link ticket is single-use");
await send("logout","POST",{},oldDevice);
await start(oldDevice);
assert.match((await send("social/callback?code=test-code","GET",undefined,oldDevice)).headers.get("location"),/social=success$/);
assert.equal((await send("me","GET",undefined,oldDevice)).body.user.id,oldId);
await send("logout","POST",{},oldDevice);
for(const provider of ["github","discord"]){
 profile.identities=[{provider,identity_data:{email:profile.email,email_verified:true}}];
 await start(oldDevice,"login","",provider);
 assert.match((await send("social/callback?code=test-code","GET",undefined,oldDevice)).headers.get("location"),/social=success$/);
 assert.equal((await send("me","GET",undefined,oldDevice)).body.user.id,oldId);
 await send("logout","POST",{},oldDevice);
}
console.log("PASS logged-out old member OAuth: one password confirmation, same ID, stale/stolen ticket rejected, Google/GitHub/Discord same verified subject.");
// A guest with the exact original HttpOnly device lock, but no session at
// start, can recover only its own guest identity rather than create another.
const guestOnly=new Map([["test-ip","198.51.100.126"]]);
const guestOnlyId=(await send("guest/bootstrap","GET",undefined,guestOnly)).body.user.id;
guestOnly.delete("aryanzz_session");
profile={id:"1d6ae4cb-f48a-4ca2-8a1c-8b71ca000032",email:"recover-guest@example.test",email_confirmed_at:"2026-12-27",identities:[{provider:"google",identity_data:{email:"recover-guest@example.test",email_verified:true,full_name:"Guest Recovery QA"}}]};
await start(guestOnly);
assert.match((await send("social/callback?code=test-code","GET",undefined,guestOnly)).headers.get("location"),/social=success$/);
assert.equal((await send("me","GET",undefined,guestOnly)).body.user.id,guestOnlyId);
console.log("PASS exact-device guest recovery without session; no duplicate account.");
// A new signup on an existing member browser preserves its former account,
// links both account slots for moderation, and supports verified switches.
const oldLock=oldDevice.get("aryanzz_device_lock");
const refusedNew=await send("guest/new","POST",{confirm:false},oldDevice);assert.equal(refusedNew.status,400);
const newGuest=await send("guest/new","POST",{confirm:true},oldDevice);assert.equal(newGuest.status,200,JSON.stringify(newGuest.body));assert.notEqual(newGuest.body.user.id,oldId);assert.notEqual(oldDevice.get("aryanzz_device_lock"),oldLock);
const secondPassword="SecondMember!2026";
const newMember=await send("guest/claim","POST",{fullName:"Second Member QA",username:"qa.secondmember",password:secondPassword,passwordConfirm:secondPassword},oldDevice);
assert.equal(newMember.status,200,JSON.stringify(newMember.body));const newId=newMember.body.user.id;
assert.equal(db.prepare("SELECT role FROM auth_users WHERE id=?").get(oldId).role,"member");
await send("logout","POST",{},oldDevice);
profile={id:"1d6ae4cb-f48a-4ca2-8a1c-8b71ca000031",email:"member-link@example.test",email_confirmed_at:"2026-12-27",identities:[{provider:"google",identity_data:{email:"member-link@example.test",email_verified:true,full_name:"Existing Member QA"}}]};
await start(oldDevice);
assert.match((await send("social/callback?code=test-code","GET",undefined,oldDevice)).headers.get("location"),/social=success$/);
assert.equal((await send("me","GET",undefined,oldDevice)).body.user.id,oldId);
await send("logout","POST",{},oldDevice);
const switched=await send("login","POST",{identifier:"qa.secondmember",password:secondPassword},oldDevice);
assert.equal(switched.status,200,JSON.stringify(switched.body));assert.equal(switched.body.user.id,newId);
assert.equal((await send("me","GET",undefined,oldDevice)).body.user.id,newId);
assert.equal(db.prepare("SELECT role FROM auth_users WHERE id=?").get(oldId).role,"member");
db.prepare("INSERT INTO auth_user_bans(user_id,reason,banned_by,created_at) VALUES(?,?,?,?)").run(oldId,"fixture","qa",Date.now());
const moderation=await moderationGate(new Request(origin+"/api/auth/me",{headers:{cookie:[...oldDevice].map(([k,v])=>k+"="+v).join("; ")}}),env);
assert.equal(moderation.status,403,"Rotating browser slots cannot evade an account-lineage ban.");
db.prepare("DELETE FROM auth_user_bans WHERE user_id=?").run(oldId);
console.log("PASS new-account explicit signup, old member retained, verified OAuth/password switches, shared moderation lineage.");
// Direct social sign-in on a logged-out *free* legacy device: no password
// screen, no overwritten legacy account, no transferred membership.
for(const [provider,n] of [["google",41],["github",42],["discord",43]]){
  const jar=new Map([["test-ip","198.51.100."+(n+120)]]);
  const g=await send("guest/bootstrap","GET",undefined,jar);
  const password="FreeLegacyPassword!2026";
  const claim=await send("guest/claim","POST",{fullName:"Free legacy "+n,username:"legacy.free."+n,password,passwordConfirm:password},jar);
  assert.equal(claim.status,200,JSON.stringify(claim.body));
  const oldId=claim.body.user.id;
  const oldDeviceCookie=jar.get("aryanzz_device_lock");
  const email=provider+"-legacy-collision@example.test";
  // Reproduce old accounts with a normal registered email address.
  db.prepare("UPDATE auth_users SET email=? WHERE id=?").run(email,oldId);
  const oldRow=db.prepare("SELECT email,password_hash,password_salt,role FROM auth_users WHERE id=?").get(oldId);
  paymentFixture.set("orders:"+oldId,[{id:"unpaid-cancelled",status:"cancelled",paidAt:null}]);
  await send("logout","POST",{},jar);
  profile={id:"1d6ae4cb-f48a-4ca2-8a1c-8b71ca0000"+n,email,email_confirmed_at:"2026-12-27",identities:[{provider,identity_data:{email,email_verified:true,full_name:"Social "+provider}}]};
  await start(jar,"login","",provider);
  const callback=await send("social/callback?code=test-code","GET",undefined,jar);
  assert.match(callback.headers.get("location"),/social=success$/);
  assert.equal(jar.has("__Host-aryanzz_social_link"),false);
  const authenticated=await send("me","GET",undefined,jar);
  assert.equal(authenticated.status,200);assert.equal(authenticated.body.user.fullName,"Social "+provider);
  const newId=authenticated.body.user.id;assert.notEqual(newId,oldId);
  assert.equal(authenticated.body.user.email,email,"Verified provider address shown in profile");
  const internalAlias=db.prepare("SELECT email FROM auth_users WHERE id=?").get(newId).email;
  assert.match(internalAlias,/@guest\.aryanzz\.invalid$/,"Separate internal login address, never merge by email");
  // A social-only synthetic address isn't a legacy password credential.
  // A persistent browser lock or trusted device must not bypass provider proof.
  const resetFixture={identifier:newId,email:internalAlias,token:"c".repeat(64),password:"MustNotSet!2026",passwordConfirm:"MustNotSet!2026"};
  for(const path of ["reset/id/start","reset/id/verify","reset/device/start","reset/device/verify","reset/start"]){
    const blocked=await send(path,"POST",resetFixture,jar);
    assert.equal(blocked.status,403,path+" cannot reset a social-only alias");
  }
  assert.deepEqual(db.prepare("SELECT email,password_hash,password_salt,role FROM auth_users WHERE id=?").get(oldId),oldRow);
  assert.notEqual(jar.get("aryanzz_device_lock"),oldDeviceCookie);
  assert.equal(paymentFixture.has("orders:"+newId),false);
  await send("logout","POST",{},jar);
  await start(jar,"login","",provider);
  assert.match((await send("social/callback?code=test-code","GET",undefined,jar)).headers.get("location"),/social=success$/);
  assert.equal((await send("me","GET",undefined,jar)).body.user.id,newId);
}
const unavailableJar=new Map([["test-ip","198.51.100.170"]]);
await send("guest/bootstrap","GET",undefined,unavailableJar);
const unavailableMember=await send("guest/claim","POST",{fullName:"Legacy outage",username:"legacy.outage.2026",password:"OutageLegacy!2026",passwordConfirm:"OutageLegacy!2026"},unavailableJar);
assert.equal(unavailableMember.status,200);
const unavailableLock=unavailableJar.get("aryanzz_device_lock");
await send("logout","POST",{},unavailableJar);
profile={id:"1d6ae4cb-f48a-4ca2-8a1c-8b71ca000051",email:"unknown-membership@example.test",email_confirmed_at:"2026-12-27",identities:[{provider:"google",identity_data:{email:"unknown-membership@example.test",email_verified:true,full_name:"Outage User"}}]};
paymentUnavailable=true;
const countBeforeUnavailable=db.prepare("SELECT COUNT(*) n FROM auth_users").get().n;
await start(unavailableJar);
assert.match((await send("social/callback?code=test-code","GET",undefined,unavailableJar)).headers.get("location"),/social=unavailable$/);
assert.equal(db.prepare("SELECT COUNT(*) n FROM auth_users").get().n,countBeforeUnavailable);
assert.equal(unavailableJar.get("aryanzz_device_lock"),unavailableLock);
assert.equal(unavailableJar.has("__Host-aryanzz_social_link"),false);
paymentUnavailable=false;
const legacyD1=unavailableMember.body.user.id;
db.prepare("INSERT INTO membership_orders(id,user_id,plan_id,amount,status,created_at,paid_at) VALUES(?,?,?,?,?,?,?)").run("paid-legacy-D1",legacyD1,"pro",1000,"paid",Date.now()-50000,Date.now()-40000);
await start(unavailableJar);
assert.match((await send("social/callback?code=test-code","GET",undefined,unavailableJar)).headers.get("location"),/social=link_required$/);
assert.ok(unavailableJar.get("__Host-aryanzz_social_link"));
console.log("PASS direct Google/GitHub/Discord on free legacy browsers, verified email collision without merge, paid D1 or DO recovery only, unavailable status fail-closed.");
const liveFree=new Map();
assert.equal((await entry("/api/age/declare","POST",{age:20},liveFree)).status,200);
const freeBefore=await entry("/api/auth/guest/bootstrap","GET",undefined,liveFree);
const freeClaim=await entry("/api/auth/guest/claim","POST",{fullName:"Full worker free legacy",username:"worker.freelegacy",password:"FullWorker!1234",passwordConfirm:"FullWorker!1234"},liveFree);
assert.equal(freeClaim.status,200,JSON.stringify(freeClaim.body));
await entry("/api/auth/logout","POST",{},liveFree);
profile={id:"1d6ae4cb-f48a-4ca2-8a1c-8b71ca000052",email:"full-worker-free@example.test",email_confirmed_at:"2026-12-27",identities:[{provider:"discord",identity_data:{email:"full-worker-free@example.test",email_verified:true,full_name:"Worker Free Social"}}]};
const fullStart=await entry("/api/auth/social/start","POST",{provider:"discord",intent:"login"},liveFree);
assert.equal(fullStart.status,200,JSON.stringify(fullStart.body));challenge=new URL(fullStart.body.url).searchParams.get("code_challenge");
const fullCallback=await entry("/api/auth/social/callback?code=test-code","GET",undefined,liveFree);
assert.match(fullCallback.headers.get("location"),/social=success$/);
const fullMember=await entry("/api/auth/me","GET",undefined,liveFree);
assert.equal(fullMember.status,200);assert.notEqual(fullMember.body.user.id,freeClaim.body.user.id);assert.equal(fullMember.body.user.age,20);
assert.equal(fullMember.body.user.fullName,"Worker Free Social");
assert.equal(fullMember.body.user.email,"full-worker-free@example.test");
const publicProbe=await entry("/api/membership/__aryanzz-oauth-legacy-paid","POST",{userId:fullMember.body.user.id,deviceHash:"a".repeat(64)},liveFree);
assert.equal(publicProbe.status,404);assert.equal(Object.hasOwn(publicProbe.body,"paid"),false,"No public membership-status probing.");

console.log("PASS actual Worker entry point with age cookie: social-first free legacy callback returned a verified, distinct member session.");


// Independent fresh lineage: original account plus three different verified
// member identities (password, Google, Discord). Cancelled or invalid
// attempts, repeated login to existing account, and old cookies don't
// consume another additional identity. No real credentials/providers.
const switchJar=new Map([["test-ip","198.51.100.181"]]);
const originalGuest=await send("guest/bootstrap","GET",undefined,switchJar);
assert.equal(originalGuest.status,200);
const originalClaim=await send("guest/claim","POST",{fullName:"Switch Original",username:"switch.original",password:"SwitchOriginal!2026",passwordConfirm:"SwitchOriginal!2026"},switchJar);
assert.equal(originalClaim.status,200);
const originalId=originalClaim.body.user.id,originalCookies=new Map(switchJar);
const extraJar=new Map([["test-ip","198.51.100.182"]]);
await send("guest/bootstrap","GET",undefined,extraJar);
const extraClaim=await send("guest/claim","POST",{fullName:"Switch Extra",username:"switch.extra",password:"SwitchExtra!2026",passwordConfirm:"SwitchExtra!2026"},extraJar);
assert.equal(extraClaim.status,200);
const extraId=extraClaim.body.user.id;
const wrong=await send("login","POST",{identifier:"switch.extra",password:"WrongPassword!2026"},switchJar);assert.equal(wrong.status,401);
const switchedPassword=await send("login","POST",{identifier:"switch.extra",password:"SwitchExtra!2026"},switchJar);assert.equal(switchedPassword.status,200,JSON.stringify(switchedPassword.body));assert.equal(switchedPassword.body.user.id,extraId);
const quotaRoot=db.prepare("SELECT root_hash FROM auth_device_slot_lineage WHERE slot_hash IN (SELECT lock_hash FROM auth_device_lock_accounts WHERE user_id=?)").all(originalId)[0].root_hash;
const used=()=>db.prepare("SELECT charged n FROM auth_switch_counters WHERE root_hash=?").get(quotaRoot).n;
assert.equal(used(),1);
for(const [provider,id] of [["google","61"],["discord","62"]]){
 const email="switch-"+id+"@example.test";
 profile={id:"1d6ae4cb-f48a-4ca2-8a1c-8b71ca0000"+id,email,email_confirmed_at:"2026-12-27",identities:[{provider,identity_data:{email,email_verified:true,full_name:"Switch "+provider}}]};
 await start(switchJar,"login","",provider);assert.match((await send("social/callback?code=test-code","GET",undefined,switchJar)).headers.get("location"),/social=success$/);
}
assert.equal(used(),3);
// A fourth existing account on a separate browser remains legitimate; it
// is the new authorization on the exhausted lineage that must be rejected.
const otherBrowser=new Map([["test-ip","198.51.100.183"]]);
assert.equal((await send("guest/bootstrap","GET",undefined,otherBrowser)).status,200);
const outsider=await send("guest/claim","POST",{fullName:"Switch Other",username:"switch.other",password:"SwitchOther!2026",passwordConfirm:"SwitchOther!2026"},otherBrowser);
assert.equal(outsider.status,200);
const deniedOther=await send("login","POST",{identifier:"switch.other",password:"SwitchOther!2026"},switchJar);
assert.equal(deniedOther.status,409);assert.equal(deniedOther.body.code,"DEVICE_ACCOUNT_SWITCH_LIMIT");
assert.equal((await send("me","GET",undefined,otherBrowser)).body.user.id,outsider.body.user.id);
assert.throws(()=>db.prepare("INSERT INTO auth_switch_members(root_hash,user_id,charged) VALUES(?,?,1)").run(quotaRoot,outsider.body.user.id),/DEVICE_ACCOUNT_SWITCH_LIMIT/,"Database trigger independently blocks racing authorizations after the final slot.");
assert.equal(used(),3);
const usersBefore=db.prepare("SELECT COUNT(*) n FROM auth_users").get().n;
const blocked=await send("guest/new","POST",{confirm:true},switchJar);assert.equal(blocked.status,409);assert.equal(blocked.body.code,"DEVICE_ACCOUNT_SWITCH_LIMIT");
assert.equal(db.prepare("SELECT COUNT(*) n FROM auth_users").get().n,usersBefore);
const oldBlocked=await send("guest/new","POST",{confirm:true},originalCookies);assert.equal(oldBlocked.status,409);
profile={id:"1d6ae4cb-f48a-4ca2-8a1c-8b71ca000063",email:"blocked-new@example.test",email_confirmed_at:"2026-12-27",identities:[{provider:"google",identity_data:{email:"blocked-new@example.test",email_verified:true,full_name:"Blocked new"}}]};
await start(switchJar,"login","","google");assert.match((await send("social/callback?code=test-code","GET",undefined,switchJar)).headers.get("location"),/social=switch_limit$/);
assert.equal(db.prepare("SELECT COUNT(*) n FROM auth_users").get().n,usersBefore);
const restored=await send("login","POST",{identifier:"switch.original",password:"SwitchOriginal!2026"},switchJar);
assert.equal(restored.status,200,JSON.stringify(restored.body));assert.equal(restored.body.user.id,originalId);assert.equal(used(),3);
await send("logout","POST",{},switchJar);
const relogin=await send("login","POST",{identifier:"switch.original",password:"SwitchOriginal!2026"},switchJar);assert.equal(relogin.status,200);assert.equal(used(),3);
assert.equal(db.prepare("SELECT role FROM auth_users WHERE id=?").get(extraId).role,"member");
console.log("PASS lifetime recognized-browser lineage: first account plus 3 new verified identities, stale-cookie guard, no new guest at cap, known account recovery and same-account login preserved.");
// A genuine self-delete must remove all account-linked records but not
// restore the browser's exhausted quota. Simulate an existing 8894 schema
// on the first delete after upgrade (surviving ledger is the source).
const knownCharged=await send("login","POST",{identifier:"switch.extra",password:"SwitchExtra!2026"},switchJar);
assert.equal(knownCharged.status,200,JSON.stringify(knownCharged.body));
assert.equal(knownCharged.body.user.id,extraId);
assert.equal(used(),3);
db.exec("DROP TRIGGER auth_switch_counter_charge; DROP TABLE auth_switch_counters;");
const oldNamespace=env.MEMBERSHIP_STORE;
env.MEMBERSHIP_STORE={idFromName:name=>name,get:()=>({fetch:async req=>{
 assert.equal(new URL(req.url).pathname,"/api/membership/account/delete-self");
 return Response.json({ok:true});
}})};
const deletion=await send("account/delete/prepare","POST",{},switchJar);
assert.equal(deletion.status,200);
assert.match(deletion.body.notice,/tanpa ID akun/);
db.prepare("UPDATE auth_self_delete_challenges SET created_at=? WHERE user_id=?").run(Date.now()-6000,extraId);
const removed=await send("account/delete/confirm","POST",{challenge:deletion.body.challenge},switchJar);
env.MEMBERSHIP_STORE=oldNamespace;
assert.equal(removed.status,200,JSON.stringify(removed.body));assert.equal(removed.body.deleted,true);
assert.equal(db.prepare("SELECT id FROM auth_users WHERE id=?").get(extraId),undefined);
assert.equal(db.prepare("SELECT COUNT(*) n FROM auth_switch_members WHERE user_id=?").get(extraId).n,0);
assert.equal(used(),3,"Migration backfilled charged count before deleting member mapping");
assert.equal(db.prepare("SELECT COALESCE(SUM(charged),0) n FROM auth_switch_members WHERE root_hash=?").get(quotaRoot).n,2);
const deletedSlotDenied=await send("guest/new","POST",{confirm:true},switchJar);
assert.equal(deletedSlotDenied.status,409);assert.equal(deletedSlotDenied.body.code,"DEVICE_ACCOUNT_SWITCH_LIMIT");
assert.equal((await send("guest/bootstrap","GET",undefined,switchJar)).status,200);
const replacementDenied=await send("guest/claim","POST",{fullName:"Replacement",username:"replacement.denied",password:"Replacement!2026",passwordConfirm:"Replacement!2026"},switchJar);
assert.equal(replacementDenied.status,409);assert.equal(replacementDenied.body.code,"DEVICE_ACCOUNT_SWITCH_LIMIT");
assert.equal((await send("guest/new","POST",{confirm:true},originalCookies)).status,409);
assert.equal((await send("me","GET",undefined,originalCookies)).body.user.id,originalId,"Known old member sessions retained");
assert.equal(used(),3);
db.prepare("DELETE FROM auth_switch_members WHERE root_hash=?").run(quotaRoot);
assert.equal(used(),3,"Even if every account association disappears, quota remains monotonic");
assert.equal((await send("guest/new","POST",{confirm:true},switchJar)).status,409);
assert.deepEqual(db.prepare("PRAGMA table_info(auth_switch_counters)").all().map(x=>x.name),["root_hash","charged","started"],"Retained counter contains no member identifier");
console.log("PASS pre-existing ledger migration on actual self-delete, personal mapping erased, cap survives all mapping deletion and old/new guest cookies.");
statusUnavailable=true;handler=(await import("../src/auth.js?settings-outage")).handleAuthRequest;
const outage=await send("config","GET",undefined,new Map());assert.deepEqual(outage.body.socialProviders,{google:true,github:true,facebook:false,discord:false,azure:false,gitlab:false,twitch:false,bitbucket:false});
console.log("PASS settings outage retains only explicitly verified Google and GitHub.");
console.log("PASS GitLab, Twitch and Bitbucket remain unavailable until active; reject unverified identities, preserve guest IDs with verified identities, and remain disabled on settings outage.");
console.log("PASS Discord and Microsoft mock OAuth with verified email, requested scopes, and distinct original guest accounts.");
console.log("PASS GitHub and Facebook mocked provider activation, provider binding, same-subject cross-provider login and independent accounts.");
console.log("PASS Google PKCE mocked provider: verified signup, original guest ID, replay/cross-device rejection, account collision, second-device login, password-confirmed legacy linking and separate account IDs.");
