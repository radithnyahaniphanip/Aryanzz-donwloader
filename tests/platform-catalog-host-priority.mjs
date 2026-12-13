import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {PLATFORM_CATALOG,platformForHost} from "../src/platform-catalog.js";

const js=readFileSync(new URL("../public/downloader.js",import.meta.url),"utf8");
const a=js.indexOf("  function platformCatalogEntries(");
const b=js.indexOf("  function platformIdForUrl(",a);
assert.ok(a>=0&&b>a);
const fallback={};
runInNewContext(readFileSync(new URL("../public/platform-catalog-fallback.js",import.meta.url),"utf8"),{window:fallback});
const browser=runInNewContext(js.slice(a,b)+"\nplatformEntryForUrl",{URL,window:fallback,safeUrl:v=>new URL(v)});
const expected=new Set(PLATFORM_CATALOG.map(p=>p.id));
assert.equal(expected.size,200);
for(const p of PLATFORM_CATALOG){
 const mapped=p.domains.map(domain=>platformForHost(domain)?.id);
 assert.ok(mapped.includes(p.id)||(p.aliasOf&&mapped.includes(p.aliasOf)),p.id+" cannot be detected via any declared domain");
 for(const domain of p.domains)assert.equal(browser(new URL("https://"+domain+"/sample"))?.id,platformForHost(domain)?.id,domain);
}
for(const [host,id] of [["story.kakao.com","kakaostory"],["tv.kakao.com","kakaotv"],["kakao.com","kakaotalk"],["vt.tiktok.com","tiktok"],["notkakao.com.test",""],["story.kakao.com.test",""]]){
 assert.equal(platformForHost(host)?.id||"",id);
 assert.equal(browser(new URL("https://"+host))?.id||"",id);
}
console.log("PASS: matching browser and Worker host detection across all 200 catalogue entries, aliases, and Kakao subdomains.");
