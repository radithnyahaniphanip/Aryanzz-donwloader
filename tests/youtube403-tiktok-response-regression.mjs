import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createTikwmClient} from "../src/tikwm-client.js";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const downloader=read("public/downloader.js");
const searchUI=read("public/v674.js");
const backend=read("src/index.js");
const start=downloader.indexOf("  function selectDistinctYoutubeSources(");
const end=downloader.indexOf("  async function inspectServerMp4(",start);
assert.ok(start>=0&&end>start,"An independent real-URL YouTube candidate selector must exist");
const selector=new Function("return ("+downloader.slice(start,end).trim()+");")();
const source="https://www.youtube.com";
const video=(id,ext="mp4",instance=source,height=1080)=>({
 mode:"video",height,ext,instance,provider:"YouTube InnerTube",
 url:"https://rr1---sn-a5m7.googlevideo.com/videoplayback?id="+id
});
const streams=[
 video("one"),video("two"),video("three"),video("four"),
 video("one"),video("five","webm"),
 video("alt","mp4","https://piped.example"),
 video("low","mp4",source,720)
];
const chosen=selector(streams,3,8);
assert.equal(chosen.length,6,"Try up to 3 distinct signed URLs per same-quality/codec source, plus alternative codec/providers");
assert.deepEqual(chosen.map(item=>new URL(item.url).searchParams.get("id")),["one","two","three","five","alt","low"]);
const exact1080=streams.filter(item=>item.height===1080);
const selected1080=selector(exact1080,3,8);
assert.ok(selected1080.every(item=>item.height===1080),"Do not silently substitute a 720p stream for 1080p");
assert.equal(selector(streams,3,2).length,2,"Keep download source attempts bounded");

const progressiveStart=downloader.indexOf("  async function downloadYoutubeProgressiveCandidate(");
const progressiveEnd=downloader.indexOf("  async function refreshYoutubeProviderInfo(",progressiveStart);
assert.ok(progressiveStart>=0&&progressiveEnd>progressiveStart);
const progressive=downloader.slice(progressiveStart,progressiveEnd);
assert.match(progressive,/if\(\/HTTP \(\?:403\|404\|410\|429\|5\\d\\d\)/,"Do not mark a rejected HTTP 403/429/5xx as an automatic download");
assert.match(progressive,/throw error;\s*handoffDownloadToChrome\(/,"Provider failure must be thrown before any Chrome handoff");
const ytStart=downloader.indexOf("  async function downloadYouTube(");
const ytEnd=downloader.indexOf("  async function downloadFile(",ytStart);
const youtube=downloader.slice(ytStart,ytEnd);
assert.ok(youtube.includes("selectDistinctYoutubeSources(formats,maxPerHeight,maxTotal)"),"Live YouTube download path must use independent source candidates");
assert.ok(youtube.includes("youtubeCandidateQualityOrder(videoFormats,wanted)"),"Source ordering must preserve real selected quality");
assert.ok(youtube.includes("if(!retryState.refreshed&&retryable)"),"Bounded one-time provider URL refresh retained");
const uiStart=downloader.indexOf('start.addEventListener("click", async () => {');
const uiEnd=downloader.indexOf('} catch (error) {\n      showError(out',uiStart);
const feedback=downloader.slice(uiStart,uiEnd);
assert.ok(feedback.includes("deniedYoutube"),"Explain YouTube stream rejection in UI");
assert.ok(feedback.includes('official.href=url.href'),"Offer actual YouTube page rather than a fabricated MP4");
assert.ok(feedback.includes('make("button","tag","Coba "+lower+"p")'),"Allow explicit user-controlled lower-quality retry");
assert.ok(feedback.includes("fullError.slice(0,1200)"),"Technical error details remain accessible without walls of error text");

assert.ok(searchUI.includes('const searchTimeoutMs=searchType?.value==="audio"?(selected==="all"?55000:30000):') && searchUI.includes('["tiktok","tiktoklite","all"].includes(selected)?60000:34000'),"Audio has a bounded provider-aware timeout; TikTok video discovery retains sixty seconds");
assert.ok(searchUI.includes('response.status===429'),"A TikTok rate-limit must be distinguished from an absent video");
const failStart=searchUI.indexOf("const response=await fetch(requestUrl,requestOptions)");
const failEnd=searchUI.indexOf("let mediaItems=[]",failStart);
const failSection=searchUI.slice(failStart,failEnd);
assert.ok(failSection.includes("throw searchFailure"),"Frontend must surface genuine provider errors instead of hiding them");
assert.ok(!failSection.includes("data={results:[]}"),"HTTP 429/503 must never be transformed into fabricated empty results");
assert.ok(searchUI.includes("Video mungkin tetap ada di aplikasi TikTok"),"Explain blocked search does not prove missing video");
assert.ok(backend.includes("searchTikWmPublicFeed(query)")&&backend.includes("parseBingRssSocialResults("),"Retain real third-party and indexed TikTok title lookups");
let fakeNow=0,rateLimitedCalls=0;
const sameUrl="https://www.tiktok.com/@example/photo/7700245304691461383";
const retryClient=createTikwmClient({
  now:()=>fakeNow,
  sleep:async ms=>{fakeNow+=ms;},
  minIntervalMs:1000,
  retryDelayMs:1200,
  fetchImpl:async()=>{
    rateLimitedCalls++;
    return new Response(JSON.stringify(rateLimitedCalls===1
      ?{code:1,msg:"Free Api Limit: 1 request/second"}
      :{code:0,data:{id:"photo-gallery",images:[{url:"https://cdn.example/photo.jpg"}]}}),{
        status:200,headers:{"content-type":"application/json"}
      });
  }
});
const [retryA,retryB]=await Promise.all([retryClient(sameUrl,500),retryClient(sameUrl,500)]);
assert.equal(rateLimitedCalls,2,"Concurrent same-URL requests must share one rate-limit retry.");
assert.equal(retryA.id,"photo-gallery");
assert.equal(retryB.id,"photo-gallery");
const cached=await retryClient(sameUrl,500);
assert.equal(cached.id,"photo-gallery");
assert.equal(rateLimitedCalls,2,"Successful TikWM metadata must be cached to reduce repeated provider quota use.");

fakeNow=0;
const starts=[];
const serialClient=createTikwmClient({
  now:()=>fakeNow,
  sleep:async ms=>{fakeNow+=ms;},
  minIntervalMs:1000,
  retryDelayMs:1200,
  fetchImpl:async url=>{
    starts.push({url,at:fakeNow});
    return new Response(JSON.stringify({code:0,data:{url}}),{
      status:200,headers:{"content-type":"application/json"}
    });
  }
});
await Promise.all([
  serialClient("https://www.tiktok.com/@one/video/111",500),
  serialClient("https://www.tiktok.com/@two/video/222",500)
]);
assert.equal(starts.length,2);
assert.ok(starts[1].at-starts[0].at>=1000,"Distinct TikWM requests must be serialized to at most one per second.");

for(const status of [200,429]){
  let dailyCalls=0;
  const dailyClient=createTikwmClient({
    fetchImpl:async()=>{
      dailyCalls++;
      return new Response(JSON.stringify({code:1,msg:"Free Api Limit: 10000 request/ 1 day"}),{
        status,headers:{"content-type":"application/json"}
      });
    }
  });
  await assert.rejects(dailyClient(sameUrl+"?status="+status,500),error=>error.code==="TIKWM_DAILY_LIMIT");
  assert.equal(dailyCalls,1,"Daily quota exhaustion must not retry even when the provider responds with HTTP 429.");
}

console.log("YouTube HTTP 403 source rotation, honest TikTok search failures, and cached/serialized TikWM rate-limit recovery regression passed.");
