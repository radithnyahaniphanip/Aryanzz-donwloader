import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const search=read("public/v674.js");
const downloader=read("public/downloader.js");
const playlist=read("public/playlist-workspace.js");
const mp3=read("public/audio-direct-mp3.js");
const worker=read("src/index.js");
const backend=read("server/index.js");
const youtubeBridge=read("src/scrapr-youtube.js");
const youtubeAudio=read("integrations/scrapr-bridge/youtube-audio.cjs");

const helperStart=search.indexOf("function inspectSearchResultInDownloader(");
const helperEnd=search.indexOf("// The Search result MP4 action",helperStart);
assert.ok(helperStart>=0&&helperEnd>helperStart,"Search results must share one link-checker handoff");
const helper=search.slice(helperStart,helperEnd);
const calls=[];
const input={value:"",dispatchEvent:event=>calls.push(["input",event.type])};
const analyze={click:()=>calls.push(["analyze"])};
const result={scrollIntoView:options=>calls.push(["scroll",options.block])};
const windowMock={};
const lookup=id=>({url:input,analyze,downloadResult:result}[id]||null);
const inspect=new Function("$","platforms","setPlatform","setMode","window","Event",
  "const SEARCH_PLATFORM_ALIASES={youtube:'youtube',tiktok:'tiktok'};"+helper+
  ";return inspectSearchResultInDownloader;")(
    lookup,{youtube:{},tiktok:{}},
    (id,options)=>calls.push(["platform",id,options.preserveLink,options.preserveOutput]),
    mode=>calls.push(["mode",mode]),windowMock,Event
  );
assert.equal(inspect({url:"https://www.youtube.com/watch?v=YE7VzlLtp-4"},"youtube","audio"),true);
assert.equal(input.value,"https://www.youtube.com/watch?v=YE7VzlLtp-4");
assert.deepEqual(windowMock.ARYANZZMediaIntent,{url:input.value,mode:"audio"});
assert.ok(calls.some(item=>item[0]==="mode"&&item[1]==="link"));
assert.ok(calls.some(item=>item[0]==="platform"&&item[1]==="youtube"&&item[2]===true&&item[3]===true));
assert.ok(calls.some(item=>item[0]==="analyze"),"The shared handoff must start the full link checker");
assert.equal(inspect({url:"http://www.youtube.com/watch?v=YE7VzlLtp-4"},"youtube","video"),false,
  "Search handoff must reject non-HTTPS source URLs");
assert.equal(inspect({url:"https://user:pass@youtube.com/watch?v=YE7VzlLtp-4"},"youtube","video"),false,
  "Search handoff must reject credential-bearing source URLs");

assert.ok(search.includes('String(proof.extension||"").toLowerCase()!=="mp4"')&&
  search.includes('startsWith("video/mp4")'),
  "Title-search MP4 must verify both MP4 extension and video MIME before downloading");
assert.ok(search.includes('link.searchParams.get("source")')&&
  search.includes('allowed[source]?.some(domain=>validHost(recordedSource.hostname.toLowerCase(),domain))'),
  "Title-search MP4 must remain bound to the selected platform's original source");
assert.ok(search.includes('inspectSearchResultInDownloader(item,source,"video")')&&
  search.includes("MP4 langsung belum tersedia"),
  "A missing progressive MP4 must fall back to the full link checker, which can inspect adaptive streams");
assert.ok(search.includes('inspectSearchResultInDownloader(item,item.platform,"video")')&&
  search.includes('inspectSearchResultInDownloader(item,targetPlatform,"audio")'),
  "Video and audio title-search results must use the same tested link handoff");

const audioStart=downloader.indexOf("const audioOnlyCatalog=");
const audioEnd=downloader.indexOf("if(isYouTube){",audioStart);
const audioCard=downloader.slice(audioStart,audioEnd);
assert.ok(audioStart>=0&&audioEnd>audioStart);
assert.ok(audioCard.includes("if(direct){")&&
  audioCard.indexOf('make("button","primary ary-audio-one-tap"')>audioCard.indexOf("if(direct){"),
  "Metadata-only platforms must not display a broken Download MP3 button");
assert.ok(audioCard.includes("Spotify dapat diputar melalui pemutar resminya")&&
  audioCard.includes("tidak menyediakan file MP3 unduhan"),
  "Spotify must keep its official player and clearly avoid promising an MP3 file");

assert.ok(playlist.includes('video.addEventListener("click",()=>handoff(item,"video"))')&&
  playlist.includes('audio.addEventListener("click",()=>openAudio(item))')&&
  playlist.includes('window.ARYANZZMediaIntent={url:dest,mode:requested}'),
  "Playlist item MP4 and MP3 actions must hand off to the same link-checker pipeline");
assert.ok(mp3.includes("async function downloadSmart")&&mp3.includes("publicAudioUrl")&&
  mp3.includes("audio/mpeg")&&!mp3.includes("/api/scrapr/"),
  "MP3 downloads require a same-source public MP3 file, not a third-party conversion job");
assert.ok(worker.includes('url.pathname==="/api/social-file"')&&
  worker.includes("detectSocialMediaSignature(prefix,mode)")&&
  worker.includes("x-aryanzz-media-validation")&&
  worker.includes('url.pathname==="/api/scrapr/resolve"')&&
  worker.includes("verified:false,providerVerified:false"),
  "Scrapr may supply candidates only; the Worker still validates actual MP4/MP3 bytes through the same-origin media proxy");
assert.ok(downloader.includes("const payload=audio?{url:source.href,bitrate}:{url:source.href,height:quality}")&&downloader.includes("body:JSON.stringify(payload)"),
  "The selected MP3 bitrate must be included in the same-origin Railway job-creation POST body");
assert.ok(youtubeBridge.includes("payload = {videoId,bitrate}")&&youtubeBridge.includes("/youtube/audio/jobs"),
  "The Cloudflare Worker must forward the selected MP3 bitrate to the authenticated Railway audio job");
assert.ok(youtubeAudio.includes('job.bitrate+"K"')&&youtubeAudio.includes('--audio-format","mp3"'),
  "The Railway audio worker must apply the selected bitrate when creating the MP3");
assert.ok(worker.includes('if(mode==="audio")params.set("bitrate",bitrate)'),
  "The legacy configured platform backend must preserve the selected MP3 bitrate");
assert.ok(backend.includes('"--format","bestaudio/best"')&&backend.includes('"--audio-quality",audioBitrate+"K"'),
  "The Render backend must extract audio-only and apply the requested MP3 bitrate");
assert.ok(backend.includes('"--format",`bv[height=${height}][width>=${height}]+ba/b[height=${height}][width>=${height}]/bv[width=${height}][height>${height}]+ba/b[width=${height}][height>${height}]`')&&backend.includes("const actualHeight=Math.min(width,frameHeight)")&&backend.includes("if(actualHeight!==height)")
  &&backend.includes('"--remux-video","mp4"')&&!backend.includes('"--recode-video","mp4"'),
  "The Render backend must select the exact requested MP4 resolution and remux without a slow full re-encode.");
assert.ok(mp3.includes("let data,deepAttempted=false")&&
  mp3.includes("try{data=await requestInfo(true);}")&&
  mp3.includes("catch{")&&mp3.includes("data=await requestInfo(false);")&&
  mp3.includes("if(!candidates.length&&!deepAttempted)"),
  "A fast MP3 metadata timeout or provider throttle must trigger exactly one full extraction fallback");

console.log("ARYANZZ media path regression passed: direct links, playlist handoff, title search fallback, verified MP4 and honest MP3 availability.");


const {default:handler}=await import("../src/index.js");
const mediaUrl="https://files.example/authorized.mp4";
const origin="https://aryanzz-fixture.example";
const sourceFetch=globalThis.fetch;
try{
  for(const type of ["text/html; charset=utf-8","application/xhtml+xml","application/problem+json"]){
    globalThis.fetch=async(input,init)=>{
      assert.equal(String(input),mediaUrl);
      return new Response(init.method==="HEAD"?null:"Not a media file",{headers:{"content-type":type}});
    };
    for(const request of [
      new Request(origin+"/api/info",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({url:mediaUrl})}),
      new Request(origin+"/api/download?"+new URLSearchParams({url:mediaUrl}))
    ]){
      const result=await handler.fetch(request,{});
      assert.equal(result.status,422);
      assert.equal(result.headers.has("content-disposition"),false);
      assert.equal((await result.json()).code,"DIRECT_MEDIA_NOT_FILE");
    }
  }
}finally{globalThis.fetch=sourceFetch;}
console.log("PASS direct source rejects HTML and JSON instead of reporting a media download.");

async function checkTransfer({body,status=200,range,declared,contentRange,expectedStatus=status,expectedBody,bodyFails=false}){
  globalThis.fetch=async()=>new Response(body,{status,headers:{"content-type":"video/mp4",...(declared===undefined?{}:{"content-length":String(declared)}),...(contentRange?{"content-range":contentRange}:{})}});
  try{
    const response=await handler.fetch(new Request(origin+"/api/download?"+new URLSearchParams({url:mediaUrl}),{headers:range?{range}:{}}),{});
    assert.equal(response.status,expectedStatus);
    if(expectedStatus>=400)assert.equal(response.headers.has("content-disposition"),false);
    if(bodyFails)await assert.rejects(response.arrayBuffer(),/Transfer file terpotong|Ukuran transfer/);
    if(expectedBody!==undefined)assert.equal(await response.text(),expectedBody);
  }finally{globalThis.fetch=sourceFetch;}
}
await checkTransfer({body:"abcdef",declared:6,expectedBody:"abcdef"});
await checkTransfer({body:"abc",declared:6,bodyFails:true});
await checkTransfer({body:"abcdef",declared:3,bodyFails:true});
await checkTransfer({body:"def",status:206,range:"bytes=3-",declared:3,contentRange:"bytes 3-5/6",expectedBody:"def"});
await checkTransfer({body:"def",status:206,range:"bytes=-3",declared:3,contentRange:"bytes 3-5/6",expectedBody:"def"});
await checkTransfer({body:"def",status:206,declared:3,contentRange:"bytes 3-5/6",expectedStatus:502});
await checkTransfer({body:"def",status:206,range:"bytes=2-",declared:3,contentRange:"bytes 3-5/6",expectedStatus:502});
await checkTransfer({body:"def",status:206,range:"bytes=3-",declared:4,contentRange:"bytes 3-5/6",expectedStatus:502});
await checkTransfer({body:"d",status:206,range:"bytes=3-",declared:3,contentRange:"bytes 3-5/6",bodyFails:true});
await checkTransfer({body:"",declared:0,expectedStatus:502});
console.log("PASS complete byte counts, exact resumed ranges, and failed short/excess transfers");
