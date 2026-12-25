import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {readFileSync} from "node:fs";
import {MembershipStore} from "../src/membership-store.js";
import {kaskuyReady,validateKaskuyPayment,safeKaskuyUrl} from "../src/kaskuy-qris.js";
class Storage{
 constructor(){this.values=new Map();}
 async get(k){return this.values.get(k);}
 async put(k,v){this.values.set(k,structuredClone(v));}
 async delete(k){this.values.delete(k);}
 async list({prefix="",limit=1000}={}){return new Map([...this.values].filter(([k])=>k.startsWith(prefix)).slice(0,limit));}
 async getAlarm(){return null;}
 async setAlarm(t){this.alarm=t;}
 async deleteAlarm(){this.alarm=null;}
}
const key="qris_test_EXAMPLE_ONLY_NOT_VALID_PAYMENT_KEY_12345678";
const webhookSecret="fake_kaskuy_webhook_secret_1234567890";
const env={KASKUY_QRIS_API_KEY:key,KASKUY_QRIS_WEBHOOK_SECRET:webhookSecret,
 ARYANZZ_PAYMENT_MODE:"sandbox"};
assert.ok(kaskuyReady(env));
assert.equal(kaskuyReady({...env,KASKUY_QRIS_WEBHOOK_SECRET:""}),false);
assert.equal(safeKaskuyUrl("https://evil.example/pay/PAY-TEST1234"),"");
assert.equal(safeKaskuyUrl("http://qris.kaskuy.com/pay/PAY-TEST1234"),"");
assert.equal(safeKaskuyUrl("https://qris.kaskuy.com/pay/PAY-TEST1234"),"https://qris.kaskuy.com/pay/PAY-TEST1234");
const cookie="aryanzz_device_lock="+"a".repeat(64);
const request=(path,method="GET",body=null)=>new Request("https://aryanzz.test"+path,{
 method,headers:{cookie,...(body?{"content-type":"application/json"}:{})},
 ...(body?{body:JSON.stringify(body?.planId?{...body,offerVersion:"tools-20261226"}:body)}:{})});
const storage=new Storage(),store=new MembershipStore({storage},env);
let gatewayState="PENDING",invoice=null,created=0,readCount=0,airPayCalls=0;
let kaskuyRefusal=0;
const originalFetch=globalThis.fetch;
function details(status="PENDING"){
 return {payment_id:"PAY-TEST1234",invoice:invoice.invoice,amount:invoice.amount,
  unique_code:137,total_amount:invoice.amount+137,status,environment:"TEST",
  qr_url:"https://qris.kaskuy.com/pay/PAY-TEST1234/qris.svg",
  payment_url:"https://qris.kaskuy.com/pay/PAY-TEST1234",
  expires_at:new Date(Date.now()+15*60*1000).toISOString(),
  ...(status==="PAID"?{paid_at:new Date().toISOString()}:{})};
}
globalThis.fetch=async (input,options={})=>{
 const url=new URL(input.toString());
 if(url.hostname==="airpaygateway.site"){
  airPayCalls++;
  return new Response(JSON.stringify({success:false,message:"Forbidden"}),{status:403});
 }
 assert.equal(url.hostname,"qris.kaskuy.com","Only real fixed Kaskuy API host may receive secret");
 assert.equal(options.headers.authorization,"Bearer "+key,"Secret is used only in server request");
 if(url.pathname==="/api/v1/payments"&&options.method==="POST"){
  if(kaskuyRefusal)return new Response(JSON.stringify({success:false,error:{code:"MOCK_REJECTION"}}),{status:kaskuyRefusal});
  created++;const body=JSON.parse(options.body);invoice=body;
  assert.ok(/^ARYM-/.test(body.invoice));assert.equal(body.amount,2000);
  assert.equal(options.headers["idempotency-key"],body.invoice);
  assert.equal(body.expires_in,900);
  assert.equal(body.merchant_id,undefined);
  return new Response(JSON.stringify({success:true,data:details()}),{status:201});
 }
 if(url.pathname==="/api/v1/payments/PAY-TEST1234"){
  readCount++;return new Response(JSON.stringify({success:true,data:details(gatewayState)}));
 }
 throw new Error("Unexpected Kaskuy URL "+url.pathname);
};
try{
 const config=await (await store.fetch(request("/api/membership/payment-config"))).json();
 assert.equal(config.checkoutEnabled,true,"Kaskuy fallback can support checkout without AirPay key");
 assert.equal(config.kaskuyFallbackReady,true);
 assert.ok(!JSON.stringify(config).includes(key),"Do not reveal merchant key in config");
 const createdResponse=await store.fetch(request("/api/membership/orders","POST",{planId:"starter",billingPeriod:"weekly"}));
 const out=await createdResponse.json();
 assert.equal(createdResponse.status,201,JSON.stringify(out));
 assert.equal(out.order.paymentProvider,"kaskuy");
 assert.equal(out.order.status,"pending");
 assert.equal(out.payment.totalAmount,2137);
 assert.equal(out.payment.qrUrl,"https://qris.kaskuy.com/pay/PAY-TEST1234/qris.svg");
 assert.equal(created,1);assert.equal(airPayCalls,0);
 const memberBefore=await (await store.fetch(request("/api/membership/me"))).json();
 assert.notEqual(memberBefore.membership.sourceOrderId,out.order.id,"No membership from a pending invoice");
 const unsigned=await store.fetch(new Request("https://aryanzz.test/api/membership/kaskuy/webhook",{
   method:"POST",body:JSON.stringify({id:"evt_test123456",type:"payment.paid",data:{invoice:out.order.id,payment_id:"PAY-TEST1234"}})}));
 assert.equal(unsigned.status,401);
 assert.equal((await storage.get("order:"+out.order.id)).status,"pending","Unsigned webhook cannot grant membership");
 const event={id:"evt_test123456",type:"payment.paid",data:{invoice:out.order.id,payment_id:"PAY-TEST1234",status:"PAID"}};
 const raw=JSON.stringify(event),ts=String(Math.floor(Date.now()/1000));
 const sig="sha256="+createHmac("sha256",webhookSecret).update(ts+"."+raw).digest("hex");
 const headers={"x-qris-timestamp":ts,"x-qris-signature":sig,"x-qris-event-id":event.id};
 gatewayState="PAID";
 const signed=await store.fetch(new Request("https://aryanzz.test/api/membership/kaskuy/webhook",{
  method:"POST",headers,body:raw}));
 assert.equal(signed.status,200,JSON.stringify(await signed.clone().json()));
 assert.equal((await signed.json()).status,"paid");
 const memberAfter=await (await store.fetch(request("/api/membership/me"))).json();
 assert.equal(memberAfter.membership.sourceOrderId,out.order.id);
 assert.equal(memberAfter.membership.status,"active");
 const dup=await store.fetch(new Request("https://aryanzz.test/api/membership/kaskuy/webhook",{
  method:"POST",headers,body:raw}));
 assert.equal((await dup.json()).duplicate,true,"Replay must be idempotent");

 // AirPay 403 must fall back without issuing a second customer invoice.
 const state2=new Storage(),store2=new MembershipStore({storage:state2},{
  ...env,AIRPAY_API_KEY:"ak_test_fake_test_only"});
 invoice=null;gatewayState="PENDING";const oldCount=created;
 const r=await store2.fetch(request("/api/membership/orders","POST",{planId:"starter",billingPeriod:"weekly"}));
 assert.equal(r.status,201,JSON.stringify(await r.clone().json()));
 assert.equal((await r.json()).order.paymentProvider,"kaskuy");
 assert.equal(created,oldCount+1);
 assert.equal(airPayCalls,1);

 // A configured primary produces only one chargeable invoice.
 const primaryConfig={...env,AIRPAY_API_KEY:"ak_test_fake_test_only",MEMBERSHIP_QRIS_PRIMARY:"kaskuy",
    MEMBERSHIP_PAYMENT_PROVIDER:"trakteer",TRAKTEER_CREATOR_URL:"https://trakteer.id/demo",
    TRAKTEER_WEBHOOK_TOKEN:"mock-webhook-token-not-real"};
 const primary=new MembershipStore({storage:new Storage()},primaryConfig);
 primary.trakteerPaymentMethods=async()=>[{id:"gopay",name:"GoPay"}];
 const rails=await (await primary.fetch(request("/api/membership/payment-methods"))).json();
 assert.deepEqual(rails.methods.map(x=>x.id),["qris","gopay"]);
 const primaryResponse=await primary.fetch(request("/api/membership/qris/orders","POST",{planId:"starter",billingPeriod:"weekly",paymentMethod:"qris"}));
 assert.equal(primaryResponse.status,201);
 assert.equal((await primaryResponse.json()).order.paymentProvider,"kaskuy");
 assert.equal(airPayCalls,1,"An available preferred QRIS provider prevents touching the other provider.");
 for(const [refusal,expectedAirPayCalls,responseStatus] of [[502,1,502],[403,2,503]]){
   kaskuyRefusal=refusal;
   const refused=new MembershipStore({storage:new Storage()},primaryConfig);
   const res=await refused.fetch(request("/api/membership/qris/orders","POST",{planId:"starter",billingPeriod:"weekly",paymentMethod:"qris"}));
   assert.equal(res.status,responseStatus);
   assert.equal(airPayCalls,expectedAirPayCalls,"An uncertain result must not be retried at the other provider; a definite refusal may be.");
 }
 kaskuyRefusal=0;

 // A TEST key is forbidden outside explicit staging.
 const disabled=new MembershipStore({storage:new Storage()},{
  ...env,ARYANZZ_PAYMENT_MODE:"live"});
 const badConfig=await (await disabled.fetch(request("/api/membership/payment-config"))).json();
 assert.equal(badConfig.kaskuyFallbackReady,false,"Never sell test payments in LIVE");

 const bad=details();bad.amount=1;
 assert.throws(()=>validateKaskuyPayment(bad,{id:invoice.invoice,amount:2000},env),/nominal/i);
 const publicUi=readFileSync(new URL("../public/membership-ui.js",import.meta.url),"utf8");
 assert.ok(publicUi.includes('const host=url.hostname.toLowerCase();'));
 assert.ok(publicUi.includes('host === "qris.kaskuy.com"'));
 assert.ok(publicUi.includes('host === "trakteer.id"'));
 assert.ok(!publicUi.includes(key));
 console.log("PASS Kaskuy: fixed server origin, no secret leak, signed webhook, verified PAID, AirPay definitive fallback, anti-duplicate, TEST/live guard");
}finally{globalThis.fetch=originalFetch;}
