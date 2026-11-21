import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const script=readFileSync(new URL("../public/downloader.js",import.meta.url),"utf8");
const from=script.indexOf("  function youtubeInstantMp4Formats(");
const to=script.indexOf("  function youtubeAudioForVideo(",from);
assert.ok(from>=0&&to>from);
const helpers=script.slice(from,to).replace(/\bfunction youtubeInstantMp4Formats\(/,"function youtubeInstantMp4Formats(");
const create=new Function(helpers+";return {youtubeInstantMp4Formats,youtubeInstantMp4Heights};");
const {youtubeInstantMp4Formats,youtubeInstantMp4Heights}=create();
const data={providerName:"Hybrid",formats:[
{mode:"video",height:360,ext:"mp4",videoOnly:false,url:"https://example.test/360.mp4"},
{mode:"video",height:480,ext:"mp4",videoOnly:true,url:"https://example.test/480.mp4"},
{mode:"audio",height:0,ext:"m4a",url:"https://example.test/audio.m4a"},
{mode:"video",height:720,ext:"webm",videoOnly:false,url:"https://example.test/720.webm"},
{mode:"video",height:1080,ext:"mp4",videoOnly:true,url:"https://example.test/1080.mp4"},
{mode:"video",height:2160,ext:"mp4",videoOnly:true,url:"https://example.test/4k.mp4"},
{mode:"video",height:4320,ext:"mp4",videoOnly:true,url:"https://example.test/8k.mp4"}
]};
assert.deepEqual(youtubeInstantMp4Heights(data),[360],"Only actual all-in-one 360p MP4 is ready for Chrome");
const withReady={...data,formats:[...data.formats,{mode:"video",height:720,ext:"mp4",url:"https://example.test/720.mp4",videoOnly:false}]};
assert.deepEqual(youtubeInstantMp4Heights(withReady),[360,720],"A genuine 720p progressive MP4 is allowed if provided");
const publicProvider={providerName:"Public API",formats:[
{mode:"video",height:720,ext:"mp4",downloadUrl:"https://cdn.example/720.mp4",videoOnly:false},
{mode:"video",height:1080,ext:"mp4",videoOnly:true,downloadUrl:"https://cdn.example/v1080.mp4"}
]};
assert.deepEqual(youtubeInstantMp4Heights(publicProvider),[720],"Public provider needs actual ready downloadUrl, not video-only DASH");
const start=script.indexOf("  async function downloadYouTube(");
const end=script.indexOf("  async function downloadFile(",start);
assert.ok(start>=0&&end>start);
const fn=script.slice(start,end);
assert.ok(fn.includes("youtubeInstantMp4Formats(info)"),"Only true ready MP4 is passed into media route");
assert.ok(!fn.includes("return await muxYoutubeMp4("),"YouTube primary video download must not call mobile FFmpeg");
assert.ok(fn.includes("mode===\"audio\"&&failures.some"),"Avoid slow automatic source refresh after video HTTP 403");
assert.ok(fn.includes("mode===\"audio\"&&!retryState.publicFallback"),"Do not stall user with a second public video extraction pass");
assert.ok(fn.includes("Number(item.height)===wanted"),"Retain exact resolution; never relabel 360p as 1080p");
assert.ok(fn.includes("selectProviderCandidates(youtubeCandidateQualityOrder(videoFormats,wanted),2,3)"),"Limit direct source retries");
const progressive=script.slice(script.indexOf("  async function downloadYoutubeProgressiveCandidate("),
  script.indexOf("  async function refreshYoutubeProviderInfo("));
assert.ok(progressive.includes('mode==="video"&&String(selected.ext||"").toLowerCase()==="mp4"&&probeResult?.signatureValid'),"Native Chrome handoff must only follow positive MP4 signature preflight");
assert.ok(progressive.includes("handoffDownloadToChrome(progressText.parentElement,transferTarget,filename"),"Send ready MP4 to Chrome instead of buffering in JS");
assert.ok(script.includes('option.disabled=!ready;'),"Disable adaptive-only quality options");
assert.ok(script.includes("hanya video terpisah, MP4 instan belum tersedia"),"Be transparent why 480p–8K cannot instantly download");
assert.ok(script.includes("⬇ Unduh MP4 langsung"),"Use direct MP4 download wording without preparation or Railway HD");
console.log("ARYANZZ instant-only MP4: true 360p/720p readiness, exact high-res labeling, no browser mux, short retries and Chrome handoff passed.");
