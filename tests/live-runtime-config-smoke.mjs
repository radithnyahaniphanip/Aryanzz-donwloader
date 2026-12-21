import assert from "node:assert/strict";

const base=(process.env.WORKER_URL||"https://aryanzz-donwloader.aryanz.workers.dev").replace(/\/$/,"");
async function read(path){
  const response=await fetch(base+path,{headers:{accept:"application/json"},signal:AbortSignal.timeout(15000),cache:"no-store"});
  assert.equal(response.status,200,path+" must return HTTP 200");
  const body=await response.json();
  assert.equal(body.ok,true,path+" must return ok=true");
  return body;
}
const auth=await read("/api/auth/config");
assert.equal(auth.captchaRequired,true,"Production login must require configured Cloudflare Turnstile verification");
assert.equal(auth.captchaSetupNeeded,false,"Turnstile site key and private server secret must both be configured");
assert.ok(typeof auth.captchaSiteKey==="string"&&auth.captchaSiteKey.startsWith("0x4"),"Only the public Turnstile site key is exposed to login UI");
assert.ok(!(auth.missingLogin||[]).some(x=>String(x).includes("AUTH_DB")),"Production Worker must retain the AUTH_DB binding after deployment");
assert.ok(!(auth.missingLogin||[]).some(x=>String(x).includes("AUTH_SESSION_SECRET")),"Production login must retain its private session secret");

const payment=await read("/api/membership/payment-config");
const strictTrakteer=process.env.ARYANZZ_REQUIRE_TRAKTEER_READY==="true";
const expectedProvider=process.env.ARYANZZ_EXPECTED_PAYMENT_PROVIDER||
  (strictTrakteer ? "Trakteer" : payment.provider);
assert.ok(["Trakteer","AirPay QRIS"].includes(expectedProvider),"Only configured membership providers are allowed");
assert.equal(payment.provider,expectedProvider,"Membership must use the configured payment provider");
if(strictTrakteer)assert.equal(payment.provider,"Trakteer","Payment activation requires Trakteer");
assert.equal(payment.identityReady,false,"Unauthenticated deployment smoke requests must not claim a device membership session");
assert.equal(payment.checkoutEnabled,false,"Unauthenticated deployment smoke requests must never receive checkout access");
if(expectedProvider==="Trakteer"){
  assert.equal(payment.statusVerification,"trakteer-webhook","Only a verified Trakteer webhook may mark an order paid");
  assert.equal(payment.webhookUrl,base+"/api/membership/trakteer/webhook");
  assert.equal(typeof payment.webhookReady,"boolean","Report webhook token readiness without exposing its value");
  assert.equal(payment.methodsDynamic,true,"Show only payment methods reported available by Trakteer");
  assert.ok(["live","not-configured"].includes(payment.mode),"Trakteer mode must be explicit");
  if(payment.mode==="live"){
    assert.equal(payment.webhookReady,true,"Live checkout requires the Trakteer webhook token");
    assert.ok(String(payment.creatorUrl||"").startsWith("https://trakteer.id/"),"Live checkout requires an HTTPS Trakteer creator URL");
  }else{
    assert.ok((payment.missing||[]).some(item=>/TRAKTEER_CREATOR_URL|TRAKTEER_WEBHOOK_TOKEN/.test(String(item))),"Disabled checkout must report its configuration prerequisite");
  }
  if(process.env.ARYANZZ_REQUIRE_TRAKTEER_READY==="true"){
    assert.equal(payment.mode,"live","A payment activation release must keep checkout disabled until configuration is complete");
  }
}else{
  assert.equal(payment.provider,"AirPay QRIS");
  assert.equal(payment.webhookAvailable,true,"Signed AirPay webhook route must be available");
  assert.equal(payment.statusVerification,"webhook-and-server-side-polling");
  assert.equal(typeof payment.apiKeyReady,"boolean");
  assert.equal(typeof payment.authReady,"boolean");
  assert.ok(["sandbox","live","not-configured"].includes(payment.mode));
  assert.equal(payment.webhookUrl,base+"/api/membership/webhook");
  if(!payment.apiKeyReady)assert.ok(payment.missing.some(item=>String(item).includes("AIRPAY_API_KEY")));
}

console.log("ARYANZZ production runtime verified: AUTH_DB, protected login, "+expectedProvider+" and checkout fails closed without authentication.");
