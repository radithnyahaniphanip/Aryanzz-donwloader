import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const script=readFileSync(new URL("../public/downloader.js",import.meta.url),"utf8");
const from=script.indexOf("  function youtubeInstantMp4Formats(");
const to=script.indexOf("  function youtubeQualityEstimate(",from);
assert.ok(from>=0&&to>from);
const helpers=script.slice(from,to).replace(/\bfunction youtubeInstantMp4Formats\(/,"function youtubeInstantMp4Formats(");
const create=new Function(helpers+";return {youtubeInstantMp4Formats,youtubeInstantMp4Heights,youtubeRestoredMp4Formats};");
const {youtubeInstantMp4Formats,youtubeInstantMp4Heights,youtubeRestoredMp4Formats}=create();
const data={providerName:"Hybrid",formats:[
{mode:"video",height:360,ext:"mp4",videoOnly:false,url:"https://example.test/360.mp4"},
{mode:"video",height:480,ext:"mp4",videoOnly:true,url:"https://example.test/480.mp4"},
{mode:"audio",height:0,ext:"m4a",url:"https://example.test/audio.m4a"},
{mode:"video",height:720,ext:"webm",videoOnly:false,url:"https://example.test/720.webm"},
{mode:"video",height:1080,ext:"mp4",videoOnly:true,url:"https://example.test/1080.mp4"},
{mode:"video",height:2160,ext:"mp4",videoOnly:true,url:"https://example.test/4k.mp4"},
{mode:"video",height:4320,ext:"mp4",videoOnly:true,url:"https://example.test/8k.mp4"}
]};
assert.deepEqual(youtubeInstantMp4Heights(data),[360],"One-file MP4 fast path stays intact");
assert.deepEqual(youtubeRestoredMp4Formats(data).map(x=>x.height).sort((a,b)=>a-b),
 [360,480,720,1080,2160,4320],"Adaptive video+matching audio must remain selectable, as in V1");
const missingAudio={...data,formats:data.formats.filter(x=>x.mode!=="audio")};
assert.deepEqual(youtubeRestoredMp4Formats(missingAudio).map(x=>x.height).sort((a,b)=>a-b),
 [360],"Never offer WebM or adaptive video as MP4 without a compatible audio/mux path");
const withReady={...data,formats:[...data.formats,{mode:"video",height:720,ext:"mp4",url:"https://example.test/720.mp4",videoOnly:false}]};
assert.deepEqual(youtubeInstantMp4Heights(withReady),[360,720],"A genuine 720p progressive MP4 is allowed if provided");
const publicProvider={providerName:"Public API",formats:[
{mode:"video",height:720,ext:"mp4",downloadUrl:"https://cdn.example/720.mp4",videoOnly:false},
{mode:"video",height:1080,ext:"mp4",videoOnly:true,downloadUrl:"https://cdn.example/v1080.mp4"}
]};
assert.deepEqual(youtubeInstantMp4Heights(publicProvider),[720],"Public provider needs actual ready downloadUrl, not video-only DASH");
const safeStart=script.indexOf("  function youtubeRequiresLocalMux(");
const safeEnd=script.indexOf("  function youtubeQualityEstimate(",safeStart);
assert.ok(safeStart>=0&&safeEnd>safeStart,"Device-aware adaptive MP4 guard must exist");
const safeBlock=script.slice(safeStart,safeEnd);
const safeMux=new Function("youtubeAudioForVideo","estimateFormatBytes","youtubeMuxMemoryBudget",safeBlock+";return youtubeAdaptiveMp4Safe;")(
 (video)=>video.audioItem||null,
 item=>({bytes:Number(item.sizeBytes)||0}),
 memory=>memory<=2?{maxTrack:40,maxCombined:64}:memory<=4?{maxTrack:280,maxCombined:440}:{maxTrack:340,maxCombined:540}
);
const adaptive={videoOnly:true,sizeBytes:100,audioItem:{sizeBytes:10}};
assert.equal(safeMux(adaptive,[],60,4),true,"Known adaptive tracks within the 4-GB mux budget remain selectable");
assert.equal(safeMux({...adaptive,sizeBytes:300},[],60,4),false,"An oversized adaptive track is hidden instead of offering a likely failing download");
assert.equal(safeMux({...adaptive,sizeBytes:0},[],60,4),false,"Unknown adaptive sizes are hidden on devices with 4 GB RAM or less");
assert.equal(safeMux({...adaptive,sizeBytes:0},[],60,8),true,"Higher-memory devices may try adaptive sources whose provider omits size metadata");
assert.equal(safeMux({videoOnly:true,sizeBytes:10,audioItem:null},[],60,8),false,"A video-only stream without a matched audio track is never selectable");
assert.equal(safeMux({...adaptive,videoOnly:false,ext:"webm",sizeBytes:300},[],60,4),false,"WebM requiring MP4 conversion is also gated by the device mux budget");
assert.equal(safeMux({...adaptive,videoOnly:false,ext:"mp4",sizeBytes:300},[],60,4),true,"A complete progressive MP4 bypasses the mux budget");
assert.equal(safeMux({videoOnly:false,ext:"mp4"},[],60,2),true,"A complete progressive file does not need an adaptive mux budget");
const start=script.indexOf("  async function downloadYouTube(");
const end=script.indexOf("  async function downloadFile(",start);
assert.ok(start>=0&&end>start);
const fn=script.slice(start,end);
assert.ok(fn.includes("youtubeRestoredMp4Formats(info)"),"Restore compatible V1 adaptive formats into YouTube MP4 route");
assert.ok(fn.includes("return await muxYoutubeMp4(selected,audioItem"),"Video-only YouTube streams must be muxed with verified matching audio");
assert.ok(fn.includes("const audioItem=youtubeAudioForVideo(selected,info.formats)"),"Audio must match the selected video provider");
assert.ok(fn.includes("mode===\"audio\"&&!retryState.publicFallback"),"Do not stall user with a second public video extraction pass");
assert.ok(fn.includes("Number(item.height)===wanted"),"Retain exact resolution; never relabel 360p as 1080p");
assert.ok(fn.includes("selectProviderCandidates(youtubeCandidateQualityOrder(videoFormats,wanted)"),"Keep bounded candidates and exact-quality priority");
const progressive=script.slice(script.indexOf("  async function downloadYoutubeProgressiveCandidate("),
  script.indexOf("  async function refreshYoutubeProviderInfo("));
assert.ok(progressive.includes('mode==="video"&&String(selected.ext||"").toLowerCase()==="mp4"&&probeResult?.signatureValid'),"Native Chrome handoff must only follow positive MP4 signature preflight");
assert.ok(progressive.includes("handoffDownloadToChrome(progressText.parentElement,transferTarget,filename"),"Send ready MP4 to Chrome instead of buffering in JS");
assert.ok(script.includes('option.disabled=!ready;'),"Disable adaptive-only quality options");
assert.ok(script.includes("function downloadSelfHostedFile")&&
  script.includes('new URL("/api/download",location.origin)')&&
  script.includes('endpoint.searchParams.set("probe","1")')&&
  script.includes("handoffDownloadToChrome(container,fileUrl,filename")&&
  !script.includes("/api/youtube/server/")&&!script.includes("Railway"),
 "YouTube MP4 uses a preflighted same-origin self-hosted stream and hands the file directly to Chrome");
assert.ok(script.includes("youtubeAdaptiveMp4Safe")&&script.includes("MP4 belum tersedia dari sumber ini"),
 "Adaptive qualities are shown only when device memory and source sizes permit a safe local merge");
assert.ok(script.includes("Pilih kualitas MP4 lain yang tersedia"),
 "A failed adaptive merge must offer an explicit quality or official-playback fallback");
assert.ok(script.includes('ary-inline-mp3-download'),"Paste-link must retain inline MP3 progress");
console.log("ARYANZZ MP4: verified progressive files, device-safe adaptive mux, official fallback and inline MP3 passed.");
