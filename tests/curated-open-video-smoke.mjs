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
const busy=await getCuratedVideoFile(req(file+"1080"),{fetcher:never});
assert.equal(busy.status,503);
assert.equal(busy.headers.get("Retry-After"),"10");
assert.equal(busy.headers.get("X-ARYANZZ-Media-State"),"curated-busy");
assert.equal(called,0);
pending.forEach(resolve=>resolve(new Response(null,{status:503})));
const failures=await Promise.all([a,b]);
assert.deepEqual(failures.map(response=>response.status),[502,502]);
assert.ok(failures.every(response=>!response.headers.has("X-ARYANZZ-Media-State")));
console.log("Curated open video: exact aliases, finite originals, invalid-source rejection and concurrency bounds passed.");

const earthId="nasa-earthrise-spacecraft-window-reflection";
const earthPath="/api/open-video/file?id="+earthId+"&height=";
const earthKnown={360:[640,813907],720:[1280,2536148],1080:[1920,4792191],2160:[3840,15903698]};
for(const title of ["Earthrise in 4K — Spacecraft Window Reflection Clip","Klip Earthrise NASA","Earthrise NASA Clip"]){
  const {results:[row]}=await search(title);
  assert.equal(row.id,earthId);
  assert.equal(row.creator,"NASA’s Scientific Visualization Studio");
  assert.match(row.attribution,/Ernie Wright.*No NASA endorsement/);
  assert.equal(row.sourceUrl,"https://svs.gsfc.nasa.gov/4593/");
  assert.equal(row.licenseUrl,"https://svs.gsfc.nasa.gov/help/");
  assert.equal(row.durationSeconds,20.033333);
  assert.deepEqual(row.formats.map(format=>format.height),[360,720,1080,2160]);
  for(const format of row.formats){
    assert.equal(format.videoCodec,"h264");
    assert.equal(format.audioCodec,null);
    assert.equal(format.audioChannels,0);
    assert.equal(format.downloadUrl,earthPath+format.height);
    assert.equal(format.url,undefined);
    assert.deepEqual([format.width,format.bytes],earthKnown[format.height]);
    assert.match(format.sha256,/^[a-f0-9]{64}$/);
  }
}
for(const title of ["Earthrise","Earthrise full movie","Earthrise NASA clip 180p","Earthrise window reflection clip 8K"])
  assert.deepEqual((await search(title)).results,[]);
for(const height of ["180","480","4320","2160&url=https://other.test/"])
  assert.equal((await getCuratedVideoFile(req(earthPath+height),{fetcher:never})).status,404);
assert.equal((await getCuratedVideoFile(req(earthPath+"2160",{headers:{"sec-fetch-site":"cross-site"}}),{fetcher:never})).status,403);
assert.equal(called,0);
// Curated NASA files must use the new official asset origin directly, and
// any redirect or substituted payload is still rejected without serving bytes.
for(const height of Object.keys(earthKnown)){
 const nasaCall=await getCuratedVideoFile(req(earthPath+height),{fetcher:async(url,options)=>{
  assert.equal(url,"https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a004100/a004129/refl_"+height+"p30.mp4");
  assert.equal(options.redirect,"manual");
  return new Response(null,{status:302,headers:{location:"https://other.test/substitute.mp4"}});
 }});
 assert.equal(nasaCall.status,502);
 assert.equal(nasaCall.headers.get("x-aryanzz-media-verification"),null);
 assert.equal(nasaCall.headers.get("content-disposition"),null);
}
console.log("Earthrise: exact clip aliases, silent originals, finite qualities and existing transport fences passed.");
