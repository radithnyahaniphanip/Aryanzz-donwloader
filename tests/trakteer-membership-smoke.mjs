import { runInNewContext } from "node:vm";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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
const createdPayments=[];
let createPaymentHook=null;
const paymentApi={
  async getPaymentMethods(){
    return {
      dana:{method:"dana",label:"DANA",description:"Bayar melalui DANA",status:"available",min_price:1000,max_price:null,ppn:11,login_required:false,gateway:"xendit"},
      gopay:{method:"gopay",label:"GoPay",description:"Bayar melalui GoPay",status:"available",min_price:1000,max_price:null,ppn:11,login_required:false,gateway:"midtrans"},
      ovo:{method:"ovo",label:"OVO",description:"Bayar melalui OVO",status:"available",min_price:1000,max_price:null,ppn:11,login_required:false,gateway:"xendit"},
      qris:{method:"qris",label:"QRIS",description:"Bayar dengan QRIS",status:"available",min_price:1000,max_price:null,ppn:11,login_required:false,gateway:"xendit"},
      shopeepay:{method:"shopeepay",label:"ShopeePay",description:"Not in ARYANZZ wallet selector",status:"available"},
      linkaja:{method:"linkaja",label:"LinkAja",description:"Not in ARYANZZ wallet selector",status:"available"}
    };
  },
  async getTotalAmount(method,amount,feeBySupporter){
    assert.equal(feeBySupporter,true,"The configured quote mode must include supporter-paid gateway fees.");
    const paymentFee=method==="ovo"?1500:1000;
    const transferFee=500;
    const platformFee=750;
    const ppnAmount=275;
    return {
      payment_method:method,price:amount,payment_fee:paymentFee,transfer_fee:transferFee,
      supporter_platform_fee:platformFee,extra_platform_fee:0,ppn_amount:ppnAmount,
      total_price:amount+paymentFee+transferFee+platformFee+ppnAmount,
      is_payment_fee_by_supporter:true
    };
  },
  async createPayment(creatorId,method,amount,config){
    const record={creatorId,method,amount,config};
    createdPayments.push(record);
    if(createPaymentHook)await createPaymentHook(record);
    return {
      url:new URL("https://trakteer.id/checkout/"+method+"/"+createdPayments.length),
      qrString:method==="qris"?"000201010212ARYANZZTEST":""
    };
  }
};
const wrangler=readFileSync(new URL("../wrangler.toml",import.meta.url),"utf8");
assert.match(wrangler,/\[vars\][\s\S]*?TRAKTEER_CREATOR_URL = "https:\/\/trakteer\.id\/Aryanz2855"/,"Production config must use the exact Trakteer creator profile supplied by the owner.");
assert.match(wrangler,/\[vars\][\s\S]*?TRAKTEER_PAYMENT_FEE_BY_SUPPORTER = "true"/,"Trakteer checkout fees must be configured for supporter-paid mode.");
assert.match(wrangler,/\[previews\.vars\][\s\S]*?TRAKTEER_CREATOR_URL = ""/,"Isolated Preview must not create real Trakteer payments.");

const env={
  MEMBERSHIP_PAYMENT_PROVIDER:"trakteer",
  TRAKTEER_CREATOR_URL:"https://trakteer.id/aryanzz",
  TRAKTEER_CREATOR_ID:"creator-aryanzz-test",
  TRAKTEER_PAYMENT_FEE_BY_SUPPORTER:"true",
  TRAKTEER_WEBHOOK_TOKEN:webhookToken,
  TRAKTEER_USER_API:{async getUserDetails(){return {active_unit:{data:{price:"5000.00"}}};}},
  TRAKTEER_PAYMENT_API:paymentApi
};
const base="https://aryanzz.test";
const cookie="aryanzz_device_lock="+deviceToken;
const request=(path,{method="GET",body,headers={}}={})=>new Request(base+path,{
  method,
  headers:{cookie,...(body?{"content-type":"application/json"}:{}),...headers},
  body:body?JSON.stringify(body?.planId?{...body,offerVersion:"tools-20261226"}:body):undefined
});
const store=new MembershipStore({storage:new MemoryStorage()},env);

const catalogResponse=await store.fetch(request("/api/membership/catalog"));
const catalog=await catalogResponse.json();
assert.equal(catalog.provider,"Trakteer");
assert.equal(catalog.paymentEnabled,true);
assert.deepEqual(catalog.plans.map(plan=>plan.durationDays),[30,60,90,120]);
assert.deepEqual(catalog.plans.map(plan=>plan.weeklyDurationDays),[7,14,21,28]);
assert.ok(catalog.plans.every(plan=>plan.yearlyDurationDays===365));
assert.equal(catalog.plans.find(plan=>plan.id==="starter").yearlyPrice,700000);
assert.equal(catalog.plans.find(plan=>plan.id==="max").weeklyPrice,140000);

const configResponse=await store.fetch(request("/api/membership/payment-config"));
const config=await configResponse.json();
assert.equal(config.provider,"Trakteer");
assert.equal(config.checkoutEnabled,true);
assert.equal(config.webhookReady,true);
assert.equal(config.authReady,false,"Without the D1/session binding, Trakteer must report authReady false.");
const boundStore=new MembershipStore({storage:new MemoryStorage()},{
  ...env, AUTH_DB:{prepare(){return {bind(){return {first:async()=>null}}}}}, AUTH_SESSION_SECRET:"S".repeat(32)
});
const boundConfig=await (await boundStore.fetch(request("/api/membership/payment-config"))).json();
assert.equal(boundConfig.authReady,true,"Trakteer must report the same initialized backend signal as AirPay.");
assert.deepEqual(config.methods,[]);
assert.equal(config.methodsDynamic,true);
assert.ok(config.creatorUrl.endsWith("/aryanzz/tip"));
assert.match(config.webhookUrl,/\/api\/membership\/trakteer\/webhook$/);

const tipStore=new MembershipStore({storage:new MemoryStorage()},{...env,TRAKTEER_CREATOR_URL:"https://trakteer.id/aryanzz/tip"});
const tipConfig=await (await tipStore.fetch(request("/api/membership/payment-config"))).json();
assert.equal(tipConfig.creatorUrl,"https://trakteer.id/aryanzz/tip");

const giftStore=new MembershipStore({storage:new MemoryStorage()},{...env,TRAKTEER_CREATOR_URL:"https://trakteer.id/aryanzz/gift"});
const giftConfig=await (await giftStore.fetch(request("/api/membership/payment-config"))).json();
assert.equal(giftConfig.checkoutEnabled,false);
assert.equal(giftConfig.creatorUrl,"");

assert.ok(catalog.plans.every(plan=>[plan.weeklyPrice,plan.monthlyPrice,plan.yearlyPrice].every(price=>Number.isSafeInteger(price)&&price%1000===0)));

const methodsResponse=await store.fetch(request("/api/membership/payment-methods"));
const methods=await methodsResponse.json();
assert.deepEqual(methods.methods.map(method=>method.id),["dana","gopay","ovo","qris"]);
assert.ok(methods.methods.every(method=>method.status==="available"));
assert.equal(methods.methods.find(method=>method.id==="ovo").ppnRate,11);

const quoteResponse=await store.fetch(request("/api/membership/payment-quote",{
  method:"POST",body:{planId:"starter",billingPeriod:"monthly",paymentMethod:"dana"}
}));
assert.equal(quoteResponse.status,200);
const quoted=await quoteResponse.json();
assert.equal(quoted.ok,true);
assert.equal(quoted.quote.baseAmount,170000);
assert.equal(quoted.quote.paymentFee,1000);
assert.equal(quoted.quote.transferFee,500);
assert.equal(quoted.quote.platformFee,750);
assert.equal(quoted.quote.ppnRate,11);
assert.equal(quoted.quote.ppnAmount,275);
assert.equal(quoted.quote.totalAmount,172525);

for(const route of ["/api/membership/payment-quote","/api/membership/trakteer/orders"]){
  const invalid=await store.fetch(request(route,{method:"POST",body:{planId:"starter",billingPeriod:"weekly",paymentMethod:"gopay"}}));
  assert.equal(invalid.status,422);
  assert.equal((await invalid.json()).code,"WALLET_AMOUNT_UNAVAILABLE");
}
assert.equal(createdPayments.length,0,"Rp2,000 must never open a checkout when one unit costs Rp5,000.");

const orderResponse=await store.fetch(request("/api/membership/trakteer/orders",{
  method:"POST",body:{planId:"starter",billingPeriod:"monthly",paymentMethod:"dana",customerName:"Member ARYANZZ",customerEmail:"member@example.com"}
}));
assert.equal(orderResponse.status,201);
const created=await orderResponse.json();
assert.equal(created.ok,true);
assert.equal(created.order.paymentProvider,"trakteer");
assert.equal(created.order.paymentMethod,"dana");
assert.equal(created.order.feeAmount,2525);
assert.equal(created.order.totalAmount,172525);
assert.equal(created.order.paymentBreakdown.ppnAmount,275);
assert.equal(created.order.durationDays,30);
assert.equal(created.order.billingPeriod,"monthly");
assert.equal(created.payment.provider,"Trakteer");
assert.equal(created.payment.method,"dana");
assert.equal(created.payment.methodName,"DANA");
assert.equal(created.payment.supportReference,created.order.supportReference);
assert.ok(created.payment.payUrl.endsWith("/checkout/dana/1"));
assert.equal(created.order.status,"pending");
assert.equal(createdPayments[0].creatorId,"creator-aryanzz-test");
assert.equal(createdPayments[0].method,"dana");
assert.equal(createdPayments[0].amount,created.order.amount/5000);
assert.ok(createdPayments[0].config.support_message.includes(created.order.supportReference));
assert.equal(createdPayments[0].config.display_name,"Member ARYANZZ");
assert.equal(await store.ctx.storage.getAlarm(),created.order.checkoutExpiresAt);

const invalidOvoResponse=await store.fetch(request("/api/membership/trakteer/orders",{
  method:"POST",body:{planId:"pro",billingPeriod:"weekly",paymentMethod:"ovo",ovoPhone:"123"}
}));
assert.equal(invalidOvoResponse.status,400);
assert.equal((await invalidOvoResponse.json()).code,"TRAKTEER_OVO_PHONE_REQUIRED");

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
assert.equal(me.orders[0].paymentMethod,"dana");
assert.equal(me.orders[0].totalAmount,172525);

const weeklyOrderResponse=await store.fetch(request("/api/membership/trakteer/orders",{
  method:"POST",body:{planId:"pro",billingPeriod:"weekly",paymentMethod:"gopay"}
}));
assert.equal(weeklyOrderResponse.status,201);
const weeklyOrder=await weeklyOrderResponse.json();
assert.equal(weeklyOrder.order.amount,15000);
assert.equal(weeklyOrder.order.durationDays,14);
assert.equal(weeklyOrder.order.billingPeriod,"weekly");
assert.equal(weeklyOrder.order.paymentMethod,"gopay");
assert.ok(weeklyOrder.payment.payUrl.endsWith("/checkout/gopay/2"));
const weeklyEvent={...paidEvent,transaction_id:"trx-aryanzz-weekly",supporter_message:weeklyOrder.order.supportReference,price:weeklyOrder.order.amount,created_at:new Date(weeklyOrder.order.createdAt+1000).toISOString()};
const weeklyWebhook=await store.fetch(new Request(base+"/api/membership/trakteer/webhook",{
  method:"POST",headers:{"content-type":"application/json","X-Webhook-Token":webhookToken},body:JSON.stringify(weeklyEvent)
}));
assert.equal((await weeklyWebhook.json()).status,"paid");
const afterWeekly=await (await store.fetch(request("/api/membership/me"))).json();
assert.equal(afterWeekly.membership.tier,"pro");
assert.equal(afterWeekly.membership.durationDays,14);
assert.equal(afterWeekly.orders[0].paymentMethod,"gopay");

const yearlyOrderResponse=await store.fetch(request("/api/membership/trakteer/orders",{
  method:"POST",body:{planId:"max",billingPeriod:"yearly",paymentMethod:"ovo",ovoPhone:"081234567890"}
}));
assert.equal(yearlyOrderResponse.status,201);
const yearlyOrder=await yearlyOrderResponse.json();
assert.equal(yearlyOrder.order.amount,1700000);
assert.equal(yearlyOrder.order.durationDays,365);
assert.equal(yearlyOrder.order.billingPeriod,"yearly");
assert.equal(yearlyOrder.order.paymentMethod,"ovo");
assert.equal(createdPayments.at(-1).config.ovo_phone,"081234567890");
const yearlyEvent={...paidEvent,transaction_id:"trx-aryanzz-yearly",supporter_message:yearlyOrder.order.supportReference,price:yearlyOrder.order.amount,created_at:new Date(yearlyOrder.order.createdAt+1000).toISOString()};
const yearlyWebhook=await store.fetch(new Request(base+"/api/membership/trakteer/webhook",{
  method:"POST",headers:{"content-type":"application/json","X-Webhook-Token":webhookToken},body:JSON.stringify(yearlyEvent)
}));
assert.equal((await yearlyWebhook.json()).status,"paid");
const afterYearly=await (await store.fetch(request("/api/membership/me"))).json();
assert.equal(afterYearly.membership.tier,"max");
assert.equal(afterYearly.membership.durationDays,365);
assert.equal(afterYearly.orders[0].paymentMethod,"ovo");

const duplicateResponse=await store.fetch(new Request(base+"/api/membership/trakteer/webhook",{
  method:"POST",
  headers:{"content-type":"application/json","X-Webhook-Token":webhookToken},
  body:JSON.stringify(paidEvent)
}));
assert.equal((await duplicateResponse.json()).duplicate,true);

const expiryStore=new MembershipStore({storage:new MemoryStorage()},env);
const expiryResponse=await expiryStore.fetch(request("/api/membership/trakteer/orders",{
  method:"POST",body:{planId:"starter",billingPeriod:"monthly",paymentMethod:"qris"}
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

// A fast webhook can arrive before the createPayment HTTP request resolves.
// It must activate membership without being overwritten back to pending.
const raceStore=new MembershipStore({storage:new MemoryStorage()},env);
createPaymentHook=async record=>{
  const match=String(record.config.support_message||"").match(/ARYANZZ-[A-Z0-9]{16}/);
  assert.ok(match,"The support reference must be embedded before payment creation.");
  const orderId=await raceStore.ctx.storage.get("trakteer-reference:"+match[0]);
  const pendingOrder=await raceStore.ctx.storage.get("order:"+orderId);
  assert.equal(pendingOrder.status,"creating");
  const earlyEvent={
    type:"tip",transaction_id:"trx-early-webhook",
    supporter_message:record.config.support_message,price:record.amount*5000,
    created_at:new Date(pendingOrder.createdAt+1000).toISOString()
  };
  const earlyResponse=await raceStore.fetch(new Request(base+"/api/membership/trakteer/webhook",{
    method:"POST",headers:{"content-type":"application/json","X-Webhook-Token":webhookToken},
    body:JSON.stringify(earlyEvent)
  }));
  assert.equal((await earlyResponse.json()).status,"paid");
};
const raceResponse=await raceStore.fetch(request("/api/membership/trakteer/orders",{
  method:"POST",body:{planId:"starter",billingPeriod:"monthly",paymentMethod:"qris"}
}));
createPaymentHook=null;
assert.equal(raceResponse.status,201);
const raceOrder=await raceResponse.json();
assert.equal(raceOrder.order.status,"paid","A webhook received during checkout creation must remain paid.");
assert.equal(raceOrder.order.paymentMethod,"qris");
assert.equal((await raceStore.fetch(request("/api/membership/me"))).status,200);
const raceMe=await (await raceStore.fetch(request("/api/membership/me"))).json();
assert.equal(raceMe.membership.status,"active");

console.log("Trakteer e-wallet checkout, quote, webhook, race, and expiry smoke tests passed.");


// Run the real browser-side expiry classifier and status handler with a
// mocked Trakteer order. An elapsed window must not imply payment failure.
const ui = readFileSync(new URL("../public/membership-ui.js",import.meta.url),"utf8");
const expiryStart = ui.indexOf("  function isTrakteerCheckoutExpired");
const expiryEnd = ui.indexOf("  async function pollLoop",expiryStart);
assert.ok(expiryStart>=0 && expiryEnd>expiryStart);
const expiryHelpers = ui.slice(expiryStart,expiryEnd);
assert.ok(expiryHelpers, "Checkout expiry UI must be covered");
const pendingExpired = { paymentProvider:"trakteer", status:"pending", checkoutExpiresAt:Date.now()-1000 };
const events = [];
const clockLabel = { textContent:"" };
const context = {
  state:{activeOrderId:"test-order"},
  api:async()=>({response:{ok:true},data:{ok:true,order:pendingExpired}}),
  closePaymentActions:()=>events.push("closed"),
  byId:()=>clockLabel,
  setMessage:(message)=>events.push(message)
};
assert.equal(await runInNewContext(expiryHelpers+"\npollOnce()",context),true);
assert.equal(events[0],"closed","No payment link remains after the checkout deadline");
assert.match(events[1],/Status pembayaran masih diperiksa/);
assert.doesNotMatch(events[1],/AirPay|Trakteer|Kaskuy|berhasil/i);
assert.match(clockLabel.textContent,/Jika sudah membayar/);
assert.match(ui,/const payUrl = checkoutExpired \? "" : safeProviderLink/);
assert.match(ui,/awaitingTrakteer \? "MENUNGGU KONFIRMASI"/);

// Keep existing QRIS for public site releases without a Trakteer token.
const rolloutEnv={...env,MEMBERSHIP_PAYMENT_PROVIDER:"trakteer-when-ready",TRAKTEER_WEBHOOK_TOKEN:""};
const notReadyStore=new MembershipStore({storage:new MemoryStorage()},rolloutEnv);
const fallbackCatalog=await (await notReadyStore.fetch(request("/api/membership/catalog"))).json();
assert.equal(fallbackCatalog.provider,"AirPay QRIS");
const blockedDirect=await notReadyStore.fetch(request("/api/membership/trakteer/orders",{method:"POST",body:{planId:"starter",billingPeriod:"monthly",paymentMethod:"qris"}}));
assert.equal(blockedDirect.status,503);
const readyRollout=new MembershipStore({storage:new MemoryStorage()},{...rolloutEnv,TRAKTEER_WEBHOOK_TOKEN:webhookToken});
assert.equal((await (await readyRollout.fetch(request("/api/membership/catalog"))).json()).provider,"Trakteer");

const hybridStore=new MembershipStore({storage:new MemoryStorage()},env);
hybridStore.trakteerPaymentMethods=async()=>[{id:"gopay",name:"GoPay"}];
hybridStore.qrisGatewayReady=async()=>true;
const hybrid=await (await hybridStore.fetch(request("/api/membership/payment-methods"))).json();
assert.deepEqual(hybrid.methods.map(m=>m.id),["qris","gopay"]);
assert.equal(hybrid.methods[0].rail,"qris-gateway");
hybridStore.trakteerPaymentMethods=async()=>[{id:"qris",name:"QRIS"},{id:"gopay",name:"GoPay"}];
const noDuplicate=await (await hybridStore.fetch(request("/api/membership/payment-methods"))).json();
assert.equal(noDuplicate.methods.filter(m=>m.id==="qris").length,1);
assert.equal(noDuplicate.methods[0].rail,undefined);
hybridStore.trakteerPaymentMethods=async()=>[{id:"gopay",name:"GoPay"}];
hybridStore.qrisGatewayReady=async()=>false;
const noLegacy=await (await hybridStore.fetch(request("/api/membership/payment-methods"))).json();
assert.deepEqual(noLegacy.methods.map(m=>m.id),["gopay"]);
let enteredResolve,releaseResolve;
const entered=new Promise(r=>{enteredResolve=r;});
const release=new Promise(r=>{releaseResolve=r;});
hybridStore.createOrder=async(_request,session,qrisOnly)=>{
  assert.ok(session?.id);assert.equal(qrisOnly,true);enteredResolve();
  await release;return new Response("QRIS");
};
const first=hybridStore.fetch(request("/api/membership/qris/orders",{method:"POST",body:{paymentMethod:"qris"}}));
await entered;
const concurrent=await hybridStore.fetch(request("/api/membership/trakteer/orders",{method:"POST",body:{paymentMethod:"gopay"}}));
assert.equal(concurrent.status,409,"Concurrent checkouts on different rails must not make two invoices.");
releaseResolve();assert.equal(await (await first).text(),"QRIS");
console.log("QRIS and GoPay coexist, direct options are not invented, cross-provider checkout is serialized.");
