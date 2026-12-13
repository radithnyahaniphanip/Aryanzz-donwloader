import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {mkdtemp,rm,stat} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
const {buildFfmpegArgs,probeClip,ffmpegProgressPercent}=require("../integrations/scrapr-bridge/ai-video-stitch.cjs");
function run(command,args){
 return new Promise((resolve,reject)=>{
  const child=spawn(command,args,{stdio:["ignore","pipe","pipe"]});
  let stdout="",stderr="";
  child.stdout.on("data",chunk=>{stdout=(stdout+chunk).slice(-100000);});
  child.stderr.on("data",chunk=>{stderr=(stderr+chunk).slice(-10000);});
  child.on("error",reject);
  child.on("close",code=>code===0?resolve({stdout,stderr}):reject(Error(command+" exited "+code+": "+stderr.slice(-2000))));
 });
}
async function probe(file){
 const result=await run("ffprobe",["-v","error","-show_entries","format=duration:stream=codec_type,codec_name,width,height","-of","json",file]);
 return JSON.parse(result.stdout);
}
const dir=await mkdtemp(path.join(os.tmpdir(),"aryanzz-stitch-ci-"));
try{
 const first=path.join(dir,"clip-with-audio.mp4"),second=path.join(dir,"clip-without-audio.mp4"),output=path.join(dir,"final.mp4");
 await run("ffmpeg",["-hide_banner","-loglevel","error","-y",
  "-f","lavfi","-i","testsrc2=size=320x180:rate=24",
  "-f","lavfi","-i","sine=frequency=440:sample_rate=48000",
  "-t","2","-c:v","libx264","-preset","ultrafast","-pix_fmt","yuv420p","-c:a","aac","-shortest",first]);
 await run("ffmpeg",["-hide_banner","-loglevel","error","-y",
  "-f","lavfi","-i","testsrc2=size=1280x720:rate=24",
  "-t","1.8","-c:v","libx264","-preset","ultrafast","-pix_fmt","yuv444p","-an",second]);
 const [a,b,aMeta,bMeta]=await Promise.all([probe(first),probe(second),probeClip(first),probeClip(second)]);
 const aVideo=a.streams.find(x=>x.codec_type==="video"),aAudio=a.streams.find(x=>x.codec_type==="audio");
 const bVideo=b.streams.find(x=>x.codec_type==="video");
 assert.ok(aVideo&&aAudio&&bVideo,"test clips must include one audiovisual segment and one silent segment");
 assert.deepEqual([aMeta.width,aMeta.height],[320,180],"ffprobe must retain the first clip's actual dimensions");
 assert.deepEqual([bMeta.width,bMeta.height],[1280,720],"ffprobe must retain high-resolution clip dimensions");
 const args=buildFfmpegArgs([first,second],output,"4:3",{expectedSeconds:4},[
  {duration:2,expectedDuration:2,hasAudio:true,width:aMeta.width,height:aMeta.height},
  {duration:Number(b.format.duration),expectedDuration:2,hasAudio:false,width:bMeta.width,height:bMeta.height}
 ]);
 const assembly=await run("ffmpeg",args);
 assert.ok(assembly.stderr.includes("out_time_ms="),"real FFmpeg must emit progress timestamps on the bridge polling stream");
 assert.ok(ffmpegProgressPercent(assembly.stderr,4)>=90&&ffmpegProgressPercent(assembly.stderr,4)<=98,"real FFmpeg progress must approach the validated-output ceiling without claiming completion early");
 const final=await probe(output),video=final.streams.find(x=>x.codec_type==="video"),audio=final.streams.find(x=>x.codec_type==="audio");
 assert.ok(video&&audio,"final MP4 must contain both video and audio streams");
 assert.equal(video.codec_name,"h264");assert.equal(audio.codec_name,"aac");
 assert.equal(video.width,1280);assert.equal(video.height,960,"the final 4:3 render must preserve the 1280-pixel source long edge");
 assert.ok(Math.abs(Number(final.format.duration)-4)<0.2,"final duration must match the requested 4 seconds");
 assert.ok((await stat(output)).size>1000,"final MP4 must contain real encoded media bytes");
 const audioCheck=await run("ffmpeg",["-hide_banner","-i",output,"-af","volumedetect,silencedetect=n=-50dB:d=0.8","-f","null","-"]);
 const meanVolume=audioCheck.stderr.match(/mean_volume:\\s*(-?[\\d.]+) dB/);
 const silenceStart=audioCheck.stderr.match(/silence_start:\\s*([\\d.]+)/);
 assert.ok(meanVolume&&Number(meanVolume[1])>-45,"the original source audio must remain audible in the final MP4");
 assert.ok(silenceStart&&Math.abs(Number(silenceStart[1])-2)<0.25,"the silent segment must receive a silent audio track rather than deleting the original audio");
 console.log("PASS real FFmpeg integration: generated mixed-resolution/pixel-format clips, retained audible source audio, inserted silence only for the silent segment, padded the short segment, reported live progress, encoded a valid H.264/AAC 4:3 MP4 at the source resolution, and decoded the output.");
}finally{await rm(dir,{recursive:true,force:true});}
