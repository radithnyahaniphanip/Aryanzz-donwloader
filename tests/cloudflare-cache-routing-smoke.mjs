import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const wrangler=read("wrangler.toml");
const worker=read("src/index.js");

function quotedArray(source,marker,label){
  const markerAt=source.indexOf(marker);
  assert.notEqual(markerAt,-1,label+" declaration must exist.");
  const open=source.indexOf("[",markerAt);
  const close=source.indexOf("]",open+1);
  assert.ok(open>=0&&close>open,label+" array must be closed.");
  return [...source.slice(open+1,close).matchAll(/"([^"]+)"/g)].map(match=>match[1]);
}

const workerFirstAll=/^\s*run_worker_first\s*=\s*true\s*(?:#.*)?$/m.test(wrangler);
const routes=workerFirstAll?[]:quotedArray(wrangler,"run_worker_first","Cloudflare Static Assets Worker-first routing");
for(const route of ["/api/*","/","/index.html","/sw.js","/release.json","/release-manifest.json","/manifest.webmanifest","/robots.txt","/sitemap.xml","/panduan","/download-video","/download-mp3","/download-gambar"]){
  assert.ok(workerFirstAll||routes.includes(route),"Cloudflare must invoke the Worker before serving "+route);
}

const canonical=quotedArray(worker,"const canonicalHtmlPaths=new Set","Worker canonical HTML route list");
for(const route of ["/","/index.html","/panduan","/download-video","/download-mp3","/download-gambar"]){
  assert.ok(canonical.includes(route),"Worker must apply canonical HTML handling to "+route);
}
const noStore=quotedArray(worker,'if(request.method==="GET"&&',"Worker no-store route list");
for(const route of ["/","/index.html","/sw.js","/release.json","/release-manifest.json","/manifest.webmanifest","/robots.txt","/sitemap.xml"]){
  assert.ok(noStore.includes(route),"Worker must return no-store for "+route);
}
assert.ok(worker.includes('headers.set("cache-control","no-store, no-cache, must-revalidate, max-age=0")'),"Worker no-store cache policy must remain explicit.");
console.log("ARYANZZ Cloudflare cache-routing smoke test passed: all HTML, service-worker and release metadata paths execute Worker no-store middleware.");

assert.ok(workerFirstAll,"Maintenance must intercept direct static files as well as the normal route list.");
const {default:entry}=await import("../src/index.js");
const fakeNumber="628123456789";
const env={ARYANZZ_MAINTENANCE_MODE:"on",ARYANZZ_MAINTENANCE_WHATSAPP:fakeNumber};
const request=(path,method="GET",headers={})=>new Request("https://example.com"+path,{method,headers});
for(const path of ["/","/legacy-tool.html","/download-video"]){
  const notice=await entry.fetch(request(path),env);
  assert.equal(notice.status,503);
  const html=await notice.text();
  assert.match(html,/Sedang dalam perbaikan/);
  assert.match(html,/place-items:center/);
  assert.match(html,/youtube\.com\/@aryanz2855/);
  assert.ok(!html.includes(fakeNumber),"The number must not be written into the notice HTML");
}
const api=await entry.fetch(request("/api/platform/info","POST"),env);
assert.equal(api.status,503);
assert.equal((await api.json()).code,"MAINTENANCE");
const asset=await entry.fetch(request("/old-tool.js"),env);
assert.equal(asset.status,503);
const contact=await entry.fetch(request("/api/maintenance/contact/whatsapp?target=unsafe","HEAD"),env);
assert.equal(contact.status,302);
assert.equal(contact.headers.get("location"),"https://wa.me/"+fakeNumber);
const normal=await entry.fetch(request("/"),{...env,ARYANZZ_MAINTENANCE_MODE:"off",ASSETS:{fetch:async()=>new Response("<html>Normal</html>",{headers:{"content-type":"text/html"}})}});
assert.equal(normal.status,200);
assert.equal(await normal.text(),"<html>Normal</html>");
console.log("ARYANZZ maintenance routing smoke test passed.");

// A same-origin latest entry escapes older network-only /api exclusions,
 // applies the very same public moderation/maintenance gates, and never
 // accepts POST or caches private account data.
let requestedPath="";
const freshEnv={ARYANZZ_MAINTENANCE_MODE:"off",ASSETS:{fetch:async req=>{requestedPath=new URL(req.url).pathname;return new Response('<!doctype html><html data-ary-ui="glass">Latest</html>',{headers:{"content-type":"text/html; charset=utf-8"}})}}};
const fresh=await entry.fetch(request("/api/ui/latest"),freshEnv);
assert.equal(requestedPath,"/");
assert.equal(fresh.status,200);
assert.match(await fresh.text(),/Latest/);
assert.match(fresh.headers.get("cache-control"),/no-store/);
assert.match(fresh.headers.get("x-robots-tag"),/noindex/);
assert.equal((await entry.fetch(request("/api/ui/latest","POST"),freshEnv)).status,404);
assert.equal((await entry.fetch(request("/api/ui/latest"),env)).status,503);
console.log("PASS direct latest UI recovery route uses the canonical HTML, no-store and maintenance gates.");
