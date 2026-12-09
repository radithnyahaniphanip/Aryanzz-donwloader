import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {mkdtempSync,readFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {verifyExactMp3Output} from "../public/exact-mp3-output.mjs";

const create=(bitrate,sampleRate=44100,metadata=true)=>{
 const args=["-v","error","-f","lavfi","-i","sine=frequency=440:duration=1.2","-ac","2","-ar",String(sampleRate),
  "-codec:a","libmp3lame","-b:a",bitrate+"k","-write_xing","0","-id3v2_version",metadata?"3":"0"];
 if(metadata)args.push("-metadata","title=Exact audio fixture");
 const proc=spawnSync("ffmpeg",[...args,"-f","mp3","pipe:1"],{maxBuffer:1024*1024});
 assert.ifError(proc.error);
 assert.equal(proc.status,0,proc.stderr.toString());
 return proc.stdout;
};
for(const rate of [128,192,256,320]){
 const bytes=create(rate,rate===320?48000:44100,rate!==128);
 const sampleRate=rate===320?48000:44100;
 const proof=verifyExactMp3Output(bytes,{bitrate:rate,sampleRate,durationSeconds:1.2});
 assert.equal(proof.bitrate,rate);assert.equal(proof.sampleRate,sampleRate);assert.equal(proof.channels,2);
 assert.ok(proof.frames>=40);assert.ok(Math.abs(proof.durationSeconds-1.2)<.1);
 const decode=spawnSync("ffmpeg",["-v","error","-xerror","-err_detect","explode","-f","mp3","-i","pipe:0","-f","null","-"],{input:bytes});
 assert.ifError(decode.error);assert.equal(decode.status,0,decode.stderr.toString());
}

// A seekable output gets the encoder's normal Info frame and tag; the
// ordinary browser/worker in-memory file is seekable too.
const dir=mkdtempSync(join(tmpdir(),"aryanzz-exact-mp3-"));
try{
 const path=join(dir,"seekable.mp3");
 const run=spawnSync("ffmpeg",["-v","error","-f","lavfi","-i","sine=frequency=440:duration=1.2",
  "-ac","2","-ar","44100","-codec:a","libmp3lame","-b:a","128k",path]);
 assert.ifError(run.error);assert.equal(run.status,0,run.stderr.toString());
 const tagged=readFileSync(path);
 assert.ok(tagged.includes("Info"));assert.equal(verifyExactMp3Output(tagged,{bitrate:128,durationSeconds:1.2}).bitrate,128);
}finally{rmSync(dir,{recursive:true,force:true});}

const actual=create(128,44100,false);
const tagged=create(128);
const tagEnd=10+tagged.subarray(6,10).reduce((n,x)=>n*128+x,0);
const badSync=Buffer.from(actual),badRate=Buffer.from(actual),badReservoir=Buffer.from(actual);
const firstFrame=Math.floor(144000*128/44100)+((actual[2]>>>1)&1);
badSync[firstFrame]=0;
badRate[firstFrame+2]=(13<<4)|(badRate[firstFrame+2]&15); // only this frame advertises 256.
badReservoir[4]=255;badReservoir[5]|=128;
for(const candidate of [tagged.subarray(0,tagEnd),actual.subarray(0,-1),badSync,badRate,badReservoir,Buffer.concat([actual,Buffer.of(1)])]){
 assert.throws(()=>verifyExactMp3Output(candidate,{bitrate:128}));
}
assert.throws(()=>verifyExactMp3Output(actual,{bitrate:320}),/bitrate frame/);
assert.throws(()=>verifyExactMp3Output(actual,{bitrate:128,sampleRate:48000}),/parameter audio/);
assert.throws(()=>verifyExactMp3Output(actual,{bitrate:128,durationSeconds:12}),/durasi/);
assert.throws(()=>verifyExactMp3Output(actual,{bitrate:128,maxBytes:actual.length-1}),/ukuran/);
console.log("PASS: exact 128/192/256/320 CBR frames, synthetic FFmpeg full decoder, tag-only/truncated/corrupt/mismatched output rejection");
