import assert from "node:assert/strict";
import {classifyNextMedia,inspectMedia,receiveFile} from "../public/next-core.js";
const base="https://next.test",photo="https://www.tiktok.com/@abc/photo/1234567890123456789",clip="https://www.tiktok.com/@abc/video/1234567890123456789";
const image={mime:"image/png"},video={mime:"video/mp4"},audio={mime:"audio/mpeg"};
assert.equal(classifyNextMedia({},photo,[]),"Tautan Photo Mode");
assert.equal(classifyNextMedia({},clip,[]),"Tautan video");
assert.equal(classifyNextMedia({},clip,[video,video]),"Video biasa","quality variants are not slides");
assert.equal(classifyNextMedia({contentKind:"video-slide",slides:[{type:"video",id:"X"},{type:"video",id:"X"}]},clip,[video]),"Video biasa");
assert.equal(classifyNextMedia({contentKind:"video-slide",slides:[{type:"video",id:"X"},{type:"video",id:"Y"}]},clip,[video]),"Slideshow video");
assert.equal(classifyNextMedia({},photo,[image,image]),"Slideshow foto");
assert.equal(classifyNextMedia({},photo,[image]),"Foto");
assert.equal(classifyNextMedia({isLivePhoto:true},photo,[image]),"Foto","no motion file confirmed");
assert.equal(classifyNextMedia({isLivePhoto:true},photo,[image,video]),"Foto Live");
assert.equal(classifyNextMedia({isLive:true,type:"video"},photo,[image]),"Video LIVE","a still beside a live stream isn't a motion photo");
assert.equal(classifyNextMedia({isLive:true},clip,[]),"Siaran LIVE");
assert.equal(classifyNextMedia({isLiveArchive:true},clip,[]),"Arsip LIVE");
assert.equal(classifyNextMedia({isUpcoming:true},clip,[]),"LIVE terjadwal");
assert.equal(classifyNextMedia({},clip,[audio]),"Audio");
const png=Uint8Array.from([137,80,78,71,13,10,26,10,0,0,0,13]);
const fetcher=async url=>{
 const u=new URL(url);
 if(u.pathname==="/api/platform/info")return Response.json({ok:true,canonicalUrl:photo,title:"Galeri uji"});
 if(u.pathname==="/api/image/extract")return Response.json({ok:true,images:[
 {ext:"png",downloadUrl:base+"/api/social-image-file?n=1"},
 {ext:"png",downloadUrl:base+"/api/social-image-file?n=2"},
 {ext:"png",downloadUrl:base+"/api/social-image-file?n=3"}
 ]});
 if(u.searchParams.get("n")==="3")return new Response("<body>Error</body>",{status:200,headers:{"content-type":"image/png","content-length":"18"}});
 return new Response(png,{headers:{"content-type":"image/png","content-length":String(png.length)}});
};
const r=await inspectMedia(photo,{origin:base,fetcher});
assert.equal(r.mediaLabel,"Slideshow foto");assert.equal(r.options.length,2);
assert.match(r.note,/2 dari 3/);
for(const item of r.options)assert.equal((await receiveFile(item,{origin:base,fetcher})).size,png.length);
const mp3=Uint8Array.from([255,251,144,100,0,0,0,0,0,0,0,0,0,0,0,0]);
let full=0;
const galleryWithAudio=async (url,init)=>{
 const u=new URL(url);
 if(u.pathname==="/api/platform/info")return Response.json({ok:true,canonicalUrl:photo,title:"Galeri dengan audio",formats:[
   {ext:"mp4",downloadUrl:base+"/api/social-file?n=must-not-probe"},
   {ext:"mp3",downloadUrl:"https://unexpected.example/api/social-file?n=must-not-probe"},
   {ext:"mp3",downloadUrl:base+"/api/social-file?n=audio"},
   {ext:"m4a",downloadUrl:base+"/api/social-file?n=invalid"}
 ]});
 if(u.pathname==="/api/social-file"){
   const name=u.searchParams.get("n");
   assert.notEqual(name,"must-not-probe");
   if(u.searchParams.get("probe"))return Response.json({valid:name==="audio",signature:"valid",mimeType:"audio/mpeg",totalBytes:mp3.length});
   full++;
   return new Response(mp3,{headers:{"content-type":"audio/mpeg","content-length":String(mp3.length)}});
 }
 return fetcher(url,init);
};
const gallery=await inspectMedia(photo,{origin:base,fetcher:galleryWithAudio});
assert.equal(gallery.mediaLabel,"Slideshow foto");
assert.equal(gallery.options.length,3);
assert.match(gallery.options[2].label,/Audio slideshow.*MP3/);
assert.equal(full,0);
assert.equal((await receiveFile(gallery.options[2],{origin:base,fetcher:galleryWithAudio})).size,mp3.length);
assert.equal(full,1);
const imageOnly=await inspectMedia(photo,{origin:base,kind:"video",fetcher:galleryWithAudio});
assert.equal(imageOnly.options.length,2,"video mode does not expose the soundtrack");
const soundtrackOnly=await inspectMedia(photo,{origin:base,fetcher:(url,init)=>new URL(url).pathname==="/api/image/extract"?Promise.resolve(Response.json({images:[]})):galleryWithAudio(url,init)});
assert.equal(soundtrackOnly.mediaLabel,"Tautan Photo Mode");
assert.match(soundtrackOnly.note,/Simpan foto.*Audio slideshow tersedia/);
assert.equal(soundtrackOnly.options.length,1,"audio does not count as a recovered photograph");
let cancelled=false;
const realTimeout=globalThis.setTimeout;
try{
 globalThis.setTimeout=(fn,ms,...args)=>realTimeout(fn,ms===12000?30:ms,...args);
 const choice={href:base+"/api/direct-file?url=test",mime:"video/mp4",ext:"mp4",bytes:32};
 await assert.rejects(receiveFile(choice,{origin:base,fetcher:async()=>new Response(new ReadableStream({cancel(){cancelled=true;}}),
  {headers:{"content-type":"video/mp4","content-length":"32"}})}),/Tidak ada data baru/);
 assert.equal(cancelled,true);
}finally{globalThis.setTimeout=realTimeout;}
console.log("PASS route hints, separate live/slides classes, photo preflight byte signatures, full image handoff and bounded stalled reads.");
