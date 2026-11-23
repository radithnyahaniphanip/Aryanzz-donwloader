import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {handleAuthRequest} from "../src/auth.js";

const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
const client=readFileSync(new URL("../public/auth-gate.js",import.meta.url),"utf8");
const server=readFileSync(new URL("../src/auth.js",import.meta.url),"utf8");
const css=readFileSync(new URL("../public/auth-gate.css",import.meta.url),"utf8");
new Function(client);
assert.ok(html.includes('id="aryLoginCaptchaPanel"')&&html.includes('id="aryLoginCaptcha"'),
 "The challenge must live inside the Login form");
assert.ok(client.includes("script.dataset.aryanzzTurnstile")&&client.includes("if(!turnstileReady()||gate?.hidden"),
 "CAPTCHA script must load lazily only for a visible login form");
assert.ok(client.includes("turnstileToken:loginCaptchaToken"),"One-use CAPTCHA token must accompany password login");
assert.ok(client.includes("resetLoginChallenge()"),"Solved tokens must be reset after login attempts");
assert.ok(css.includes("#aryLoginCaptcha iframe"),"Mobile widget needs responsive layout");
assert.ok(client.includes('retry:"never"')&&client.includes('turnstileFailureMessage(code')===false,
 "Turnstile must never endlessly retry a failed challenge");
assert.ok(client.includes('turnstileFailureMessage(loginCaptchaErrorCode)')&&client.includes('loginCaptchaErrorCode='),
 "Turnstile error code must be visible for diagnosing domain mismatch vs iframe network failure");
assert.ok(client.includes('resetLoginChallenge(true)')&&client.includes('window.turnstile.remove(loginCaptchaWidgetId)'),
 "Manual retry must recreate a failed widget instead of resetting a stuck iframe");
assert.ok(html.includes('id="aryLoginCaptchaHelp"')&&html.includes('id="aryLoginCaptchaRetry"'),
 "Affected Android visitors must receive direct recovery controls");
assert.ok(client.includes('if(code==="110200")')&&client.includes('if(code==="200500")'),
 "Provide distinct diagnostics for unapproved hostname and blocked iframe");
assert.ok(server.includes("turnstile/v0/siteverify")&&server.includes('result?.action!=="aryanzz_login"'),
 "Backend must verify Siteverify result, required action and hostname");
let lookups=0,siteverifyCalls=0,mode="invalid";
const env={
 AUTH_DB:{prepare(sql){if(String(sql).includes("FROM auth_users WHERE email="))lookups++;return {bind(){return {first:async()=>null}}};}},
 AUTH_SESSION_SECRET:"s".repeat(48),
 AUTH_TURNSTILE_SITE_KEY:"0x4AAAAAAF3YBaqlVpejw9CO",
 TURNSTILE_SECRET_KEY:"private-qa-secret-only"
};
const originalFetch=globalThis.fetch;
globalThis.fetch=async(url,options)=>{
 assert.equal(String(url),"https://challenges.cloudflare.com/turnstile/v0/siteverify");
 assert.equal(options.method,"POST");
 const body=new URLSearchParams(options.body);
 assert.equal(body.get("secret"),env.TURNSTILE_SECRET_KEY);
 assert.equal(body.get("response"),"test-human-token");
 siteverifyCalls++;
 if(mode==="outage")throw new Error("Network unavailable");
 const result={success:mode!=="invalid",hostname:mode==="foreign"?"evil.example":"aryanzz.test",action:"aryanzz_login"};
 return new Response(JSON.stringify(result),{status:200,headers:{"content-type":"application/json"}});
};
let number=1;
async function login(token,settings=env){
 const request=new Request("https://aryanzz.test/api/auth/login",{
  method:"POST",headers:{"content-type":"application/json","cf-connecting-ip":"198.51.100."+number++},
  body:JSON.stringify({identifier:"ARY-QATEST2026",password:"TestLoginPassword!",deviceHash:"a".repeat(64),turnstileToken:token})
 });
 const res=await handleAuthRequest(request,settings);
 return {status:res.status,data:await res.json()};
}
try{
 const noToken=await login("");
 assert.equal(noToken.status,403);
 assert.equal(noToken.data.code,"LOGIN_CAPTCHA_REQUIRED");
 assert.equal(siteverifyCalls,0,"Missing token must not contact provider");
 assert.equal(lookups,0,"Missing token must not query users");
 mode="invalid";
 const rejected=await login("test-human-token");
 assert.equal(rejected.status,403);
 assert.equal(rejected.data.code,"LOGIN_CAPTCHA_INVALID");
 assert.equal(lookups,0,"Invalid token must not query users");
 mode="foreign";
 assert.equal((await login("test-human-token")).data.code,"LOGIN_CAPTCHA_INVALID",
  "A token for another host must not log into ARYANZZ");
 mode="ok";
 const accepted=await login("test-human-token");
 assert.equal(accepted.status,404,"Valid challenge proceeds to normal user lookup");
 assert.equal(accepted.data.code,"ACCOUNT_NOT_FOUND");
 assert.ok(lookups>0,"Account lookup must happen only after a valid challenge");
 mode="outage";
 const unavailable=await login("test-human-token");
 assert.equal(unavailable.status,503,"Provider outage must fail closed");
 assert.equal(unavailable.data.code,"LOGIN_CAPTCHA_UNAVAILABLE");
 const noConfig=await login("",{...env,TURNSTILE_SECRET_KEY:"",AUTH_TURNSTILE_SITE_KEY:""});
 assert.equal(noConfig.status,404,"Existing logins work if Turnstile was never configured");
 console.log("PASS Turnstile Login: lazy mobile widget, missing/invalid/foreign token rejected, valid continues, outage fail-closed.");
}finally{globalThis.fetch=originalFetch;}
