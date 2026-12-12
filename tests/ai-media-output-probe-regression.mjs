import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {generatedMediaUrl,publicMediaErrorCode,videoUnavailableCode} from "../src/ai-generated-media.js";
import {verifyGeneratedMedia,verifyGeneratedMediaReady} from "../src/ai-media-probe.js";
const music="https://cdn.example.com/files/original-clip.mp3";
const video="https://cdn.example.com/files/short-video.mp4";
assert.equal(generatedMediaUrl({state:"Completed",result:{audio:music}},"audio"),music);
assert.equal(generatedMediaUrl({state:"Completed",result:{video}},"video"),video);
assert.equal(generatedMediaUrl({audio:music},"audio"),music);
assert.equal(generatedMediaUrl({result:{output:{video}}},"video"),video);
assert.throws(()=>generatedMediaUrl({state:"Pending"},"video"),error=>error.code==="AI_MEDIA_PROVIDER_NOT_COMPLETED");
assert.throws(()=>generatedMediaUrl({state:"Failed"},"audio"),error=>error.code==="AI_MEDIA_PROVIDER_FAILED");
assert.throws(()=>generatedMediaUrl({state:"Completed"},"audio"),error=>error.code==="AI_MEDIA_PROVIDER_NO_FILE");
assert.equal(publicMediaErrorCode({code:"AI_MEDIA_LINK_UNREACHABLE"}),"AI_MEDIA_LINK_UNREACHABLE");
assert.equal(publicMediaErrorCode({message:"SECRET_KEY_NOT_ALLOWED"}),null);
const calls=[];
const mock=async(url,options)=>{
 calls.push({method:options.method,range:options.headers?.range||null});
 if(options.method==="HEAD")return new Response(null,{status:405});
 if(options.headers?.range)return new Response(null,{status:403});
 return new Response("ID3x",{status:200,headers:{"content-type":"audio/mpeg","content-length":"4000"}});
};
const audioReady=await verifyGeneratedMediaReady(music,"audio",{fetcher:mock,attempts:1});
assert.equal(audioReady.ok,true);
assert.deepEqual(calls.map(x=>x.method),["HEAD","GET","GET"]);
assert.equal(calls[1].range,"bytes=0-0");
assert.equal(calls[2].range,null);
const direct=await verifyGeneratedMedia(video,"video",{fetcher:async(url,options)=>{
 assert.equal(options.method,"HEAD");
 return new Response(null,{status:200,headers:{"content-type":"video/mp4","content-length":"4096"}});
}});
assert.equal(direct.ok,true);
await assert.rejects(()=>verifyGeneratedMedia(music,"audio",{fetcher:async()=>new Response("<html>Not found</html>",{
 status:200,headers:{"content-type":"text/html","content-length":"20"}
})}),error=>error?.code==="AI_MEDIA_LINK_NOT_PLAYABLE");
const source=readFileSync(new URL("../src/ai-studio.js",import.meta.url),"utf8");
for(const p of ["music","voice"]){
 assert.ok(source.includes('code:"AI_'+p.toUpperCase()+'_UNAVAILABLE",category,diagnosticCode'));
}
assert.ok(source.includes("code:videoUnavailableCode(category,fallbackMissing),category,diagnosticCode"),
 "The video route must expose the diagnostic while classifying provider quota");
assert.equal(videoUnavailableCode("QUOTA",true),"AI_VIDEO_PROVIDER_QUOTA");
assert.equal(videoUnavailableCode("QUOTA",false),"AI_VIDEO_UNAVAILABLE");
assert.equal(videoUnavailableCode("INFERENCE",true),"AI_VIDEO_UNAVAILABLE");
assert.equal(videoUnavailableCode("AUTH",true),"AI_VIDEO_UNAVAILABLE");
assert.ok(source.includes('generatedMediaUrl(output,"audio")')&&source.includes('generatedMediaUrl(output,"video")'));
console.log("PASS paid AI partner response parsing; HEAD/Range fallback; real MIME checks; safe diagnostics");
