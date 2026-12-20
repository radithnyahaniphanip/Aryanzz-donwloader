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
 {method:"tiktok.snaptik",group:"tiktok",inputType:"url",enabled:true},
 {method:"tiktok.search",group:"tiktok",inputType:"query",enabled:true},
 {method:"instagram.save",group:"instagram",inputType:"url",enabled:true},
 {method:"resolver.mediafire",group:"resolver",inputType:"url",enabled:true},
 {method:"youtube.ytmp3",group:"youtube",inputType:"url",enabled:true},
 {method:"bilibili.download",group:"bilibili",inputType:"url",enabled:true},
 {method:"applemusic.download",group:"applemusic",inputType:"url",enabled:true},
 {method:"pixiv.download",group:"pixiv",inputType:"url",enabled:true},
 {method:"resolver.pixeldrain",group:"resolver",inputType:"url",enabled:true}
];
assert.deepEqual(scraprMethodCandidates(methodRows,"tiktok").map(x=>x.method),["tiktok.snaptik"]);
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
globalThis.fetch=async(input,init={})=>{
 const url=String(input);
 calls.push({url,authorization:new Headers(init.headers||{}).get("authorization"),body:init.body?JSON.parse(init.body):null});
 if(url==="https://scrapr.example/health")return new Response(JSON.stringify({ok:true,version:"1.6.0",methodCount:8}),{status:200,headers:{"content-type":"application/json"}});
 if(url==="https://scrapr.example/catalog")return new Response(JSON.stringify({ok:true,methods:methodRows}),{status:200,headers:{"content-type":"application/json"}});
 if(url==="https://scrapr.example/resolve"){
  const request=init.body?JSON.parse(init.body):{};
  if(singleUrlResponse)return new Response(JSON.stringify({ok:true,title:"Bilibili direct URL",url:"https://cdn.example.org/direct.mp4",type:"video"}),{status:200,headers:{"content-type":"application/json"}});
  if(request.method==="applemusic.download")return new Response(JSON.stringify({ok:true,title:"Apple Music audio",downloads:[{url:"https://cdn.example.org/song.mp3",type:"audio",quality:"MP3"}]}),{status:200,headers:{"content-type":"application/json"}});
  return new Response(JSON.stringify({ok:true,title:"TikTok demo",downloads:[{url:"https://cdn.example.org/video.mp4",type:"video",quality:"720p"}]}),{status:200,headers:{"content-type":"application/json"}});
 }
 throw new Error("Unexpected bridge URL "+url);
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
assert.equal(platformData.formats.find(item=>item.mode==="video").verified,false,"Provider metadata must not be treated as a verified MP4 file.");
 assert.equal(platformData.provider,"Scrapr Bridge");
 assert.ok(platformData.formats.some(item=>item.mode==="video"&&item.ext==="mp4"&&item.downloadUrl.includes("/api/social-file")));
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

/* Unified Railway bridge: keep the current bridge API and authentication while mounting the
 * exact backend application. This test is a routing/auth fixture, not a live media extraction. */
const unifiedToken="unit-test-token-unified-123456789";
let backendCalls=0;
const unified=createApp({library:mockLibrary,token:unifiedToken,platformApp:(req,res)=>{
 backendCalls++;
 res.writeHead(200,{"content-type":"application/json"});
 res.end(JSON.stringify({ok:true,path:new URL(req.url,"http://internal").pathname}));
}});
await new Promise(resolve=>unified.listen(0,"127.0.0.1",resolve));
const unifiedBase="http://127.0.0.1:"+unified.address().port;
try{
 const health=await (await fetch(unifiedBase+"/health")).json();
 assert.equal(health.features.platformBackend,true);
 assert.equal((await fetch(unifiedBase+"/api/health")).status,200);
 assert.equal((await fetch(unifiedBase+"/api/info",{method:"POST"})).status,401);
 assert.equal((await fetch(unifiedBase+"/api/download?url=test")).status,401);
 assert.equal(backendCalls,1);
 const auth={authorization:"Bearer "+unifiedToken};
 assert.equal((await fetch(unifiedBase+"/api/info",{method:"POST",headers:auth})).status,200);
 assert.equal((await fetch(unifiedBase+"/api/download?url=test",{headers:auth})).status,200);
 assert.equal((await fetch(unifiedBase+"/api/search",{method:"POST",headers:auth})).status,200);
 assert.equal((await fetch(unifiedBase+"/api/music/scan",{method:"POST",headers:auth})).status,404);
 assert.equal(backendCalls,4);
}finally{await new Promise(resolve=>unified.close(resolve));}
const noTokenUnified=createApp({library:mockLibrary,token:"",platformApp:()=>{throw Error("Tokenless access to backend");}});
await new Promise(resolve=>noTokenUnified.listen(0,"127.0.0.1",resolve));
try{
 const base="http://127.0.0.1:"+noTokenUnified.address().port;
 assert.equal((await fetch(base+"/api/info",{method:"POST"})).status,401);
 assert.equal((await (await fetch(base+"/health")).json()).features.platformBackend,false);
}finally{await new Promise(resolve=>noTokenUnified.close(resolve));}
const aliasEnv={SCRAPR_BRIDGE_URL:"https://scrapr.example",SCRAPR_BRIDGE_TOKEN:unifiedToken,PLATFORM_USE_SCRAPR_BRIDGE:"true"};
const savedFetch=globalThis.fetch;
try{
 globalThis.fetch=async(input,init={})=>{
  assert.equal(String(input),"https://scrapr.example/api/info");
  assert.equal(new Headers(init.headers).get("authorization"),"Bearer "+unifiedToken);
  return new Response(JSON.stringify({ok:true,title:"Authorized fixture",audioAvailable:true,formats:[{mode:"video",height:720}]}),{headers:{"content-type":"application/json"}});
 };
 const response=await worker.fetch(new Request("https://aryanzz.example/api/info",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({url:"https://vimeo.com/11721242"})}),aliasEnv);
 assert.equal(response.status,200);
 assert.equal((await response.json()).backend,"self-hosted-yt-dlp-ffmpeg");
}finally{globalThis.fetch=savedFetch;}
console.log("Unified Railway route and authentication fixtures PASS");
