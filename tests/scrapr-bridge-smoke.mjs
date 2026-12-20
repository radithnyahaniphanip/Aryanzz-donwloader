import assert from "node:assert/strict";
import {scraprBridgeOrigin,scraprBridgeConfigured,scraprMethodCandidates,scraprBridgeRequest,scraprBridgeStatus,scraprBridgeCatalog,scraprBridgeResolve} from "../src/scrapr-bridge.js";
import {createApp} from "../integrations/scrapr-bridge/server.cjs";
import {RATES as MP3_RATES} from "../integrations/scrapr-bridge/youtube-audio.cjs";
import worker from "../src/index.js";

assert.equal(scraprBridgeOrigin({SCRAPR_BRIDGE_URL:"https://scrapr.example"}),"https://scrapr.example");
assert.equal(scraprBridgeOrigin({SCRAPR_BRIDGE_URL:"http://scrapr.example"}),"");
assert.equal(scraprBridgeOrigin({SCRAPR_BRIDGE_URL:"https://user:pass@scrapr.example"}),"");
assert.equal(scraprBridgeOrigin({SCRAPR_BRIDGE_URL:"https://scrapr.example:8443"}),"");
assert.deepEqual([...MP3_RATES].sort((a,b)=>a-b),[128,192,256,320],"MP3 bridge must accept all four advertised bitrates, including 320 kbps.");
assert.equal(scraprBridgeConfigured({}),false);
assert.equal(scraprBridgeConfigured({SCRAPR_BRIDGE_URL:"https://scrapr.example"}),true);
const missingTokenStatus=await scraprBridgeStatus({SCRAPR_BRIDGE_URL:"https://scrapr.example"});
assert.equal(missingTokenStatus.configured,true);
assert.equal(missingTokenStatus.tokenConfigured,false);
assert.equal(missingTokenStatus.online,false);
assert.equal((await scraprBridgeCatalog({SCRAPR_BRIDGE_URL:"https://scrapr.example"},{refresh:true})).ok,false);

const methodRows=[
 {method:"tiktok.savetik",group:"tiktok",inputType:"url",enabled:true},
 {method:"tiktok.snaptik",group:"tiktok",inputType:"url",enabled:true},
 {method:"tiktok.search",group:"tiktok",inputType:"query",enabled:true},
 {method:"instagram.direct",group:"instagram",inputType:"url",enabled:true},
 {method:"instagram.indown",group:"instagram",inputType:"url",enabled:true},
 {method:"instagram.snapinsta",group:"instagram",inputType:"url",enabled:true},
 {method:"resolver.mediafire",group:"resolver",inputType:"url",enabled:true},
 {method:"youtube.ytmp3",group:"youtube",inputType:"url",enabled:true},
 {method:"bilibili.download",group:"bilibili",inputType:"url",enabled:true},
 {method:"applemusic.download",group:"applemusic",inputType:"url",enabled:true},
 {method:"pixiv.download",group:"pixiv",inputType:"url",enabled:true},
 {method:"resolver.pixeldrain",group:"resolver",inputType:"url",enabled:true}
];
assert.deepEqual(scraprMethodCandidates(methodRows,"tiktok").map(x=>x.method),["tiktok.savetik","tiktok.snaptik"]);
assert.deepEqual(scraprMethodCandidates(methodRows,"instagram").map(x=>x.method),["instagram.direct","instagram.indown","instagram.snapinsta"],"Instagram must try three public providers when earlier URLs are stale.");
assert.deepEqual(scraprMethodCandidates(methodRows,"mediafire").map(x=>x.method),["resolver.mediafire"]);
assert.deepEqual(scraprMethodCandidates(methodRows,"applemusic").map(x=>x.method),["applemusic.download"]);
assert.deepEqual(scraprMethodCandidates(methodRows,"pixiv").map(x=>x.method),["pixiv.download"]);
assert.deepEqual(scraprMethodCandidates(methodRows,"pixeldrain").map(x=>x.method),["resolver.pixeldrain"]);
assert.deepEqual(scraprMethodCandidates(methodRows,"youtube"),[],"YouTube must stay on its dedicated official/public pipeline.");

const mockLibrary={
 tiktok:{snaptik:async input=>({status:true,result:{title:"TikTok demo",downloads:[{url:"https://cdn.example.org/video.mp4",type:"video",quality:"720p"}]}})},
 resolver:{mediafire:async input=>({status:true,result:{title:"MediaFire demo",downloads:[{url:"https://cdn.example.org/file.mp4",type:"video",quality:"MP4"}]}})},
 bilibili:{download:async input=>({status:true,result:{title:"Bilibili demo",downloads:[{url:"https://cdn.example.org/bilibili.mp4",type:"video",quality:"720p"}]}})}
};
const server=createApp({library:mockLibrary,token:""});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const address=server.address(),base="http://127.0.0.1:"+address.port;
try{
 const health=await fetch(base+"/health");
 const healthData=await health.json();
 assert.equal(health.status,200);assert.equal(healthData.ok,true);assert.ok(healthData.methodCount>=2);
 const catalog=await fetch(base+"/catalog");
 assert.equal(catalog.status,200);assert.ok((await catalog.json()).methods.some(x=>x.method==="tiktok.snaptik"));
 const valid=await fetch(base+"/resolve",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({method:"tiktok.snaptik",input:"https://www.tiktok.com/@demo/video/1234567890123456789",format:"mp4"})});
 assert.equal(valid.status,200);assert.equal((await valid.json()).ok,true);
 const rejected=await fetch(base+"/resolve",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({method:"tiktok.snaptik",input:"http://127.0.0.1/private",format:"mp4"})});
 assert.equal(rejected.status,400,"Private/internal URLs must be rejected by the bridge.");
}finally{await new Promise(resolve=>server.close(resolve));}

const originalFetch=globalThis.fetch;
let calls=[],singleUrlResponse=false;
const verifiedMp4=Uint8Array.from([0,0,0,24,102,116,121,112,105,115,111,109,0,0,2,0,105,115,111,109,105,115,111,50]);
const verifiedMp3=Uint8Array.from([73,68,51,4,0,0,0,0,0,0,255,251,144,100,0,0,0,0]);
globalThis.fetch=async(input,init={})=>{
 const rawUrl=typeof input==="string"?input:input instanceof URL?input.href:input.url;
 const parsed=new URL(rawUrl);
 const headers=new Headers(init.headers||(input instanceof Request?input.headers:{}));
 calls.push({url:parsed.href,authorization:headers.get("authorization"),body:init.body?JSON.parse(init.body):null});
 if(parsed.href==="https://scrapr.example/health")return new Response(JSON.stringify({ok:true,version:"1.6.0",methodCount:8}),{status:200,headers:{"content-type":"application/json"}});
 if(parsed.href==="https://scrapr.example/catalog")return new Response(JSON.stringify({ok:true,methods:methodRows}),{status:200,headers:{"content-type":"application/json"}});
 if(parsed.href==="https://scrapr.example/resolve"){
  const request=init.body?JSON.parse(init.body):{};
  if(singleUrlResponse)return new Response(JSON.stringify({ok:true,title:"Bilibili direct URL",url:"https://cdn.example.org/direct.mp4",type:"video"}),{status:200,headers:{"content-type":"application/json"}});
  if(request.method==="applemusic.download")return new Response(JSON.stringify({ok:true,title:"Apple Music audio",downloads:[{url:"https://cdn.example.org/song.mp3",type:"audio",quality:"MP3"}]}),{status:200,headers:{"content-type":"application/json"}});
  if(["tiktok.savetik","instagram.direct","instagram.indown"].includes(request.method))return new Response(JSON.stringify({ok:true,title:"Expired provider candidate",downloads:[{url:"https://expired.example/"+request.method.replace(".","-")+".mp4",type:"video",quality:"720p"}]}),{status:200,headers:{"content-type":"application/json"}});
  return new Response(JSON.stringify({ok:true,title:"Verified public demo",downloads:[{url:"https://cdn.example.org/video.mp4",type:"video",quality:"720p"}]}),{status:200,headers:{"content-type":"application/json"}});
 }
 if(parsed.hostname==="expired.example")return new Response("not found",{status:404,headers:{"content-type":"text/plain"}});
 if(parsed.hostname==="cdn.example.org"){
  const audio=parsed.pathname.endsWith(".mp3"),bytes=audio?verifiedMp3:verifiedMp4;
  return new Response(bytes,{status:206,headers:{
   "content-type":audio?"audio/mpeg":"video/mp4","content-length":String(bytes.byteLength),
   "content-range":"bytes 0-"+(bytes.byteLength-1)+"/"+bytes.byteLength,"accept-ranges":"bytes"
  }});
 }
 if(parsed.hostname==="btch-downloader-api-green.vercel.app")return new Response("not found",{status:404});
 throw new Error("Unexpected bridge URL "+parsed.href);
};
try{
 const env={SCRAPR_BRIDGE_URL:"https://scrapr.example",SCRAPR_BRIDGE_TOKEN:"unit-test-token-12345678901234567890"};
 assert.equal((await scraprBridgeStatus(env)).online,true);
 assert.equal((await scraprBridgeCatalog(env,{refresh:true})).ok,true);
 assert.equal((await scraprBridgeResolve(env,"tiktok.snaptik","https://www.tiktok.com/@demo/video/1234567890123456789")).ok,true);
 assert.ok(calls.filter(x=>x.url.includes("/catalog")||x.url.includes("/resolve")).every(x=>x.authorization==="Bearer unit-test-token-12345678901234567890"));

 const denied=await scraprBridgeResolve(env,"tiktok.snaptik","http://127.0.0.1/private");
 assert.equal(denied.ok,false);
 assert.equal((await scraprBridgeResolve(env,"tiktok.snaptik","http://localhost/private")).ok,false);
 assert.equal((await scraprBridgeResolve(env,"tiktok.snaptik","https://192.168.1.10/private")).ok,false);

 const request=new Request("https://aryanzz.example/api/scrapr/status");
 const statusResponse=await worker.fetch(request,env);
 assert.equal(statusResponse.status,200,"Worker Scrapr status route should be available.");
 assert.equal((await statusResponse.json()).ok,true);
 const platformResponse=await worker.fetch(new Request("https://aryanzz.example/api/platform/info",{
  method:"POST",headers:{"content-type":"application/json"},
  body:JSON.stringify({url:"https://www.bilibili.com/video/BV1xx411c7mD",expectedPlatform:"all"})
 }),env);
 assert.equal(platformResponse.status,200,"AIO platforms should fall back to the authenticated Scrapr bridge.");
 const platformData=await platformResponse.json();
 assert.equal(platformData.scraprBridge,true);
assert.equal(platformData.formats.find(item=>item.mode==="video").verified,true,"A Scrapr format is exposed only after its MP4 bytes pass signature verification.");
 assert.equal(platformData.formats.find(item=>item.mode==="video").providerVerified,true);
 assert.equal(platformData.formats.find(item=>item.mode==="video").mimeType,"video/mp4");
 assert.equal(platformData.provider,"Scrapr Bridge");
 assert.ok(platformData.formats.some(item=>item.mode==="video"&&item.ext==="mp4"&&item.downloadUrl.includes("/api/social-file")));
 const tiktokResponse=await worker.fetch(new Request("https://aryanzz.example/api/platform/info",{
  method:"POST",headers:{"content-type":"application/json"},
  body:JSON.stringify({url:"https://www.tiktok.com/@demo/video/1234567890123456789",expectedPlatform:"tiktok"})
 }),env);
 assert.equal(tiktokResponse.status,200,"TikTok should fall through a stale provider to a verified provider.");
 const tiktokData=await tiktokResponse.json();
 assert.equal(tiktokData.extractor,"tiktok.snaptik");
 assert.equal(tiktokData.formats.length,1);
 assert.equal(tiktokData.formats[0].verified,true);
 assert.ok(calls.some(x=>x.body?.method==="tiktok.savetik")&&calls.some(x=>x.body?.method==="tiktok.snaptik"));
 const instagramResponse=await worker.fetch(new Request("https://aryanzz.example/api/platform/info",{
  method:"POST",headers:{"content-type":"application/json"},
  body:JSON.stringify({url:"https://www.instagram.com/reel/ABC12345678/",expectedPlatform:"instagram"})
 }),env);
 assert.equal(instagramResponse.status,200,"Instagram should try a third provider when two candidate files are stale.");
 const instagramData=await instagramResponse.json();
 assert.equal(instagramData.extractor,"instagram.snapinsta");
 assert.equal(instagramData.formats.length,1);
 assert.equal(instagramData.formats[0].verified,true);
 assert.ok(calls.some(x=>x.body?.method==="instagram.direct")&&calls.some(x=>x.body?.method==="instagram.indown")&&calls.some(x=>x.body?.method==="instagram.snapinsta"));
 const appleResponse=await worker.fetch(new Request("https://aryanzz.example/api/platform/info",{
  method:"POST",headers:{"content-type":"application/json"},
  body:JSON.stringify({url:"https://music.apple.com/us/album/example/1234567890",expectedPlatform:"all"})
 }),env);
 assert.equal(appleResponse.status,200);
 const appleData=await appleResponse.json();
 assert.ok(appleData.formats.some(item=>item.mode==="audio"&&item.ext==="mp3"),"Audio-only platform results must expose the actual MP3 candidate");
 assert.ok(calls.some(x=>x.body?.method==="applemusic.download"&&x.body?.format==="mp3"),"Audio-only providers must receive an MP3 request");
 singleUrlResponse=true;
 const directResponse=await worker.fetch(new Request("https://aryanzz.example/api/platform/info",{
  method:"POST",headers:{"content-type":"application/json"},
  body:JSON.stringify({url:"https://www.bilibili.com/video/BV1xx411c7mD",expectedPlatform:"all"})
 }),env);
 assert.equal(directResponse.status,200);
 const directData=await directResponse.json();
 assert.ok(directData.formats.some(item=>item.mode==="video"&&item.ext==="mp4"),"Single direct URLs returned by a provider must be normalized");

}finally{globalThis.fetch=originalFetch;}


console.log("Scrapr bridge auth, allowlist, provider discovery and Worker status routing PASS");
