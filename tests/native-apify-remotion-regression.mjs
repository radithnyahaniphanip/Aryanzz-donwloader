import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {handleApifyStore} from "../src/apify-store.js";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const ui=read("public/downloader.js");
const html=read("public/index.html");
const apify=read("public/apify-catalog.js");
const remotion=read("remotion-tutorials/src/tutorial.tsx");
const render=read("remotion-tutorials/scripts/render-all.mjs");
const scraper=read("integrations/scrapr-bridge/server.cjs");
assert.ok(ui.includes("requestRailwayYoutubeMp4Qualities")&&ui.includes("downloadYoutubeMp4Server")&&
 ui.includes("/api/scrapr/youtube/mp4/jobs")&&!ui.includes("scrapr-node-production.up.railway.app")&&
 !ui.includes("addRailwayYoutubeMp4Panel")&&!ui.includes("Railway"),
 "The downloader uses source-validated same-origin MP4 jobs without adding a separate backend panel");
assert.ok(ui.includes('const qualityOptions=isYouTube\n            ?available.map(value=>[value,labelQuality(value)+" · MP4 + audio asli"])'));
assert.ok(ui.includes('const premiumResolutions=window.ARYANZZMembership?.canDownloadPremiumQuality?.()===true'));
assert.ok(ui.includes("Video YouTube dikenali")&&ui.includes("async function inspectMp4Blob")&&
 ui.includes("Math.abs(dimensions.height-expectedHeight)>3")&&
 ui.includes("Pemutaran tetap tersedia melalui pemutar YouTube resmi."),
 "No-stream fallback stays honest and MP4 output is validated against the actual file dimensions");
assert.ok(!html.includes('data-panel="apifyCatalog"')&&html.includes('id="apifyCatalog"'),"Apify API integration remains available without a tool-grid card");
assert.ok(html.includes('/apify-catalog.js?v=__ARYANZZ_VERSION__'));
assert.ok(apify.includes('method:"HEAD"')===false,"Apify catalog does not require expensive media probes");
assert.ok(apify.includes("/api/apify/store?"));
assert.ok(apify.includes("readApifyDirect(params,directCtl.signal)")&&apify.includes("readApifyProxy(params,proxyCtl.signal)")&&apify.includes("Promise.any(["),"Official public API and Cloudflare proxy race safely without tokens");
assert.ok(apify.includes("https://api.apify.com/v2/store?"),"Fallback has fixed official origin");
assert.ok(apify.includes('if(!query.get("pricingModel"))query.delete("pricingModel")'),"Default Apify search must not send an empty enum pricingModel (HTTP 400)");
assert.ok(apify.includes("Cari langsung di Apify Store"),"User can continue if both API paths are unreachable");
// The automatic video tutorial layer was intentionally removed from every
// workspace panel. The separate Remotion rendering source can stay maintained.
assert.ok(!html.includes("tool-video-guides.js")&&!html.includes("tool-video-guides.css"),"Removed video tutorials must never run on pages");
assert.ok(!html.includes("ary-tool-video-button")&&!html.includes("Tonton cara pakai"),"No injected watch tutorial controls");
assert.ok(remotion.includes("useCurrentFrame")&&remotion.includes("AbsoluteFill"));
assert.ok(render.includes("data-panel")&&render.includes("public/tutorials"));
assert.ok(scraper.includes("Scrapr Bridge aktif"),"Scrapr for TikTok remains intact");
const originalFetch=globalThis.fetch;
try{
 let requests=[];
 globalThis.fetch=async (url)=>{
  const endpoint=new URL(url);requests.push(endpoint);
  assert.equal(endpoint.origin,"https://api.apify.com");
  assert.equal(endpoint.pathname,"/v2/store");
  assert.equal(endpoint.searchParams.get("responseFormat"),"full");
  return Response.json({data:{total:129529,items:[{
   id:"ACT1",name:"example-actor",username:"example",title:"Demo Actor",
   description:"Public sample",isVerified:true,stats:{totalUsers:120,actorReviewRating:4.7},
   currentPricingInfo:{pricingModel:"FREE"}
  }],count:1,offset:0,limit:18}});
 };
 const response=await handleApifyStore(new Request("https://aryanzz.example/api/apify/store?search=video&limit=18"));
 assert.equal(response.status,200);
 const obj=await response.json();
 assert.equal(obj.ok,true);assert.equal(obj.items[0].title,"Demo Actor");
 assert.equal(obj.items[0].url,"https://apify.com/example/example-actor");
 assert.equal(obj.items[0].pricing,"FREE");
 assert.equal(obj.searchMode,true);assert.equal(obj.searchIsOnePage,true);
 assert.equal(requests[0].searchParams.get("search"),"video");
 assert.equal(requests[0].searchParams.get("offset"),null);
 const invalid=await handleApifyStore(new Request("https://aryanzz.example/api/apify/store?category=https://127.0.0.1"));
 assert.equal(invalid.status,400);
 const wrongVerb=await handleApifyStore(new Request("https://aryanzz.example/api/apify/store",{method:"POST"}));
 assert.equal(wrongVerb.status,405);
}finally{globalThis.fetch=originalFetch}
console.log("Verified YouTube MP4 fallback, dynamic Apify catalog, and removed automatic tutorial controls passed.");
