import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {chromium} from "playwright";
const engine=readFileSync(new URL("../public/ai-sfx-engine.js",import.meta.url),"utf8");
const browser=await chromium.launch({channel:"chrome"});
try{
 const page=await browser.newPage();
 await page.setContent("<!doctype html><meta charset=utf-8>");
 await page.addScriptTag({content:engine});
 const results=await page.evaluate(async()=>{
  const api=window.ARYANZZSfxEngine;
  if(!api||!window.OfflineAudioContext)throw Error("OfflineAudioContext unavailable");
  const cases=[
   ["sound effect explosion 2 seconds",{duration:2},["explosion"]],
   ["sound effect footsteps and rain",{duration:1.5},["footsteps","rain"]],
   ["SFX laser sci-fi",{duration:1},["laser"]]
  ];
  const outputs=[];
  for(const [prompt,options,expected] of cases){
   const result=await api.generate(prompt,options);
   const bytes=new Uint8Array(await result.blob.arrayBuffer());
   const view=new DataView(bytes.buffer);
   const ascii=(start,length)=>String.fromCharCode(...bytes.slice(start,start+length));
   outputs.push({
    filename:result.filename,mime:result.mimeType,size:bytes.length,duration:result.duration,
    sampleRate:result.sampleRate,channels:result.channels,bits:result.bitsPerSample,
    preset:result.preset,signature:ascii(0,4)+"/"+ascii(8,4),
    audioFormat:view.getUint16(20,true),dataBytes:view.getUint32(40,true),
    expected:expected.every(id=>result.preset.split("+").includes(id))
   });
   api.dispose(result.url);
  }
  let invalid=false;try{await api.generate(" ");}catch{invalid=true;}
  return {outputs,invalid};
 });
 assert.equal(results.outputs.length,3);
 for(const item of results.outputs){
  assert.equal(item.mime,"audio/wav");
  assert.ok(item.size>44);
  assert.equal(item.signature,"RIFF/WAVE");
  assert.equal(item.audioFormat,1);
  assert.equal(item.channels,2);
  assert.equal(item.sampleRate,44100);
  assert.equal(item.bits,16);
  assert.equal(item.dataBytes,item.size-44);
  assert.ok(item.expected,"preset layers selected: "+item.preset);
 }
 assert.equal(results.invalid,true);
 console.log("PASS local SFX browser renderer: explosion, layered footsteps/rain, laser; WAV RIFF/PCM16 stereo 44.1kHz signature and size validated.");
}finally{await browser.close();}
