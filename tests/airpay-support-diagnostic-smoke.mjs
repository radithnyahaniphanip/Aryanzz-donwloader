import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MembershipStore } from "../src/membership-store.js";

class MemoryStorage {
  constructor() { this.map = new Map(); }
  async get(key) { return structuredClone(this.map.get(key)); }
  async put(key,value) { this.map.set(key,structuredClone(value)); }
  async delete(key) { this.map.delete(key); }
}
const js = readFileSync(new URL("../public/membership-ui.js", import.meta.url), "utf8");
const html = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
assert.ok(html.includes('id="membershipAirPayDiagnostic"'), "Error details must be collapsible");
assert.ok(html.includes('id="membershipAirPayCopyReport"'), "Merchant can copy provider report");
assert.ok(js.includes("function showAirPayDiagnostic("), "Diagnostic display must exist");
assert.ok(js.includes("navigator.clipboard.writeText(report)"), "Copy button must be wired");
assert.ok(js.includes("kunci API dan data pribadi tidak disertakan"), "Never expose credentials in report");
assert.ok(js.includes('gatewayAttemptedForCart: ""'), "Track the first auto-create attempt per plan/period");
assert.ok(js.includes('state.gatewayAttemptedForCart === state.selectedPlan?.id + ":" + state.period'),
  "Changing DANA/GoPay/other QRIS preferences after a failed attempt must not auto-submit again");

const originalFetch = globalThis.fetch;
let requests = 0;
try {
  globalThis.fetch = async (url) => {
    assert.equal(new URL(url).pathname, "/api/qris/create");
    requests++;
    return new Response(JSON.stringify({
      success:false, code:"RATE_LIMITED", message:"Too many requests"
    }), {status:429, headers:{
      "content-type":"application/json",
      "cf-ray":"892a9f00abcd-XYZ"
    }});
  };
  const testKey = "test-diagnostics-not-a-secret";
  const store = new MembershipStore({storage:new MemoryStorage()},{
    AIRPAY_API_KEY:testKey,
    ARYANZZ_PAYMENT_MODE:"sandbox"
  });
  const cookie = "aryanzz_device_lock=" + "b".repeat(64);
  const request = (path, method = "GET") => new Request("https://aryanzz.test"+path,{
    method,
    headers:{cookie,...(method==="POST"?{"content-type":"application/json"}:{})},
    ...(method==="POST"?{body:JSON.stringify({
      offerVersion:"tools-20261226",offerVersion:"tools-20261226",planId:"starter",billingPeriod:"weekly",paymentMethod:"qris"
    })}:{})
  });
  const response = await store.fetch(request("/api/membership/orders","POST"));
  assert.equal(response.status,429);
  const info = await response.json();
  assert.equal(info.code,"AIRPAY_RATE_LIMITED");
  assert.equal(info.gatewayHttpStatus,429);
  assert.equal(info.gatewayCode,"RATE_LIMITED");
  assert.equal(info.gatewayRequestId,"892a9f00abcd-XYZ");
  assert.match(info.diagnosticId,/^ARYD-[A-Z0-9]+-[A-F0-9]{6}$/);
  assert.equal(info.retryAfterSeconds,0,"No invented timer without official Retry-After");
  assert.equal(info.rateLimitOrigin,"unconfirmed");
  assert.ok(!JSON.stringify(info).includes(testKey),"API key must not reach user response");
  assert.equal(requests,1,"Upstream 429 must not trigger automatic retry");
  const config = await (await store.fetch(request("/api/membership/payment-config"))).json();
  assert.equal(config.rateLimited,false,"Other customers must not inherit synthetic cooldowns");
  const me = await (await store.fetch(request("/api/membership/me"))).json();
  assert.notEqual(me.membership.status,"active");
  assert.ok(me.orders.every(x=>x.status!=="pending"));
} finally {
  globalThis.fetch=originalFetch;
}
console.log("ARYANZZ sanitized 429 diagnostic and isolated checkout test passed.");
