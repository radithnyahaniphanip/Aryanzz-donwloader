import assert from "node:assert/strict";
import worker from "../src/index.js";

const originalFetch=globalThis.fetch;
const calls=[];
const videoBytes=Uint8Array.from([0,0,0,24,102,116,121,112,105,115,111,109,0,0,2,0,105,115,111,109,105,115,111,50]);
const methods=[
  {method:"tiktok.savetik",group:"tiktok",inputType:"url",enabled:true},
  {method:"tiktok.snaptik",group:"tiktok",inputType:"url",enabled:true},
  {method:"instagram.direct",group:"instagram",inputType:"url",enabled:true},
  {method:"instagram.indown",group:"instagram",inputType:"url",enabled:true},
  {method:"instagram.snapinsta",group:"instagram",inputType:"url",enabled:true}
];
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{"content-type":"application/json"}});
const env={SCRAPR_BRIDGE_URL:"https://bridge.example",SCRAPR_BRIDGE_TOKEN:"x".repeat(40)};

globalThis.fetch=async(input,init={})=>{
  const url=new URL(typeof input==="string"?input:input instanceof URL?input.href:input.url);
  if(url.hostname==="bridge.example"&&url.pathname==="/catalog")return json({ok:true,methods});
  if(url.hostname==="bridge.example"&&url.pathname==="/resolve"){
    const body=JSON.parse(init.body||"{}");
    calls.push(body.method);
    const valid=body.method==="tiktok.snaptik"||body.method==="instagram.snapinsta";
    const host=valid?"cdn.example":"expired.example";
    const name=body.method.replace(".","-");
    return json({ok:true,title:"Verified public post",downloads:[{url:"https://"+host+"/"+name+".mp4",type:"video",quality:"720p"}]});
  }
  if(url.hostname==="expired.example")return new Response("Not Found",{status:404,headers:{"content-type":"text/plain"}});
  if(url.hostname==="cdn.example")return new Response(videoBytes,{status:206,headers:{
    "content-type":"video/mp4","content-length":String(videoBytes.byteLength),
    "content-range":"bytes 0-"+(videoBytes.byteLength-1)+"/"+videoBytes.byteLength,"accept-ranges":"bytes"
  }});
  if(url.hostname==="btch-downloader-api-green.vercel.app")return json({ok:false,error:"fallback unavailable"},404);
  throw new Error("Unexpected mocked fetch: "+url.href);
};

try{
  const cases=[
    {platform:"tiktok",url:"https://www.tiktok.com/@demo/video/1234567890123456789",expected:"tiktok",provider:"@coflyn/scrapr",extractor:"tiktok.snaptik",visited:["tiktok.savetik","tiktok.snaptik"]},
    {platform:"instagram",url:"https://www.instagram.com/reel/ABC12345678/",expected:"instagram",provider:"@coflyn/scrapr",extractor:"instagram.snapinsta",visited:["instagram.direct","instagram.indown","instagram.snapinsta"]}
  ];
  for(const item of cases){
    const response=await worker.fetch(new Request("https://aryanzz.example/api/platform/info",{
      method:"POST",headers:{"content-type":"application/json","cf-connecting-ip":item.platform==="tiktok"?"192.0.2.210":"192.0.2.211"},
      body:JSON.stringify({url:item.url,expectedPlatform:item.expected})
    }),env);
    assert.equal(response.status,200,item.platform+" should return a verified public file");
    const data=await response.json();
    assert.equal(data.providerName,item.provider);
    assert.equal(data.extractor,item.extractor);
    assert.equal(data.formats.length,1,"stale candidates must be removed");
    assert.equal(data.formats[0].verified,true);
    assert.equal(data.formats[0].providerVerified,true);
    assert.equal(data.formats[0].mimeType,"video/mp4");
    assert.equal(data.formats[0].ext,"mp4");
    assert.equal(data.directDownloadAvailable,true);
    for(const method of item.visited)assert.ok(calls.includes(method),"expected fallback method "+method+" to be attempted");
  }
  console.log("Verified social provider fallback passed: stale 404 candidates are rejected, subsequent TikTok/Instagram extractors are tried, and only real MP4 signatures are returned.");
}finally{
  globalThis.fetch=originalFetch;
}
