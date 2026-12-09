import assert from "node:assert/strict";
import { getCuratedVideoFile, searchCuratedVideos } from "../src/curated-open-video.js";

const origin="https://aryanzz.example";
const file="/api/open-video/file?id=sintel-official-trailer&height=";
const req=(url,init)=>new Request(new URL(url,origin),init);
const search=async q=>searchCuratedVideos(req("/api/open-video/search?"+new URLSearchParams({q}))).json();
const known={480:[854,4372373],720:[1280,7608204],1080:[1920,14621544]};
for(const title of ["Sintel official trailer","TraILer Resmi Sintel","Sintel — Official Trailer (Blender Foundation)"]){
  const {results:[row]}=await search(title);
  assert.equal(row.id,"sintel-official-trailer");
  assert.equal(row.title,"Sintel — Official Trailer (Blender Foundation)");
  assert.equal(row.creator,"Blender Foundation");
  assert.equal(row.license,"CC BY 3.0");
  assert.equal(row.attributionUrl,"https://durian.blender.org/sharing/");
  assert.equal(row.originalOnly,true);
  assert.equal(row.downloadAuthorized,true);
  assert.deepEqual(row.formats.map(item=>item.height),[480,720,1080]);
  for(const item of row.formats){
    assert.equal(item.ext,"mp4");
    assert.equal(item.mimeType,"video/mp4");
    assert.equal(item.downloadUrl,file+item.height);
    assert.equal(item.url,undefined);
    assert.equal(item.audioChannels,2);
    assert.deepEqual([item.width,item.bytes],known[item.height]);
    assert.match(item.sha256,/^[a-f0-9]{64}$/);
  }
}
for(const title of ["Sintel","Official trailer","Sintel full movie","Sintel trailer 8K","Sintel soundtrack","Blender"])
  assert.deepEqual((await search(title)).results,[]);
assert.equal(searchCuratedVideos(req("/api/open-video/search?q=Sintel+trailer&q=anything")).status,400);

let called=0;
const never=async()=>{called++;throw new Error("Unexpected fetch");};
for(const url of [
 file+"360",file+"1440",file+"0480",file+"1080.0",file+"toString",
 file+"480&url=https%3A%2F%2Fexample.com",file+"480&height=480",
 "/api/open-video/file?id=other&height=1080"
])
  assert.equal((await getCuratedVideoFile(req(url),{fetcher:never})).status,404);
assert.equal((await getCuratedVideoFile(req(file+"480",{method:"POST"}),{fetcher:never})).status,405);
assert.equal((await getCuratedVideoFile(req(file+"480",{headers:{"sec-fetch-site":"cross-site"}}),{fetcher:never})).status,403);
assert.equal(called,0);
const source="https://download.blender.org/durian/trailer/sintel_trailer-480p.mp4";
const signature=new Uint8Array(known[480][1]);signature.set(new TextEncoder().encode("1234ftyp"));
const scenarios=[
 ()=>new Response(null,{status:302,headers:{location:"https://example.com/asset.mp4"}}),
 ()=>new Response(null,{status:403}),
 ()=>new Response(new Uint8Array(128),{status:206,headers:{"content-type":"video/mp4","content-range":"bytes 0-127/4372373"}}),
 ()=>new Response("Wrong content",{headers:{"content-type":"text/html"}}),
 ()=>new Response(signature.subarray(0,16),{headers:{"content-type":"video/mp4"}}),
 ()=>new Response(signature,{headers:{"content-type":"video/mp4"}})
];
for(const makeResponse of scenarios){
  let count=0;
  const refused=await getCuratedVideoFile(req(file+"480",{headers:{range:"bytes=1-3"}}),{fetcher:async(url,options)=>{
    count++;
    assert.equal(url,source);
    assert.equal(options.redirect,"manual");
    assert.equal(options.credentials,"omit");
    assert.equal(options.headers.range,undefined);
    return makeResponse();
  }});
  assert.equal(count,1);
  assert.equal(refused.status,502);
  assert.equal(refused.headers.get("content-disposition"),null);
  assert.equal(refused.headers.get("access-control-allow-origin"),null);
}
// Cover isolate pressure without contacting an external provider.
const pending=[];
const wait=()=>new Promise(resolve=>pending.push(resolve));
const a=getCuratedVideoFile(req(file+"480"),{fetcher:wait});
const b=getCuratedVideoFile(req(file+"720"),{fetcher:wait});
assert.equal((await getCuratedVideoFile(req(file+"1080"),{fetcher:never})).status,503);
assert.equal(called,0);
pending.forEach(resolve=>resolve(new Response(null,{status:503})));
assert.deepEqual((await Promise.all([a,b])).map(response=>response.status),[502,502]);
console.log("Curated open video: exact aliases, finite originals, invalid-source rejection and concurrency bounds passed.");
