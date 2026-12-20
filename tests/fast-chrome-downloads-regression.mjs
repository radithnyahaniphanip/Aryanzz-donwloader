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
assert.match(worker,/body\?\.fast===true\?7000:20000/,"Self-hosted metadata requests must be bounded");
const proxyStart=worker.indexOf("async function proxyPlatform("),proxyEnd=worker.indexOf("async function proxyPlatformDownload(",proxyStart);
assert.ok(proxyStart>=0&&proxyEnd>proxyStart);
const proxySource=worker.slice(proxyStart,proxyEnd);
for(const scenario of ["timeout","http503","emptyMetadata","validMetadata","youtubeRecovery","rateLimited"]){
 const calls=[];
 const youtube=scenario==="youtubeRecovery";
 const result=new Function("isPlatformLink","parseMediaUrl","platformBackendConfigured","isYouTubeUrl","scraprBridgeConfigured","scraprYoutubeInfo","socialRateLimited","freePublicMediaInfo","platformBackendRequest","json",proxySource+";return proxyPlatform;")(
 ()=>true,()=>{throw Error("not direct media")},()=>true,()=>youtube,()=>youtube,
 async()=>{calls.push("youtube");return {providerReady:true,source:"bridge"};},
 ()=>scenario==="rateLimited",
 async(_url,_requestUrl,options)=>{calls.push(["fallback",options.fast]);return Response.json({source:"public"});},
 async(_env,path,_body,timeout)=>{calls.push([path,timeout]);if(scenario==="validMetadata")return Response.json({ok:true,formats:[{height:720}]});if(scenario==="emptyMetadata")return Response.json({ok:true,formats:[]});if(scenario==="http503")return Response.json({error:"unavailable"},{status:503});return null;},
 (data,status=200)=>Response.json(data,{status}));
 for(const fast of [true,false]){
 calls.length=0;
 const response=await result(new Request("https://example.org/api/info",{method:"POST",body:JSON.stringify({url:youtube?"https://www.youtube.com/watch?v=abcdefghijk":"https://www.tiktok.com/@example/video/1234567890",fast})}),{},"/api/info");
 const body=await response.json();
 assert.deepEqual(calls[0],["/api/info",fast?7000:20000]);
 if(scenario==="validMetadata"){assert.equal(body.providerReady,true);assert.equal(calls.length,1);}
 else if(scenario==="youtubeRecovery"){assert.equal(body.source,"bridge");assert.equal(calls[1],"youtube");}
 else if(scenario==="rateLimited"){assert.equal(response.status,429);assert.equal(calls.length,1);}
 else {assert.equal(body.source,"public");assert.deepEqual(calls[1],["fallback",fast]);}
 }
}
console.log("Bounded metadata timeouts and public recovery: 12 scenarios passed");
const exactSocialStart=downloader.indexOf('if(mode==="video"&&check.extension==="mp4"&&!selected.videoOnly)');
const exactSocialEnd=downloader.indexOf('if(mode==="audio"&&requestedAudioFormat!=="mp3")',exactSocialStart);
assert.ok(exactSocialStart>=0&&exactSocialEnd>exactSocialStart);
const exactSocial=downloader.slice(exactSocialStart,exactSocialEnd);
assert.match(downloader,/probeUrl\.searchParams\.delete\("expected"\);\s*probeUrl\.searchParams\.set\("probe","1"\)/,
 "A cached URL size hint must not become probe evidence");
assert.match(exactSocial,/const probedSize=check\.rangeSupported\?exactRangeTotal\(check\.contentRange\):reportedSize;/);
assert.match(exactSocial,/canStageExactMp4\(probedSize,exactHeight\)&&probedSize===reportedSize/,
 "Stage only a bounded exact quality with a corroborated probe length");
assert.match(exactSocial,/requireSignature:true,verifyExpectedSize:true,exactHeight/);
assert.match(exactSocial,/return nativeHandoff\("Tanda awal MP4 terverifikasi\. Chrome mengunduh stream langsung/,
 "Native fallback promises a verified prefix, not a fully staged file");
assert.match(downloader,/ARYANZZ tidak dapat melihat progres atau memastikan file tersimpan/,
 "A browser handoff must not claim that Chrome stored the file");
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
assert.match(providerMp3,/convertYoutubeAudioStreamToMp3\(input,result\.check\.extension,info,bar,progressText,progressMeta,audioBitrate\)/,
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

const cut=(start,end)=>{
 const a=downloader.indexOf(start),b=downloader.indexOf(end,a);
 assert.ok(a>=0&&b>a);
 return downloader.slice(a,b);
};
const validate=cut("  async function readBrowserChunk(", "  let aryanzzFfmpegPromise");
const transfer=cut("  async function downloadStreamToBlob(", "  async function downloadSocialRanges(");
const progress=downloader.slice(downloader.indexOf("  function updateDownloadProgress("),downloader.indexOf("  function duration("));
const progressText={},progressMeta={},progressAttrs=new Map(),progressTrack={dataset:{exactPreparation:"true"},classList:{add(){},remove(){}},setAttribute(k,v){progressAttrs.set(k,v)}};
new Function("sampleDownloadRate","formatDownloadSize","formatDownloadRate","formatDownloadEta","bar","text","meta",progress+"updateDownloadProgress(bar,text,meta,{received:5000,total:5000});")(
 ()=>({rate:1000}),String,String,String,{parentElement:progressTrack,style:{}},progressText,progressMeta);
assert.match(progressText.textContent,/Data tahap ini diterima · file belum siap/,"Last bytes must not claim verified readiness before inspection");
assert.doesNotMatch(progressText.textContent,/100%|diserahkan ke Chrome/i);
assert.equal(progressAttrs.get("aria-valuenow"),"95","Do not finish the progress bar before file inspection");
const guards=new Function(validate+";return {canStageExactMp4,inspectExactPreparedMp4,youtubeExactProbedBytes};")();
assert.equal(guards.canStageExactMp4(24*1024*1024,1080,2),true);
assert.equal(guards.canStageExactMp4(24*1024*1024+1,1080,2),false);
assert.equal(guards.canStageExactMp4(48*1024*1024,1080,4),true);
assert.equal(guards.canStageExactMp4(48*1024*1024+1,1080,4),false);
assert.equal(guards.canStageExactMp4(0,1080,4),false);
assert.equal(guards.canStageExactMp4(5000,0,4),false);
assert.equal(guards.youtubeExactProbedBytes({status:206,contentRange:"bytes 0-31/5000",totalBytes:5000}),5000);
assert.equal(guards.youtubeExactProbedBytes({status:206,contentRange:"bytes 3-31/5000",totalBytes:5000}),0);
assert.equal(guards.youtubeExactProbedBytes({status:206,contentRange:"bytes 0-31/5000",totalBytes:777}),0);
assert.equal(guards.youtubeExactProbedBytes({status:200,contentLength:5000,totalBytes:5000}),5000);
assert.equal(guards.youtubeExactProbedBytes({status:200,totalBytes:5000}),0);
function mp4Box(type,...data){
 const output=Buffer.concat([Buffer.alloc(8),...data]);
 output.writeUInt32BE(output.length);output.write(type,4,4,"ascii");return output;
}
function fixture(width,height,handler="vide",codedHeight=height){
 const track=Buffer.alloc(84),media=Buffer.alloc(12),movie=Buffer.alloc(20),sample=Buffer.alloc(28),descriptions=Buffer.alloc(8);
 sample.writeUInt16BE(width,24);sample.writeUInt16BE(codedHeight,26);descriptions.writeUInt32BE(1,4);
 track.writeUInt32BE(width*65536,76);track.writeUInt32BE(height*65536,80);
 movie.writeUInt32BE(1000,12);movie.writeUInt32BE(2000,16);
 media.write(handler,8,4,"ascii");
 return Buffer.concat([mp4Box("ftyp",Buffer.from("isom")),mp4Box("moov",mp4Box("mvhd",movie),
  mp4Box("trak",mp4Box("tkhd",track),mp4Box("mdia",mp4Box("hdlr",media),
   mp4Box("minf",mp4Box("stbl",mp4Box("stsd",descriptions,mp4Box("avc1",sample))))))),mp4Box("mdat",Buffer.alloc(1024,0xf7))]);
}
const good=fixture(1920,1080),size=good.length;
for(const [scenario,body] of Object.entries({good,low:fixture(1280,720),inexact:fixture(1920,1078),
 audio:fixture(1920,1080,"soun"),paddedDisplay:fixture(1920,1080,"vide",720),truncated:good.subarray(0,-8),partial:good,cancel:good})){
 const observed=[],meta={},stage={dataset:{}}, track={hidden:false,dataset:{},classList:{remove(){},add(){}},setAttribute(){},removeAttribute(){}},bar={parentElement:track,style:{}};
 const active=new AbortController();
 const opts={
  fetch:async()=>{
   const split=64;
   const stream=new ReadableStream({start(c){c.enqueue(body.subarray(0,split));c.enqueue(body.subarray(split));c.close();}});
   return new Response(stream,{status:scenario==="partial"?206:200,headers:{
    "content-length":String(size),"content-type":"video/mp4","x-aryanzz-media-validation":"signature-ok",
    ...(scenario==="partial"?{"content-range":"bytes 0-"+(size-1)+"/"+(size+1)}:{})
   }});
  },
  downloadTimeoutSignal:()=>undefined,browserMediaContentType:()=>{},activeDownloadController:active,
  updateDownloadProgress:(_a,_b,_c,p)=>{observed.push(["bytes",p.received,p.total]);if(scenario==="cancel")active.abort();},
  saveBrowserBlob:async blob=>{assert.equal(blob.size,size);assert.match(stage.textContent,/Memeriksa struktur video/);observed.push(["save"]);},
  finishDownloadStats:()=>{},formatDownloadSize:String,
  addReadyDownloadLink:()=>{observed.push(["native"]);},
 };
 const {downloadStreamToBlob,handoffDownloadToChrome}=new Function(...Object.keys(opts),validate+transfer+
  ";return {downloadStreamToBlob,handoffDownloadToChrome};")(...Object.values(opts));
 const execute=()=>downloadStreamToBlob("/api/social-file",size,"test.mp4","video/mp4","video",bar,stage,meta,null,
  {exactHeight:1080,verifyExpectedSize:true,maxBytes:size,requireSignature:true});
 if(scenario==="good"){
  await execute();
  assert.ok(observed[0][1]>0&&observed[0][1]<size,"First visible progress is an actual portion");
  assert.deepEqual(observed.at(-2),["bytes",size,size],"All bytes must arrive before requesting a Chrome save");
  assert.deepEqual(observed.at(-1),["save"]);
  observed.length=0;
  handoffDownloadToChrome(null,"/api/social-file","large.mp4",bar,stage,meta,{reason:"Tanda awal diperiksa."});
  assert.deepEqual(observed,[["native"]]);
  assert.equal(stage.dataset.downloadHandoff,"native");
  assert.equal(track.hidden,true);
  assert.match(stage.textContent,/Diserahkan ke Chrome/);
  assert.match(meta.textContent,/tidak dapat melihat progres atau memastikan file tersimpan/);
 }else{
  await assert.rejects(execute());
  assert.ok(observed.every(x=>x[0]==="bytes"),scenario+" must not trigger Chrome at all");
 }
}
console.log("PASS exact MP4 prep: genuine byte progress, video track, exact selected quality, full size, cancellation and honest native handoff.");
