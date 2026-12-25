import {creditBalance,ensureCreditSchema} from "./ai-enhancements.js";
/*
 * ARYANZZ Membership -> AI credits.
 * Only invoked by the AirPay-verifying MembershipStore Durable Object.
 * The browser never supplies an order ID or arbitrary credit amount here.
 */
export const MEMBERSHIP_AI_CREDITS=Object.freeze({
 starter:Object.freeze({weekly:200,monthly:598,yearly:3600}),
 pro:Object.freeze({weekly:400,monthly:688,yearly:4781}),
 ultra:Object.freeze({weekly:450,monthly:823,yearly:8000}),
 max:Object.freeze({weekly:480,monthly:916,yearly:10000})
});
export const AI_RANK=Object.freeze({free:0,starter:1,pro:2,ultra:3,max:4});
export const FREE_WINDOW_MS=5*60*60*1000;
export const FREE_MESSAGES=10;
export const QA_AI_ACCOUNT_ID="ARY-QDXFE4EH3Z";
export const QA_AI_START=Date.parse("2026-11-30T00:00:00+07:00");
// Exclusive end: the trial remains valid through 4 December WIB.
export const QA_AI_END=Date.parse("2026-12-05T00:00:00+07:00");
export const QA_AI_TOTAL_CREDITS=8000;
export const QA_AI_BUDGET_PERIOD="trial-2026-12-04";
export const QA_AI_LIMITS=Object.freeze({chat:24,image:12,video:1,voice:2,music:1});
// Trial balance is one fixed 8,000-Credit pool. Per-feature safeguards still reset at 00:00 WIB.
const WIB_OFFSET_MS=7*60*60*1000;
export const qaAiDayKey=(now=Date.now())=>new Date(now+WIB_OFFSET_MS).toISOString().slice(0,10);
export const qaAiEligible=(userId,now=Date.now())=>userId===QA_AI_ACCOUNT_ID&&now>=QA_AI_START&&now<QA_AI_END;
/* Account-scoped, non-transferable trial credits; they never enter the paid wallet. */
export async function qaAiBalance(db,userId,now=Date.now()){
 if(!qaAiEligible(userId,now))return null;
 const row=await db.prepare("SELECT used FROM ai_daily_usage WHERE subject=?1 AND day=?2 AND action='qa_budget' LIMIT 1").bind("qa:"+userId,QA_AI_BUDGET_PERIOD).first();
 return {remaining:Math.max(0,QA_AI_TOTAL_CREDITS-Number(row?.used||0)),max:QA_AI_TOTAL_CREDITS,expiresAt:QA_AI_END,testOnly:true};
}
// A trial's total remaining credits and per-feature daily allowance are
// independent constraints. The UI must not disguise the latter as an empty wallet.
export async function qaAiActionAllowance(db,userId,action,now=Date.now()){
 if(!qaAiEligible(userId,now)||!Object.hasOwn(QA_AI_LIMITS,action))return null;
 const max=QA_AI_LIMITS[action],day=qaAiDayKey(now);
 const row=await db.prepare("SELECT used FROM ai_daily_usage WHERE subject=?1 AND day=?2 AND action=?3 LIMIT 1")
  .bind("qa:"+userId,day,"qa_"+action).first();
 const used=Math.max(0,Number(row?.used||0));
 return {used,remaining:Math.max(0,max-used),max,resetsAt:Date.parse(day+"T00:00:00+07:00")+86400000};
}
export async function reserveQaAiCredits(db,userId,cost,action,now=Date.now()){
 if(!qaAiEligible(userId,now)||!Number.isSafeInteger(cost)||cost<=0||!QA_AI_LIMITS[action])return null;
 const day=qaAiDayKey(now),subject="qa:"+userId,budgetDay=QA_AI_BUDGET_PERIOD;
 const seed=(bucketDay,name)=>db.prepare("INSERT OR IGNORE INTO ai_daily_usage(subject,day,action,used) VALUES(?1,?2,?3,0)").bind(subject,bucketDay,name).run();
 await Promise.all([seed(budgetDay,"qa_budget"),seed(day,"qa_"+action)]);
 const budget=await db.prepare("UPDATE ai_daily_usage SET used=used+?1 WHERE subject=?2 AND day=?3 AND action='qa_budget' AND used<=?4").bind(cost,subject,budgetDay,QA_AI_TOTAL_CREDITS-cost).run();
 if(Number(budget?.meta?.changes||0)!==1)return null;
 const limited=await db.prepare("UPDATE ai_daily_usage SET used=used+1 WHERE subject=?1 AND day=?2 AND action=?3 AND used<?4").bind(subject,day,"qa_"+action,QA_AI_LIMITS[action]).run();
 const release=(bucketDay,name,n)=>db.prepare("UPDATE ai_daily_usage SET used=MAX(0,used-?1) WHERE subject=?2 AND day=?3 AND action=?4").bind(n,subject,bucketDay,name).run();
 if(Number(limited?.meta?.changes||0)!==1){await release(budgetDay,"qa_budget",cost);return null;}
 let refunded=false,inFlight=null;
 return {qa:true,refund:async()=>{
  if(refunded)return true;
  if(inFlight)return inFlight;
  inFlight=(async()=>{
   // Cloudflare D1 batch is transactional: debit budget and action quota
   // must both be restored or both remain reserved for a later retry.
   if(typeof db.batch==="function"){
    await db.batch([
     db.prepare("UPDATE ai_daily_usage SET used=MAX(0,used-?1) WHERE subject=?2 AND day=?3 AND action=?4").bind(cost,subject,budgetDay,"qa_budget"),
     db.prepare("UPDATE ai_daily_usage SET used=MAX(0,used-?1) WHERE subject=?2 AND day=?3 AND action=?4").bind(1,subject,day,"qa_"+action)
    ]);
   }else await Promise.all([release(budgetDay,"qa_budget",cost),release(day,"qa_"+action,1)]);
   refunded=true;return true;
  })().finally(()=>{inFlight=null;});
  return inFlight;
 }};
}
const memberTables=[
 "CREATE TABLE IF NOT EXISTS ai_membership_grants (order_id TEXT PRIMARY KEY,user_id TEXT NOT NULL,plan_id TEXT NOT NULL,period TEXT NOT NULL,credits INTEGER NOT NULL CHECK(credits>0),created_at INTEGER NOT NULL,applied_at INTEGER)",
 "CREATE INDEX IF NOT EXISTS ai_member_grants_user ON ai_membership_grants(user_id,created_at DESC)",
 "CREATE TABLE IF NOT EXISTS ai_membership_access (user_id TEXT PRIMARY KEY,tier TEXT NOT NULL,period TEXT NOT NULL,expires_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,source_order_id TEXT NOT NULL)",
 "CREATE TABLE IF NOT EXISTS ai_free_windows (user_id TEXT PRIMARY KEY,window_started_at INTEGER NOT NULL,used INTEGER NOT NULL DEFAULT 0 CHECK(used>=0))"
];
async function ensureMemberTables(db){
 const row=await db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('ai_membership_grants','ai_membership_access','ai_free_windows')").first();
 if(Number(row?.n)===3)return;
 for(const sql of memberTables)await db.prepare(sql).run();
}
export function creditsForPlan(planId,period){return MEMBERSHIP_AI_CREDITS[planId]?.[period]??0;}
export async function memberEntitlement(db,userId,now=Date.now()){
 await ensureMemberTables(db);
 const r=await db.prepare("SELECT tier,period,expires_at AS expiresAt,source_order_id AS sourceOrderId FROM ai_membership_access WHERE user_id=?1").bind(userId).first();
 // QA is an explicitly time-limited Starter (Uji Coba) interface with
 // temporary MAX feature access. Preserve real paid entitlements in D1 and
 // restore them automatically when the trial expires.
 if(qaAiEligible(userId,now))
  return {tier:"max",displayTier:"starter",trialLabel:"Starter (Uji Coba)",period:"yearly",
   expiresAt:QA_AI_END,active:true,testOnly:true,sourceOrderId:null};
 if(r&&Number(r.expiresAt)>now&&AI_RANK[r.tier]>0)
  return {tier:r.tier,period:r.period,expiresAt:Number(r.expiresAt),active:true,sourceOrderId:r.sourceOrderId};
 return {tier:"free",period:null,expiresAt:null,active:false};
}
export async function freeWindow(db,userId,now=Date.now()){
 await ensureMemberTables(db);
 const row=await db.prepare("SELECT window_started_at AS startedAt,used FROM ai_free_windows WHERE user_id=?1").bind(userId).first();
 const started=Number(row?.startedAt||0);
 const expired=!started||now>=started+FREE_WINDOW_MS;
 return {remaining:expired?FREE_MESSAGES:Math.max(0,FREE_MESSAGES-Number(row.used||0)),
  resetsAt:expired?now+FREE_WINDOW_MS:started+FREE_WINDOW_MS,max:FREE_MESSAGES};
}
export async function reserveFreeMessage(db,userId,now=Date.now()){
 await ensureMemberTables(db);
 await db.prepare("INSERT OR IGNORE INTO ai_free_windows(user_id,window_started_at,used) VALUES(?1,?2,0)").bind(userId,now).run();
 const resetBefore=now-FREE_WINDOW_MS;
 const result=await db.prepare(
  "UPDATE ai_free_windows SET used=CASE WHEN window_started_at<=?1 THEN 1 ELSE used+1 END,window_started_at=CASE WHEN window_started_at<=?1 THEN ?2 ELSE window_started_at END WHERE user_id=?3 AND (window_started_at<=?1 OR used<?4)"
 ).bind(resetBefore,now,userId,FREE_MESSAGES).run();
 if(Number(result?.meta?.changes||0)<1)return null;
 const state=await freeWindow(db,userId,now);
 let refunded=false;
 return {...state,refund:async()=>{
  if(refunded)return;refunded=true;
  const started=state.resetsAt-FREE_WINDOW_MS;
  await db.prepare("UPDATE ai_free_windows SET used=MAX(0,used-1) WHERE user_id=?1 AND window_started_at=?2").bind(userId,started).run();
 }};
}
export async function grantVerifiedMembershipCredits(env,order,membership){
 // New tool-only purchases must never create a legacy Shiro grant or wallet debit.
 if(order?.offerVersion&&order.offerVersion!=="legacy")return {ok:true,skipped:true,reason:"TOOL_ONLY_OFFER"};
 const db=env?.AUTH_DB;
 if(!db?.prepare)return {ok:false,reason:"NO_D1"};
 const userId=String(order?.userId||"");
 const id=String(order?.id||"");
 const plan=String(order?.planId||"");
 const period=String(order?.billingPeriod||"");
 const amount=creditsForPlan(plan,period);
 if(order?.status!=="paid"||!id||!userId||!amount||!Number(order.paidAt)||
  !Number(membership?.expiresAt))return {ok:false,reason:"NOT_A_VERIFIED_PAID_ORDER"};
 if(userId.startsWith("device-"))return {ok:false,deferred:true,reason:"ACCOUNT_NOT_LINKED"};
 const exists=await db.prepare("SELECT id FROM auth_users WHERE id=?1 LIMIT 1").bind(userId).first();
 if(!exists)return {ok:false,deferred:true,reason:"USER_NOT_IN_D1"};
 await ensureCreditSchema(db);
 await ensureMemberTables(db);
 await creditBalance(db,userId);
 const now=Date.now(),expires=Math.floor(Number(membership.expiresAt));
 // Unique receipt first: never credit a client-side invoice or an unverified payment.
 await db.prepare("INSERT OR IGNORE INTO ai_membership_grants(order_id,user_id,plan_id,period,credits,created_at,applied_at) VALUES(?1,?2,?3,?4,?5,?6,NULL)")
  .bind(id,userId,plan,period,amount,now).run();
 // D1 batch is transactional: any failed step rolls back the credit and its receipt.
 // Duplicate deliveries do not change the wallet once applied_at is set.
 await db.batch([
  db.prepare("UPDATE ai_credit_wallet SET balance=balance+?1,updated_at=?2 WHERE user_id=?3 AND EXISTS (SELECT 1 FROM ai_membership_grants WHERE order_id=?4 AND user_id=?3 AND applied_at IS NULL)")
   .bind(amount,now,userId,id),
  db.prepare("UPDATE ai_membership_grants SET applied_at=?1 WHERE order_id=?2 AND user_id=?3 AND applied_at IS NULL")
   .bind(now,id,userId),
  db.prepare("INSERT OR IGNORE INTO ai_credit_ledger(id,user_id,amount,reason,created_at) SELECT 'membership:'||order_id,user_id,credits,'verified_membership_'||plan_id||'_'||period,?1 FROM ai_membership_grants WHERE order_id=?2 AND user_id=?3 AND applied_at IS NOT NULL")
   .bind(now,id,userId),
  db.prepare("INSERT INTO ai_membership_access(user_id,tier,period,expires_at,updated_at,source_order_id) VALUES(?1,?2,?3,?4,?5,?6) ON CONFLICT(user_id) DO UPDATE SET tier=CASE WHEN excluded.expires_at>=ai_membership_access.expires_at THEN excluded.tier ELSE ai_membership_access.tier END,period=CASE WHEN excluded.expires_at>=ai_membership_access.expires_at THEN excluded.period ELSE ai_membership_access.period END,expires_at=MAX(ai_membership_access.expires_at,excluded.expires_at),updated_at=excluded.updated_at,source_order_id=CASE WHEN excluded.expires_at>=ai_membership_access.expires_at THEN excluded.source_order_id ELSE ai_membership_access.source_order_id END")
   .bind(userId,String(membership.tier||plan),period,expires,now,id)
 ]);
 return {ok:true,amount,orderId:id};
}
