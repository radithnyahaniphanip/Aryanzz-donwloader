import assert from "node:assert/strict";
import {emailProviderConfig,sendAuthEmail} from "../src/auth-email-provider.js";

const sandbox={MAILTARGET_API_KEY:"fake-test-token"};
assert.deepEqual(emailProviderConfig(sandbox),{name:"mailtarget",ready:true,sandbox:true});
assert.deepEqual(emailProviderConfig({MAILTARGET_API_KEY:"fake-test-token",MAILTARGET_FROM_EMAIL:"otp@aryanzz.example"}),{name:"mailtarget",ready:true,sandbox:false});
assert.equal(emailProviderConfig({}).ready,false);
assert.equal(emailProviderConfig({RESEND_API_KEY:"fake-resend",AUTH_EMAIL_FROM:"ARYANZZ <otp@aryanzz.example>"}).ready,true);
let captured;
const originalFetch=globalThis.fetch;
try {
  globalThis.fetch=async(url,opts)=>{captured={url,opts};return new Response(JSON.stringify({transmissionId:"test-123"}),{status:200});};
  await sendAuthEmail(sandbox,{to:"verified@example.com",subject:"Verifikasi email ARYANZZ",text:"Kode 123456",html:"<b>123456</b>"});
  assert.equal(captured.url,"https://transmission.mailtarget.co/v1/layang/transmissions");
  assert.equal(captured.opts.headers.authorization,"Bearer fake-test-token");
  const body=JSON.parse(captured.opts.body);
  assert.equal(body.from.email,"default@sandbox.mailtarget.co");
  assert.equal(body.to[0].email,"verified@example.com");
  assert.equal(body.bodyText,"Kode 123456");
  assert.equal(body.bodyHtml,"<b>123456</b>");
  assert.equal(body.optionsAttributes.transactional,true);
  assert.equal(body.optionsAttributes.openTracking,false);
  globalThis.fetch=async()=>new Response("unauthorized",{status:401});
  await assert.rejects(()=>sendAuthEmail(sandbox,{to:"verified@example.com",subject:"OTP",text:"hello",html:"<p>hello</p>"}),/EMAIL_PROVIDER_SEND_FAILED/);
  globalThis.fetch=async()=>new Response("rate limited",{status:429});
  await assert.rejects(()=>sendAuthEmail(sandbox,{to:"verified@example.com",subject:"OTP",text:"hello",html:"<p>hello</p>"}),/EMAIL_PROVIDER_SEND_FAILED/);
  globalThis.fetch=async(url,opts)=>{captured={url,opts};return new Response("{}",{status:200});};
  await sendAuthEmail({RESEND_API_KEY:"fake-resend",AUTH_EMAIL_FROM:"ARYANZZ <otp@aryanzz.example>"},{to:"verified@example.com",subject:"OTP",text:"123456",html:"<b>123456</b>"});
  assert.equal(captured.url,"https://api.resend.com/emails");
  assert.deepEqual(JSON.parse(captured.opts.body).to,["verified@example.com"]);
} finally{globalThis.fetch=originalFetch;}

// Readiness must fail closed for sandbox until a verified recipient is set.
const {handleAuthRequest}=await import("../src/auth.js");
const tables=["auth_users","auth_sessions","auth_verifications","auth_trusted_devices","auth_user_bans","auth_banned_devices","auth_device_accounts","auth_moderation_events","auth_device_lock_accounts"];
const db={prepare(){return {all:async()=>({results:tables.map(name=>({name}))})}}};
const base={AUTH_DB:db,AUTH_SESSION_SECRET:"s".repeat(40),MAILTARGET_API_KEY:"fake-test-token"};
async function configFor(env){
  const response=await handleAuthRequest(new Request("https://aryanzz.example/api/auth/config"),env);
  assert.equal(response.status,200);
  return response.json();
}
const noTester=await configFor(base);
assert.equal(noTester.registrationReady,true,"ID/password registration does not need a mail sender");
assert.deepEqual(noTester.missingRegistration,[]);
assert.equal(noTester.publicEmailRegistrationReady,false,"Signup email OTP is retired");
assert.equal(noTester.phoneOtpReady,false);
const tester=await configFor({...base,AUTH_EMAIL_TEST_RECIPIENT:"verified@example.com"});
assert.equal(tester.registrationReady,true);
assert.equal(tester.emailSandboxMode,false);
assert.equal(tester.publicEmailRegistrationReady,false);
const production=await configFor({...base,MAILTARGET_FROM_EMAIL:"otp@aryanzz.example"});
assert.equal(production.registrationReady,true);
assert.equal(production.publicEmailRegistrationReady,false);

console.log("Mailtarget sender utility still available for recovery, but manual signup no longer requires email or phone OTP.");
