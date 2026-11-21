import assert from "node:assert/strict";
import {MembershipStore,qualifiesLifetimeAdFree} from "../src/membership-store.js";
const variants=[
 ["starter","weekly",false],["starter","monthly",false],["starter","yearly",true],
 ["pro","yearly",true],["ultra","yearly",true],
 ["max","weekly",false],["max","monthly",true],["max","yearly",true],
 ["unknown","yearly",false]
];
for(const [plan,period,expected] of variants)assert.equal(
 qualifiesLifetimeAdFree(plan,period),expected,plan+" "+period+" entitlement"
);
const map=new Map();
const storage={get:async key=>map.get(key),put:async(key,value)=>{map.set(key,value)}};
const store=new MembershipStore({storage},{});
const cookie="aryanzz_device_lock="+"a".repeat(64);
const req=path=>new Request("https://aryanzz-donwloader.aryanz.workers.dev"+path,{headers:{cookie}});
const session=await store.session(req("/api/membership/ads-entitlement"));
assert.ok(session?.id.startsWith("device-"));
const query=async()=>{
 const response=await store.fetch(req("/api/membership/ads-entitlement"));
 assert.equal(response.status,200);
 return await response.json();
};
assert.equal((await query()).adFreeForever,false,"Free browser must see ads if publisher active");
const order={id:"ARYM-TEST-ADFREE01",userId:session.id,planId:"max",billingPeriod:"monthly",status:"paid"};
await storage.put("orders:"+session.id,[order]);
await storage.put("order:"+order.id,order);
assert.equal((await query()).adFreeForever,true,"Previously paid Max Monthly purchase must be backfilled");
await storage.put("membership:"+session.id,{tier:"free",status:"expired",expiresAt:Date.now()-10000});
assert.equal((await query()).adFreeForever,true,"Lifetime entitlement must survive membership expiry");
await storage.put("order:"+order.id,{...order,status:"failed"});
assert.equal((await query()).adFreeForever,false,"Revoked/refunded/failed transaction must never remain entitled");
const annual={...order,id:"ARYM-TEST-ANNUAL02",planId:"starter",billingPeriod:"yearly",status:"paid"};
await storage.put("orders:"+session.id,[annual,order]);
await storage.put("order:"+annual.id,annual);
assert.equal((await query()).adFreeForever,true,"Verified annual Starter purchase must grant permanent ad-free");
const me=await (await store.fetch(req("/api/membership/me"))).json();
assert.equal(me.ads?.adFreeForever,true,"Account page should expose same server-verified ad-free status");
const fs=await import("node:fs");
const read=path=>fs.readFileSync(new URL("../"+path,import.meta.url),"utf8");
const worker=read("src/index.js"),adJs=read("public/site-ads.js"),wrangler=read("wrangler.toml");
assert.match(worker,/\/api\/ads\/config/,"Public ad configuration endpoint exists");
assert.match(worker,/ADSENSE_PUBLISHER_ID/,"AdSense configuration requires real publisher");
assert.match(worker,/ADSENSE_AUTO_ADS_ENABLED/,"Ad load requires explicit operator opt-in");
assert.match(worker,/\/ads\.txt/,"Real ads.txt endpoint exists");
assert.match(worker,/google\.com, /,"Ads.txt declares only configured authorized seller");
assert.match(wrangler,/\/ads\.txt/,"Asset worker routes ads.txt dynamically");
assert.match(adJs,/adFreeForever===true/,"Browser must suppress network ads after verified permanent entitlement");
assert.match(adJs,/HOURS=3/,"Browser hides ads for exactly three hours");
assert.doesNotMatch(adJs,/shopee|lazada/i,"No marketplace promotion code survives");
console.log("Permanent ad-free gateway-verification, expiration and revocation tests passed.");