/*
 * Kaskuy QRIS API adapter.
 *
 * The qris_live_ merchant key is a PAYMENT CREDENTIAL, not a QR image.
 * Never put it into public files, logs, HTML, Git, API JSON, or a screenshot.
 * Cloudflare secrets: KASKUY_QRIS_API_KEY, KASKUY_QRIS_WEBHOOK_SECRET.
 */
const ORIGIN="https://qris.kaskuy.com";
const encoder=new TextEncoder();
const safeString=(x,max=190)=>String(x||"").trim().slice(0,max);
const mismatch=(message)=>{const error=new Error(message);error.code="KASKUY_PAYMENT_INVALID";return error;};
export function kaskuyMode(env){
 const key=String(env?.KASKUY_QRIS_API_KEY||"").trim();
 return key.startsWith("qris_live_")?"LIVE":key.startsWith("qris_test_")?"TEST":"";
}
export function kaskuyReady(env){
 const key=String(env?.KASKUY_QRIS_API_KEY||"").trim();
 const secret=String(env?.KASKUY_QRIS_WEBHOOK_SECRET||"").trim();
 // Separate payment and webhook credentials; disable fallback until the
 // merchant configures both correctly. A screenshot is not configuration.
 return !!kaskuyMode(env)&&key.length>30&&secret.length>=24;
}
export function safeKaskuyUrl(raw,kind="payment"){
 try{
  const u=new URL(String(raw||""));
  if(u.protocol!=="https:"||u.hostname!=="qris.kaskuy.com"||u.port||u.username||u.password||u.hash)return "";
  const path=kind==="qr"?/^\/pay\/(?:PAY|PL)-[A-Za-z0-9-]+\/qris\.svg$/:/^\/pay\/(?:PAY|PL)-[A-Za-z0-9-]+\/?$/;
  return path.test(u.pathname)?u.href:"";
 }catch{return "";}
}
export function validateKaskuyPayment(data,order,env,requiresQr=false){
 if(!data||typeof data!=="object"||Array.isArray(data))throw mismatch("Respons QRIS Kaskuy tidak valid.");
 const paymentId=safeString(data.payment_id,100),invoice=safeString(data.invoice);
 const base=Number(data.amount),total=Number(data.total_amount),code=Number(data.unique_code);
 if(!/^PAY-[A-Za-z0-9-]{5,90}$/.test(paymentId)||invoice!==order.id||
    !Number.isSafeInteger(base)||base!==Number(order.amount)||
    !Number.isSafeInteger(total)||total<base||total>base+999||
    !Number.isSafeInteger(code)||code<0||code>999||total!==base+code)
  throw mismatch("Referensi, ID, atau nominal QRIS Kaskuy tidak cocok dengan pesanan.");
 if(String(data.environment||"").toUpperCase()!==kaskuyMode(env))
  throw mismatch("Lingkungan QRIS Kaskuy tidak cocok dengan jenis API key.");
 const status=safeString(data.status,20).toUpperCase();
 if(!["PENDING","PAID","EXPIRED","FAILED"].includes(status))throw mismatch("Status QRIS Kaskuy tidak dikenal.");
 const result={paymentId,invoice,amount:base,totalAmount:total,uniqueCode:code,status,
  expiresAt:safeString(data.expires_at,48),paidAt:safeString(data.paid_at,48)};
 if(requiresQr){
  result.qrUrl=safeKaskuyUrl(data.qr_url,"qr");
  result.payUrl=safeKaskuyUrl(data.payment_url);
  const expiry=Date.parse(result.expiresAt);
  if(!result.qrUrl||!result.payUrl||!Number.isFinite(expiry)||expiry<=Date.now())
   throw mismatch("QR resmi Kaskuy atau masa berlaku invoice tidak tersedia.");
  if(status!=="PENDING")throw mismatch("QRIS baru bukan transaksi PENDING.");
 }
 return result;
}
async function requestKaskuy(env,path,options={}){
 if(!kaskuyReady(env))throw mismatch("Secret API dan webhook Kaskuy belum dikonfigurasi.");
 const init={method:options.method||"GET",headers:{
  authorization:"Bearer "+String(env.KASKUY_QRIS_API_KEY).trim(),
  accept:"application/json",
  ...(options.body?{"content-type":"application/json","idempotency-key":options.idempotencyKey}: {})
 },cache:"no-store",redirect:"error",signal:AbortSignal.timeout(12000)};
 if(options.body)init.body=options.body;
 const res=await fetch(ORIGIN+"/api/v1"+path,init);
 const json=await res.json().catch(()=>null);
 if(!res.ok||!json||json.success!==true){
  const safeCode=safeString(json?.error?.code,64).replace(/[^A-Z0-9_]/gi,"");
  const error=new Error("Gateway Kaskuy menolak transaksi (HTTP "+res.status+(safeCode?", "+safeCode:"")+").");
  error.code="KASKUY_GATEWAY_FAILED";error.status=res.status;
  throw error;
 }
 return json.data;
}
export async function createKaskuyPayment(env,order){
 const body=JSON.stringify({invoice:order.id,amount:Number(order.amount),
  description:("ARYANZZ Membership "+safeString(order.planName,145)).slice(0,190),
  expires_in:900});
 // Stable body + idempotency key: never create two payments on retry.
 const data=await requestKaskuy(env,"/payments",{method:"POST",body,idempotencyKey:order.id});
 return validateKaskuyPayment(data,order,env,true);
}
export async function readKaskuyPayment(env,order){
 const id=String(order?.transactionId||"");
 if(!/^PAY-[A-Za-z0-9-]{5,90}$/.test(id))throw mismatch("ID transaksi Kaskuy tidak valid.");
 const data=await requestKaskuy(env,"/payments/"+encodeURIComponent(id));
 const verified=validateKaskuyPayment(data,order,env,false);
 if(verified.paymentId!==id||verified.totalAmount!==Number(order.totalAmount))
  throw mismatch("Total transaksi Kaskuy berbeda dengan invoice yang disimpan.");
 return verified;
}
function secureEqual(a,b){
 if(a.length!==b.length)return false;
 let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
 return diff===0;
}
export async function verifyKaskuyWebhook(request,env,raw){
 if(!kaskuyReady(env))return null;
 const ts=String(request.headers.get("x-qris-timestamp")||"").trim();
 const sig=String(request.headers.get("x-qris-signature")||"").trim().toLowerCase();
 const eid=String(request.headers.get("x-qris-event-id")||"").trim();
 if(!/^\d{10}$/.test(ts)||Math.abs(Math.floor(Date.now()/1000)-Number(ts))>300||
    !/^sha256=[a-f0-9]{64}$/.test(sig)||!/^evt_[a-z0-9_-]{6,100}$/i.test(eid))return null;
 const key=await crypto.subtle.importKey("raw",encoder.encode(String(env.KASKUY_QRIS_WEBHOOK_SECRET)),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const signature=new Uint8Array(await crypto.subtle.sign("HMAC",key,encoder.encode(ts+"."+raw)));
 const hex=Array.from(signature,b=>b.toString(16).padStart(2,"0")).join("");
 if(!secureEqual("sha256="+hex,sig))return null;
 let event;
 try{event=JSON.parse(raw)}catch{return null;}
 if(!event||event.id!==eid||!/^payment\.(?:paid|expired|failed|test)$/.test(String(event.type||"")))return null;
 return event;
}
