import assert from "node:assert/strict";
import fs from "node:fs";
import { handleAuthRequest } from "../src/auth.js";

const backend=fs.readFileSync(new URL("../src/auth.js",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../migrations/0001_auth.sql",import.meta.url),"utf8");
const deviceMigration=fs.readFileSync(new URL("../migrations/0002_trusted_devices.sql",import.meta.url),"utf8");
const moderationMigration=fs.readFileSync(new URL("../migrations/0003_account_moderation.sql",import.meta.url),"utf8");
const emailProviderSource=fs.readFileSync(new URL("../src/auth-email-provider.js",import.meta.url),"utf8");
assert.ok(emailProviderSource.includes("transmission.mailtarget.co/v1/layang/transmissions")&&emailProviderSource.includes("api.resend.com/emails"),"Email codes must be sent by Mailtarget or configured fallback");
assert.ok(backend.includes("turnstile/v0/siteverify")&&backend.includes("validateLoginTurnstile(request,env,b?.turnstileToken)"),"Server login must verify Turnstile tokens with Cloudflare");
assert.ok(backend.includes('limited(request, "login", 6, 600000)'),"Login must remain rate-limited");
assert.ok(backend.includes("PBKDF2"),"Passwords must be hashed");
assert.ok(backend.includes("HttpOnly; Secure; SameSite=Lax"),"Sessions must use secure HttpOnly cookies");
assert.ok(backend.includes("Number(row.attempts) >= 5"),"OTP attempts must be bounded");
for(const table of ["auth_users","auth_verifications","auth_sessions"])assert.ok(migration.includes("CREATE TABLE IF NOT EXISTS "+table));
assert.ok(backend.includes("auth_trusted_devices")&&deviceMigration.includes("CREATE TABLE IF NOT EXISTS auth_trusted_devices"),"Trusted devices must be stored server-side");
assert.ok(backend.includes("startDeviceReset")&&backend.includes("verifyDeviceReset"),"Password reset must use a trusted-device flow without email OTP");
assert.ok(backend.includes("rememberTrustedDevice")&&backend.includes("deviceHash"),"Registration and login must register the current device");
assert.ok(backend.includes("auth_user_bans")&&backend.includes("auth_banned_devices")&&moderationMigration.includes("CREATE TABLE IF NOT EXISTS auth_user_bans")&&moderationMigration.includes("CREATE TABLE IF NOT EXISTS auth_banned_devices"),"Permanent account and device bans must be stored server-side");
assert.ok(backend.includes("DEVICE_BANNED")&&backend.includes("ACCOUNT_BANNED"),"Banned users and their known devices must be denied");
assert.ok(backend.includes("/api/auth/admin/ban")&&backend.includes("adminModerate"),"Only authenticated owner/admin sessions can moderate accounts");
assert.ok(backend.includes("WHERE email=?1 COLLATE NOCASE OR id=?2 COLLATE NOCASE"),"Online login must accept email or account ID");
assert.ok(!backend.includes("PUBLIC_LOGIN_DISABLED")&&!backend.includes("adminAllowed=user.id"),"Regular verified accounts must be allowed to log in; admin privileges remain separately protected");
assert.ok(backend.includes("AUTH_PUBLIC_ACCOUNTS_ENABLED")&&backend.includes("registrationAllowed"),"Public registration must have an explicit server-side kill switch");
const wrangler=fs.readFileSync(new URL("../wrangler.toml",import.meta.url),"utf8");
assert.match(wrangler,/AUTH_PUBLIC_ACCOUNTS_ENABLED\s*=\s*"true"/,"Public self-service registration must be explicitly enabled in the Worker configuration");

const missingConfig=await handleAuthRequest(new Request("https://aryanzz.example/api/auth/config"),{});
assert.equal(missingConfig.status,200);
const missingBody=await missingConfig.json();
assert.equal(missingBody.ready,false,"Auth must fail closed until service configuration exists");
assert.ok(missingBody.missing.includes("Cloudflare D1 (AUTH_DB)"),"Config should report a missing D1 binding without exposing secrets");
assert.equal(missingBody.registrationReady,false);
const unavailable=await handleAuthRequest(new Request("https://aryanzz.example/api/auth/register/start",{
  method:"POST",headers:{"content-type":"application/json"},
  body:JSON.stringify({email:"person@gmail.com",password:"StrongPassword!123",passwordConfirm:"StrongPassword!123"})
}),{});
assert.equal(unavailable.status,503);
assert.equal((await unavailable.json()).code,"AUTH_NOT_CONFIGURED");

const requiredAuthTables=["auth_users","auth_sessions","auth_verifications","auth_trusted_devices","auth_user_bans","auth_banned_devices","auth_device_accounts","auth_moderation_events","auth_device_lock_accounts"];
const mockMigratedDB={prepare(){return {all:async()=>({results:requiredAuthTables.map(name=>({name}))})}}};
const readyEnv={
  AUTH_DB:mockMigratedDB,
  AUTH_SESSION_SECRET:"s".repeat(40)
};
const loginReady=await handleAuthRequest(new Request("https://aryanzz.example/api/auth/config"),readyEnv);
const loginBody=await loginReady.json();
assert.equal(loginBody.loginReady,true,"D1 and session secret should enable server login");
assert.equal(loginBody.schemaReady,true,"Login must inspect existing migration tables rather than the D1 binding alone");
assert.deepEqual(loginBody.missingTables,[]);
const missingTablesEnv={...readyEnv,AUTH_DB:{prepare(){return {all:async()=>({results:[{name:"auth_users"}]})}}}};
const schemaMissingResponse=await handleAuthRequest(new Request("https://aryanzz.example/api/auth/config"),missingTablesEnv);
const schemaMissingBody=await schemaMissingResponse.json();
assert.equal(schemaMissingBody.loginReady,false,"D1 binding without required tables must not be reported as working login");
assert.equal(schemaMissingBody.schemaReady,false);
assert.ok(schemaMissingBody.missingLogin.includes("AUTH_DB_MIGRATIONS"));
assert.ok(schemaMissingBody.missingTables.includes("auth_device_lock_accounts"));

assert.equal(loginBody.registrationReady,true,"Server-backed ID/password registration must not require an email sender");
assert.equal(loginBody.registrationEnabled,true);
assert.equal(loginBody.publicEmailRegistrationReady,false,"Email OTP signup must not be advertised");
assert.equal(loginBody.phoneOtpReady,false,"SMS OTP signup must not be advertised");
assert.equal(loginBody.publicAccess,true);
assert.deepEqual(loginBody.missingRegistration,[],"No missing email or SMS provider should block ID signup");

const fullReady=await handleAuthRequest(new Request("https://aryanzz.example/api/auth/config"),{
  ...readyEnv,RESEND_API_KEY:"resend-secret",AUTH_EMAIL_FROM:"ARYANZZ <auth@example.com>"
});
const fullBody=await fullReady.json();
assert.equal(fullBody.loginReady,true);
assert.equal(fullBody.registrationReady,true,"Email provider configuration must not be needed for ID signup");
assert.equal(fullBody.registrationEnabled,true);
assert.deepEqual(fullBody.missingRegistration,[]);

const disabledRegistration=await handleAuthRequest(new Request("https://aryanzz.example/api/auth/config"),{
  ...readyEnv,RESEND_API_KEY:"resend-secret",AUTH_EMAIL_FROM:"ARYANZZ <auth@example.com>",AUTH_PUBLIC_ACCOUNTS_ENABLED:"false"
});
assert.equal((await disabledRegistration.json()).registrationReady,false,"The public registration kill switch must be respected");

const aliasReady=await handleAuthRequest(new Request("https://aryanzz.example/api/auth/config"),{
  AUTH_DB:mockMigratedDB,AUTH_SESSION_SECRET:"s".repeat(40),
  CF_TURNSTILE_SECRET_KEY:"turnstile-secret-alias",TURNSTILE_SITE_KEY:"turnstile-site-alias",
  RESEND_API_KEY:"resend-secret",AUTH_EMAIL_FROM:"ARYANZZ <auth@example.com>"
});
const aliasBody=await aliasReady.json();
assert.equal(aliasBody.loginReady,true);
assert.equal(aliasBody.registrationReady,true);
assert.equal(aliasBody.captchaRequired,true,"Configured Turnstile must protect login");
assert.equal(aliasBody.captchaSiteKey,"turnstile-site-alias","Expose only the public site key");
assert.equal(aliasBody.captchaSetupNeeded,false);
assert.ok(!aliasBody.missingLogin.some(item=>item.includes("TURNSTILE")));

assert.ok(backend.includes("auth_device_accounts"),"Server registration must use a persistent primary-device registry");
assert.ok(backend.includes("primaryDeviceOwner(deviceHash, env)"),"Registration/login must check the existing primary account on this browser installation");
assert.ok(backend.includes("previouslyTrusted.user_id !== user.id"),"Legacy trusted-device ownership must be preserved when upgrading to the primary-device registry");
assert.ok(backend.includes("Dilarang membuat akun baru di perangkat ini"),"Duplicate-account block must explain that the primary account should be used");
assert.ok(backend.includes("moderationGate")&&backend.includes("DEVICE_BANNED"),"Banned device must be rejected by the Worker before serving routes");
assert.ok(backend.includes("auth_moderation_events")&&backend.includes("restored:true"),"Ban and restoration actions must be audited");
assert.ok(backend.includes("auth_device_lock_accounts")&&backend.includes("rememberDeviceLock"),"Device lock identity must be linked to anonymous guest IDs");
assert.ok(fs.readFileSync(new URL("../migrations/0008_device_lock_accounts.sql",import.meta.url),"utf8").includes("lock_hash TEXT PRIMARY KEY"));
assert.ok(backend.includes("aryanzz_device_lock")&&backend.includes("HttpOnly; Secure; SameSite=Lax"));
assert.ok(backend.includes("MODERATION_NOT_CONFIGURED"));
assert.ok(backend.includes("async function guestBootstrap")&&backend.includes("/api/auth/guest/bootstrap"));

const workflow=fs.readFileSync(new URL("../.github/workflows/deploy-cloudflare.yml",import.meta.url),"utf8");
assert.match(workflow,/Provision persistent AUTH_SESSION_SECRET when absent/,
  "CI must offer secure server-side session key provisioning");
assert.match(workflow,/wrangler secret list --format json/,
  "CI must check Cloudflare for a previously created session key");
assert.match(workflow,/select\(\.name == "AUTH_SESSION_SECRET"\)/,
  "CI must never rotate existing session keys on ordinary releases");
assert.match(workflow,/randomBytes\(32\)\.toString\("hex"\)/,
  "CI must use a cryptographic random generator rather than a hard-coded secret");
assert.match(workflow,/wrangler secret put AUTH_SESSION_SECRET/,
  "CI must put the freshly generated key directly in Cloudflare");
assert.ok(workflow.includes("Recover missing Turnstile secret through Cloudflare API"),
  "Deployment must be able to provision Turnstile server validation");
assert.ok(workflow.includes("/challenges/widgets/$SITEKEY/rotate_secret"),
  "Turnstile secret must be rotated through Cloudflare's official API");
assert.ok(workflow.includes('"invalidate_immediately":true'),
  "The exposed old Turnstile secret must be invalidated after rotation");
assert.ok(workflow.includes("wrangler secret put TURNSTILE_SECRET_KEY"),
  "The replacement secret must be stored in Cloudflare, not committed");
assert.ok(workflow.includes('select(.name == "TURNSTILE_SECRET_KEY")'),
  "Routine deployments should preserve the installed Turnstile secret");

// Regression: an existing phone's device-lock cookie must never turn the
// entire public homepage into a 500 JSON error when D1 tables are missing.
// Protected account/payment APIs still fail closed with HTTP 503.
const { default: edgeWorker } = await import("../src/index.js");
const brokenDB={
  prepare(){ throw new Error("D1_ERROR: no such table: auth_device_lock_accounts"); }
};
const brokenDBEnv={
  AUTH_DB:brokenDB,
  AUTH_SESSION_SECRET:"x".repeat(64),
  ASSETS:{async fetch(){return new Response("<!doctype html><title>ARYANZZ</title><h1>ARYANZZ V2</h1>",{status:200,headers:{"content-type":"text/html; charset=utf-8"}});}}
};
const lockedCookie="aryanzz_device_lock="+"a".repeat(64);
const publicPage=await edgeWorker.fetch(new Request("https://aryanzz.example/",{headers:{cookie:lockedCookie}}),brokenDBEnv);
assert.equal(publicPage.status,200,"D1 migration failures must not take down the public homepage");
assert.match(publicPage.headers.get("content-type")||"",/text\/html/);
assert.match(await publicPage.text(),/ARYANZZ V2/);
const protectedRequest=await edgeWorker.fetch(new Request("https://aryanzz.example/api/auth/guest/bootstrap",{
  method:"POST",headers:{cookie:lockedCookie,"content-type":"application/json"},body:"{}"
}),brokenDBEnv);
assert.equal(protectedRequest.status,503,"Missing ban tables must fail-closed for privileged/account API writes");
assert.equal((await protectedRequest.json()).code,"AUTH_DATABASE_UNAVAILABLE");
const noCookiePage=await edgeWorker.fetch(new Request("https://aryanzz.example/",{}),brokenDBEnv);
assert.equal(noCookiePage.status,200,"Public pages should load without a device cookie as before");


const brokenConfigEnv={...readyEnv,AUTH_DB:{prepare(){throw new Error("D1_ERROR: no such table");}}};
const brokenConfig=await handleAuthRequest(new Request("https://aryanzz.example/api/auth/config"),brokenConfigEnv);
assert.equal((await brokenConfig.json()).schemaReady,false,
  "Auth config must be safe when D1 schema introspection fails");

const { AUTH_D1_TABLES, ensureAuthD1Schema } = await import("../src/auth-d1-bootstrap.js");
const sqlSource = await Promise.all([
  "0001_auth","0002_trusted_devices","0003_account_moderation","0004_membership",
  "0005_prestige_redeem_devices","0006_poketo_payments","0007_moderation_audit",
  "0008_device_lock_accounts","0013_visitor_devices"
].map(name=>fs.readFileSync(new URL("../migrations/"+name+".sql",import.meta.url),"utf8")));
for(const table of AUTH_D1_TABLES)assert.ok(sqlSource.some(sql=>sql.includes("CREATE TABLE IF NOT EXISTS "+table+" (")),
  "Runtime D1 bootstrap may only create tables from the existing project migrations: "+table);
assert.equal(AUTH_D1_TABLES.length,16,"Bootstrap must include original account, moderation, membership and consented visitor-device tables");
const createdTables=new Set(),executedStatements=[];
const fakeD1={
  prepare(sql){
    if(sql.startsWith("SELECT name FROM sqlite_master"))return{
      bind(...requested){return{all:async()=>({results:requested.filter(n=>createdTables.has(n)).map(name=>({name}))})}}
    };
    return {run:async()=>{
      executedStatements.push(sql);
      const table=sql.match(/^CREATE TABLE IF NOT EXISTS\s+(\w+)/);
      if(table)createdTables.add(table[1]);
      return {success:true};
    }};
  }
};
const bootstrapped=await ensureAuthD1Schema(fakeD1);
assert.equal(bootstrapped.ready,true);
assert.equal(bootstrapped.bootstrapped,true);
assert.equal(createdTables.size,16);
assert.equal(executedStatements.length,33,"Runtime bootstrap must apply all 33 fixed CREATE statements once");
const again=await ensureAuthD1Schema(fakeD1);
assert.equal(again.bootstrapped,false,"D1 schema cannot be rebuilt on every page view");
assert.equal(executedStatements.length,33,"No DDL should run again after successful initialization");
assert.match(backend,/ARYANZZ_D1_SCHEMA_BOOTSTRAP/,
  "Runtime schema bootstrap is only executed under explicit server configuration");
const wranglerSource=fs.readFileSync(new URL("../wrangler.toml",import.meta.url),"utf8");
assert.match(wranglerSource,/ARYANZZ_D1_SCHEMA_BOOTSTRAP = "enabled"/,
  "The production Worker must explicitly enable the schema bootstrap");

const authUI=fs.readFileSync(new URL("../public/auth-gate.js",import.meta.url),"utf8");
assert.doesNotMatch(authUI,/if \(!config\.registrationReady\) return say\("Pendaftaran sementara ditutup/,
  "Local browser registration must not be blocked while verified email delivery is unavailable");
assert.doesNotMatch(authUI,/checkLocalCaptcha|takeCaptcha|loadCaptcha/,
  "Local signup and login must not require CAPTCHA");
assert.match(authUI,/password !== confirm/,
  "Local-only signup must reject mismatched password confirmation");
assert.ok(authUI.includes('post("/api/auth/guest/claim"'),
  "Public signup must create a real server-backed ID instead of a local-only placeholder");
const accountHTML=fs.readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
const signupMarkup=accountHTML.slice(accountHTML.indexOf('id="aryRegisterForm"'),accountHTML.indexOf('id="aryLoginForm"'));
assert.match(signupMarkup,/id="aryRegUsername"[^>]+autocomplete="username"/);
assert.match(signupMarkup,/id="aryRegAssignedId" type="hidden"/);
assert.doesNotMatch(signupMarkup,/type="tel"|autocomplete="one-time-code"|type="email"/);
assert.ok(authUI.includes('Gunakan nama pengguna dan password untuk masuk kembali.'));
assert.match(backend,/lookupLoginName\(env.AUTH_DB,identifier\)\|\|await env.AUTH_DB.prepare/,"Username lookup retains legacy email/ID login");
assert.ok(backend.includes("SIGNUP_OTP_RETIRED")&&backend.includes("REGISTRATION_DISABLED"),
  "Retired OTP routes must fail closed while owner can disable new registration");
console.log("ARYANZZ V2 public ID/password account backend, device binding and fail-closed security checks passed.");
