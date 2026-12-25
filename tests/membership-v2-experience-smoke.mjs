import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MembershipStore } from "../src/membership-store.js";

const read = name => readFileSync(new URL("../" + name, import.meta.url), "utf8");
const html = read("public/index.html");
const ui = read("public/membership-ui.js");
const css = read("public/membership.css");
const queue = read("public/download-queue.js");
const speed = read("public/speed-test.js");
const guides = read("public/workspace-guides.css");
const profile = read("public/auth-profile-v1.css");

assert.ok(html.includes('id="membershipClearFailed"'), "Remove failed history action must exist");
assert.ok(html.includes('id="membershipTrakteerQuote"') && html.includes('id="membershipOvoPhone"'), "Trakteer checkout must show a live fee quote and an OVO phone field.");
assert.ok(html.includes("MEMBERSHIP · QRIS &amp; E-WALLET"), "Membership tool card must advertise the configured QRIS and e-wallet payment options.");
assert.ok(html.includes("Bayar Sekarang") && html.includes('id="membershipTrakteerOpen"'), "Trakteer checkout must provide a direct payment action.");
assert.ok(ui.includes("/api/membership/payment-quote") && read("src/membership-store.js").includes("getTotalAmount"), "Trakteer fees must be quoted from the provider before checkout.");
assert.ok(ui.includes('"PPN ("+String(b.ppnRate)+"%)"') && ui.includes("nominal tidak dirinci penyedia pembayaran"), "Membership checkout must show the reported PPN rate and avoid inventing a tax amount.");
assert.ok(read("src/membership-store.js").includes("createPayment") && ui.includes('startPolling(order.id, "trakteer")'), "Selected wallet checkout and status polling must be automatic.");
assert.ok(!html.includes("Pada halaman /gift"), "Stream Gift must not be offered for membership rewards.");
assert.ok(!html.includes("Tempel kode pesanan"), "Users should not have to manually copy a support reference into Trakteer.");
assert.ok(!html.includes("Buka halaman pembayaran resmi AirPay"), "Unneeded provider redirect text must be removed");
assert.ok(!html.includes("Di HP yang sama, buka halaman pembayaran AirPay"), "Checkout must remain compact");
assert.ok(ui.includes('"CANCELLED"') && ui.includes("checkoutExpired"), "Expired local checkout should be labelled CANCELLED");
assert.ok(ui.includes('/api/membership/orders/clear-failed'), "Failed-only history action must call server");
assert.ok(ui.includes("error.retryAfterSeconds"), "429 responses must convey retry delay");
assert.ok(css.includes("#membership .ary-membership-orders-heading"), "Clear history layout must remain usable");
assert.ok(css.includes("#membership .ary-membership-order-status.status-cancelled"), "Cancelled orders should be legible");
assert.ok(speed.includes("qualityFromMbps") && speed.includes("navigator.onLine") &&
  speed.includes("Browser tidak menyediakan data kecepatan atau sinyal radio."),
  "Network strength estimates must not fabricate unavailable browser readings");
assert.ok(html.includes('id="speedSignalLevel"') && html.includes('id="speedSignalConfidence"'), "Pre-test connection guidance must be visible");
assert.ok(profile.includes("spacious banner, avatar sits below its cover"), "Profile banner and avatar spacing must be restored");
assert.ok(guides.includes("real interactive Knowledge Center"), "Guide list should not overlap in Android desktop site mode");
assert.ok(queue.includes("queueLimit()") && queue.includes("queueLimit=()"), "Queue must enforce available member slots");
for (const [panel, tier] of [
  ["gradientStudio", "starter"], ["mediaStudio", "pro"], ["queue", "pro"],
  ["musicFinder", "pro"], ["editor", "ultra"], ["audioStudio", "ultra"],
  ["emoteStudio", "max"]
]) {
  assert.ok(html.includes('data-panel="' + panel + '" data-membership-min="' + tier + '"'),
    "Tool " + panel + " should be gated to " + tier);
}

class Storage {
  constructor() { this.map = new Map(); }
  async get(k) { return structuredClone(this.map.get(k)); }
  async put(k, v) { this.map.set(k, structuredClone(v)); }
  async delete(k) { return this.map.delete(k); }
}
const storage = new Storage();
const store = new MembershipStore({ storage }, {
  AIRPAY_API_KEY: "ak_test_v2_experience_only",
  ARYANZZ_PAYMENT_MODE: "sandbox"
});
const cookie = "aryanzz_device_lock=" + "a".repeat(64);
const rq = (path, method = "GET") => new Request("https://aryanzz.test" + path, {
  method, headers: { cookie, ...(method === "POST" ? { "content-type": "application/json" } : {}) },
  ...(method === "POST" ? { body: "{}" } : {})
});
const catalog = await (await store.fetch(rq("/api/membership/catalog"))).json();
const plans = catalog.plans;
assert.equal(plans.length, 4);
assert.equal(plans[0].queueSlots.weekly, 0);
const membershipPlanSource=read("src/membership-store.js");
assert.equal(catalog.offerVersion,"tools-20261226");
for(const p of plans){assert.equal(p.aiCredits,undefined);assert.ok(p.periodBenefits.weekly.length&&p.periodBenefits.monthly.length&&p.periodBenefits.yearly.length);assert.equal(new Set(Object.values(p.periodBenefits).map(x=>JSON.stringify(x))).size,3);assert.ok(Object.values(p.periodBenefits).flat().every(x=>!/shiro|kredit paket/i.test(x)));}
assert.ok(membershipPlanSource.includes('reason:"TOOL_ONLY_OFFER"'));
const expectedDurations={
 starter:{weekly:7,monthly:30},pro:{weekly:14,monthly:60},
 ultra:{weekly:21,monthly:90},max:{weekly:28,monthly:120}
};
for(const [tier,durations] of Object.entries(expectedDurations)){
 const plan=plans.find(p=>p.id===tier);
 assert.ok(plan,"Missing tier "+tier);
 assert.equal(plan.weeklyDurationDays,durations.weekly,tier+" weekly days must match advertised benefit");
 assert.equal(plan.durationDays,durations.monthly,tier+" monthly days must match advertised benefit");
 assert.equal(plan.yearlyDurationDays,365,"Yearly plans remain unchanged");
}
assert.ok(ui.includes("per paket · "),"Prices must say per package, not per week for 28-day weekly plans");
assert.ok(ui.includes('periodDuration(state.period,plan.id)')&&ui.includes("recordedDays"),
 "Every plan card/checkout must show its tier duration, while old paid receipts retain original days");
for (const id of ["pro", "ultra", "max"]) {
  const p = plans.find(p => p.id === id);
  assert.ok(p && p.queueSlots.weekly < p.queueSlots.monthly &&
    p.queueSlots.monthly < p.queueSlots.yearly, id + " must have genuinely different period limits");
  assert.ok(p.features.every(f => !/^semua fasilitas /i.test(f)), "No inherited copy in " + id);
}
assert.ok(plans.find(p=>p.id==="pro").queueSlots.weekly < plans.find(p=>p.id==="ultra").queueSlots.weekly);
assert.ok(plans.find(p=>p.id==="ultra").queueSlots.weekly < plans.find(p=>p.id==="max").queueSlots.weekly);

// The server must award the advertised days on every VERIFIED payment, not
// only display them in the storefront. Each scenario has its own membership.
for(const [tier,byPeriod] of Object.entries(expectedDurations)){
 for(const [period,days] of Object.entries(byPeriod)){
  const userId="duration-"+tier+"-"+period;
  const transaction={id:"ARYM-EXACT-"+tier+"-"+period,userId,planId:tier,
   billingPeriod:period,amount:5000,status:"pending"};
  await store.activateMembership(transaction,{transaction_id:"test-"+tier+"-"+period});
  assert.equal(transaction.durationDays,days,tier+"/"+period+" invoice days");
  assert.equal(transaction.accessEndsAt-transaction.accessStartsAt,days*86400000,
   tier+"/"+period+" must grant the paid duration on the server");
  const membership=await store.membershipFor(userId);
  assert.equal(membership.durationDays,days);
 }
}
const session = await store.session(rq("/api/membership/me"));
const now = Date.now();
const base = { userId: session.id, planId: "starter", planName: "Starter",
  billingPeriod: "monthly", amount: 10000, createdAt: now - 900000 };
const pending = { ...base, id: "ARYM-TEST-PENDING", status: "pending", checkoutExpiresAt: now - 1000, transactionId: "TEST-PENDING" };
const paid = { ...base, id: "ARYM-TEST-PAID", status: "paid", paidAt: now };
const rejected = { ...base, id: "ARYM-TEST-REJECTED", status: "rejected" };
const expired = { ...base, id: "ARYM-TEST-EXPIRED", status: "expired" };
const orderList = [pending, paid, rejected, expired];
await storage.put("orders:" + session.id, orderList);
for (const order of orderList) await storage.put("order:" + order.id, order);
const clear = await store.fetch(rq("/api/membership/orders/clear-failed", "POST"));
assert.equal(clear.status, 200);
assert.equal((await clear.json()).hidden, 2, "Only terminal failures can be removed");
const me = await (await store.fetch(rq("/api/membership/me"))).json();
assert.deepEqual(me.orders.map(order => order.id), [pending.id, paid.id], "Pending and paid receipts must be retained");
assert.equal(me.orders[0].checkoutExpired, true, "Checkout can expire while gateway is still pending");
assert.equal((await storage.get("order:" + rejected.id)).hiddenFromHistory, true, "Failed invoice remains stored for audit");
assert.equal((await storage.get("order:" + paid.id)).status, "paid");
assert.equal((await store.fetch(rq("/api/membership/orders/clear-failed", "POST"))).status, 200);
assert.equal((await store.fetch(new Request("https://aryanzz.test/api/membership/orders/clear-failed", { method: "POST" }))).status, 401);

await storage.put("airpay-provider-retry-after-v4", { until: Date.now() + 90000, last429At: Date.now(), consecutive: 1, origin: "provider" });
const limited = await store.fetch(rq("/api/membership/orders", "POST"));
assert.equal(limited.status, 429, "Repeated live invoice attempts must back off without contacting AirPay");
assert.equal((await limited.json()).code, "AIRPAY_RATE_LIMITED");

// Each genuine weekly invoice contributes seven days, while a second paid
// renewal continues after the first instead of silently erasing paid access.
const durationStorage=new Storage();
const durationStore=new MembershipStore({storage:durationStorage},{
 AIRPAY_API_KEY:"ak_test_duration_regression",ARYANZZ_PAYMENT_MODE:"sandbox"
});
const weeklyOne={
 id:"ARYM-WEEKLY-ONE",userId:"duration-test-user",planId:"starter",
 billingPeriod:"weekly",amount:2000,status:"pending"
};
await durationStore.activateMembership(weeklyOne,{transaction_id:"test-1"});
assert.equal(weeklyOne.durationDays,7,"Weekly invoice contributes exactly seven days");
assert.equal(weeklyOne.accessEndsAt-weeklyOne.accessStartsAt,7*86400000);
const firstExpiry=weeklyOne.accessEndsAt;
const weeklyTwo={...weeklyOne,id:"ARYM-WEEKLY-TWO",status:"pending"};
await durationStore.activateMembership(weeklyTwo,{transaction_id:"test-2"});
assert.equal(weeklyTwo.accessStartsAt,firstExpiry,"Renewal begins after previously paid time");
assert.equal(weeklyTwo.accessEndsAt-firstExpiry,7*86400000);
const renewed=await durationStore.membershipFor("duration-test-user");
assert.equal(renewed.expiresAt,weeklyTwo.accessEndsAt);
assert.equal(renewed.durationDays,7,"Current purchase duration remains visible");
await durationStorage.put("membership:duration-test-user",{...renewed,expiresAt:Date.now()-1000});
const expiredMembership=await durationStore.membershipFor("duration-test-user");
assert.equal(expiredMembership.status,"expired");
assert.equal(expiredMembership.tier,"free","Expired membership cannot grant premium features");
const memberUi=read("public/membership-ui.js");
assert.ok(memberUi.includes("RECEIPT_DISPLAY_MS=40000"),"Paid confirmation must disappear after 40 seconds");
assert.ok(memberUi.includes("time+RECEIPT_DISPLAY_MS-Date.now()"),"Receipt lifetime is measured from paid time");
assert.ok(memberUi.includes("membershipActive()"),"Premium access checks actual expiration");
assert.ok(memberUi.includes("armMembershipExpiry()"),"Expiry schedule runs independently of navigation");
assert.ok(memberUi.includes("Mulai akses transaksi ini"),"Receipts disclose each purchase window");
assert.ok(!html.includes("Memuat katalog membership…"),"Unwanted catalog placeholder removed");

assert.ok(!html.includes('data-panel="imageTools" data-membership-min="max"') && !html.includes('id="imageTools" data-membership-min="max"'), "Local Photo Studio should not require paid AI membership.");
assert.ok(!html.includes('data-panel="motionStudio" data-membership-min="'), "Local Motion Studio editing should not require paid AI membership.");
console.log("ARYANZZ V2 Membership history, exact weekly duration, expiry locks and receipt UI tests passed.");


// Trakteer instructions and the AirPay placeholders must remain in the hidden
// invoice panel. Browsers repair a stray closing DIV by popping that panel.
const invoiceMarkup=html.split('id="membershipPayment" hidden>')[1]?.split('</section>')[0]||"";
const invoiceDepth={value:0};
for(const token of invoiceMarkup.matchAll(/<\/?div\b[^>]*>/gi)){
  invoiceDepth.value+=token[0].startsWith("</")?-1:1;
  assert.ok(invoiceDepth.value>=0,"A stray closing DIV exposes QRIS before an invoice exists");
}
assert.equal(invoiceDepth.value,0);
assert.match(invoiceMarkup,/id="membershipPaymentAmount"/);
assert.match(invoiceMarkup,/id="membershipCheckStatus"/);
assert.ok(!html.includes('id="membershipProviderIntro"')&&!ui.includes("Membership dibuka melalui Trakteer"),
  "Remove the payment-provider paragraph from the Membership hero.");
assert.ok(ui.includes('/api/membership/qris/orders')&&ui.includes('item.rail==="qris-gateway"'),
  "A QRIS card offered from the existing gateway must open the QRIS invoice route.");
assert.ok(!ui.includes('["Biaya transfer",b.transferFee]'),
  "The total fee is rendered once, not twice as gateway and transfer fee.");
