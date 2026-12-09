import assert from "node:assert/strict";
import { getCuratedAudioFile, searchCuratedAudio } from "../src/curated-open-audio.js";
const request=(path,init)=>new Request(new URL(path,"https://aryanzz.example"),init);
const original="https://media.xiph.org/video/derf/flac/Sintel/sintel_trailer-audio.flac";
const file="/api/open-audio/file?id=sintel-trailer-audio";
const search=async q=>searchCuratedAudio(request("/api/open-audio/search?"+new URLSearchParams({q}))).json();
for(const q of ["Sintel trailer audio","Audio trailer Resmi Sintel","Sintel — Official Trailer Audio (Blender Foundation)"]){
  const {results:[row]}=await search(q);
  assert.equal(row.id,"sintel-trailer-audio");
  assert.equal(row.content,"complete-trailer-audio");
  assert.equal(row.musicCredit,"Jan Morgenstern");
  assert.equal(row.license,"CC BY 3.0");
  assert.equal(row.attributionUrl,"https://durian.blender.org/sharing/");
  assert.equal(row.recordingUrl,original);
  assert.equal(row.downloadAuthorized,true);
  assert.equal(row.formats.length,1);
  assert.deepEqual([row.formats[0].ext,row.formats[0].bytes,row.formats[0].channels,row.formats[0].downloadUrl],["flac",4692805,2,file]);
  assert.deepEqual(row.mp3Conversion.targetBitrates,[128,192,256,320]);
  assert.equal(row.mp3Conversion.increasesSourceFidelity,false);
  assert.match(row.mp3Conversion.metadata.copyright,/Blender Foundation/);
  assert.ok(row.mp3Conversion.metadata.comment.includes(original)&&row.mp3Conversion.metadata.comment.includes("Converted to MP3")&&row.mp3Conversion.metadata.comment.includes(row.licenseUrl));
}
for(const q of ["Sintel","Sintel official soundtrack","Sintel full film audio","Jan Morgenstern","Audio Trailer","Sintel trailer podcast"])
  assert.deepEqual((await search(q)).results,[]);
assert.equal(searchCuratedAudio(request("/api/open-audio/search?q=a&q=b")).status,400);
let prohibited=0;
const noFetch=async()=>{prohibited++;throw Error("No fetch permitted");};
for(const link of [file+"&format=mp3",file+"&bitrate=320",file+"&id=sintel-trailer-audio",file+"&url=https%3A%2F%2Fexample.com","/api/open-audio/file?id=other"])
  assert.equal((await getCuratedAudioFile(request(link),{fetcher:noFetch})).status,404);
assert.equal((await getCuratedAudioFile(request(file,{method:"POST"}),{fetcher:noFetch})).status,405);
assert.equal((await getCuratedAudioFile(request(file,{headers:{"sec-fetch-site":"cross-site"}}),{fetcher:noFetch})).status,403);
assert.equal(prohibited,0);
const signature=new Uint8Array(4692805);
signature.set(new TextEncoder().encode("fLaC"));
for(const make of [
 ()=>new Response(null,{status:302,headers:{location:"https://example.com/else.flac"}}),
 ()=>new Response(null,{status:403}),()=>new Response(null,{status:206}),
 ()=>new Response("error page",{headers:{"content-type":"text/html"}}),
 ()=>new Response(signature.subarray(0,20),{headers:{"content-type":"audio/flac"}}),
 ()=>new Response(signature,{headers:{"content-type":"audio/flac"}})
]){
 let count=0;
 const response=await getCuratedAudioFile(request(file,{headers:{range:"bytes=1-3"}}),{fetcher:async(url,options)=>{
   count++;
   assert.equal(url,original);assert.equal(options.redirect,"manual");assert.equal(options.credentials,"omit");
   assert.equal(options.headers.range,undefined);
   return make();
 }});
 assert.equal(count,1);
 assert.equal(response.status,502);
 assert.equal(response.headers.get("content-disposition"),null);
 assert.equal(response.headers.get("access-control-allow-origin"),null);
}
const pending=[];
const wait=()=>new Promise(resolve=>pending.push(resolve));
const a=getCuratedAudioFile(request(file),{fetcher:wait});
const b=getCuratedAudioFile(request(file),{fetcher:wait});
assert.equal((await getCuratedAudioFile(request(file),{fetcher:noFetch})).status,503);
assert.equal(prohibited,0);
pending.forEach(resolve=>resolve(new Response(null,{status:503})));
assert.deepEqual((await Promise.all([a,b])).map(response=>response.status),[502,502]);
console.log("Curated open audio: exact rights/attribution, finite source, fail-closed bytes, and concurrency passed.");
