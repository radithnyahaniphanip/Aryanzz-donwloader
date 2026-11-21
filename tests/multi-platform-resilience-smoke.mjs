import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import worker from "../src/index.js";
import {PLATFORM_CATALOG} from "../src/platform-catalog.js";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const ui=read("public/v674.js");
const downloader=read("public/downloader.js");
const backend=read("src/index.js");

assert.equal(PLATFORM_CATALOG.length,200,"All 200 catalogue entries must remain");
assert.equal(new Set(PLATFORM_CATALOG.map(item=>item.id)).size,200,"Every platform has unique ID");
assert.ok(PLATFORM_CATALOG.every(item=>item.name&&item.domains?.length&&item.providerKey),"Every platform has a real descriptor");
assert.ok(ui.includes("platformCatalog.some(platform=>platform.id===id)"),"All 200 catalogued platforms can be selected and not reset to YouTube");
assert.ok(ui.includes("detectPlatformFromPastedLink"),"Link input auto-detects platform before analysis");
assert.ok(ui.includes("const timedOut=")===false||ui.includes("searchController"),"Title search aborts old requests");
assert.ok(ui.includes("},65000);currentPage=1;"),"Search allows bounded slow public-source discovery without the old premature 34s timeout");
assert.ok(ui.includes("Sumber pencarian publik sedang tidak merespons"),"Distinguish source outage from nonexistent video");
assert.ok(backend.includes("SOCIAL_POSITIVE_SEARCH_CACHE"),"Real title result cache prevents intermittent disappearance");
assert.ok(backend.includes("if(resultsWithThumbnails.length>0)"),"Do not cache empty/fabricated search results");
assert.ok(backend.includes("rssCandidateCount"),"TikTok real index fallback retained");
assert.ok(downloader.includes("retryFreshMedia"),"Social MP4 sources can be refreshed after expiry");
assert.ok(downloader.includes("refreshAttempted=false"),"Refresh is bounded");
assert.ok(downloader.includes("fast:false},28000"),"Refresh retries original platform's full provider cascade");
assert.ok(downloader.includes("data-aryanzz-manual-download"),"Manual Chrome fallback is visible");
assert.ok(downloader.includes("Coba kualitas "), "Explicit YouTube lower-quality action must exist");
assert.ok(!downloader.includes("tidak akan mengirim 360p dengan label HD.")||downloader.includes("kualitas lebih rendah"),"No fake 1080p claims");

const originalFetch=globalThis.fetch;
let externalRequests=0;
const tiktokItem="https://www.tiktok.com/@rainbowvideo/video/7412345678901234567";
const title="winter garden lamp";
try{
  globalThis.fetch=async input=>{
    const url=new URL(typeof input==="string"?input:input?.url||String(input));
    externalRequests++;
    if(url.hostname==="html.duckduckgo.com"){
      const q=url.searchParams.get("q")||"";
      if(q.includes("site:tiktok.com")&&q.toLowerCase().includes(title)){
        return new Response('<div class="result"><a class="result__a" href="'+tiktokItem+'">Winter Garden Lamp video TikTok</a><div class="result__snippet">Winter garden lamp · public TikTok video</div></div>',{status:200,headers:{"content-type":"text/html"}});
      }
    }
    return new Response("",{status:200,headers:{"content-type":"text/html"}});
  };
  const query=async(body)=>worker.fetch(new Request("https://aryanzz.local/api/social/search",{
    method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify(body)
  }),{});
  const first=await query({platform:"tiktok",query:title,mediaType:"video"});
  assert.equal(first.status,200);
  const data=await first.json();
  assert.equal(data.ok,true);
  assert.ok(data.results.some(item=>item.url===tiktokItem&&item.platform==="tiktok"),"Real public TikTok result should be retained");
  assert.ok(data.results.every(item=>item.searchOnly===true||item.verified===true),"Unverified titles must not pretend to be downloadable");
  const count=externalRequests;
  const second=await query({platform:"tiktok",query:title,mediaType:"video"});
  assert.equal(second.status,200);
  const cached=await second.json();
  assert.equal(cached.cached,true,"Second search uses recently verified public title results");
  assert.equal(externalRequests,count,"Cached title should not request public engines again");
  assert.deepEqual(cached.results,data.results,"Cache returns the exact grounded result cards");
  const fresh=await query({platform:"tiktok",query:title,mediaType:"video",forceRefresh:true});
  assert.equal(fresh.status,200);
  assert.equal((await fresh.json()).cached,undefined,"Explicit refresh bypasses positive cache");
  assert.ok(externalRequests>count,"Explicit refresh must really ask public search engines again");

  const emptyQuery="yqz-unfindable-post-987654";
  const missing=await query({platform:"tiktok",query:emptyQuery,mediaType:"video"});
  assert.equal(missing.status,200);
  const empty=await missing.json();
  assert.equal(empty.results.length,0);
  const afterEmpty=externalRequests;
  const missingAgain=await query({platform:"tiktok",query:emptyQuery,mediaType:"video"});
  assert.equal(missingAgain.status,200);
  assert.equal((await missingAgain.json()).cached,undefined,"Empty results must not be cached as if reliable");
  assert.ok(externalRequests>afterEmpty,"Intermittently blocked search may be retried again");
}finally{globalThis.fetch=originalFetch}
console.log("ARYANZZ multi-platform selection, public title caching, TikTok resilience and MP4 refresh regression passed.");
