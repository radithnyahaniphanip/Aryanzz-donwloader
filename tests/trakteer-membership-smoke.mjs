import assert from "node:assert/strict";
import { MembershipStore } from "../src/membership-store.js";

class MemoryStorage {
  constructor(){this.data=new Map();this.alarm=null;}
  async get(key){return this.data.get(key);}
  async put(key,value){this.data.set(key,structuredClone(value));}
  async delete(key){return this.data.delete(key);}
  async list({prefix="",limit=1000}={}) {
    const entries=[...this.data.entries()].filter(([key])=>key.startsWith(prefix)).slice(0,limit);
    return new Map(entries.map(([key,value])=>[key,structuredClone(value)]));
  }
  async getAlarm(){return this.alarm;}
  async setAlarm(value){this.alarm=value;return true;}
  async deleteAlarm(){this.alarm=null;return true;}
}

const deviceToken="a".repeat(64);
const webhookToken="trhook-test-secret-for-aryanzz-smoke";
const env={
  MEMBERSHIP_PAYMENT_PROVIDER:"trakteer",
  TRAKTEER_CREATOR_URL:"https://trakteer.id/aryanzz",
  TRAKTEER_WEBHOOK_TOKEN:webhookToken
};
const store=new MembershipStore({storage:new MemoryStorage()},env);
const base="https://aryanzz.test";
const cookie="aryanzz_device_lock="+deviceToken;
const request=(path,{method="GET",body,headers={}}={})=>new Request(base+path,{
  method,
  headers:{cookie,...(body?{"content-type":"application/json"}:{}),...headers},
  body:body?JSON.stringify(body):undefined
});

const catalogResponse=await store.fetch(request("/api/membership/catalog"));
const catalog=await catalogResponse.json();
assert.equal(catalog.provider,"Trakteer");
assert.equal(catalog.paymentEnabled,true);
assert.deepEqual(catalog.plans.map(plan=>plan.durationDays),[30,60,90,120],"Trakteer must preserve each tier's monthly access duration.");
assert.deepEqual(catalog.plans.map(plan=>plan.weeklyDurationDays),[7,14,21,28],"Trakteer must preserve each tier's weekly access duration.");
assert.ok(catalog.plans.every(plan=>plan.yearlyDurationDays===365),"Annual Trakteer packages must remain 365 days.");
assert.equal(catalog.plans.find(plan=>plan.id==="starter").yearlyPrice,700000);
assert.equal(catalog.plans.find(plan=>plan.id==="max").weeklyPrice,140000);

const configResponse=await store.fetch(request("/api/membership/payment-config"));
const config=await configResponse.json();
assert.equal(config.provider,"Trakteer");
assert.equal(config.checkoutEnabled,true);
assert.equal(config.webhookReady,true);
assert.deepEqual(config.methods,[],"Trakteer payment methods must not be hardcoded as universally available.");
assert.equal(config.methodsDynamic,true,"The actual methods are chosen by Trakteer for each supporter.");
assert.ok(config.creatorUrl.endsWith("/aryanzz/tip"),"Creator URL should default to the membership-compatible Simple Page.");
assert.match(config.webhookUrl,/\/api\/membership\/trakteer\/webhook$/);

const tipStore=new MembershipStore({storage:new MemoryStorage()},{...env,TRAKTEER_CREATOR_URL:"https://trakteer.id/aryanzz/tip"});
const tipConfig=await (await tipStore.fetch(request("/api/membership/payment-config"))).json();
assert.equal(tipConfig.creatorUrl,"https://trakteer.id/aryanzz/tip","Explicit Trakteer Simple Page URLs must be preserved.");

const giftStore=new MembershipStore({storage:new MemoryStorage()},{...env,TRAKTEER_CREATOR_URL:"https://trakteer.id/aryanzz/gift"});
const giftConfig=await (await giftStore.fetch(request("/api/membership/payment-config"))).json();
assert.equal(giftConfig.checkoutEnabled,false,"Stream Gift must not be offered for membership rewards.");
assert.equal(giftConfig.creatorUrl,"","Stream Gift is not an allowed membership checkout page.");

assert.ok(catalog.plans.every(plan=>[plan.weeklyPrice,plan.monthlyPrice,plan.yearlyPrice].every(price=>Number.isSafeInteger(price)&&price%1000===0)),"Every package price must be payable as an exact number of Rp1,000 Trakteer units.");

const methodsResponse=await store.fetch(request("/api/membership/payment-methods"));
const methods=await methodsResponse.json();
assert.deepEqual(methods.methods.map(method=>method.id),["dana","gopay","ovo","qris","shopeepay","linkaja","bank","uob-ezpay"]);

const orderResponse=await store.fetch(request("/api/membership/orders",{
  method:"POST",body:{planId:"starter",billingPeriod:"monthly"}
}));
assert.equal(orderResponse.status,201);
const created=await orderResponse.json();
assert.equal(created.ok,true);
assert.equal(created.order.paymentProvider,"trakteer");
assert.equal(created.order.feeAmount,null,"Do not invent a zero Trakteer payment fee.");
assert.equal(created.order.durationDays,30);
assert.equal(created.order.billingPeriod,"monthly");
assert.equal(created.payment.provider,"Trakteer");
assert.equal(created.payment.methodsDynamic,true,"Checkout must defer method availability to Trakteer.");
assert.equal(created.order.supportReference,created.payment.supportReference);
assert.ok(created.payment.payUrl.endsWith("/aryanzz/tip"));
assert.equal(created.order.status,"pending");
assert.equal(await store.ctx.storage.getAlarm(),created.order.checkoutExpiresAt,"Trakteer expiry should schedule one alarm at checkout expiry, not frequent status polling.");

const invalidTokenResponse=await store.fetch(new Request(base+"/api/membership/trakteer/webhook",{
  method:"POST",
  headers:{"content-type":"application/json","X-Webhook-Token":"wrong-token"},
  body:JSON.stringify({type:"tip",transaction_id:"trx-invalid",supporter_message:created.order.supportReference,price:created.order.amount,created_at:new Date().toISOString()})
}));
assert.equal(invalidTokenResponse.status,401);

const wrongAmountResponse=await store.fetch(new Request(base+"/api/membership/trakteer/webhook",{
  method:"POST",
  headers:{"content-type":"application/json","X-Webhook-Token":webhookToken},
  body:JSON.stringify({type:"tip",transaction_id:"trx-wrong-amount",supporter_message:"wrong amount "+created.order.supportReference,price:created.order.amount+1,created_at:new Date(created.order.createdAt+500).toISOString()})
}));
assert.equal((await wrongAmountResponse.json()).ignored,true);

const ignoredResponse=await store.fetch(new Request(base+"/api/membership/trakteer/webhook",{
  method:"POST",
  headers:{"content-type":"application/json","X-Webhook-Token":webhookToken},
  body:JSON.stringify({type:"tip",transaction_id:"trx-ignored",supporter_message:"not-the-order-code",price:created.order.amount,created_at:new Date().toISOString()})
}));
assert.equal((await ignoredResponse.json()).ignored,true);

const paidEvent={
  type:"tip",
  transaction_id:"trx-aryanzz-001",
  supporter_message:"Membership ARYANZZ "+created.order.supportReference,
  price:created.order.amount,
  unit:"Membership Starter",
  quantity:1,
  created_at:new Date(created.order.createdAt+1000).toISOString()
};
const webhookResponse=await store.fetch(new Request(base+"/api/membership/trakteer/webhook",{
  method:"POST",
  headers:{"content-type":"application/json","X-Webhook-Token":webhookToken},
  body:JSON.stringify(paidEvent)
}));
assert.equal(webhookResponse.status,200);
assert.equal((await webhookResponse.json()).status,"paid");

const meResponse=await store.fetch(request("/api/membership/me"));
const me=await meResponse.json();
assert.equal(me.membership.status,"active");
assert.equal(me.membership.tier,"starter");
assert.equal(me.membership.durationDays,30);
assert.equal(me.orders[0].status,"paid");
assert.equal(me.orders[0].paymentProvider,"trakteer");

const weeklyOrderResponse=await store.fetch(request("/api/membership/trakteer/orders",{
  method:"POST",body:{planId:"pro",billingPeriod:"weekly"}
}));
assert.equal(weeklyOrderResponse.status,201);
const weeklyOrder=await weeklyOrderResponse.json();
assert.equal(weeklyOrder.order.amount,15000);
assert.equal(weeklyOrder.order.durationDays,14);
assert.equal(weeklyOrder.order.billingPeriod,"weekly");
const weeklyEvent={...paidEvent,transaction_id:"trx-aryanzz-weekly",supporter_message:weeklyOrder.order.supportReference,price:weeklyOrder.order.amount,created_at:new Date(weeklyOrder.order.createdAt+1000).toISOString()};
const weeklyWebhook=await store.fetch(new Request(base+"/api/membership/trakteer/webhook",{
  method:"POST",headers:{"content-type":"application/json","X-Webhook-Token":webhookToken},body:JSON.stringify(weeklyEvent)
}));
assert.equal((await weeklyWebhook.json()).status,"paid");
const afterWeekly=await (await store.fetch(request("/api/membership/me"))).json();
assert.equal(afterWeekly.membership.tier,"pro");
assert.equal(afterWeekly.membership.durationDays,14);

const yearlyOrderResponse=await store.fetch(request("/api/membership/trakteer/orders",{
  method:"POST",body:{planId:"max",billingPeriod:"yearly"}
}));
assert.equal(yearlyOrderResponse.status,201);
const yearlyOrder=await yearlyOrderResponse.json();
assert.equal(yearlyOrder.order.amount,1700000);
assert.equal(yearlyOrder.order.durationDays,365);
assert.equal(yearlyOrder.order.billingPeriod,"yearly");
const yearlyEvent={...paidEvent,transaction_id:"trx-aryanzz-yearly",supporter_message:yearlyOrder.order.supportReference,price:yearlyOrder.order.amount,created_at:new Date(yearlyOrder.order.createdAt+1000).toISOString()};
const yearlyWebhook=await store.fetch(new Request(base+"/api/membership/trakteer/webhook",{
  method:"POST",headers:{"content-type":"application/json","X-Webhook-Token":webhookToken},body:JSON.stringify(yearlyEvent)
}));
assert.equal((await yearlyWebhook.json()).status,"paid");
const afterYearly=await (await store.fetch(request("/api/membership/me"))).json();
assert.equal(afterYearly.membership.tier,"max");
assert.equal(afterYearly.membership.durationDays,365);

const duplicateResponse=await store.fetch(new Request(base+"/api/membership/trakteer/webhook",{
  method:"POST",
  headers:{"content-type":"application/json","X-Webhook-Token":webhookToken},
  body:JSON.stringify(paidEvent)
}));
assert.equal((await duplicateResponse.json()).duplicate,true);

// A Trakteer order has no payment-status API to poll. At expiry, its single
// scheduled alarm must mark it expired and clear itself instead of polling.
const expiryStore=new MembershipStore({storage:new MemoryStorage()},env);
const expiryResponse=await expiryStore.fetch(request("/api/membership/trakteer/orders",{
  method:"POST",body:{planId:"starter",billingPeriod:"monthly"}
}));
assert.equal(expiryResponse.status,201);
const expiryCreated=await expiryResponse.json();
const storedExpiryOrder=await expiryStore.ctx.storage.get("order:"+expiryCreated.order.id);
storedExpiryOrder.checkoutExpiresAt=Date.now()-1000;
await expiryStore.ctx.storage.put("order:"+storedExpiryOrder.id,storedExpiryOrder);
await expiryStore.alarm();
const expiredOrder=await expiryStore.ctx.storage.get("order:"+storedExpiryOrder.id);
assert.equal(expiredOrder.status,"expired","The expiry alarm must expire a Trakteer order without an API poll.");
assert.equal(await expiryStore.ctx.storage.getAlarm(),null,"The expiry alarm must clear after all Trakteer orders are final.");

console.log("Trakteer membership checkout/webhook and expiry alarm smoke tests passed.");
