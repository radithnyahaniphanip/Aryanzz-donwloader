import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
const src=readFileSync(new URL("../src/index.js",import.meta.url),"utf8");
const start=src.indexOf("async function resolveTikTokShortLinkHead(");
const end=src.indexOf("async function resolveTikTokShortLinkViaReader",start);
assert.ok(start>0&&end>start);
const helper=src.slice(start,end);
const initial="https://vt.tiktok.com/fixture123/";
const canonical="https://www.tiktok.com/@fixture/video/1234567890123456789";
const make=(replies)=>{
 const requests=[];
 const context={
  URL,AbortSignal,Error,Math,Number,
  safePublicMediaUrl(raw){try{const u=new URL(raw);return u.protocol==="https:"?u:null;}catch{return null;}},
  async fetch(url,options){requests.push({url,method:options.method,redirect:options.redirect,signal:!!options.signal});assert.ok(replies.length,"Unexpected fetch");return replies.shift();}
 };
 const resolve=runInNewContext(helper+"\nresolveTikTokShortLinkHead",context);
 return {resolve,requests};
};
const response=(status,loc)=>({status,headers:{get(key){return key.toLowerCase()==="location"?loc:null;}},arrayBuffer(){throw Error("Media must not be read")},text(){throw Error("Page body must not be read")}});
{
 const x=make([response(301,canonical+"?share=temporary#fragment")]);
 assert.equal(await x.resolve(initial),canonical);
 assert.equal(x.requests.length,1);
 assert.equal(x.requests[0].method,"HEAD");
 assert.equal(x.requests[0].redirect,"manual");
 assert.equal(x.requests[0].signal,true);
}
{
 const x=make([response(307,"https://vm.tiktok.com/fixture456"),response(302,"https://www.tiktok.com/@fixture/photo/1234567890123456789?test=1")]);
 assert.equal(await x.resolve(initial),"https://www.tiktok.com/@fixture/photo/1234567890123456789");
 assert.equal(x.requests.length,2);
}
for(const invalid of [
 "https://example.com/video/1234567890123456789",
 "https://www.tiktok.com.evil.invalid/@fixture/video/1234567890123456789",
 "https://www.tiktok.com/login?redirect_url="+encodeURIComponent(canonical),
 "https://www.tiktok.com/@fixture",
 "https://user@www.tiktok.com/@fixture/video/1234567890123456789",
 "http://www.tiktok.com/@fixture/video/1234567890123456789"
]){
 const x=make([response(302,invalid)]);
 await assert.rejects(x.resolve(initial),/Redirect resmi belum/);
 assert.equal(x.requests.length,1,"Never follow untrusted or non-post destination");
}
{
 const x=make([response(405,null)]);
 await assert.rejects(x.resolve(initial));
 assert.equal(x.requests.length,1);
}
{
 const x=make([response(302,initial),response(302,initial),response(302,initial)]);
 await assert.rejects(x.resolve(initial));
 assert.equal(x.requests.length,3,"Redirect loop must be bounded");
}
const resolver=src.slice(src.indexOf("async function resolveSocialShortLink("),src.indexOf("function normalizeTikTokFallbackPayload("));
assert.match(resolver,/resolveTikTokShortLinkHead\(canonical/);
assert.match(resolver,/remaining=Math.max\(100,timeoutMs-\(Date.now\(\)-started\)\)/);
console.log("PASS official TikTok HEAD metadata redirects, strict destination, no media bytes, bounded loop and remaining time budget");
