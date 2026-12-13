import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {chromium} from "playwright";
const engine=readFileSync(new URL("../public/ai-vfx-engine.js",import.meta.url),"utf8");
const browser=await chromium.launch({channel:"chrome"});
try{
 const page=await browser.newPage();
 await page.setContent("<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'>");
 await page.addScriptTag({content:engine});
 const result=await page.evaluate(async()=>{
  const api=window.ARYANZZVfxEngine;
  if(!api||!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream)throw Error("MediaRecorder canvas capture unavailable");
  const cases=[
   ["Buat VFX hologram 1 detik 9:16","hologram"],
   ["Buat efek visual petir 1 detik 16:9","lightning"],
   ["Buat VFX glitch digital 1 detik","glitch"],
   ["Buat VFX hologram dan petir 1 detik","hologram+lightning"]
  ];
  const outputs=[];
  for(const [prompt,expected] of cases){
   const clip=await api.generate(prompt,{duration:1,width:320,height:568,fps:24});
   const bytes=new Uint8Array(await clip.blob.slice(0,16).arrayBuffer());
   const signature=Array.from(bytes.slice(0,4),x=>x.toString(16).padStart(2,"0")).join("");
   const mp4Brand=String.fromCharCode(...bytes.slice(4,8));
   outputs.push({
    preset:clip.effect,format:clip.format,mime:clip.mimeType,size:clip.sizeBytes,
    duration:clip.duration,width:clip.width,height:clip.height,fps:clip.fps,
    hasAudio:clip.hasAudio,signature,mp4Brand,verification:clip.verification,
    expected:clip.effect===expected
   });
   api.dispose(clip.url);
  }
  let invalid=false;try{await api.generate(" ");}catch{invalid=true;}
  return {outputs,invalid};
 });
 assert.equal(result.outputs.length,4);
 for(const item of result.outputs){
  assert.ok(item.size>1024,"video must contain encoded media data");
  assert.ok(["webm","mp4"].includes(item.format));
  assert.ok(/^video\/(webm|mp4)/.test(item.mime));
  assert.ok(item.expected,"expected VFX preset, got "+item.preset);
  assert.equal(item.hasAudio,false);
  assert.equal(item.verification,"container-signature");
  assert.ok(item.signature==="1a45dfa3"||item.mp4Brand==="ftyp","container signature is valid: "+JSON.stringify(item));
  assert.equal(item.width,320);assert.equal(item.height,568);assert.equal(item.fps,24);
 }
 assert.equal(result.invalid,true);
 console.log("PASS local VFX browser renderer: hologram, lightning, glitch and layered hologram+lightning; real MediaRecorder clip, container signature, dimensions, silent output and URL cleanup.");
}finally{await browser.close();}
