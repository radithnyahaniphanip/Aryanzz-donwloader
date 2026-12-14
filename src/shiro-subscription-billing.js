import {createKaskuyPayment,readKaskuyPayment,kaskuyMode,kaskuyReady} from "./kaskuy-qris.js";

// Internal library only. Never bind directly to a browser route. The caller
// must derive owner from a verified, recoverable account, NOT a device ticket.
export const SHIRO_PLANS=Object.freeze({
 sharing:Object.freeze({id:"sharing",name:"Plus Sharing",amount:78000}),
 private:Object.freeze({id:"private",name:"Plus Private",amount:129000}),
 email:Object.freeze({id:"email",name:"Plus Request Email",amount:260000})
});
export const SHIRO_MONTH_MS=30*86400000;
const fail=(code)=>Object.assign(new Error(code),{code});
function identity(owner){
 if(typeof owner!=="string"||!/^[A-Za-z0-9_-]{12,128}$/.test(owner))throw fail("VERIFIED_ACCOUNT_REQUIRED");
 return owner;
}
export function shiroOrderInput(owner,planId,requestId){
 identity(owner);
 if(!Object.hasOwn(SHIRO_PLANS,planId))throw fail("INVALID_PLAN");
 if(typeof requestId!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId))throw fail("INVALID_IDEMPOTENCY_KEY");
 const plan=SHIRO_PLANS[planId];
 return {id:"SHIR-"+requestId.toUpperCase(),owner,plan:plan.id,planName:plan.name,amount:plan.amount};
}
export function shiroPaymentMatches(order,payment){
 if(!order||!payment||payment.invoice!==order.id||payment.paymentId!==order.transaction_id||
    payment.amount!==order.amount||payment.totalAmount!==order.total_amount)throw fail("PAYMENT_MISMATCH");
 if(!["PENDING","PAID","EXPIRED","FAILED"].includes(payment.status))throw fail("INVALID_STATUS");
 return payment.status;
}
const publicOrder=o=>({id:o.id,plan:o.plan,amount:o.amount,totalAmount:o.total_amount,status:o.status,
 qrUrl:o.status==="pending"?o.qr_url:null,payUrl:o.status==="pending"?o.pay_url:null,expiresAt:o.expires_at});
export function shiroBilling(env,{create=createKaskuyPayment,read=readKaskuyPayment,now=Date.now}={}){
 const db=env.AUTH_DB;
 // Deliberately sandbox only. A live key can never create a Shiro charge here.
 const ready=()=>{if(env.SHIRO_PAYMENT_SANDBOX_ENABLED!=="true"||kaskuyMode(env)!=="TEST"||!kaskuyReady(env)||!db?.batch)throw fail("SHIRO_SANDBOX_NOT_READY");};
 const get=(owner,id)=>db.prepare("SELECT * FROM shiro_billing_orders WHERE id=? AND owner=?").bind(id,owner).first();
 async function checkout(owner,planId,requestId){
  ready();const input=shiroOrderInput(owner,planId,requestId);
  await db.prepare("INSERT OR IGNORE INTO shiro_billing_orders(id,owner,plan,amount,status,created_at) VALUES(?,?,?,?,'creating',?)")
   .bind(input.id,owner,input.plan,input.amount,now()).run();
  let order=await get(owner,input.id);
  if(!order)throw fail("EXISTING_INVOICE_OR_ID_CONFLICT");
  if(order.plan!==input.plan||order.amount!==input.amount)throw fail("ORDER_IMMUTABLE");
  if(order.status!=="creating")return publicOrder(order);
  // Kaskuy adapter uses the order ID as its stable idempotency key.
  // Ambiguous network failure leaves creating, not failed; retry same ID.
  const payment=await create(env,input);
  if(payment.invoice!==input.id||payment.amount!==input.amount||payment.status!=="PENDING"||!payment.paymentId||!payment.qrUrl||!payment.payUrl)throw fail("INVOICE_MISMATCH");
  await db.prepare("UPDATE shiro_billing_orders SET status='pending',transaction_id=?,total_amount=?,qr_url=?,pay_url=?,expires_at=? WHERE id=? AND owner=? AND status='creating'")
   .bind(payment.paymentId,payment.totalAmount,payment.qrUrl,payment.payUrl,payment.expiresAt,input.id,owner).run();
  order=await get(owner,input.id);
  if(order.transaction_id!==payment.paymentId||order.total_amount!==payment.totalAmount)throw fail("INVOICE_CONFLICT");
  return publicOrder(order);
 }
 async function check(owner,id){
  ready();identity(owner);let order=await get(owner,id);if(!order)throw fail("ORDER_NOT_FOUND");
  if(order.status==="creating"||order.status==="paid")return publicOrder(order);
  if(!order.transaction_id)throw fail("INVOICE_NOT_READY");
  const payment=await read(env,{id:order.id,amount:order.amount,transactionId:order.transaction_id,totalAmount:order.total_amount});
  const status=shiroPaymentMatches(order,payment);
  if(status==="PAID"){
   const ts=now();
   // D1 batch is atomic. Grant order_id is unique; concurrent/replayed
   // verified payments cannot grant an extra month. Renewal is queued.
   await db.batch([
    db.prepare("INSERT OR IGNORE INTO shiro_billing_grants(order_id,owner,plan,starts_at,expires_at) SELECT o.id,o.owner,o.plan,MAX(?,COALESCE((SELECT MAX(g.expires_at) FROM shiro_billing_grants g WHERE g.owner=o.owner),0)),MAX(?,COALESCE((SELECT MAX(g.expires_at) FROM shiro_billing_grants g WHERE g.owner=o.owner),0))+? FROM shiro_billing_orders o WHERE o.id=? AND o.owner=? AND o.transaction_id=? AND o.amount=? AND o.total_amount=?").bind(ts,ts,SHIRO_MONTH_MS,id,owner,payment.paymentId,payment.amount,payment.totalAmount),
    db.prepare("UPDATE shiro_billing_orders SET status='paid',paid_at=COALESCE(paid_at,?) WHERE id=? AND owner=? AND EXISTS(SELECT 1 FROM shiro_billing_grants WHERE order_id=?)").bind(ts,id,owner,id)
   ]);
  }else if(status==="EXPIRED"||status==="FAILED"){
   await db.prepare("UPDATE shiro_billing_orders SET status=? WHERE id=? AND owner=? AND status='pending'").bind(status.toLowerCase(),id,owner).run();
  }
  return publicOrder(await get(owner,id));
 }
 async function membership(owner){
  ready();identity(owner);const ts=now();
  return await db.prepare("SELECT plan,starts_at,expires_at FROM shiro_billing_grants WHERE owner=? AND starts_at<=? AND expires_at>? ORDER BY starts_at DESC LIMIT 1").bind(owner,ts,ts).first()||null;
 }
 return {checkout,check,membership};
}
