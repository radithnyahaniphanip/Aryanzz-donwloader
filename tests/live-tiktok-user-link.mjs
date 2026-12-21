import assert from "node:assert/strict";

const base=String(process.env.WORKER_URL||"https://aryanzz-donwloader.aryanz.workers.dev").replace(/\/$/,"");
const userLink="https://vt.tiktok.com/ZSpWr1b8a/";
const publicSample="https://www.tiktok.com/@mk.looksmaxxing/video/7496184960873680150";

async function inspect(url){
  const response=await fetch(base+"/api/platform/info",{
    method:"POST",
    headers:{"content-type":"application/json","accept":"application/json"},
    body:JSON.stringify({url,fast:false}),
    signal:AbortSignal.timeout(30000)
  });
  const data=await response.json().catch(()=>({}));
  return {response,data};
}

const user=await inspect(userLink);
const userFormats=(Array.isArray(user.data.formats)?user.data.formats:[]).filter(item=>item?.mode==="video"&&item?.downloadUrl);
const sample=await inspect(publicSample);
assert.equal(sample.response.ok,true,"Public TikTok sample inspection failed: "+JSON.stringify(sample.data).slice(0,700));
assert.equal(sample.data.ok,true,"TikTok provider did not return downloadable media: "+JSON.stringify(sample.data).slice(0,900));
const formats=(Array.isArray(sample.data.formats)?sample.data.formats:[]).filter(item=>
  item?.mode==="video"&&String(item.ext||"").toLowerCase()==="mp4"&&item.downloadUrl
);
assert.ok(formats.length>0,"TikTok public sample has no downloadable MP4: "+JSON.stringify({provider:sample.data.providerName,error:sample.data.error,diagnostics:sample.data.diagnostics}).slice(0,900));
const selected=formats.find(item=>item.verified===true)||formats[0];
const fileUrl=new URL(selected.downloadUrl,base);
assert.equal(fileUrl.origin,base,"TikTok download must use the same-origin verified media proxy");
fileUrl.searchParams.set("probe","1");
const probe=await fetch(fileUrl.href,{signal:AbortSignal.timeout(20000)});
const proof=await probe.json().catch(()=>({}));
assert.equal(probe.ok,true,"TikTok MP4 probe failed: "+JSON.stringify(proof).slice(0,600));
assert.equal(proof.valid,true,"TikTok MP4 did not pass file-signature validation: "+JSON.stringify(proof).slice(0,600));
assert.equal(proof.signature,"valid","TikTok MP4 signature was not verified");
assert.equal(proof.mimeType,"video/mp4","TikTok source did not produce a valid MP4 container");
console.log(JSON.stringify({platform:"tiktok",userLink:{ok:user.response.ok,provider:user.data.providerName,formats:userFormats.length},sample:{provider:sample.data.providerName,formats:formats.length,quality:selected.label||selected.quality||selected.height||"MP4",mimeType:proof.mimeType,signature:proof.signature,bytes:proof.bytes||null}}));
