// Private RPC bridge for the separate Shiro Worker. No public HTTP creation route.
// Amounts, mode, invoice and provider identifiers are fixed/validated here and in Shiro.
import {kaskuyMode,kaskuyReady,createKaskuyPayment,readKaskuyPayment,verifyKaskuyWebhook} from './kaskuy-qris.js';
const PLAN=Object.freeze({sharing:{legacy:78000,legacyName:'Plus Sharing',price:389000,name:'Plus'},private:{legacy:129000,legacyName:'Plus Private',price:800000,name:'Pro'},email:{legacy:260000,legacyName:'Plus Request Email',price:4700000,name:'Ultra'}});
const PRICING_VERSION='shiro-437-20261225';
const INVOICE=/^SHIR-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const PAYMENT=/^PAY-[A-Za-z0-9-]{5,90}$/;
const LIVE=env=>env.SHIRO_QRIS_LIVE_ENABLED==='true'&&kaskuyReady(env)&&kaskuyMode(env)==='LIVE'&&typeof env.SHIRO_QRIS_TARGET?.fetch==='function';
const inputError=()=>Error('Invoice Shiro tidak valid.');
const notReady=()=>Error('QRIS LIVE Shiro belum siap.');
function order(input){if(!input||typeof input!=='object'||!INVOICE.test(input.id||'')||!Object.hasOwn(PLAN,input.plan))throw inputError();const p=PLAN[input.plan];const amount=input.amount===undefined?p.legacy:input.amount;if(!Number.isSafeInteger(amount)||![p.legacy,p.price].includes(amount))throw inputError();return {id:input.id,planName:'Shiro '+(amount===p.legacy?p.legacyName:p.name),amount};}
export function shiroBridgeStatus(env){const configured=kaskuyReady(env),mode=kaskuyMode(env)||'UNCONFIGURED',liveCreateEnabled=LIVE(env);return {ready:liveCreateEnabled,mode,kaskuyConfigured:configured,airpayConfigured:false,liveCreateEnabled,pricingVersion:PRICING_VERSION};}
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


const SHIRO_INTERNAL_ORIGIN425='https://shiro-payment.internal';
const SHIRO_INTERNAL_PATH425='/__shiro-payment-v1';
function bridgeSecret425(env){const s=String(env.ARYANZZ_SHIRO_BRIDGE_SECRET||'');return s.length>=16&&s.length<=512?s:'';}
function bridgeSecretMatches425(a,b){if(!a||!b||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;}
function bridgeFailure425(e){
 const status=Number(e?.status),code=e?.code==='KASKUY_GATEWAY_FAILED'?'KASKUY_GATEWAY_FAILED':e?.code==='KASKUY_PAYMENT_INVALID'?'KASKUY_PAYMENT_INVALID':'BRIDGE_UNAVAILABLE';
 const match=/Gateway Kaskuy menolak transaksi \(HTTP \d{3}(?:, ([A-Z0-9_]{1,64}))?\)\./i.exec(String(e?.message||'').slice(0,240));
 const providerCode=String(match?.[1]||'').toUpperCase().match(/^[A-Z0-9_]{1,64}$/)?.[0]||null;
 return {code,status:Number.isSafeInteger(status)&&status>=400&&status<=599?status:null,providerCode};
}
export async function shiroMembershipPaymentInternal425(env,req){
 const url=new URL(req.url),secret=bridgeSecret425(env);
 if(req.method!=='POST'||url.origin!==SHIRO_INTERNAL_ORIGIN425||url.pathname!==SHIRO_INTERNAL_PATH425||url.search||!bridgeSecretMatches425(req.headers.get('X-Shiro-Bridge'),secret))return Response.json({ok:false},{status:403});
 if(!/^application\/json(?:;|$)/i.test(req.headers.get('content-type')||'')||Number(req.headers.get('content-length'))>2048)return Response.json({ok:false},{status:400});
 const reader=req.body?.getReader();if(!reader)return Response.json({ok:false},{status:400});
 let bytes=0,raw='',dec=new TextDecoder();try{for(;;){const r=await reader.read();if(r.done)break;bytes+=r.value.byteLength;if(bytes>2048){await reader.cancel();return Response.json({ok:false},{status:413});}raw+=dec.decode(r.value,{stream:true});}raw+=dec.decode();}catch{return Response.json({ok:false},{status:400});}
 let a;try{a=JSON.parse(raw);}catch{return Response.json({ok:false},{status:400});}
 if(!a||!['create','read'].includes(a.action))return Response.json({ok:false},{status:400});
 try{
  const payment=a.action==='create'?await createShiroLive(env,a.input):await readShiroLive(env,a.input);
  return Response.json({ok:true,payment});
 }catch(e){const error=bridgeFailure425(e);console.warn('shiro_membership_payment_425',JSON.stringify({phase:a.action,...error}));return Response.json({ok:false,error},{status:502});}
}
export function shiroMembershipStatus425(env){const s=shiroBridgeStatus(env),configured=!!bridgeSecret425(env)&&typeof env.MEMBERSHIP_STORE?.idFromName==='function'&&typeof env.MEMBERSHIP_STORE?.get==='function';return {...s,ready:s.ready&&configured,liveCreateEnabled:s.liveCreateEnabled&&configured};}
export async function shiroMembershipPayment425(env,action,input){
 const secret=bridgeSecret425(env),namespace=env.MEMBERSHIP_STORE;
 if(!secret||!namespace?.idFromName||!namespace?.get||!['create','read'].includes(action))return {ok:false,error:{code:'BRIDGE_UNAVAILABLE',status:null,providerCode:null}};
 // This is the exact DO context used by the existing Downloader QRIS path.
 const obj=namespace.get(namespace.idFromName('aryanzz-membership-global-v1'));
 try{
  const r=await obj.fetch(new Request(SHIRO_INTERNAL_ORIGIN425+SHIRO_INTERNAL_PATH425,{method:'POST',headers:{'content-type':'application/json','X-Shiro-Bridge':secret},body:JSON.stringify({action,input})}));
  const d=await r.json();if(r.ok&&d?.ok===true&&d.payment&&typeof d.payment==='object')return d.payment;
  if(d?.ok===false&&d.error&&['KASKUY_GATEWAY_FAILED','KASKUY_PAYMENT_INVALID','BRIDGE_UNAVAILABLE'].includes(d.error.code))return {ok:false,error:d.error};
 }catch{}
 return {ok:false,error:{code:'BRIDGE_UNAVAILABLE',status:null,providerCode:null}};
}
