import assert from "node:assert/strict";
import { MembershipStore } from "../src/membership-store.js";
const QA="ARY-QDXFE4EH3Z",OTHER="ARY-ZYXWVUTSRQ";
const expiry=Date.parse("2026-11-25T23:59:00+07:00");
const token="b".repeat(64);
function makeStore(accountId){
 const storage=new Map();
 const backend={
  prepare(query){
   assert.match(query,/auth_device_lock_accounts/);
   return {bind:()=>({first:async()=>accountId?{user_id:accountId}:null})};
  }
 };
 const ctx={storage:{get:async key=>storage.get(key),put:async(key,value)=>storage.set(key,value)}};
 const env={AUTH_DB:backend,AUTH_SESSION_SECRET:"s".repeat(40)};
 const store=new MembershipStore(ctx,env);
 return {store,storage};
}
const req=()=>new Request("https://aryanzz.test/api/membership/me",{headers:{cookie:"aryanzz_device_lock="+token}});
if(Date.now()>=expiry)throw Error("QA test grant should be removed; entitlement has expired.");
const target=makeStore(QA);
const granted=await target.store.fetch(req());
assert.equal(granted.status,200);
const info=await granted.json();
assert.equal(info.user.id,QA);
assert.equal(info.membership.status,"active");
assert.equal(info.membership.tier,"max");
assert.equal(info.membership.testOnly,true);
assert.equal(info.membership.expiresAt,expiry);
assert.equal(info.membership.billingPeriod,"weekly");
assert.equal(info.orders.length,0);
assert.equal(target.storage.size,0,"QA access must not alter payments or persistent membership.");
const newQa=makeStore("ARY-CHGMF8JNUF");
const newResult=await (await newQa.store.fetch(req())).json();
assert.equal(newResult.membership.tier,"max","Requested QA ID should receive MAX UI access");
assert.equal(newResult.membership.testOnly,true,"MAX QA must be visibly marked as a trial");
assert.equal(newResult.membership.billingPeriod,"yearly","QA should see all twelve AI profiles");
assert.equal(newQa.storage.size,0,"QA access never creates paid membership or invoice");
const other=makeStore(OTHER);
const notGranted=await (await other.store.fetch(req())).json();
assert.equal(notGranted.membership.tier,"free");
assert.equal(notGranted.membership.status,"free");
const unbound=makeStore(null);
const guest=await (await unbound.store.fetch(req())).json();
assert.equal(guest.membership.tier,"free","Unbound device cookie cannot claim test premium.");
const alreadyPaid=makeStore(QA);
await alreadyPaid.storage.set("membership:"+QA,{tier:"max",planName:"MAX · Tahunan",status:"active",billingPeriod:"yearly",expiresAt:expiry+10*86400000});
const paid=await (await alreadyPaid.store.fetch(req())).json();
assert.equal(paid.membership.planName,"MAX · Tahunan","An existing real MAX membership must never be replaced.");
assert.equal(paid.membership.testOnly,undefined);
console.log("PASS owner-scoped QA MAX only for "+QA+"; other accounts and payment records untouched.");
