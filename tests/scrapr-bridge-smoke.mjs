import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {handleScraprApi,resolveScraprMediaFallback} from "../src/scrapr-integration.js";
const require=createRequire(import.meta.url);
const {createApp,catalogue,inputAllowed,cleanResult,publicUrl}=require("../integrations/scrapr-bridge/server.cjs");
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const html=read("public/index.html"),ui=read("public/scrapr-hub.js");
const source=read("src/index.js"),worker=read("src/scrapr-integration.js");
const npm=JSON.parse(read("integrations/scrapr-bridge/package.json"));
assert.equal(npm.dependencies["@coflyn/scrapr"],"1.4.0");
assert.ok(read("integrations/scrapr-bridge/THIRD_PARTY_LICENSE.md").includes("Copyright (c) 2026 coflyn"));
assert.ok(!html.includes('data-panel="scraprHub"')&&html.includes('id="scraprHub"')&&html.includes('id="providerMechanisms"'),"Scrapr remains connected behind platform choice instead of a separate tool card");
assert.ok(html.includes("/scrapr-hub.js?v=__ARYANZZ_VERSION__"));
assert.ok(html.includes("/scrapr-hub.css?v=__ARYANZZ_VERSION__"));
assert.ok(ui.includes('"/api/scrapr/resolve"')&&ui.includes("method.value"));
assert.ok(ui.includes('textContent=text')&&ui.includes('textContent'));
assert.ok(source.includes('import { handleScraprApi, resolveScraprMediaFallback } from "./scrapr-integration.js"'));
assert.ok(source.includes('if(url.pathname.startsWith("/api/scrapr/"))return handleScraprApi(request,env);'));
assert.ok(worker.includes("SCRAPR_BRIDGE_TOKEN")&&!html.includes("SCRAPR_BRIDGE_TOKEN"));
assert.ok(worker.includes("SCRAPR_BRIDGE_URL")&&!html.includes("SCRAPR_BRIDGE_URL"));
const mock={
 tiktok:{snaptik:async input=>({status:true,result:{title:"Public TikTok",type:"video",
  downloads:[{url:"https://cdn.example.com/video.mp4",type:"video",quality:"720p"},
    {url:"javascript:alert(1)",type:"video",quality:"Untrusted"}]}}),
  tiktokio:async()=>({status:false,message:"Provider temporarily unavailable"}),
  tikdownloader:async()=>({status:false,message:"Provider rate limited"}),
  savetik:async()=>({status:false,message:"Provider rate limited"}),
  ssstik:async()=>({status:false,message:"Provider rate limited"})},
 youtube:{ytmp3:async(input,format)=>({status:true,result:{title:"Video",type:format==="mp3"?"audio":"video",downloads:[{url:"https://cdn.example.com/v.mp4",type:"video"}]}})},
 comic:{komiku:{search:async query=>({status:true,result:[{title:"Komik "+query,url:"https://komiku.org/manga/example"}]})}}
};
const methods=catalogue(mock);
assert.ok(methods.some(x=>x.method==="tiktok.snaptik"));
assert.ok(methods.some(x=>x.method==="tiktok.tiktokio"));
assert.ok(methods.some(x=>x.method==="tiktok.savetik"));
assert.ok(methods.some(x=>x.method==="tiktok.tikdownloader"));
assert.ok(methods.some(x=>x.method==="comic.komiku.search"&&x.inputType==="query"));
assert.ok(methods.some(x=>x.method==="youtube.ytmp3"));
assert.ok(inputAllowed("tiktok.snaptik","https://www.tiktok.com/@artist/video/123456789"));
assert.ok(!inputAllowed("tiktok.snaptik","https://www.youtube.com/watch?v=abc"));
assert.ok(!inputAllowed("tiktok.snaptik","http://127.0.0.1/private"));
assert.ok(!inputAllowed("tiktok.snaptik","https://localhost/admin"));
assert.ok(!inputAllowed("comic.komiku.scrape","https://komiku.attacker.com/manga/abc"));
assert.equal(inputAllowed("resolver.unshorten","https://bit.ly/some-link"),false,"Unsafe arbitrary redirect resolver must remain disabled without SSRF sandboxing");
assert.ok(inputAllowed("comic.komiku.search","Tabola Bale"));
assert.equal(publicUrl("javascript:alert(1)"),null);
assert.equal(cleanResult({status:true,result:{downloads:[{url:"javascript:alert(1)"},{url:"https://cdn.example.com/video.mp4"}]}}).downloads.length,1);

// Public Railway mode must never require a token from visitors.
const publicServer=createApp({library:mock,token:""});
await new Promise(resolve=>publicServer.listen(0,"127.0.0.1",resolve));
try{
  const origin="http://127.0.0.1:"+publicServer.address().port;
  const res=await fetch(origin+"/catalog");
  assert.equal(res.status,200,"Public Scrapr catalog works without an API token");
  assert.ok((await res.json()).methods.some(item=>item.method==="tiktok.snaptik"));
  const response=await fetch(origin+"/resolve",{method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify({method:"tiktok.snaptik",input:"https://www.tiktok.com/@example/video/1234567890123456789"})});
  assert.equal(response.status,200,"Public Scrapr URL resolution works without API token");
}finally{await new Promise(resolve=>publicServer.close(resolve))}
const token="test-token-abcdefghijklmnopqrstuvwxyz";
const server=createApp({library:mock,token});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const address="http://127.0.0.1:"+server.address().port;
try{
 const health=await (await fetch(address+"/health")).json();
 assert.equal(health.ok,true);
 assert.equal(health.methodCount,7);
 const noToken=await fetch(address+"/catalog");
 assert.equal(noToken.status,401,"Do not expose registered methods without the bridge token");
 const authorized={authorization:"Bearer "+token};
 const catalog=await (await fetch(address+"/catalog",{headers:authorized})).json();
 assert.ok(catalog.methods.some(x=>x.method==="tiktok.ssstik"));
 const post=async body=>fetch(address+"/resolve",{method:"POST",headers:{...authorized,"content-type":"application/json"},body:JSON.stringify(body)});
 const success=await post({method:"tiktok.snaptik",input:"https://tiktok.com/@test/video/1234567890123456789"});
 assert.equal(success.status,200);
 const data=await success.json();
 assert.equal(data.downloads.length,1,"Strip unsafe provider results");
 assert.equal(data.downloads[0].url,"https://cdn.example.com/video.mp4");
 const failed=await post({method:"tiktok.ssstik",input:"https://tiktok.com/@test/video/1234567890123456789"});
 assert.equal(failed.status,422,"Third-party provider error must not become false success");
 const wrongPlatform=await post({method:"tiktok.snaptik",input:"https://youtube.com/watch?v=aaaaaaaaaaa"});
 assert.equal(wrongPlatform.status,400);
 const wrongHost=await post({method:"comic.komiku.search",input:"x"});
 assert.equal(wrongHost.status,400);
 const query=await post({method:"comic.komiku.search",input:"Solo Leveling"});
 assert.equal(query.status,200);
 assert.equal((await query.json()).list[0].title,"Komik Solo Leveling");
}finally{await new Promise(resolve=>server.close(resolve))}
const offline=await (await handleScraprApi(new Request("https://aryanzz.local/api/scrapr/catalog"),{})).json();
assert.equal(offline.connected,false);
assert.equal(offline.groups.length,20);
assert.equal(offline.methods.length,0);
const offlineCreative=await (await handleScraprApi(new Request("https://aryanzz.local/api/scrapr/creative/health"),{})).json();
assert.equal(offlineCreative.connected,false);
assert.equal(offlineCreative.realFiles,false);
assert.equal(offlineCreative.premiumVideoAI,false);
assert.deepEqual(offlineCreative.modes,[]);
const unavailable=await handleScraprApi(new Request("https://aryanzz.local/api/scrapr/resolve",{
 method:"POST",headers:{"content-type":"application/json"},
 body:JSON.stringify({method:"tiktok.snaptik",input:"https://tiktok.com/@user/video/123456789"})
}),{});
assert.equal(unavailable.status,503,"Never fake Scrapr success without deployed Node backend");
const oldFetch=globalThis.fetch;
try{
 globalThis.fetch=async (url,options)=>{
   assert.ok(String(url).startsWith("https://scrapr-host.example/"));
   if(String(url).endsWith("/catalog"))return Response.json({ok:true,methods:methods});
   assert.ok(options.headers.authorization.startsWith("Bearer "));
   if(String(url).endsWith("/creative/health"))return Response.json({
     ok:true,engine:"ffmpeg/espeak-ng",realFiles:true,premiumVideoAI:false,
     modes:["voice","music","video"],landscapeAnimation:true,studio3dAnimation:true,
     videoDurationRange:{min:1,max:120},activeJobs:0
   });
   if(String(url).includes("/youtube/mp4/qualities?id="))return Response.json({
     ok:false,code:"YOUTUBE_SERVER_VERIFICATION_REQUIRED",retryable:true,retryAfterSeconds:90,
     error:"YouTube verification required"
   },{status:503,headers:{"retry-after":"90"}});
   if(String(url).endsWith("/youtube/audio/jobs"))return Response.json({
     ok:false,code:"YOUTUBE_SERVER_VERIFICATION_REQUIRED",retryable:true,retryAfterSeconds:90,
     error:"YouTube verification required"
   },{status:503,headers:{"retry-after":"90"}});
   if(String(url).includes("/jobs/00000000-0000-4000-8000-000000000000/file")){
     if(options.headers.range==="bytes=-8")return new Response(new Uint8Array(8),{status:206,headers:{"content-type":String(url).includes("/mp4/")?"video/mp4":"audio/mpeg","content-range":"bytes 92-99/100"}});
     return new Response("<html>temporary error</html>",{status:200,headers:{"content-type":"text/html"}});
   }
   return Response.json({ok:true,downloads:[]});
 };
 const env={SCRAPR_BRIDGE_URL:"https://scrapr-host.example",SCRAPR_BRIDGE_TOKEN:token};
 const catalogResponse=await (await handleScraprApi(new Request("https://aryanzz.local/api/scrapr/catalog"),env)).json();
 assert.equal(catalogResponse.connected,true);
 assert.equal(catalogResponse.methodCount,7);
 const creativeResponse=await handleScraprApi(new Request("https://aryanzz.local/api/scrapr/creative/health"),env);
 const creativeHealth=await creativeResponse.json();
 assert.equal(creativeResponse.status,200);
 assert.equal(creativeHealth.connected,true);
 assert.equal(creativeHealth.realFiles,true);
 assert.equal(creativeHealth.premiumVideoAI,false,"Local FFmpeg video must never be mislabeled as premium generative AI");
 assert.deepEqual(creativeHealth.modes,["voice","music","video"]);
 assert.equal(creativeHealth.landscapeAnimation,true);
 assert.equal(creativeHealth.studio3dAnimation,true);
 assert.deepEqual(creativeHealth.videoDurationRange,{min:1,max:120});
 const mp4Cooldown=await handleScraprApi(new Request("https://aryanzz.local/api/scrapr/youtube/mp4/qualities?id=dQw4w9WgXcQ"),env);
 assert.equal(mp4Cooldown.status,503);
 assert.equal(mp4Cooldown.headers.get("retry-after"),"90","Worker must preserve Railway MP4 Retry-After");
 assert.equal((await mp4Cooldown.json()).code,"YOUTUBE_SERVER_VERIFICATION_REQUIRED");
 const mp3Cooldown=await handleScraprApi(new Request("https://aryanzz.local/api/scrapr/youtube/audio/jobs",{
  method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({videoId:"dQw4w9WgXcQ",bitrate:192})
 }),env);
 assert.equal(mp3Cooldown.status,503);
 assert.equal(mp3Cooldown.headers.get("retry-after"),"90","Worker must preserve Railway MP3 Retry-After");
 assert.equal((await mp3Cooldown.json()).code,"YOUTUBE_SERVER_VERIFICATION_REQUIRED");
 const mp3Cooldown320=await handleScraprApi(new Request("https://aryanzz.local/api/scrapr/youtube/audio/jobs",{
  method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({videoId:"dQw4w9WgXcQ",bitrate:320})
 }),env);
 assert.equal(mp3Cooldown320.status,503,"320 kbps must pass worker validation and reach the upstream job service");
 assert.equal((await mp3Cooldown320.json()).code,"YOUTUBE_SERVER_VERIFICATION_REQUIRED");
 assert.ok(worker.includes("new Set([128,192,256,320])")||worker.includes("[128,192,256,320]"),
  "Worker MP3 bitrate validation must include 320 kbps");
 assert.ok(read("integrations/scrapr-bridge/youtube-audio.cjs").includes("new Set([128,192,256,320])"),
  "The actual MP3 job service must accept 320 kbps");
 for(const route of ["mp4","audio"]){
  const root="https://aryanzz.local/api/scrapr/youtube/"+route;
  const bad=await handleScraprApi(new Request(root+"/jobs",{method:"POST",headers:{"content-type":"application/json"},body:"null"}),env);
  assert.equal(bad.status,400);
  const file=root+"/jobs/00000000-0000-4000-8000-000000000000/file";
  const fake=await handleScraprApi(new Request(file),env);
  assert.equal(fake.status,502,"An upstream HTML page must never be disguised as a media file");
  const partial=await handleScraprApi(new Request(file,{headers:{range:"bytes=-8"}}),env);
  assert.equal(partial.status,206);assert.equal(partial.headers.get("content-range"),"bytes 92-99/100");assert.equal((await partial.arrayBuffer()).byteLength,8);
 }
}finally{globalThis.fetch=oldFetch}
// Main downloader fallback: one method may fail, but another real provider can
// return genuine links. A successful HTTP response with zero media is NOT success.
assert.ok(source.includes("resolveScraprMediaFallback(parsed.href,env,key"),"Primary resolver must actually call Scrapr as a fallback");
assert.ok(source.includes("return withScraprRescue(primary)"),"Fast/native fallback cases must be connected");
const originalFetch=globalThis.fetch;
try{
  const requested=[];
  globalThis.fetch=async (url,options)=>{
    assert.equal(String(url),"https://scrapr-host.example/resolve");
    const body=JSON.parse(options.body);requested.push(body.method);
    if(body.method==="tiktok.snaptik")return Response.json({ok:false,message:"Provider down"},{status:422});
    if(body.method==="tiktok.tiktokio")return Response.json({ok:false,message:"Provider temporarily unavailable"},{status:422});
    if(body.method==="tiktok.tikdownloader")return Response.json({ok:true,title:"TikTok publish",
      downloads:[{url:"https://media.example/cdn/video.mp4",type:"video",quality:"720p"},
        {url:"javascript:alert(1)",type:"video",quality:"bad"}]});
    return Response.json({ok:true,downloads:[]});
  };
  const live=await resolveScraprMediaFallback("https://www.tiktok.com/@test/video/1234567890123456789",
    {SCRAPR_BRIDGE_URL:"https://scrapr-host.example"},"tiktok",5000);
  assert.equal(live.method,"tiktok.tikdownloader");
  assert.equal(live.downloads.length,1,"Reject unsafe download schemes from third-party provider");
  assert.equal(live.downloads[0].quality,"720p");
  assert.deepEqual(requested.sort(),["tiktok.snaptik","tiktok.tiktokio","tiktok.tikdownloader"].sort(),
    "The first TikTok fallback batch must use only three live catalogue methods");
  requested.length=0;
  globalThis.fetch=async (url,options)=>{
    const body=JSON.parse(options.body);requested.push(body.method);
    if(body.method==="tiktok.ssstik")return Response.json({ok:true,title:"TikTok second-batch publish",
      downloads:[{url:"https://media.example/cdn/second-batch.mp4",type:"video",quality:"1080p"}]});
    return Response.json({ok:false,message:"Provider unavailable"},{status:422});
  };
  const later=await resolveScraprMediaFallback("https://www.tiktok.com/@test/video/1234567890123456789",
    {SCRAPR_BRIDGE_URL:"https://scrapr-host.example"},"tiktok",5000);
  assert.equal(later.method,"tiktok.ssstik","A failed first batch must continue to the remaining catalogue methods");
  assert.deepEqual(requested.sort(),["tiktok.snaptik","tiktok.tiktokio","tiktok.tikdownloader","tiktok.savetik","tiktok.ssstik"].sort());
  assert.equal(await resolveScraprMediaFallback("https://www.tiktok.com/@test/video/123",{},"tiktok"),null);
  assert.equal(await resolveScraprMediaFallback("https://localhost:9000/admin",{SCRAPR_BRIDGE_URL:"https://scrapr-host.example"},"tiktok"),null);
  assert.equal(await resolveScraprMediaFallback("https://www.youtube.com/watch?v=abc",{SCRAPR_BRIDGE_URL:"https://scrapr-host.example"},"youtube"),null,
    "Scrapr is not a replacement for HD YouTube muxing or title search");
}finally{globalThis.fetch=originalFetch}
console.log("ARYANZZ Scrapr MIT Node bridge, all-module catalogue, protected API, SSRF guards, UI and offline status passed.");
