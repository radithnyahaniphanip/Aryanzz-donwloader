import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
const file=process.argv[2]||new URL("../public/downloader.js",import.meta.url);
const code=readFileSync(file,"utf8");
const start=code.indexOf("  async function recoverTikTokBridgeMp4(");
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
const recover=runInNewContext(code.slice(start,end)+"\nrecoverTikTokBridgeMp4",{
 URL,location:{origin},safeUrl:value=>new URL(value),downloadTimeoutSignal:()=>null,
 postJson:async(path,body)=>{assert.equal(path,"/api/scrapr/resolve");assert.equal(body.url,original.href);requestCount++;return payload;},
 fetch:async(value,init)=>{const u=new URL(value);assert.equal(init.credentials,"same-origin");assert.equal(u.origin,origin);assert.equal(u.searchParams.get("probe"),"full");
  proofs.push(u.searchParams.get("url"));const okay=valid&&u.searchParams.get("url").endsWith("/original.mp4");
  return {ok:okay,json:async()=>okay?{valid:true,signature:"valid",mimeType:"video/mp4",bytes:1861217}:{valid:false,signature:"invalid"}};
 }
});
payload={scraprBridge:true,formats:[hd,normal]}; requestCount=0;proofs=[];
let result=await recover(original);
assert.equal(result.length,1);
assert.equal(result[0].label,"MP4 sumber asli");
assert.equal(result[0].height,0);
assert.equal(result[0].filesize,1861217);
assert.equal(result[0].downloadUrl,normal.downloadUrl);
assert.equal(new URL(result[0].previewUrl).origin,origin);
assert.equal(requestCount,1);
assert.deepEqual(proofs,["https://cdn.example/original.mp4"],"working Normal short-circuits the misleading HD option");
valid=false;proofs=[];
assert.equal((await recover(original)).length,0,"if both candidates fail nothing becomes downloadable");
assert.equal(proofs.length,2);
payload={scraprBridge:true,formats:[{...normal,hasAudio:false},{...hd,downloadUrl:"https://unverified.example/api/social-file?mode=video"}]};
proofs=[];
assert.equal((await recover(original)).length,0);
assert.equal(proofs.length,0);
assert.match(code,/if\(tikTokVideoId&&!isTikTokPhotoPost&&!info\.isLive&&!info\.isUpcoming\)/);
assert.match(code,/if\(runId!==analysisRunId\)return;\s*}\s*if\(!formats.some\(item=>item.mode==="video"\)&&\/\^DrummerDuck/);
console.log("PASS TikTok original files recovered after primary failure; source-bound probe and no fake HD/Photo Mode");
