import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MembershipStore } from "../src/membership-store.js";

class Storage {
  constructor() { this.values = new Map(); }
  async get(key) { return structuredClone(this.values.get(key)); }
  async put(key, value) { this.values.set(key, structuredClone(value)); }
  async delete(key) { this.values.delete(key); }
}

const ui = readFileSync(new URL("../public/membership-ui.js", import.meta.url), "utf8");
assert.ok(ui.includes("function syncAirPayCooldownUI()"));
assert.ok(ui.includes("function checkAirPayReadiness()"));
assert.ok(ui.includes('await submitCheckout({ preventDefault() {} });'), "A retry must be an explicit tap");
assert.ok(ui.includes("Upstream 429 without a Retry-After is an ERROR"), "Unconfirmed limits must not cause phantom countdowns");
assert.ok(!ui.includes("jeda berikutnya diperpanjang"), "UI must never claim a fabricated escalating wait");

function request(path, method = "GET", device = "a") {
  const token = device.repeat(64);
  return new Request("https://aryanzz.test" + path, {
    method,
    headers: {
      cookie: "aryanzz_device_lock=" + token,
      ...(method === "POST" ? {"content-type":"application/json"} : {})
    },
    ...(method === "POST"
      ? {body:JSON.stringify({offerVersion:"tools-20261226",planId:"starter",billingPeriod:"monthly",paymentMethod:"qris"})}
      : {})
  });
}
const storage = new Storage();
const store = new MembershipStore({storage}, {
  AIRPAY_API_KEY:"ak_test_regression_429",
  ARYANZZ_PAYMENT_MODE:"sandbox"
});
const originalFetch = globalThis.fetch;
let count = 0;
let retryHeader = null;
try {
  globalThis.fetch = async url => {
    assert.equal(new URL(url).pathname, "/api/qris/create");
    count++;
    const headers = {"content-type":"application/json"};
    if (retryHeader !== null) headers["retry-after"] = retryHeader;
    return new Response(JSON.stringify({success:false,message:"Too Many Requests"}),{status:429,headers});
  };

  // Legacy V2 and V3 global timers (even 1 hour) must be ignored.
  await storage.put("airpay-create-rate-limit-v2",{until:Date.now()+60*60*1000,consecutive:8});
  await storage.put("airpay-create-rate-limit-v3",{until:Date.now()+60*60*1000,consecutive:8,origin:"local"});
  await storage.put("airpay-create-rate-limit-until",Date.now()+60*60*1000);
  assert.equal((await (await store.fetch(request("/api/membership/payment-config"))).json()).rateLimited,false);

  // Without explicit provider Retry-After: no shared countdown.
  const one = await (await store.fetch(request("/api/membership/orders","POST","a"))).json();
  assert.equal(one.code,"AIRPAY_RATE_LIMITED");
  assert.equal(one.retryAfterSeconds,0);
  assert.equal(one.rateLimitUntil,0);
  assert.equal(one.rateLimitOrigin,"unconfirmed");
  assert.equal(count,1);
  const a = await (await store.fetch(request("/api/membership/payment-config","GET","a"))).json();
  const b = await (await store.fetch(request("/api/membership/payment-config","GET","b"))).json();
  assert.equal(a.rateLimited,false);
  assert.equal(b.rateLimited,false,"A new user must never inherit another visitor's phantom timer");
  const newUserTry = await store.fetch(request("/api/membership/orders","POST","b"));
  assert.equal(newUserTry.status,429,"Provider still rejects: never fake QR success");
  assert.equal(count,2,"New user may attempt one independent invoice request");

  // Per-user protection still prevents rapid abuse, without blocking new users.
  for(let i=0;i<4;i++){
    const fail=await store.fetch(request("/api/membership/orders","POST","a"));
    assert.equal(fail.status,429);
  }
  const sixth=await (await store.fetch(request("/api/membership/orders","POST","a"))).json();
  assert.equal(sixth.code,"ARYANZZ_CHECKOUT_COOLDOWN");
  assert.ok(sixth.retryAfterSeconds>=1&&sixth.retryAfterSeconds<=20);
  const b2=await (await store.fetch(request("/api/membership/payment-config","GET","b"))).json();
  assert.equal(b2.rateLimited,false,"Local abuse on first device must not block other account/device");
  assert.equal(count,6,"Sixth call from device A should be stopped locally");

  // Real upstream Retry-After DOES apply merchant-wide, including new users.
  const storage2=new Storage();
  const store2=new MembershipStore({storage:storage2},{
    AIRPAY_API_KEY:"ak_test_429_provider_wait",
    ARYANZZ_PAYMENT_MODE:"sandbox"
  });
  retryHeader="90";
  const provider=await (await store2.fetch(request("/api/membership/orders","POST","c"))).json();
  assert.equal(provider.rateLimitOrigin,"provider");
  assert.equal(provider.retryAfterSeconds,90);
  assert.equal(provider.code,"AIRPAY_RATE_LIMITED");
  const other=await (await store2.fetch(request("/api/membership/payment-config","GET","d"))).json();
  assert.equal(other.rateLimitSource,"airpay");
  assert.equal(other.rateLimitOrigin,"provider");
  assert.equal(other.rateLimited,true);
  const before=count;
  const blocked=await store2.fetch(request("/api/membership/orders","POST","d"));
  assert.equal(blocked.status,429);
  assert.equal(count,before,"Official merchant-wide Retry-After prevents repeated gateway calls");

  const me=await (await store.fetch(request("/api/membership/me","GET","a"))).json();
  assert.notEqual(me.membership?.status,"active","429 must never activate membership");
  assert.ok(me.orders.every(order=>order.status!=="pending"),"A rejected invoice is not a payable QRIS");
} finally {
  globalThis.fetch=originalFetch;
}
console.log("ARYANZZ per-user no-header 429 isolation, official shared Retry-After and anti-spam regression passed.");
