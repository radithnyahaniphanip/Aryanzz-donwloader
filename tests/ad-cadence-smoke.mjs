import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {Script} from "node:vm";

const source=readFileSync(new URL("../public/site-ads.js",import.meta.url),"utf8");
const configSource=readFileSync(new URL("../src/index.js",import.meta.url),"utf8");
const privacySource=readFileSync(new URL("../public/privacy-controls.js",import.meta.url),"utf8");
const notes=[2,4,7,12,20,30,45,60,90,120,180],MINUTE=60_000;
let timestamp=1_800_000_000_000;
const storage=new Map();
const read=store=>JSON.parse(store.get("aryanzz.site.ads.v1")||"{}");
async function visit({store=storage,configured=true,adFreeForever=false,entitlementError=false,networkError=false}={}){
 const scripts=[],events=new Map(),nodes=new Map();
 let reloadCount=0;
 const createElement=tag=>({
  tagName:tag.toUpperCase(),listeners:{},children:[],
  setAttribute(){},
  append(...children){this.children.push(...children)},
  addEventListener(name,cb){this.listeners[name]=cb},
  remove(){}
 });
 const document={
  readyState:"complete",
  createElement,
  getElementById(id){return nodes.get(id)||null},
  head:{append(script){
   if(script.src?.startsWith("https://pagead2.googlesyndication.com/")){
    scripts.push(script);
    script.listeners[networkError?"error":"load"]?.();
   }
  }},
  body:{append(node){if(node.id)nodes.set(node.id,node)}},
  addEventListener(){}
 };
 const window={
  addEventListener(name,cb){events.set(name,cb)}
 };
 const localStorage={
  getItem(key){return store.has(key)?store.get(key):null},
  setItem(key,val){store.set(key,String(val))}
 };
 const fakeFetch=async path=>{
  if(path==="/api/ads/config"){
   return {ok:true,json:async()=>({ok:true,enabled:configured,
    publisherId:configured?"ca-pub-1234567890123456":null})};
  }
  if(path==="/api/membership/ads-entitlement"){
   if(entitlementError) return {ok:false,status:401,json:async()=>({ok:false})};
   return {ok:true,json:async()=>({ok:true,adFreeForever})};
  }
  throw new Error("Unexpected network URL "+path);
 };
 const context={
  window,document,localStorage,fetch:fakeFetch,location:{reload(){reloadCount++}},
  AbortSignal,Date:class ClockDate extends Date{static now(){return timestamp}},
  URL,console,setTimeout,clearTimeout
 };
 new Script(source,{filename:"site-ads.js"}).runInNewContext(context);
 await new Promise(resolve=>setTimeout(resolve,0)); // settle Promise.all and script load
 return {scripts,window,nodes,reloadCount:()=>reloadCount};
}
assert.match(source,/INTERVALS_MINUTES=Object\.freeze\(\[2,4,7,12,20,30,45,60,90,120,180\]\)/);
assert.match(configSource,/initialIntervalMinutes:2/);
assert.match(configSource,/autoRefresh:false/);
assert.match(privacySource,/2, 4, 7, 12, 20, 30, 45, 60, 90, 120/);
assert.doesNotMatch(source,/setInterval\s*\(/,"No timer may auto-refresh AdSense placements");
let page=await visit();
assert.equal(page.scripts.length,1,"First eligible visit must load ad provider immediately");
assert.equal(read(storage).successfulLoads,1);
for(let i=0;i<notes.length;i++){
 timestamp+=notes[i]*MINUTE-1;
 const blocked=await visit();
 assert.equal(blocked.scripts.length,0,"Ad request before the "+notes[i]+" minute window is blocked");
 timestamp+=1;
 const allowed=await visit();
 assert.equal(allowed.scripts.length,1,"Ad request at the "+notes[i]+" minute window is allowed");
 assert.equal(read(storage).successfulLoads,Math.min(i+2,notes.length),
  "Only successful loads should advance the progressive step");
}
timestamp+=180*MINUTE-1;
assert.equal((await visit()).scripts.length,0,"Final 3-hour cap must not be bypassed");
timestamp+=1;
assert.equal((await visit()).scripts.length,1,"Final interval must remain 3 hours");
const freeStore=new Map(),first=await visit({store:freeStore});
assert.equal(first.scripts.length,1);
first.window.ARYANZZSiteAds.dismiss();
assert.equal(first.reloadCount(),1,"Dismiss should be a user-triggered reload, not an automatic timer");
assert.equal(read(freeStore).dismissUntil,timestamp+180*MINUTE);
timestamp+=180*MINUTE-1;
assert.equal((await visit({store:freeStore})).scripts.length,0,"Hide button means full 3-hour silence");
timestamp+=1;
assert.equal((await visit({store:freeStore})).scripts.length,1,"Ad provider can return after 3-hour user hide");
const entitledStore=new Map();
assert.equal((await visit({store:entitledStore,adFreeForever:true})).scripts.length,0,
 "Lifetime membership must always suppress ad provider loading");
assert.equal((await visit({store:entitledStore,entitlementError:true})).scripts.length,0,
 "Failed account entitlement lookup must fail closed");
assert.equal((await visit({store:entitledStore,configured:false})).scripts.length,0,
 "Provider must not run without a publisher account");
assert.equal(read(entitledStore).successfulLoads,undefined,
 "Refused attempts do not advance the cadence");
const unavailableStore=new Map();
assert.equal((await visit({store:unavailableStore,networkError:true})).scripts.length,1);
assert.equal(read(unavailableStore).successfulLoads,undefined,
 "Failed ad script must not record a successful load");
assert.equal((await visit({store:unavailableStore})).scripts.length,1,
 "Retry on next user visit is possible after failed provider load");
console.log("ARYANZZ ad cadence passed: initial, 2/4/7 up to 180m, no auto-refresh, 3h hide, membership and fail-closed gates.");