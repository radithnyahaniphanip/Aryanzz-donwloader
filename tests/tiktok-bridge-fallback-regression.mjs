import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
const file=process.argv[2]||new URL("../public/downloader.js",import.meta.url);
const code=readFileSync(file,"utf8");
const start=code.indexOf("  async function checkDirectTikTok(");
const end=code.indexOf("  async function checkLink(",start);
assert.ok(start>=0&&end>start);
const origin="https://aryanzz.example";
const original=new URL("https://vt.tiktok.com/ZSG8EUDAW/");
function candidate(id,label){
 const url=new URL("/api/social-file",origin);
 for(const [k,v] of Object.entries({source:original.href,mode:"video",url:"https://cdn.example/"+id+".mp4",ext:"mp4"}))url.searchParams.set(k,v);
 return {mode:"video",ext:"mp4",label,downloadUrl:url.href,previewUrl:"https://unverified.example/preview"};
}
const normal=candidate("original","Normal"), hd=candidate("hd","HD");
let payload,requestCount,proofs,valid=true;
const recover=runInNewContext(code.slice(start,end)+"\ncheckDirectTikTok",{
 URL,location:{origin},safeUrl:value=>new URL(value),downloadTimeoutSignal:()=>null,
 postJson:async(path,body)=>{assert.equal(path,"/api/scrapr/resolve");assert.equal(body.url,original.href);assert.equal(body.directTikTok,true);requestCount++;return payload;},
 fetch:async(value,init)=>{const u=new URL(value);assert.equal(init.credentials,"same-origin");assert.equal(u.origin,origin);assert.equal(u.searchParams.get("probe"),"full");
  proofs.push(u.searchParams.get("url"));const okay=valid&&u.searchParams.get("url").endsWith("/original.mp4");
  return {ok:okay,json:async()=>okay?{valid:true,signature:"valid",mimeType:"video/mp4",bytes:1861217}:{valid:false,signature:"invalid"}};
 }
});
payload={scraprBridge:true,type:"video",formats:[hd,normal]}; requestCount=0;proofs=[];
let result=(await recover(original)).formats;
assert.equal(result.length,1);
assert.equal(result[0].label,"MP4 sumber asli");
assert.equal(result[0].height,0);
assert.equal(result[0].filesize,1861217);
assert.equal(result[0].downloadUrl,normal.downloadUrl);
assert.equal(new URL(result[0].previewUrl).origin,origin);
assert.equal(requestCount,1);
assert.deepEqual(proofs,["https://cdn.example/original.mp4"],"working Normal short-circuits the misleading HD option");
valid=false;proofs=[];
assert.equal((await recover(original)).formats.length,0,"if both candidates fail nothing becomes downloadable");
assert.equal(proofs.length,2);
payload={scraprBridge:true,type:"video",formats:[{...normal,hasAudio:false},{...hd,downloadUrl:"https://unverified.example/api/social-file?mode=video"}]};
proofs=[];
assert.equal((await recover(original)).formats.length,0);
assert.equal(proofs.length,0);
assert.match(code,/:isTikTokPlatform\s*\?await checkDirectTikTok\(url\)/);
assert.match(code,/const shouldEscalateFast=fast&&!isTikTokPlatform/);
assert.doesNotMatch(code,/verifyTikTokAlternates:true/,"the old video provider must not be reached");
payload={ok:true,type:"image",contentKind:"photo",formats:[]};proofs=[];
assert.equal((await recover(original)).contentKind,"photo");
assert.equal(proofs.length,0);
console.log("PASS one TikTok source, source-bound MP4 validation, no fake HD or Photo Mode downloads");

{
const {default:worker}=await import("../src/index.js");
const original=globalThis.fetch;
const host="https://aryanzz.example";
const bridge="https://bridge.example";
const video="https://vt.tiktok.com/ZSG8EUDAW/";
const photo="https://vt.tiktok.com/ZSG6EQHD7/";
const env={SCRAPR_BRIDGE_URL:bridge,SCRAPR_BRIDGE_TOKEN:"standalone-test-token-no-real-secrets"};
let sources=[], requests=[], result;
globalThis.fetch=async(input,opts={})=>{
 const u=new URL(typeof input==="string"?input:input.url);
 requests.push(u.origin+u.pathname);
 if(u.href===video) return new Response(null,{status:302,headers:{location:"https://www.tiktok.com/@test/video/7717377771890101512"}});
 if(u.href===photo) return new Response(null,{status:302,headers:{location:"https://www.tiktok.com/@test/photo/7713588415211638036"}});
 if(u.href==="https://vt.tiktok.com/invalid/") return new Response(null,{status:302,headers:{location:"https://unrelated.example/video/123456789"}});
 if(u.origin===bridge&&u.pathname==="/resolve"){
  sources.push(JSON.parse(opts.body));
  return Response.json(result??{ok:true,downloads:[{url:"https://video-cdn.example/normal.mp4",type:"video",quality:"Normal"}]});
 }
 throw Error("Unexpected fetch: "+u.href);
};
try{
 const req=url=>worker.fetch(new Request(host+"/api/scrapr/resolve",{method:"POST",headers:{"content-type":"application/json"},
  body:JSON.stringify({url,directTikTok:true})}),env);
 const ok=await req(video);
 assert.equal(ok.status,200);
 const data=await ok.json();
 assert.equal(data.scraprBridge,true);
 assert.equal(data.embedId,"7717377771890101512");
 assert.equal(data.formats[0].label,"Normal");
 assert.equal(new URL(data.formats[0].downloadUrl).searchParams.get("source"),video);
 assert.deepEqual(sources.map(x=>x.method),["tiktok.snaptik"]);
 assert.equal(sources[0].input,video);
 assert.deepEqual(requests,["https://vt.tiktok.com/ZSG8EUDAW/",bridge+"/resolve"]);
 requests=[];
 const gallery=await (await req(photo)).json();
 assert.equal(gallery.contentKind,"photo");
 assert.deepEqual(gallery.formats,[]);
 assert.deepEqual(requests,["https://vt.tiktok.com/ZSG6EQHD7/"]);
 requests=[];
 assert.equal((await (await req("https://vt.tiktok.com/invalid/")).json()).ok,false);
 assert.deepEqual(requests,["https://vt.tiktok.com/invalid/"],"do not follow non-TikTok redirects");
 result={ok:false};requests=[];
 const failed=await (await req(video)).json();
 assert.deepEqual(failed.formats,[]);
 assert.ok(failed.embedUrl);
 assert.deepEqual(sources.map(x=>x.method),["tiktok.snaptik","tiktok.snaptik"]);
 assert.equal(requests.length,2);
 console.log("PASS direct TikTok video uses only one method; photo and redirects remain type-safe");
}finally{globalThis.fetch=original}

}
