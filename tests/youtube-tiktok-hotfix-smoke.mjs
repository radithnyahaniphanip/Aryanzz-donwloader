import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import worker from "../src/index.js";
const downloader=readFileSync(new URL("../public/downloader.js",import.meta.url),"utf8");
const muxStart=downloader.indexOf("async function muxYoutubeMp4(");
assert.ok(muxStart>=0,"Youtube muxing function must exist");
const muxEnd=downloader.indexOf("async function ",muxStart+12);
const muxSource=downloader.slice(muxStart,muxEnd<0?muxStart+15000:muxEnd);
const declaration=muxSource.indexOf('const outputExt=String(videoItem.ext');
const firstUse=muxSource.indexOf('progressText.textContent="Memeriksa ukuran komponen dan menyiapkan satu file "+outputExt.toUpperCase()');
assert.ok(declaration>=0&&firstUse>declaration,"outputExt must be initialized before any progress UI reads it (prevents ReferenceError/TDZ)");

const originalFetch=globalThis.fetch;
const sourceCalls=[];
let feedStatus=200;
const mockedVideoId="7312345678901234567";
const mockedVideoUrl="https://www.tiktok.com/@tabolabeats/video/"+mockedVideoId;
try{
  globalThis.fetch=async(input,options={})=>{
    const url=new URL(typeof input==="string"?input:input instanceof URL?input.href:input.url);
    sourceCalls.push({host:url.hostname,path:url.pathname,method:options.method||"GET",q:url.searchParams.get("q")||""});
    if(url.hostname==="www.tikwm.com"&&url.pathname==="/api/feed/search"){
      assert.equal(options.method,"POST","Keyword index must use the documented public POST endpoint");
      const params=new URLSearchParams(options.body);
      assert.equal(params.get("keywords"),"DJ tabola bale");
      if(feedStatus!==200)return new Response("Rate limited",{status:feedStatus});
      return new Response(JSON.stringify({code:0,data:{videos:[
        {id:mockedVideoId,title:"DJ #TabolaBale Bass Viral",author:{unique_id:"tabolabeats"},duration:25},
        {id:"7312345678901234568",title:"Coconut drink recipe",author:{unique_id:"cookingclub"},duration:10},
        {id:"bogus",title:"DJ tabola bale",author:{unique_id:"invalid"}}
      ]}}),{status:200,headers:{"content-type":"application/json"}});
    }
    if(url.hostname==="www.bing.com"&&url.searchParams.get("format")==="rss"){
      if(url.searchParams.get("q")?.includes("site:instagram.com"))
        return new Response('<?xml version="1.0"?><rss><channel><item><title>Summer Holiday Instagram reel</title><link>https://www.instagram.com/reel/ABC123test/</link><description>Summer holiday beach reel</description></item></channel></rss>',{status:200,headers:{"content-type":"application/rss+xml"}});
    }
    return new Response("",{status:200,headers:{"content-type":"text/html"}});
  };
  const search=async(platform,query)=>worker.fetch(new Request("https://aryanzz.example/api/social/search",{
    method:"POST",headers:{"content-type":"application/json","cf-connecting-ip":"203.0.113.61"},
    body:JSON.stringify({platform,query,mediaType:"video"})
  }),{});
  const tt=await search("tiktok","DJ tabola bale");
  assert.equal(tt.status,200);
  const result=await tt.json();
  assert.equal(result.ok,true);
  const matched=result.results.filter(item=>item.platform==="tiktok");
  assert.ok(matched.some(item=>item.url===mockedVideoUrl),"DJ tabola bale TikTok search should display genuine public indexed video URLs");
  assert.ok(matched.every(item=>item.searchOnly===true&&item.verified===false&&item.downloadable===false),"Provider keyword results are not falsely verified as downloadable MP4");
  assert.equal(matched.some(item=>item.url.includes("cookingclub")),false,"Unrelated videos must be discarded");
  assert.equal(result.providerDiagnostics.tiktokPublicPage.keywordIndexAttempted,true);
  assert.ok(result.providerDiagnostics.tiktokPublicPage.keywordIndexCount>=1);

  feedStatus=403;
  const rejected=await search("tiktok","DJ tabola bale");
  assert.equal(rejected.status,200,"Blocked keyword provider must fail gracefully, not break search");
  const rejectedData=await rejected.json();
  assert.equal(rejectedData.ok,true);
  assert.equal(rejectedData.results.length,0,"Do not invent videos when all sources are unavailable");

  const instagram=await search("instagram","Summer Holiday");
  assert.equal(instagram.status,200,"Instagram selected search should remain available");
  const instagramData=await instagram.json();
  assert.ok(instagramData.results.some(item=>item.platform==="instagram"&&item.url==="https://www.instagram.com/reel/ABC123test/"),"Bing RSS fallback must return public Instagram results without being mislabeled as TikTok");
  assert.equal(instagramData.providerDiagnostics.rssRequested,true);

  assert.ok(sourceCalls.some(item=>item.host==="www.tikwm.com"&&item.path==="/api/feed/search"),"TikTok search really requests optional keyword index");
  assert.ok(sourceCalls.some(item=>item.host==="www.bing.com"&&item.q.includes("site:instagram.com")),"Other social platforms also receive the RSS fallback");
}finally{globalThis.fetch=originalFetch}
console.log("ARYANZZ YouTube MP4 outputExt bug fixed, TikTok DJ Tabola Bale title search and Instagram public RSS fallback tests passed.");
