import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import worker from "../src/index.js";

const origin="https://aryanzz.example";
const id="aryanzz_public_domain_fixture";
const name="authorized fixture.mp3";
const source="https://archive.org/details/"+id;
const media="https://archive.org/download/"+id+"/"+encodeURIComponent(name);
const redirected="https://dn710903.ca.archive.org/0/items/"+id+"/"+encodeURIComponent(name);
const encoder=(rate)=> {
  const process=spawnSync("ffmpeg",["-nostdin","-v","error","-f","lavfi","-i","sine=frequency=440:duration=1",
    "-c:a","libmp3lame","-ar","44100","-b:a",rate+"k","-f","mp3","pipe:1"]);
  assert.equal(process.status,0,String(process.stderr));
  assert.ok(process.stdout.byteLength>1000);
  return process.stdout;
};
const audio=encoder(128);
const length=audio.byteLength;
const metadata={
  metadata:{identifier:id,title:"Authorized Fixture LibriVox",mediatype:"audio",collection:["librivoxaudio"],
    uploader:"info@librivox.org",licenseurl:"https://creativecommons.org/publicdomain/mark/1.0/"},
  files:[{name,size:String(length),source:"original",format:"MP3"}]
};

const app=readFileSync(new URL("../public/downloader.js",import.meta.url),"utf8");
const start=app.indexOf("  function mp3FramesMatchRequestedBitrate(");
const end=app.indexOf("  async function convertYoutubeAudioStreamToMp3(",start);
assert.ok(start>=0&&end>start);
const matchBitrate=runInNewContext(app.slice(start,end)+"\nmp3FramesMatchRequestedBitrate");
assert.equal(matchBitrate(audio,128),true);
assert.equal(matchBitrate(audio,320),false,"A real untouched 128 kbps MP3 must not pass as 320 kbps.");
assert.equal(matchBitrate(audio.subarray(0,100),128),false);
for(const rate of [192,256,320]){
  const data=encoder(rate);
  assert.equal(matchBitrate(data,rate),true);
  const decoded=spawnSync("ffmpeg",["-nostdin","-v","error","-i","pipe:0","-f","null","-"],{input:data});
  assert.equal(decoded.status,0,String(decoded.stderr));
}

const originalFetch=globalThis.fetch;
const calls=[];
let rejectOriginal=false, revoked=false;
globalThis.fetch=async(raw, options={})=>{
  const href=typeof raw==="string"?raw:raw.href||raw.url;
  const url=new URL(href);
  calls.push(href);
  if(url.origin==="https://archive.org"&&url.pathname==="/advancedsearch.php"){
    assert.equal(options.credentials,"omit");
    return Response.json({response:{docs:[{identifier:id}]}});
  }
  if(url.href==="https://archive.org/metadata/"+id){
    return Response.json(revoked?{...metadata,metadata:{...metadata.metadata,access_restricted:"true"}}:metadata);
  }
  if(url.href===media){
    if(rejectOriginal)return new Response("source unavailable",{status:403,headers:{"content-type":"text/plain"}});
    return new Response(null,{status:302,headers:{location:redirected}});
  }
  if(url.href===redirected){
    const range=new Headers(options.headers).get("range");
    if(range)return new Response(audio,{status:206,headers:{"content-type":"audio/mpeg",
      "content-length":String(length),"content-range":"bytes 0-"+(length-1)+"/"+length}});
    return new Response(audio,{headers:{"content-type":"audio/mpeg","content-length":String(length)}});
  }
  throw new Error("Unexpected outbound request: "+url.hostname);
};
const call=(path,init)=>worker.fetch(new Request(new URL(path,origin),init),{});
const post=(path,body)=>call(path,{
  method:"POST",headers:{"content-type":"application/json",origin},body:JSON.stringify(body)
});

try{
  const search=await post("/api/social/search",{platform:"internetarchive",query:"Authorized Fixture LibriVox",mediaType:"audio"});
  assert.equal(search.status,200,await search.clone().text());
  const searchBody=await search.json();
  assert.equal(searchBody.providerState,"eligible");
  const [result]=searchBody.results;
  assert.equal(result.url,source);
  assert.equal(result.mediaUrl,undefined,"Unchecked media URL should not be an actionable title row value.");
  assert.equal(result.downloadAuthorized,true);
  assert.equal(result.verified,false,"Open rights are not media-byte verification.");
  assert.equal(result.downloadRights,"verified-open-original");
  assert.deepEqual(calls.map(u=>new URL(u).pathname),["/advancedsearch.php","/metadata/"+id]);

  const check=await post("/api/platform/info",{url:result.url,expectedPlatform:"internetarchive",openTitleOriginal:true});
  assert.equal(check.status,200,await check.clone().text());
  const info=await check.json();
  assert.equal(info.downloadRights,"verified-open-original");
  assert.equal(info.formats[0].height,undefined);
  const download=new URL(info.formats[0].downloadUrl);
  assert.equal(download.origin,origin);
  assert.equal(download.searchParams.get("source"),source);
  assert.equal(download.searchParams.get("url"),media);
  assert.equal(download.searchParams.get("openTitleOriginal"),"1");
  assert.equal(calls.filter(url=>url.includes("/metadata/")).length,1,"Selection reuses fresh accepted archive metadata");

  const preview=new URL(download);preview.searchParams.set("probe","1");
  const response=await call(preview);
  assert.equal(response.status,200,await response.clone().text());
  assert.equal((await response.json()).valid,true);

  const file=await call(download);
  assert.equal(file.status,200);
  assert.match(file.headers.get("content-disposition"),/^attachment;/);
  assert.equal(file.headers.get("x-aryanzz-media-validation"),"signature-ok");
  assert.deepEqual(Buffer.from(await file.arrayBuffer()),audio);
  assert.equal(calls.filter(url=>url.includes("/metadata/")).length,2,"Full transfer freshly checks rights.");
  assert.equal((await post("/api/platform/info",{url:source})).status,200,"No browser marker is required to apply the rights policy.");
  const pasted=await call("/api/direct-file?"+new URLSearchParams({url:media}));
  assert.equal(pasted.status,200);
  assert.deepEqual(Buffer.from(await pasted.arrayBuffer()),audio,"Explicit authorized pasted file keeps direct download.");

  const altered=new URL(download);altered.searchParams.set("url",media.replace(encodeURIComponent(name),"unrelated.mp3"));
  altered.searchParams.delete("openTitleOriginal");
  const before=calls.length;
  assert.equal((await call(altered)).status,403);
  assert.ok(calls.slice(before).every(url=>url.includes("/metadata/")),"An unrelated media URL must not even be fetched.");
  const unmarked=new URL(download);unmarked.searchParams.delete("openTitleOriginal");
  const unrelated=new URL(unmarked);unrelated.searchParams.set("source","https://vimeo.com/12345678");
  const pinned=calls.length;
  assert.equal((await call(unrelated)).status,403);
  assert.equal(calls.length,pinned);
  revoked=true;
  assert.equal((await call(unmarked)).status,403,"An earlier positive selection never grants a full transfer after revocation.");
  assert.equal((await call("/api/direct-file?"+new URLSearchParams({url:media}))).status,403,"The generic file entry enforces the same rights.");
  revoked=false;
  rejectOriginal=true;
  const rejected=await call(download);
  assert.equal(rejected.status,502);
  assert.ok(calls.every(x=>new URL(x).hostname.endsWith("archive.org")),"Open-source route does not use a third-party fallback.");
  const limitedInit={headers:{"cf-connecting-ip":"203.0.113.40"}};
  for(let n=0;n<30;n++){
    const gate=await call(preview,limitedInit);
    assert.notEqual(gate.status,429,"The dedicated gate preserves a bounded normal allowance.");
  }
  const edgeCount=calls.length;
  assert.equal((await call(preview,limitedInit)).status,429);
  assert.equal(calls.length,edgeCount,"Limited requests do not contact Archive.");
}finally{globalThis.fetch=originalFetch;}

console.log("PASS real eligible MP3 fixture: title rights, exact-source handoff, byte-for-byte native original, and measured output bitrate guards.");
