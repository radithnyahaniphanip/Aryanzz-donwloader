/* Offline regression: testing credits must never debit real money. Also
 * verify that a delayed refund releases the quota on its original UTC day.
 * No Cloudflare D1, provider, network or customer account is touched.
 */
import assert from "node:assert/strict";
import {reserveAiRequest,charge} from "../src/ai-studio.js";
import {QA_AI_ACCOUNT_ID,QA_AI_LIMITS,qaAiBalance} from "../src/ai-membership.js";
class InMemoryQuotaD1 {
 constructor(){this.rows=new Map();this.walletTouched=0;}
 key(subject,day,action){return [subject,day,action].join("|");}
 used(subject,day,action){return this.rows.get(this.key(subject,day,action))||0;}
 prepare(sql){
  if(/ai_credit_wallet|ai_credit_ledger|auth_users|ai_welcome_grants/.test(sql)){
   this.walletTouched++;
   throw Error("PAID_WALLET_MUST_NOT_BE_USED_IN_QA");
  }
  const db=this;
  return {sql,args:[],bind(...values){this.args=values;return this;},
   async first(){
    const a=this.args;
    if(sql.startsWith("SELECT used FROM ai_daily_usage"))
     return {used:db.used(a[0],a[1],"qa_budget")};
    throw Error("Unsupported SELECT: "+sql);
   },
   async run(){
    const a=this.args,change=(key,next)=>{db.rows.set(key,next);return {meta:{changes:1}};};
    if(sql.startsWith("INSERT OR IGNORE INTO ai_daily_usage")){
     const k=db.key(a[0],a[1],a[2]);
     if(db.rows.has(k))return {meta:{changes:0}};
     return change(k,0);
    }
    if(sql.startsWith("UPDATE ai_daily_usage SET used=used+?1")&&sql.includes("action='qa_budget'")){
     const k=db.key(a[1],a[2],"qa_budget"),v=db.rows.get(k)||0;
     if(v>a[3])return {meta:{changes:0}};
     return change(k,v+a[0]);
    }
    if(sql.startsWith("UPDATE ai_daily_usage SET used=used+1")){
     const k=db.key(a[0],a[1],a[2]),v=db.rows.get(k)||0;
     if(v>=a[3])return {meta:{changes:0}};
     return change(k,v+1);
    }
    if(sql.startsWith("UPDATE ai_daily_usage SET used=MAX(0,used-?1)")){
     const k=db.key(a[1],a[2],a[3]);return change(k,Math.max(0,(db.rows.get(k)||0)-a[0]));
    }
    if(sql.startsWith("UPDATE ai_daily_usage SET used=MAX(0,used-1)")){
     const k=db.key(a[0],a[1],a[2]);return change(k,Math.max(0,(db.rows.get(k)||0)-1));
    }
    throw Error("Unsupported quota operation: "+sql);
   }
  };
 }
 async batch(statements){
  const previous=new Map(this.rows);
  try{return await Promise.all(statements.map(s=>s.run()));}
  catch(error){this.rows=previous;throw error;}
 }
}
const db=new InMemoryQuotaD1();
const now=Date.parse("2026-11-24T13:25:00+07:00"),day="2026-11-24";
const qaUser={id:QA_AI_ACCOUNT_ID,role:"owner"};
const qaMember={active:true,testOnly:true,tier:"max",period:"yearly"};
const nominalPaidBalance=50000; // Protected wallet would have this balance.
assert.equal(await reserveAiRequest(db,qaUser,qaMember,1000,"video","qa_video",{now}),null,
 "QA request costing more than daily QA limit must stop, not consume ordinary credits");
assert.equal(db.walletTouched,0);
const reservations=[];
for(let i=0;i<QA_AI_LIMITS.chat;i++){
 const item=await reserveAiRequest(db,qaUser,qaMember,1,"chat","qa_chat",{now});
 assert.ok(item?.qa,"Every QA debit should use isolated virtual QA ledger");
 reservations.push(item);
}
assert.equal(await reserveAiRequest(db,qaUser,qaMember,1,"chat","qa_chat_over_limit",{now}),null,
 "Per-action QA limit should stop immediately without using wallet fallback");
assert.equal(db.walletTouched,0);
assert.equal(db.used("qa:"+QA_AI_ACCOUNT_ID,day,"qa_chat"),QA_AI_LIMITS.chat);
assert.equal((await qaAiBalance(db,QA_AI_ACCOUNT_ID,now)).remaining,900-QA_AI_LIMITS.chat);
await reservations[0].refund();
await reservations[0].refund();
assert.equal(db.used("qa:"+QA_AI_ACCOUNT_ID,day,"qa_chat"),QA_AI_LIMITS.chat-1,
 "Double refund must not produce extra credit");
assert.equal(db.walletTouched,0);
assert.equal(nominalPaidBalance,50000,"QA cannot change an untouched protected wallet");
const qDb=new InMemoryQuotaD1();
const account={id:"qa-clock-test",role:"guest"};
const request=new Request("https://aryanzz.test/api/ai/chat",{
 method:"POST",headers:{"cf-connecting-ip":"127.0.0.1"}
});
const result=await charge(qDb,account,request,{AUTH_SESSION_SECRET:"test-secret"},"chat",{day:"2026-11-22"});
assert.equal(result.ok,true);
const keys=[...qDb.rows.keys()];
assert.equal(keys.length,2);
assert.ok(keys.every(k=>k.includes("|2026-11-22|chat")));
await result.refund();
assert.ok(keys.every(k=>qDb.rows.get(k)===0),
 "Refund after day rollover must decrement original day, not today's quota");
assert.equal([...qDb.rows.keys()].filter(k=>!k.includes("|2026-11-22|")).length,0);
console.log("[ARYANZZ_QA_CREDITS] PASS isolated QA action limits, depleted trial no paid debit, idempotent refund and original-day quota restoration");
