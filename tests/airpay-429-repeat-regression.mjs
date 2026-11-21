import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MembershipStore } from "../src/membership-store.js";

class MemoryStorage {
  constructor() { this.values = new Map(); }
  async get(k) { return structuredClone(this.values.get(k)); }
  async put(k, v) { this.values.set(k, structuredClone(v)); }
  async delete(k) { this.values.delete(k); }
}

const browserUi = readFileSync(new URL("../public/membership-ui.js", import.meta.url), "utf8");
assert.ok(browserUi.includes("function syncAirPayCooldownUI()"), "Retry countdown must be server-synchronized");
assert.ok(browserUi.includes("function checkAirPayReadiness()"), "Manual retry must verify status before creating invoice");
assert.ok(browserUi.includes('api("/api/membership/payment-config"'), "Manual retry must check provider cooldown");
assert.ok(browserUi.includes('byId("membershipCheckoutRetry")?.addEventListener("click", checkAirPayReadiness)'));
assert.ok(browserUi.includes('await submitCheckout({ preventDefault() {} });'), "After expiry, an explicit tap can make exactly one new QRIS request");
assert.ok(!browserUi.includes('window.setTimeout(() => {retry.disabled = false; retry.textContent = "Coba buat QRIS lagi";}'),
  "Do not resurrect the old automatic timer-driven retry");

const cookie = "aryanzz_device_lock=" + "c".repeat(64);
const request = (path, method = "GET") => new Request("https://aryanzz.test" + path, {
  method, headers: { cookie, ...(method === "POST" ? {"content-type":"application/json"} : {}) },
  ...(method === "POST" ? {body:JSON.stringify({planId:"starter",billingPeriod:"monthly",paymentMethod:"qris"})} : {})
});

const originalFetch = globalThis.fetch;
let providerCalls = 0;
try {
  globalThis.fetch = async url => {
    assert.equal(new URL(url).pathname, "/api/qris/create");
    providerCalls++;
    return new Response(JSON.stringify({success:false,message:"Too many requests"}), {
      status:429,
      headers:{"content-type":"application/json","retry-after":"90"}
    });
  };
  const storage = new MemoryStorage();
  const store = new MembershipStore({ storage }, {
    AIRPAY_API_KEY: "ak_test_429_regression",
    ARYANZZ_PAYMENT_MODE: "sandbox"
  });

  // Legacy artificial exponential state can have 6+ minutes remaining.
  // Version 3 must not inherit that fabricated timer.
  await storage.put("airpay-create-rate-limit-v2", {
    until:Date.now()+15*60*1000, last429At:Date.now(), consecutive:5
  });
  await storage.put("airpay-create-rate-limit-until", Date.now()+15*60*1000);
  const before = await (await store.fetch(request("/api/membership/payment-config"))).json();
  assert.equal(before.rateLimited,false,"Do not inherit prior artificial 6-minute cooldown");

  const initial = await store.fetch(request("/api/membership/orders","POST"));
  assert.equal(initial.status,429);
  const first = await initial.json();
  assert.equal(first.code,"AIRPAY_RATE_LIMITED");
  assert.equal(first.retryAfterSeconds,90,"Real AirPay Retry-After is honored");
  assert.equal(first.rateLimitOrigin,"provider");
  assert.equal(providerCalls,1);

  const config = await (await store.fetch(request("/api/membership/payment-config"))).json();
  assert.equal(config.rateLimited,true);
  assert.equal(config.rateLimitOrigin,"provider");
  const second = await store.fetch(request("/api/membership/orders","POST"));
  assert.equal(second.status,429);
  assert.equal(providerCalls,1,"A repeat tap during cooldown must not reach AirPay");

  // After the server wait, user explicitly retries once and AirPay refuses.
  for(let attempt=2;attempt<=3;attempt++){
    const prior=await storage.get("airpay-create-rate-limit-v3");
    await storage.put("airpay-create-rate-limit-v3",{...prior,until:Date.now()-1000});
    const next=await (await store.fetch(request("/api/membership/orders","POST"))).json();
    assert.equal(providerCalls,attempt);
    assert.equal(next.retryAfterSeconds,90,
      "Repeat 429 must respect 90s provider header, NOT escalate to 180 or 360");
    assert.equal(next.rateLimitAttempts,attempt);
  }
  assert.equal((await store.fetch(request("/api/membership/orders","POST"))).status,429);
  assert.equal(providerCalls,3,"No additional provider calls during cooldown");

  // No Retry-After: use a short non-escalating 20-second LOCAL safety delay.
  const storage2=new MemoryStorage();
  const store2=new MembershipStore({storage:storage2},{
    AIRPAY_API_KEY:"ak_test_no_retry_header",
    ARYANZZ_PAYMENT_MODE:"sandbox"
  });
  let missingHeaderCalls=0;
  globalThis.fetch=async url=>{
    assert.equal(new URL(url).pathname,"/api/qris/create");
    missingHeaderCalls++;
    return new Response(JSON.stringify({success:false,message:"Too many requests"}),{
      status:429,headers:{"content-type":"application/json"}
    });
  };
  for(let attempt=1;attempt<=3;attempt++){
    if(attempt>1){
      const prior=await storage2.get("airpay-create-rate-limit-v3");
      await storage2.put("airpay-create-rate-limit-v3",{...prior,until:Date.now()-1000});
    }
    const result=await (await store2.fetch(request("/api/membership/orders","POST"))).json();
    assert.equal(result.retryAfterSeconds,20,"No header -> fixed 20s instead of fake exponential cooldown");
    assert.equal(result.rateLimitOrigin,"local");
    assert.equal(missingHeaderCalls,attempt);
  }
  const me=await (await store2.fetch(request("/api/membership/me"))).json();
  assert.notEqual(me.membership?.status,"active","Repeated 429 must never grant Membership");
  assert.ok(me.orders.every(order=>order.status!=="pending"),"Rejected gateway invoices are not payable");
} finally {
  globalThis.fetch=originalFetch;
}
console.log("ARYANZZ AirPay 429 honors provider Retry-After, no synthetic exponential timer, and manual QRIS retry passed.");
