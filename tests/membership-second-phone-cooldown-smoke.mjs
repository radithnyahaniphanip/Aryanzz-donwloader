import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MembershipStore } from "../src/membership-store.js";

class MemoryStorage {
  constructor() { this.map = new Map(); }
  async get(key) { return structuredClone(this.map.get(key)); }
  async put(key, value) { this.map.set(key, structuredClone(value)); }
  async delete(key) { return this.map.delete(key); }
}
const storeData = new MemoryStorage();
const store = new MembershipStore({ storage:storeData }, {
  AIRPAY_API_KEY:"ak_test_20second_member_regression",
  ARYANZZ_PAYMENT_MODE:"sandbox"
});
const cookie = "aryanzz_device_lock="+"d".repeat(64);
const api = (path, method="GET") => new Request("https://aryanzz.test"+path, {
  method,
  headers:{ cookie, ...(method==="POST"?{"content-type":"application/json"}:{}) },
  ...(method==="POST"?{body:JSON.stringify({offerVersion:"tools-20261226",planId:"starter",billingPeriod:"weekly",paymentMethod:"qris"})}:{})
});
const js = readFileSync(new URL("../public/membership-ui.js",import.meta.url),"utf8");
const html = readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
const css = readFileSync(new URL("../public/membership.css",import.meta.url),"utf8");
assert.ok(js.includes('checkoutButton.textContent = state.activeOrderId ? "Lihat tagihan sebelumnya →"'), "Pending previous invoice must be actionable");
assert.ok(js.includes('checkoutButton.disabled = false;'), "Cart button must remain actionable with a valid plan");
assert.ok(js.includes('showPayment(previous,'), "Old invoice must be resumed, not recreated");
assert.ok(js.includes('rateLimitSource === "aryanzz"'), "Local and provider limits must have different UI");
assert.ok(html.includes('id="membershipCartCheckoutHint"'), "Cart should state why a prior invoice prevents new checkout");
assert.ok(css.includes(".ary-membership-cart-hint"), "Cart hint must be visually readable");

const originalFetch = globalThis.fetch;
let gatewayCalls=0;
try {
  globalThis.fetch = async (url) => {
    assert.equal(new URL(url).pathname,"/api/qris/create");
    gatewayCalls++;
    return new Response(JSON.stringify({success:false,message:"invalid test amount"}), {
      status:400,headers:{"content-type":"application/json"}
    });
  };
  const first = await store.fetch(api("/api/membership/orders","POST"));
  assert.equal(first.status,502,"Rejected invoice is never treated as a paid QRIS");
  for (let n=2; n<=5; n++) {
    const response=await store.fetch(api("/api/membership/orders","POST"));
    assert.equal(response.status,502,"Five attempts are permitted before a local 20s pause");
  }
  assert.equal(gatewayCalls,5);
  const limited=await store.fetch(api("/api/membership/orders","POST"));
  assert.equal(limited.status,429);
  const limitBody=await limited.json();
  assert.equal(limitBody.code,"ARYANZZ_CHECKOUT_COOLDOWN");
  assert.ok(limitBody.retryAfterSeconds>0 && limitBody.retryAfterSeconds<=20);
  assert.equal(limitBody.rateLimitSource,"aryanzz");
  assert.equal(gatewayCalls,5,"Sixth attempt must not contact AirPay");
  const config=await (await store.fetch(api("/api/membership/payment-config"))).json();
  assert.equal(config.rateLimited,true);
  assert.equal(config.rateLimitSource,"aryanzz");
  assert.ok(config.retryAfterSeconds>0 && config.retryAfterSeconds<=20);

  // Simulate the local cooldown expiry without waiting real time.
  const session=await store.session(api("/api/membership/me"));
  const key="airpay-local-attempts:"+session.id;
  const record=await storeData.get(key);
  await storeData.put(key,{...record,until:Date.now()-1000});
  const after=await store.fetch(api("/api/membership/orders","POST"));
  assert.equal(after.status,502,"A new explicit attempt can proceed after local cooldown ends");
  assert.equal(gatewayCalls,6);
} finally {
  globalThis.fetch=originalFetch;
}
const owner=await (await store.fetch(api("/api/membership/me"))).json();
assert.notEqual(owner.membership.status,"active","Failed attempts must not grant membership");
console.log("ARYANZZ V2 second-phone checkout and local 5-attempt/20-second anti-spam test passed.");
