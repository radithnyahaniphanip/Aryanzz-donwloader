import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import vm from "node:vm";
const source=await readFile(new URL("../src/index.js",import.meta.url),"utf8");
const start=source.indexOf("async function confirmTikTokProviderMp4");
const end=source.indexOf("function providerImageCandidates",start);
assert.ok(start>=0&&end>start);
const base="https://aryanzz.example";
const url=base+"/api/platform/info";
const post="https://www.tiktok.com/@fixture/video/1234567890123456789";
function video(name,origin=base){return {mode:"video",ext:"mp4",downloadUrl:origin+"/api/social-file?name="+name+"&preview=1"};}
const checked=[];
const serve=async req=>{
 const target=new URL(req.url);
 assert.equal(target.origin,base);
 assert.equal(target.searchParams.get("probe"),"1");
 assert.equal(target.searchParams.has("preview"),false);
 const name=target.searchParams.get("name");
 checked.push(name);
 if(name==="ok")return Response.json({valid:true,signature:"valid",mimeType:"video/mp4",bytes:4120});
 if(name==="fake")return Response.json({valid:true,signature:"valid",mimeType:"text/html"});
 return Response.json({error:"removed"}, {status:404});
};
let nativeCalls=0;
const ctx=vm.createContext({URL,Request,Response,AbortSignal,socialMediaFile:serve,
 fetch:async value=>{
   const host=new URL(value).hostname;
   if(host.includes("drummerduck"))return Response.json({ok:true,data:{formats:[video("gone"),video("fake")]}});
   if(host.includes("seekubo"))return Response.json({success:true,data:{formats:[video("ok"),{mode:"audio",ext:"mp3"}]}});
   return Response.json({error:"unavailable"},{status:503});
 },
 fetchTikwmData:async()=>{throw new Error("fixture provider unavailable");},
 normalizeTikTokFallbackPayload:(value,_a,_b,name)=>({title:name,formats:value.formats}),
 tikTokNativePageFallback:async()=>{nativeCalls++;throw new Error("fixture missing");},
 verifyTikTokPhotoVideoFormats:async()=>{}
});
vm.runInContext(source.slice(start,end),ctx);
const winner=await ctx.tikwmFallbackMediaInfo(post,url,[],{fast:false});
assert.equal(winner.title,"Seekubo");
assert.equal(winner.formats[0].verified,true);
assert.equal(winner.formats[0].bytes,4120);
assert.equal(winner.formats[1].mode,"audio");
assert.equal(nativeCalls,0);
assert.deepEqual(checked.sort(),["fake","gone","ok"]);
checked.length=0;
const bad=await ctx.preferVerifiedTikTokProvider([{name:"x",info:{formats:[video("external","https://example.test"),video("gone"),video("ok")]}}],url,serve);
assert.equal(bad,null,"external media gateway and out-of-budget candidates stay unused");
assert.deepEqual(checked,["gone"]);
console.log("PASS full TikTok resolver skips broken provider metadata and returns the proven MP4");
