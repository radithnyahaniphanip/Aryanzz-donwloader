import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const worker=read("src/index.js"),downloader=read("public/downloader.js");
const mp3=read("public/audio-direct-mp3.js"),notifications=read("public/notifications.js");
const css=read("public/privacy-controls.css");
assert.match(worker,/async function fetchSocialHeaders[\s\S]*parent\?\.addEventListener\("abort",abortParent/);
assert.match(worker,/const raceProfiles=async\(requestedRange\)=>[\s\S]*await Promise\.any\(tasks\)/,
 "CDN referer profiles must race instead of waiting through sequential provider failures");
assert.match(worker,/fastProbe\?5500:11000/,"Provider response timeout must be bounded and parallel");
assert.match(worker,/body\?\.fast===true\?24000:60000/,"Self-hosted provider must not block the free fallback for 90-120 seconds");
assert.match(downloader,/check\.extension==="mp4"&&!selected\.videoOnly[\s\S]*Chrome mengunduh stream langsung/);
const providerDownloadStart=downloader.indexOf("    async function downloadFile(");
const providerDownloadEnd=downloader.indexOf("\n  function addAudioDiscovery(",providerDownloadStart);
assert.ok(providerDownloadStart>=0&&providerDownloadEnd>providerDownloadStart,"Locate the provider and original-file download paths");
const providerDownload=downloader.slice(providerDownloadStart,providerDownloadEnd).trim();
const providerMp3=providerDownload.slice(
  providerDownload.indexOf('if(mode==="audio"&&requestedAudioFormat==="mp3")'),
  providerDownload.indexOf("const sizeExact=reportedSize>0;")
);
assert.ok(providerMp3.startsWith('if(mode==="audio"&&requestedAudioFormat==="mp3"){'),
  "Explicit MP3 conversion must not be skipped when the source extension already equals MP3");
assert.match(providerMp3,/convertYoutubeAudioStreamToMp3\(input,check\.extension,info,bar,progressText,progressMeta,audioBitrate\)/,
  "Forward the selected output bitrate to the encoder");
assert.match(providerDownload,/if\(mode==="audio"&&requestedAudioFormat!=="mp3"\)\s*return nativeHandoff\("Audio asli tervalidasi\. Chrome mengunduh langsung/,
  "Keep selected original non-MP3 provider audio as native Chrome transfers");
const handoffs=[];
const directDownload=new Function("platformName","safeFilename","fetch","downloadTimeoutSignal","handoffDownloadToChrome","remember",
  "return ("+providerDownload+");"
)(()=> "Direct Media URL",String,async url=>{
  assert.equal(url,"/api/direct-file?url="+encodeURIComponent("https://example.org/source.mp3"));
  return new Response(null,{status:206,headers:{"content-range":"bytes 0-0/5120"}});
},()=>undefined,(_container,url,name,_bar,_text,_meta,details)=>handoffs.push({url,name,details}),()=>{});
const originalName=await directDownload("https://example.org/source.mp3","audio",0,{parentElement:{}},{},
  {directMedia:true,extension:"mp3",filename:"source.mp3"},"mp3",{},320);
assert.equal(originalName,"source.mp3");
assert.equal(handoffs.length,1,"The direct original-file action must hand off exactly one download");
assert.equal(handoffs[0].name,"source.mp3");
assert.equal(handoffs[0].details.size,5120);
assert.match(handoffs[0].details.reason,/Chrome mengunduh file asli langsung/);
assert.match(downloader,/async function downloadSocialRanges/,"Keep a verified fallback for providers that need in-page range transfer");
assert.match(mp3,/body:JSON\.stringify\(\{url:source,fast\}\)/);
assert.match(mp3,/let data,deepAttempted=false/);
assert.match(mp3,/try\{data=await requestInfo\(true\);\}[\s\S]*catch\{[\s\S]*data=await requestInfo\(false\);/,
 "A fast MP3 metadata timeout must trigger the full extraction fallback");
assert.match(mp3,/if\(!candidates\.length&&!deepAttempted\)/,
 "MP3 must not repeat the deep extraction after the timeout fallback already ran");
assert.match(mp3,/Promise\.all\(candidates\.slice\(0,3\)/,"MP3 stream probes should run concurrently");
assert.match(notifications,/Rincian perubahan · /);
assert.match(notifications,/list\.querySelectorAll\("\.ary-notif-changelog\[open\]"\)/);
assert.match(notifications,/ary-notif-type/);
assert.match(css,/\.ary-notifications-panel:after/,"Notification panel should have a restrained grain texture");
assert.match(css,/\.ary-notif-list\{max-height:min\(48vh,430px\)/,"Keep the notification list independently scrollable");
console.log("ARYANZZ fast Chrome download + parallel provider + MP3 quick scan + compact notification regression PASS");
