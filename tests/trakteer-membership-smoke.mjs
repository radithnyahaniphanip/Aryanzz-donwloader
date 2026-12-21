import assert from "node:assert/strict";
import { MembershipStore } from "../src/membership-store.js";

class MemoryStorage {
  constructor(){this.data=new Map();}
  async get(key){return this.data.get(key);}
  async put(key,value){this.data.set(key,structuredClone(value));}
  async delete(key){return this.data.delete(key);}
  async list({prefix="",limit=1000}={}) {
    const entries=[...this.data.entries()].filter(([key])=>key.startsWith(prefix)).slice(0,limit);
    return new Map(entries.map(([key,value])=>[key,structuredClone(value)]));
  }
  async getAlarm(){return null;}
  async setAlarm(){return true;}
  async deleteAlarm(){return true;}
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
assert.ok(catalog.plans.every(plan=>plan.durationDays===30),"All Trakteer membership tiers must be 30 days.");

const configResponse=await store.fetch(request("/api/membership/payment-config"));
const config=await configResponse.json();
assert.equal(config.provider,"Trakteer");
assert.equal(config.checkoutEnabled,true);
assert.equal(config.webhookReady,true);
assert.match(config.webhookUrl,/\/api\/membership\/trakteer\/webhook$/);

const methodsResponse=await store.fetch(request("/api/membership/payment-methods"));
const methods=await methodsResponse.json();
assert.deepEqual(methods.methods.map(method=>method.id),["dana","gopay","ovo","qris","shopeepay","linkaja","bank"]);

const orderResponse=await store.fetch(request("/api/membership/orders",{
  method:"POST",body:{planId:"starter",billingPeriod:"monthly"}
}));
assert.equal(orderResponse.status,201);
const created=await orderResponse.json();
assert.equal(created.ok,true);
assert.equal(created.order.paymentProvider,"trakteer");
assert.equal(created.order.durationDays,30);
assert.equal(created.payment.provider,"Trakteer");
assert.equal(created.order.supportReference,created.payment.supportReference);
assert.ok(created.payment.payUrl.startsWith("https://trakteer.id/"));
assert.equal(created.order.status,"pending");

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

const duplicateResponse=await store.fetch(new Request(base+"/api/membership/trakteer/webhook",{
  method:"POST",
  headers:{"content-type":"application/json","X-Webhook-Token":webhookToken},
  body:JSON.stringify(paidEvent)
}));
assert.equal((await duplicateResponse.json()).duplicate,true);

console.log("Trakteer membership checkout/webhook smoke test passed.");
