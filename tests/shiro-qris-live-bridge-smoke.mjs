import assert from 'node:assert/strict';import {createHmac} from 'node:crypto';
import {shiroBridgeStatus,createShiroLive,readShiroLive,verifyShiroLiveWebhook,forwardShiroLiveWebhook,shiroWebhookInvoice} from '../src/shiro-qris-bridge.js';
const id='SHIR-11111111-2222-4333-8444-555555555555',providerId='PAY-FIXTURE123',secret='fixture-webhook-secret-not-real-123456789';
const env={SHIRO_QRIS_LIVE_ENABLED:'true',KASKUY_QRIS_API_KEY:'qris_live_FIXTURE_NOT_A_REAL_CREDENTIAL_12345678',KASKUY_QRIS_WEBHOOK_SECRET:secret,SHIRO_QRIS_TARGET:{fetch:async()=>{throw Error('fixture target must be used explicitly')}}};
let creates=0,reads=0,forwarded=0,state='PENDING',badResponse='',base=78000;
const data=()=>({payment_id:providerId,invoice:badResponse==='id'?'ARYM-wrong':id,amount:badResponse==='amount'?1000:base,unique_code:321,total_amount:base+321,status:state,environment:badResponse==='mode'?'TEST':'LIVE',qr_url:'https://qris.kaskuy.com/pay/'+providerId+'/qris.svg',payment_url:'https://qris.kaskuy.com/pay/'+providerId,expires_at:new Date(Date.now()+900000).toISOString(),paid_at:new Date().toISOString()});
const old=globalThis.fetch;globalThis.fetch=async(url,opts)=>{
 assert.equal(new URL(url).origin,'https://qris.kaskuy.com');assert.equal(opts.redirect,'error');assert.equal(opts.headers.authorization,'Bearer '+env.KASKUY_QRIS_API_KEY);
 if(opts.method==='POST'){creates++;const payload=JSON.parse(opts.body);assert.equal(payload.invoice,id);assert.equal(payload.amount,base);assert.equal(opts.headers['idempotency-key'],id);assert.equal(payload.expires_in,900);}
 else{reads++;assert.equal(new URL(url).pathname,'/api/v1/payments/'+providerId);}
 return Response.json({success:true,data:data()});
};
try{
 for(const bad of [{...env,SHIRO_QRIS_LIVE_ENABLED:'false'},{...env,KASKUY_QRIS_API_KEY:'qris_test_FIXTURE_NOT_A_REAL_CREDENTIAL_12345678'},{...env,KASKUY_QRIS_WEBHOOK_SECRET:''},{...env,SHIRO_QRIS_TARGET:null}]){
  assert.equal(shiroBridgeStatus(bad).liveCreateEnabled,false);await assert.rejects(createShiroLive(bad,{id,plan:'sharing'}),/belum siap/);
 }
 assert.equal(creates,0);assert.equal(shiroBridgeStatus(env).liveCreateEnabled,true);assert.equal(shiroBridgeStatus(env).mode,'LIVE');assert.ok(!JSON.stringify(shiroBridgeStatus(env)).includes(env.KASKUY_QRIS_API_KEY));
 await assert.rejects(createShiroLive(env,{id:'ARYM-123',plan:'sharing'}),/tidak valid/);
 await assert.rejects(createShiroLive(env,{id,plan:'__proto__'}),/tidak valid/);
 assert.equal(creates,0);
 for(const [plan,amount] of Object.entries({sharing:78000,private:129000,email:260000})){base=amount;await assert.rejects(createShiroLive(env,{id,plan,amount:1}),/tidak valid/);const out=await createShiroLive(env,{id,plan,amount});assert.equal(out.amount,amount);assert.equal(out.totalAmount,amount+321);assert.equal(out.status,'PENDING');}
 base=78000;assert.equal(creates,3);
 for(const x of ['id','amount','mode']){badResponse=x;await assert.rejects(createShiroLive(env,{id,plan:'sharing'}));}badResponse='';
 state='PAID';const out=await readShiroLive(env,{id,plan:'sharing',transactionId:providerId,totalAmount:78321});assert.equal(out.status,'PAID');assert.equal(out.totalAmount,78321);
 await assert.rejects(readShiroLive(env,{id,plan:'sharing',transactionId:providerId,totalAmount:1}),/tidak valid/);
 await assert.rejects(readShiroLive(env,{id,plan:'sharing',transactionId:providerId,totalAmount:78322}),/Total transaksi/);
 const event={id:'evt_fixture123456',type:'payment.paid',data:{invoice:id,payment_id:providerId,status:'PAID'}},raw=JSON.stringify(event),timestamp=String(Math.floor(Date.now()/1000)),signature='sha256='+createHmac('sha256',secret).update(timestamp+'.'+raw).digest('hex');
 const params={raw,timestamp,signature,eventId:event.id};assert.deepEqual(await verifyShiroLiveWebhook(env,params),{type:'payment.paid',invoice:id,paymentId:providerId});
 assert.equal(await verifyShiroLiveWebhook(env,{...params,signature:'sha256='+'0'.repeat(64)}),null);
 assert.equal(await verifyShiroLiveWebhook(env,{...params,raw:raw.replace(id,'ARYM-wrong')}),null);
 assert.equal(await verifyShiroLiveWebhook(env,{...params,timestamp:String(Number(timestamp)-301)}),null);
 assert.equal(shiroWebhookInvoice({...event,type:'payment.test'}),null);
 const {MembershipStore}=await import('../src/membership-store.js');
 const target={fetch:async req=>{forwarded++;assert.equal(req.url,'https://shiro-aryanzz.aryanz.workers.dev/api/subscriptions/qris-live/webhook');assert.equal(await req.text(),raw);assert.equal(req.headers.get('x-qris-signature'),signature);return Response.json({ok:true,status:'paid',internal:'ignored'})}};
 const realEnv={...env,SHIRO_QRIS_TARGET:target};const request=()=>new Request('https://aryanzz.test/api/membership/kaskuy/webhook',{method:'POST',headers:{'x-qris-signature':signature,'x-qris-timestamp':timestamp,'x-qris-event-id':event.id},body:raw});
 const store=new MembershipStore({storage:{get(){throw Error('Shiro event must not access Downloader order storage')} }},realEnv);
 const verified=await store.fetch(request());assert.equal(verified.status,200);assert.deepEqual(await verified.json(),{ok:true,status:'paid'});assert.equal(forwarded,1);
 const unsigned=await store.fetch(new Request('https://aryanzz.test/api/membership/kaskuy/webhook',{method:'POST',body:raw}));assert.equal(unsigned.status,401);assert.equal(forwarded,1);
 console.log('PASS private Shiro RPC LIVE flag, fixed plans, idempotency, exact totals and mode, HMAC, signed webhook routing; only mock calls, no charge.');
}finally{globalThis.fetch=old}
