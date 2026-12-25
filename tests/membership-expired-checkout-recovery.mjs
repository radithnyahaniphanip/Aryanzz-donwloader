import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MembershipStore } from "../src/membership-store.js";

class MemoryStorage {
  constructor(){this.map=new Map();this.alarm=null}
  async get(k){return structuredClone(this.map.get(k))}
  async put(k,v){this.map.set(k,structuredClone(v))}
  async delete(k){this.map.delete(k)}
  async list({prefix="",limit=1000}={}){
    return new Map([...this.map].filter(([key])=>key.startsWith(prefix)).slice(0,limit).map(([k,v])=>[k,structuredClone(v)]))
  }
  async getAlarm(){return this.alarm}
  async setAlarm(v){this.alarm=v}
  async deleteAlarm(){this.alarm=null}
}
const script=readFileSync(new URL("../public/membership-ui.js",import.meta.url),"utf8");
assert.ok(script.includes('order.status === "pending" && order.replacementAllowed'),
 "Client must release an unpayable old checkout once AirPay expiry is confirmed by server");
assert.ok(script.includes('order.replacementAllowed ? "Checkout baru →" : "Periksa"'),
 "Expired QR receipt must have a new checkout action");
assert.ok(script.includes('!order.replacementAllowed'),
 "Page reload must not resurrect an expired QR");
const cookie="aryanzz_device_lock="+"e".repeat(64);
const env={AIRPAY_API_KEY:"ak_test_aryanzz-expired-invoice-regression",ARYANZZ_PAYMENT_MODE:"sandbox"};
const req=(path,method="GET",body={planId:"starter",billingPeriod:"weekly",paymentMethod:"qris"})=>
  new Request("https://aryanzz.test"+path,{method,headers:{
    cookie,...(method==="POST"?{"content-type":"application/json"}:{})
  },...(method==="POST"?{body:JSON.stringify(body?.planId?{...body,offerVersion:"tools-20261226"}:body)}:{})});

const originalFetch=globalThis.fetch;
let statusMode="Pending",createCalls=0,statusCalls=0;
try{
  globalThis.fetch=async (url,init={})=>{
    const u=new URL(url);
    if(u.pathname==="/api/qris/status"){
      statusCalls++;
      const transactionId=u.searchParams.get("transaction_id");
      return new Response(JSON.stringify({success:true,data:{transaction_id:transactionId,status:statusMode}}),{status:200});
    }
    if(u.pathname==="/api/qris/create"){
      createCalls++;
      const body=JSON.parse(init.body);
      const total=body.amount+350;
      return new Response(JSON.stringify({success:true,data:{
        transaction_id:"NEW-AIRPAY-"+createCalls,external_id:body.external_id,
        status:"Pending",base_amount:body.amount,fee_amount:350,total_amount:total,
        qr_url:"https://airpaygateway.site/qr/test-new.png",
        pay_url:"https://airpaygateway.site/invoice/test-new",
        expiry_at:new Date(Date.now()+15*60*1000).toISOString()
      }}),{status:200});
    }
    throw new Error("Unexpected gateway request "+url);
  };

  const storage=new MemoryStorage(),store=new MembershipStore({storage},env);
  const session=await store.session(req("/api/membership/me"));
  const base={userId:session.id,planId:"starter",planName:"Starter · Mingguan",
    billingPeriod:"weekly",paymentMethod:"qris",amount:2000,totalAmount:2350,feeAmount:350,
    status:"pending",transactionId:"PREVIOUS-EXPIRED-AIRPAY",
    createdAt:Date.now()-40*60*1000,
    checkoutExpiresAt:Date.now()-30*60*1000,
    expiryAt:new Date(Date.now()-25*60*1000).toISOString(),
    qrUrl:"https://airpaygateway.site/qr/expired.png"};
  const old={...base,id:"ARYM-OLD-EXPIRED-ABC1"};
  await storage.put("order:"+old.id,old);
  await storage.put("orders:"+session.id,[old]);

  const me=await (await store.fetch(req("/api/membership/me"))).json();
  assert.equal(me.orders[0].status,"pending","Payment pending must stay pending for late reconciliation");
  assert.equal(me.orders[0].replacementAllowed,true,"Expired QR must unlock new checkout after gateway expiry+grace");
  const status=await (await store.fetch(req("/api/membership/orders/status?orderId="+old.id))).json();
  assert.equal(status.order.status,"pending","Provider Pending should never be faked as paid/expired");
  assert.equal(status.order.replacementAllowed,true);

  const created=await store.fetch(req("/api/membership/orders","POST"));
  assert.equal(created.status,201,"New checkout must be possible after provider expiry+grace");
  assert.equal(createCalls,1);
  const createdBody=await created.json();
  assert.notEqual(createdBody.order.id,old.id);
  assert.equal((await storage.get("order:"+old.id)).status,"pending","Old QR must remain reconcilable");
  assert.ok(statusCalls>=2,"Old invoice must be checked against AirPay before replacement");

  statusMode="Success";
  const oldPaid=await (await store.fetch(req("/api/membership/orders/status?orderId="+old.id))).json();
  assert.equal(oldPaid.order.status,"paid","Late verified success must still activate the older invoice");
  assert.equal(oldPaid.membership.status,"active");
  assert.equal(oldPaid.membership.tier,"starter");

  const storage2=new MemoryStorage(),store2=new MembershipStore({storage:storage2},env);
  const sess2=await store2.session(req("/api/membership/me"));
  const withinGrace={...base,id:"ARYM-GRACE-PENDING-ABC2",
    expiryAt:new Date(Date.now()-60*1000).toISOString()};
  await storage2.put("order:"+withinGrace.id,withinGrace);
  await storage2.put("orders:"+sess2.id,[withinGrace]);
  statusMode="Pending";
  const blocked=await store2.fetch(req("/api/membership/orders","POST"));
  assert.equal(blocked.status,409,"Still within 2m grace: cannot create an overlapping QR");
  assert.equal((await blocked.json()).code,"PENDING_ORDER_EXISTS");
  assert.equal(createCalls,1);

  statusMode="Kedaluwarsa";
  const markedExpired=await (await store2.fetch(req("/api/membership/orders/status?orderId="+withinGrace.id))).json();
  assert.equal(markedExpired.order.status,"expired","Indonesian final status from gateway is recognized");
  assert.equal((await storage2.get("order:"+withinGrace.id)).status,"expired");
  const afterFinal=await store2.fetch(req("/api/membership/orders","POST"));
  assert.equal(afterFinal.status,201,"Verified provider expiration removes pending lock immediately");

  // AirPay documents that a late settlement can change Expired to Success.
  // Verify that an expired QR can still be credited once AirPay says paid.
  statusMode="Success";
  const lateSuccess=await (await store2.fetch(req("/api/membership/orders/status?orderId="+withinGrace.id))).json();
  assert.equal(lateSuccess.order.status,"paid","Previously expired invoice must accept later verified Success");
  assert.equal(lateSuccess.membership.status,"active","Late success must activate membership");
  assert.equal(lateSuccess.membership.tier,"starter");

  // An alarm must also recheck recent expired invoices without browser action.
  const expiredForAlarm={...base,id:"ARYM-ALARM-EXPIRED-ABC4",status:"expired",
    expiryAt:new Date(Date.now()-15*60*1000).toISOString(),
    lastCheckedAt:Date.now()-7*60*1000,
    transactionId:"ALARM-LATE-PAYMENT"};
  await storage2.put("order:"+expiredForAlarm.id,expiredForAlarm);
  await storage2.put("orders:"+sess2.id,[expiredForAlarm,...await storage2.get("orders:"+sess2.id)]);
  await store2.alarm();
  assert.equal((await storage2.get("order:"+expiredForAlarm.id)).status,"paid",
    "Alarm must detect recent expired-to-paid transition");

  const storage3=new MemoryStorage(),store3=new MembershipStore({storage:storage3},env);
  const sess3=await store3.session(req("/api/membership/me"));
  const unreachable={...base,id:"ARYM-STATUS-FAIL-ABC3"};
  await storage3.put("order:"+unreachable.id,unreachable);
  await storage3.put("orders:"+sess3.id,[unreachable]);
  globalThis.fetch=async (url,init={})=>{
    const u=new URL(url);
    if(u.pathname==="/api/qris/status")return new Response(JSON.stringify({success:false,message:"Temporarily unavailable"}),{status:503});
    if(u.pathname==="/api/qris/create"){
      const b=JSON.parse(init.body);
      createCalls++;
      return new Response(JSON.stringify({success:true,data:{
        transaction_id:"NEW-FALLBACK-"+createCalls,external_id:b.external_id,status:"Pending",
        base_amount:b.amount,fee_amount:350,total_amount:b.amount+350,
        qr_url:"https://airpaygateway.site/qr/new.png",pay_url:"https://airpaygateway.site/invoice/new",
        expiry_at:new Date(Date.now()+15*60*1000).toISOString()
      }}),{status:200});
    }
    throw new Error("Unexpected "+url);
  };
  const stillAllowed=await store3.fetch(req("/api/membership/orders","POST"));
  assert.equal(stillAllowed.status,201,"Signed invoice expiry+grace unlocks checkout if AirPay status endpoint is temporarily unavailable");
  assert.equal((await storage3.get("order:"+unreachable.id)).status,"pending","Even while status API is down, preserve older pending record");
} finally{
  globalThis.fetch=originalFetch;
}
console.log("ARYANZZ AirPay expired QR recovery and late-success reconciliation regression passed.");
