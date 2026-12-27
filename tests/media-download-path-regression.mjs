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
const directStart=search.indexOf("async function downloadSearchResultMp4(");
const directEnd=search.indexOf("async function saveVerifiedSearchMp3(",directStart);
assert.ok(directStart>=0&&directEnd>directStart);
const directTitle=search.slice(directStart,directEnd);
assert.ok(directTitle.includes('inspectSearchResultInDownloader(item,source,"video")')&&
  directTitle.includes('retry.textContent="Periksa tautan lengkap"')&&
  directTitle.includes('retry.addEventListener("click"'),
  "A missing progressive MP4 must offer explicit full-link inspection without repeating a completed provider cascade automatically");
// Exercise the actual controller with synthetic metadata only. A missing
// progressive file may be inspected using the same exact HTTPS source after
// a user gesture. An explicit access restriction is terminal.
const fixtureSource="https://www.tiktok.com/@authorizedfixture/video/1234567890123456789";
for(const denied of [false,true]){
  const calls=[],actions=[],created=[],listeners=new Map();
  const status={textContent:"",append(node){actions.push(node)}};
  const button={textContent:"Unduh MP4",disabled:false,after(node){created.push(node)}};
  const createElement=()=>({textContent:"",remove(){},addEventListener(type,fn){listeners.set(this,fn)}});
  const controller=new Function("SEARCH_PLATFORM_ALIASES","mp4SearchControllers","searchRequestId","document","fetch","mediaAbortSignal","location","saveTitleFile","inspectSearchResultInDownloader",directTitle+";return downloadSearchResultMp4")(
    {},new Set(),1,{createElement},async(path,opts)=>{
      calls.push(JSON.parse(opts.body));
      return denied?Response.json({ok:false,code:"SECURITY_VERIFICATION_REQUIRED",error:"Security verification required"},{status:403}):Response.json({ok:true,formats:[]});
    },parents=>parents[0],{origin:"https://aryanzz.example"},()=>assert.fail("Unverified media must not be saved"),
    (item,source,kind)=>{calls.push({handoff:item.url,source,kind});return true;}
  );
  await controller({url:fixtureSource,title:"Synthetic fixture"},"tiktok",button,status);
  assert.equal(button.disabled,false,"Inspection must unlock the button");
  assert.deepEqual(calls.map(call=>({url:call.url,expectedPlatform:call.expectedPlatform,fast:call.fast})),
    denied?[{url:fixtureSource,expectedPlatform:"tiktok",fast:true}]:[{url:fixtureSource,expectedPlatform:"tiktok",fast:true},{url:fixtureSource,expectedPlatform:"tiktok",fast:false}],
    "Only one bounded fast/full cascade is allowed before the result is shown");
  if(denied){
    assert.equal(actions.length,0,"Restricted sources must not offer a full-check retry");
    assert.match(status.textContent,/membatasi akses|verification required/i);
  }else{
    assert.equal(actions.length,1);assert.equal(actions[0].textContent,"Periksa tautan lengkap");
    listeners.get(actions[0])();
    assert.deepEqual(calls.at(-1),{handoff:fixtureSource,source:"tiktok",kind:"video"},"Explicit retry preserves exact source and MP4 intent");
  }
}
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
assert.ok(backend.includes('"--format",`bv[height=${height}]+ba/b[height=${height}]`')
  &&backend.includes('"--remux-video","mp4"')&&!backend.includes('"--recode-video","mp4"'),
  "The Render backend must select the exact requested MP4 resolution and remux without a slow full re-encode.");
assert.ok(mp3.includes("let data,deepAttempted=false")&&
  mp3.includes("try{data=await requestInfo(true);}")&&
  mp3.includes("catch{")&&mp3.includes("data=await requestInfo(false);")&&
  mp3.includes("if(!candidates.length&&!deepAttempted)"),
  "A fast MP3 metadata timeout or provider throttle must trigger exactly one full extraction fallback");

console.log("ARYANZZ media path regression passed: direct links, playlist handoff, title search fallback, verified MP4 and honest MP3 availability.");
