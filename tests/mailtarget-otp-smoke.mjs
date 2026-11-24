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
console.log("Mailtarget OTP sender and fallback tests passed.");
