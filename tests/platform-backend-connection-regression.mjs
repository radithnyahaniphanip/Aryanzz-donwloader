import assert from "node:assert/strict";
import worker from "../src/index.js";
const origin="https://aryanzz.example", backend="https://bridge.example";
const env={PLATFORM_USE_SCRAPR_BRIDGE:"true",SCRAPR_BRIDGE_URL:backend,SCRAPR_BRIDGE_TOKEN:"internal-fixture-token-minimum-24"};
const tiktok="https://www.tiktok.com/@sample/video/1234567890123456789";
const youtube="https://www.youtube.com/watch?v=HOfdboHvshg";
const post=(path,body)=>new Request(origin+path,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});
const original=globalThis.fetch;
let state="info",hits=[];
globalThis.fetch=async(raw,init)=>{
 const request=new URL(raw);hits.push({host:request.origin,path:request.pathname});
 if(request.origin!==backend)return Response.json({});
 assert.equal(init.redirect,"manual");
 assert.equal(new Headers(init.headers).get("authorization"),"Bearer "+env.SCRAPR_BRIDGE_TOKEN);
 if(state==="redirect")return new Response(null,{status:302,headers:{location:"https://unrelated.example/download"}});
 if(state==="restricted")return Response.json({ok:false,code:"MEDIA_SOURCE_LOGIN_REQUIRED"},{status:422});
 if(request.pathname==="/api/info")return Response.json({ok:true,title:"Authorized fixture",audioAvailable:true,formats:[{mode:"video",height:480},{mode:"video",height:1080}]});
 if(request.pathname==="/api/search"){
  assert.equal(JSON.parse(init.body).query,"Sintel trailer");
  return Response.json({ok:true,results:[{title:"Sintel trailer",url:youtube}]});
 }
 if(request.pathname==="/api/download"){
  assert.equal(request.searchParams.get("url"),tiktok);assert.equal(request.searchParams.get("mode"),"audio");assert.equal(request.searchParams.get("bitrate"),"320");
  return new Response(new Uint8Array([0x49,0x44,0x33,0x00]),{headers:{"content-type":"audio/mpeg","content-length":"4","content-disposition":"attachment; filename=fixture.mp3"}});
 }
 return Response.json({error:"Fixture unknown"},{status:404});
};
try{
 let r=await worker.fetch(post("/api/platform/info",{url:tiktok,expectedPlatform:"tiktok"}),env), d=await r.json();
 assert.equal(r.status,200);
 assert.equal(d.providerReady,true);
 assert.equal(d.serverMp3Available,true);
 assert.deepEqual(d.serverMp4Heights,[480,1080]);
 assert.ok(d.formats.every(f=>f.verified===false),"Backend metadata is not a saved file");
 r=await worker.fetch(new Request(origin+"/api/download?"+new URLSearchParams({url:tiktok,mode:"audio",bitrate:"320"})),env);
 assert.equal(r.status,200);assert.match(r.headers.get("content-disposition"),/attachment/);assert.equal((await r.arrayBuffer()).byteLength,4);
 r=await worker.fetch(post("/api/search",{query:"Sintel trailer"}),env);d=await r.json();
 assert.equal(d.results[0].url,youtube);assert.equal(d.results[0].searchOnly,true);
 const standalone={...env,PLATFORM_STANDALONE_ONLY:"true"};
 hits=[];
 const blocked=await worker.fetch(new Request(origin+"/api/download?"+new URLSearchParams({url:tiktok,mode:"audio",bitrate:"320"})),standalone);
 assert.equal(blocked.status,503);
 assert.equal(hits.length,0,"Standalone mode cannot call the old bridge even if configured");
 const rejectedRail=await worker.fetch(new Request(origin+"/api/platform/status"),{...standalone,PLATFORM_API_ORIGIN:"https://media.up.railway.app",PLATFORM_API_TOKEN:env.SCRAPR_BRIDGE_TOKEN});
 assert.equal((await rejectedRail.json()).configured,false);
 const explicit={...standalone,PLATFORM_API_ORIGIN:backend,PLATFORM_API_TOKEN:env.SCRAPR_BRIDGE_TOKEN};
 r=await worker.fetch(new Request(origin+"/api/platform/status"),explicit);d=await r.json();
 assert.equal(d.configured,true);assert.equal(d.youtubeServerBackendConfigured,false);
 r=await worker.fetch(post("/api/search",{query:"Sintel trailer"}),explicit);d=await r.json();
 assert.equal(d.results[0].url,youtube);
 r=await worker.fetch(new Request(origin+"/api/download?"+new URLSearchParams({url:tiktok,mode:"audio",bitrate:"320"})),explicit);
 assert.equal(r.status,200);await r.arrayBuffer();
 state="redirect";hits=[];
 r=await worker.fetch(new Request(origin+"/api/download?"+new URLSearchParams({url:tiktok,mode:"video",quality:"1080"})),env);
 assert.equal(r.status,502);assert.equal(r.headers.get("content-disposition"),null);
 assert.deepEqual(hits,[{host:backend,path:"/api/download"}],"Never forward authentication to a redirect destination");
 state="restricted";hits=[];
 r=await worker.fetch(post("/api/platform/info",{url:tiktok,expectedPlatform:"tiktok"}),env);d=await r.json();
 assert.equal(r.status,422);assert.equal(d.code,"MEDIA_SOURCE_LOGIN_REQUIRED");
 assert.deepEqual(hits,[{host:backend,path:"/api/info"}],"Explicit source restriction cannot trigger alternate extraction");
 console.log("PASS Cloudflare-compatible authenticated backend: link metadata, title search, requested MP3, redirects blocked and source restrictions honored.");
}finally{globalThis.fetch=original;}
