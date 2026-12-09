import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {inspectOpenVideoMp4,planOpenVideo,prepareOpenVideo} from "../public/open-video-conversion.mjs";

const origin="https://aryanzz.example";
const fileUrl=origin+"/api/open-video/file?id=fixture-open-video-001";
const base={
 id:"fixture-open-video-001",provider:"wikimedia-commons",
 sourceUrl:"https://commons.wikimedia.org/wiki/File:Synthetic_rights_fixture.ogv",fileUrl,
 downloadAuthorized:true,downloadRights:"verified-open-original",license:"CC0-1.0",
 width:640,height:360,duration:2,hasAudio:true,container:"ogv",
 sampleAspectRatio:"1:1",rotation:0,bytes:1234,sha256:"ab".repeat(32)
};
const config={origin,height:240,deviceMemory:2};
const reject=(fields,options=config)=>assert.throws(()=>planOpenVideo({...base,...fields},options));
reject({downloadAuthorized:false});reject({embedOnly:true});reject({license:"CC-BY-ND-4.0"});
reject({sourceUrl:"https://www.youtube.com/watch?v=F0d8JJUNkqo"});
reject({provider:"youtube"});reject({fileUrl:"https://other.example/api/open-video/file?id=fixture-open-video-001"});
reject({fileUrl:fileUrl+"&url=https://youtube.com"});
reject({bytes:8*1024*1024+1});reject({duration:60});reject({rotation:90});
reject({}, {...config,height:480});
const original=await prepareOpenVideo({...base,container:"mp4",verifiedMp4:true},{
 ...config,height:360,fetchFile:()=>assert.fail("no network for direct handoff"),
 createEngine:()=>assert.fail("no encoder for direct handoff")
});
assert.equal(original.kind,"direct");assert.equal(original.url,fileUrl);
assert.throws(()=>inspectOpenVideoMp4(new Uint8Array(1024),{width:426,height:240,duration:2,hasAudio:true}));
console.log("PASS: exact authorized direct handoff is zero-copy; fenced provider, rights, dimensions, and budgets.");

const coreDir=process.env.ARYANZZ_FFMPEG_CORE_DIR;
if(!coreDir){
 console.log("SKIP real WASM fixtures: set ARYANZZ_FFMPEG_CORE_DIR with the pinned ESM ffmpeg-core.mjs + ffmpeg-core.wasm.");
 process.exit(0);
}
const temp=mkdtempSync(join(tmpdir(),"aryanzz-open-video-test-"));
let terminated=0,allocated=0;
try{
 const coreUrl=pathToFileURL(join(coreDir,"ffmpeg-core.mjs")).href;
 const wasm=readFileSync(join(coreDir,"ffmpeg-core.wasm"));
 assert.equal(createHash("sha256").update(wasm).digest("hex"),"9f57947a5bd530d8f00c5b3f2cb2a3492faa7e5d823315342d6a8656d0a6b7b7","Must run the exact pinned @ffmpeg/core 0.12.10 single-thread WASM");
 globalThis.self={location:{href:coreUrl}};
 const {default:factory}=await import(coreUrl);
 const fixtures=[
  {ext:"ogv",mime:"video/ogg",audio:true,height:240,width:426,codecs:["-c:v","libtheora","-c:a","libvorbis"]},
  {ext:"webm",mime:"video/webm",audio:false,height:180,width:320,codecs:["-c:v","libvpx","-an"]}
 ];
 for(const fixture of fixtures){
  const file=join(temp,"source."+fixture.ext);
  execFileSync("ffmpeg",["-y","-v","error","-f","lavfi","-i","testsrc2=size=640x360:rate=15",
   ...(fixture.audio?["-f","lavfi","-i","sine=frequency=220:sample_rate=44100"]:[]),"-t","2",...fixture.codecs,file]);
  const source=new Uint8Array(readFileSync(file));
  const asset={...base,container:fixture.ext,hasAudio:fixture.audio,bytes:source.length,
   sha256:createHash("sha256").update(source).digest("hex")};
  const opts={...config,height:fixture.height,fetchFile:async(url,{redirect})=>{
   assert.equal(url,fileUrl);assert.equal(redirect,"error");
   const response=new Response(source,{headers:{"content-type":fixture.mime,"content-length":source.length}});
   Object.defineProperty(response,"url",{value:url});return response;
  }};
  const updates=[];
  const result=await prepareOpenVideo(asset,{...opts,onProgress:event=>updates.push(event),createEngine:async()=>{
   allocated++;
   let core=await factory({wasmBinary:wasm});
   return {
    writeFile:(path,bytes)=>core.FS.writeFile(path,bytes),
    readFile:path=>core.FS.readFile(path),
    exec:(args,timeout)=>{core.setTimeout(timeout);return core.exec(...args)},
    on:(name,callback)=>core.setProgress(callback),off:()=>core.setProgress(()=>{}),
    terminate:()=>{core=null;terminated++}
   };
  }});
  assert.equal(result.kind,"prepared");assert.equal(result.blob.type,"video/mp4");
  assert.deepEqual([result.width,result.height,result.hasAudio],[fixture.width,fixture.height,fixture.audio]);
  assert.ok(updates.some(e=>e.phase==="encoding"&&e.percent>0));
  assert.ok(updates.every(e=>e.percent===undefined||e.percent<100));
  assert.equal(updates.at(-1).phase,"ready");
  const mp4=new Uint8Array(await result.blob.arrayBuffer());
  assert.throws(()=>inspectOpenVideoMp4(mp4,{...result,height:result.height+2}));
  assert.throws(()=>inspectOpenVideoMp4(mp4,{...result,hasAudio:!fixture.audio}));
  const output=join(temp,fixture.ext+".mp4");
  writeFileSync(output,mp4);
  const stats=JSON.parse(execFileSync("ffprobe",["-v","error","-show_entries",
   "stream=codec_name,codec_type,width,height:format=duration","-of","json",output],{encoding:"utf8"}));
  assert.deepEqual(stats.streams.map(s=>s.codec_name),fixture.audio?["h264","aac"]:["h264"]);
  assert.deepEqual([stats.streams[0].width,stats.streams[0].height],[fixture.width,fixture.height]);
  assert.ok(Math.abs(Number(stats.format.duration)-2)<.18);
  console.log("PASS real "+fixture.ext+" -> MP4",stats.streams.map(s=>s.codec_name).join("+"),
   fixture.width+"x"+fixture.height,stats.format.duration);
  await assert.rejects(prepareOpenVideo({...asset,sha256:"00".repeat(32)},{...opts,createEngine:()=>{
    assert.fail("changed bytes must never load the worker");
  }}),/Isi file asli berubah/);
  const stop=new AbortController();
  let canceled=false;
  await assert.rejects(prepareOpenVideo(asset,{...opts,signal:stop.signal,createEngine:async()=>({
   writeFile(){stop.abort();return Promise.resolve()},
   terminate(){canceled=true}
  })}),{name:"AbortError"});
  assert.equal(canceled,true);
 }
 assert.equal(allocated,2);assert.equal(terminated,2);
}finally{
 rmSync(temp,{recursive:true,force:true});
 delete globalThis.self;
}
