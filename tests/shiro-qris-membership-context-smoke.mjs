import assert from 'node:assert/strict';
import {shiroMembershipPayment425,shiroMembershipPaymentInternal425} from '../src/shiro-qris-bridge.js';
const id='SHIR-11111111-2222-4333-8444-555555555555',names=[],calls=[];let outcome='ok';
const env={SHIRO_QRIS_LIVE_ENABLED:'true',KASKUY_QRIS_API_KEY:'qris_live_'+ 'x'.repeat(48),KASKUY_QRIS_WEBHOOK_SECRET:'w'.repeat(40),ARYANZZ_SHIRO_BRIDGE_SECRET:'q'.repeat(40),SHIRO_QRIS_TARGET:{fetch:async()=>{throw Error('No webhook call expected')}},MEMBERSHIP_STORE:{idFromName:n=>{names.push(n);return n},get:n=>({fetch:req=>shiroMembershipPaymentInternal425(env,req)})}};
globalThis.fetch=async(url,init)=>{assert.equal(new URL(url).origin,'https://qris.kaskuy.com');calls.push({url,body:init.body?JSON.parse(init.body):null,key:init.headers['idempotency-key']});
 if(outcome==='auth')return Response.json({success:false,error:{code:'FORBIDDEN'}},{status:403});
 if(outcome==='wrong')return Response.json({success:true,data:{invoice:'bad'}});
 if(outcome==='timeout')throw new Error('timeout secret-like raw string');
 const d={invoice:id,payment_id:'PAY-TESTFIXTURE',amount:129000,total_amount:129111,unique_code:111,status:init.method==='GET'?'PAID':'PENDING',environment:'LIVE',expires_at:new Date(Date.now()+900000).toISOString(),paid_at:new Date().toISOString(),qr_url:'https://qris.kaskuy.com/pay/PAY-TESTFIXTURE/qris.svg',payment_url:'https://qris.kaskuy.com/pay/PAY-TESTFIXTURE'};return Response.json({success:true,data:d});
};
let p=await shiroMembershipPayment425(env,'create',{id,plan:'private',amount:1});assert.equal(p.totalAmount,129111);assert.equal(calls[0].body.amount,129000);assert.equal(calls[0].key,id);assert.equal(names[0],'aryanzz-membership-global-v1');
p=await shiroMembershipPayment425(env,'read',{id,plan:'private',transactionId:p.paymentId,totalAmount:p.totalAmount});assert.equal(p.status,'PAID');
outcome='auth';p=await shiroMembershipPayment425(env,'create',{id,plan:'private'});assert.deepEqual(p,{ok:false,error:{code:'KASKUY_GATEWAY_FAILED',status:403,providerCode:'FORBIDDEN'}});
outcome='wrong';p=await shiroMembershipPayment425(env,'create',{id,plan:'private'});assert.equal(p.error.code,'KASKUY_PAYMENT_INVALID');
outcome='timeout';p=await shiroMembershipPayment425(env,'create',{id,plan:'private'});assert.equal(p.error.code,'BRIDGE_UNAVAILABLE');assert.ok(!JSON.stringify(p).includes('secret-like'));
assert.ok(calls.filter(c=>c.body).every(c=>c.key===id&&c.body.invoice===id&&c.body.amount===129000));
let n=calls.length;
for(const [url,secret] of [['https://external.invalid/__shiro-payment-v1',env.ARYANZZ_SHIRO_BRIDGE_SECRET],['https://shiro-payment.internal/__shiro-payment-v1','bad']]){
 const r=await shiroMembershipPaymentInternal425(env,new Request(url,{method:'POST',headers:{'X-Shiro-Bridge':secret,'content-type':'application/json'},body:JSON.stringify({action:'create',input:{id,plan:'private'}})}));assert.equal(r.status,403)}
assert.equal(calls.length,n);
p=await shiroMembershipPayment425(env,'create',{id:'invalid',plan:'private'});assert.equal(p.ok,false);assert.equal(calls.length,n);
const noSecret={...env,ARYANZZ_SHIRO_BRIDGE_SECRET:''};p=await shiroMembershipPayment425(noSecret,'create',{id,plan:'private'});assert.equal(p.ok,false);assert.equal(calls.length,n);
console.log('PASS 9 shared DO payment fixtures: exact fixed amount and idempotency, read status, explicit auth rejection, malformed provider result, timeout, internal access gate, no actual network/payment');
