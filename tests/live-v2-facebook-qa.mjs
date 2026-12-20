import assert from "node:assert/strict";

const base=(process.env.WORKER_URL||"https://aryanzz-donwloader.aryanz.workers.dev").replace(/\/$/,"");
const queries=["video lucu Indonesia","viral video Indonesia"];
const diagnostics=[];
const candidates=[];
for(const query of queries){
  const response=await fetch(base+"/api/social/search",{
    method:"POST",headers:{"content-type":"application/json","accept":"application/json"},
    body:JSON.stringify({platform:"facebook",query,mediaType:"video"}),
    cache:"no-store",signal:AbortSignal.timeout(60000)
  });
  const data=await response.json().catch(()=>({}));
  const results=Array.isArray(data.results)?data.results:[];
  diagnostics.push({query,status:response.status,ok:data.ok===true,count:results.length,providerDiagnostics:data.providerDiagnostics||null});
  for(const item of results){
    if(item?.platform!=="facebook"||typeof item.url!=="string")continue;
    try{
      const url=new URL(item.url);
      if(url.protocol==="https:"&&["facebook.com","fb.watch"].some(domain=>url.hostname===domain||url.hostname.endsWith("."+domain)))candidates.push(item);
    }catch{}
  }
}
const unique=[...new Map(candidates.map(item=>[item.url,item])).values()].slice(0,5);
assert.ok(unique.length>0,"Facebook title search returned no public Facebook video links: "+JSON.stringify(diagnostics));
let verified=null;
for(const item of unique){
  for(const fast of [true,false]){
    try{
      const response=await fetch(base+"/api/platform/info",{
        method:"POST",headers:{"content-type":"application/json","accept":"application/json"},
        body:JSON.stringify({url:item.url,expectedPlatform:"facebook",fast}),
        cache:"no-store",signal:AbortSignal.timeout(fast?22000:35000)
      });
      const info=await response.json().catch(()=>({}));
      const formats=Array.isArray(info.formats)?info.formats:[];
      const video=formats.filter(format=>format?.mode==="video"&&format?.downloadUrl);
      for(const format of video.slice(0,4)){
        try{
          const download=new URL(format.downloadUrl);
          if(download.origin!==base||download.pathname!=="/api/social-file")continue;
          download.searchParams.set("probe","1");
          const probe=await fetch(download.href,{cache:"no-store",signal:AbortSignal.timeout(18000)});
          const proof=await probe.json().catch(()=>({}));
          const valid=probe.ok&&proof.valid===true&&String(proof.mimeType||"").startsWith("video/");
          if(valid){
            verified={title:String(info.title||item.title||"Facebook video").slice(0,140),url:item.url,
              provider:info.providerName||info.provider||null,format:format.label||format.ext||"video",
              mimeType:proof.mimeType,bytes:proof.bytes||proof.contentLength||null,probeStatus:probe.status};
            break;
          }
        }catch{}
      }
      if(verified)break;
      diagnostics.push({candidate:item.url,httpStatus:response.status,ok:info.ok===true,formatCount:formats.length,
        error:String(info.error||"No verified public MP4 format").slice(0,180)});
    }catch(error){diagnostics.push({candidate:item.url,error:String(error?.message||error).slice(0,180)})}
  }
  if(verified)break;
}
console.log("FACEBOOK_LIVE_DIAGNOSTICS",JSON.stringify(diagnostics));
console.log("FACEBOOK_VERIFIED_MP4",JSON.stringify(verified));
assert.ok(verified,"No Facebook public video candidate returned a byte-verified MP4 through the ARYANZZ Worker.");
console.log("ARYANZZ live Facebook title search, link extraction and MP4 signature verification passed.");
