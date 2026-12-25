// Private RPC bridge for the separate Shiro Worker. No public HTTP creation route.
// Amounts, mode, invoice and provider identifiers are fixed/validated here and in Shiro.
import {kaskuyMode,kaskuyReady,createKaskuyPayment,readKaskuyPayment,verifyKaskuyWebhook} from './kaskuy-qris.js';
const PLAN=Object.freeze({sharing:{price:78000,name:'Plus Sharing'},private:{price:129000,name:'Plus Private'},email:{price:260000,name:'Plus Request Email'}});
const INVOICE=/^SHIR-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const PAYMENT=/^PAY-[A-Za-z0-9-]{5,90}$/;
const LIVE=env=>env.SHIRO_QRIS_LIVE_ENABLED==='true'&&kaskuyReady(env)&&kaskuyMode(env)==='LIVE'&&typeof env.SHIRO_QRIS_TARGET?.fetch==='function';
const inputError=()=>Error('Invoice Shiro tidak valid.');
const notReady=()=>Error('QRIS LIVE Shiro belum siap.');
function order(input){if(!input||typeof input!=='object'||!INVOICE.test(input.id||'')||!Object.hasOwn(PLAN,input.plan))throw inputError();const p=PLAN[input.plan];return {id:input.id,planName:'Shiro '+p.name,amount:p.price};}
export function shiroBridgeStatus(env){const configured=kaskuyReady(env),mode=kaskuyMode(env)||'UNCONFIGURED',liveCreateEnabled=LIVE(env);return {ready:liveCreateEnabled,mode,kaskuyConfigured:configured,airpayConfigured:false,liveCreateEnabled};}
export async function createShiroLive(env,input){if(!LIVE(env))throw notReady();const o=order(input);return createKaskuyPayment(env,o);}
export async function readShiroLive(env,input){if(!LIVE(env))throw notReady();const o=order(input);if(!PAYMENT.test(input.transactionId||'')||!Number.isSafeInteger(input.totalAmount)||input.totalAmount<o.amount||input.totalAmount>o.amount+999)throw inputError();return readKaskuyPayment(env,{...o,transactionId:input.transactionId,totalAmount:input.totalAmount});}
export function shiroWebhookInvoice(event){const d=event?.data||{};return INVOICE.test(d.invoice||'')&&PAYMENT.test(d.payment_id||'')&&['payment.paid','payment.expired','payment.failed'].includes(event?.type)?{type:event.type,invoice:d.invoice,paymentId:d.payment_id}:null;}
export async function verifyShiroLiveWebhook(env,input){
 if(!LIVE(env)||!input||typeof input.raw!=='string'||new TextEncoder().encode(input.raw).length>64000)return null;
 try{
 const headers=new Headers({'x-qris-timestamp':String(input.timestamp||''),'x-qris-signature':String(input.signature||''),'x-qris-event-id':String(input.eventId||'')});
 const request=new Request('https://shiro-aryanzz.aryanz.workers.dev/api/subscriptions/qris-live/webhook',{method:'POST',headers,body:input.raw});
 return shiroWebhookInvoice(await verifyKaskuyWebhook(request,env,input.raw));
 }catch{return null;}
}
// Only an already HMAC-verified SHIR invoice may be delegated. Browser and
// provider requests cannot reach the RPC create/read methods as HTTP routes.
export async function forwardShiroLiveWebhook(env,request,raw,event){
 if(!shiroWebhookInvoice(event)||!LIVE(env)||!env.SHIRO_QRIS_TARGET?.fetch)return new Response(JSON.stringify({ok:false,error:'Jalur webhook Shiro belum siap.'}),{status:503,headers:{'content-type':'application/json'}});
 const headers=new Headers({'content-type':'application/json'});
 for(const k of ['x-qris-signature','x-qris-timestamp','x-qris-event-id'])headers.set(k,request.headers.get(k)||'');
 try{
 const response=await env.SHIRO_QRIS_TARGET.fetch(new Request('https://shiro-aryanzz.aryanz.workers.dev/api/subscriptions/qris-live/webhook',{method:'POST',headers,body:raw,redirect:'manual'}));
 const d=await response.json().catch(()=>({}));
 return new Response(JSON.stringify({ok:response.ok&&d.ok===true,...(typeof d.status==='string'&&['pending','paid','expired','failed','creating'].includes(d.status)?{status:d.status}:{})}),{status:response.status,headers:{'content-type':'application/json'}});
 }catch{return new Response(JSON.stringify({ok:false,error:'Status webhook Shiro belum terkonfirmasi.'}),{status:503,headers:{'content-type':'application/json'}});}
}
