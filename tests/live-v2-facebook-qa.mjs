import assert from "node:assert/strict";

const base=String(process.env.WORKER_URL||"https://aryanzz-donwloader.aryanz.workers.dev").replace(/\/$/,"");
const sampleUrl="https://www.facebook.com/watch/?v=1393572814172251";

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

const {response,data}=await inspect(sampleUrl);
assert.equal(response.ok,true,"Facebook public video inspection failed: "+JSON.stringify(data).slice(0,700));
assert.equal(data.ok,true,"Facebook provider returned no public media: "+JSON.stringify(data).slice(0,700));
const formats=(Array.isArray(data.formats)?data.formats:[]).filter(item=>
  item?.mode==="video"&&String(item.ext||"").toLowerCase()==="mp4"&&item.downloadUrl
);
assert.ok(formats.length>0,"Facebook did not return a downloadable MP4: "+JSON.stringify({provider:data.providerName,error:data.error,diagnostics:data.diagnostics}).slice(0,900));
const selected=formats.find(item=>item.verified===true)||formats[0];
const fileUrl=new URL(selected.downloadUrl,base);
assert.equal(fileUrl.origin,base,"Facebook download must use the same-origin verified media proxy");
fileUrl.searchParams.set("probe","1");
const probe=await fetch(fileUrl.href,{signal:AbortSignal.timeout(20000)});
const proof=await probe.json().catch(()=>({}));
assert.equal(probe.ok,true,"Facebook MP4 probe failed: "+JSON.stringify(proof).slice(0,600));
assert.equal(proof.valid,true,"Facebook response did not pass file-signature validation: "+JSON.stringify(proof).slice(0,600));
assert.equal(proof.signature,"valid","Facebook MP4 signature was not verified");
assert.equal(proof.mimeType,"video/mp4","Facebook source did not produce a valid MP4 container");
console.log(JSON.stringify({platform:"facebook",provider:data.providerName,formats:formats.length,quality:selected.label||selected.quality||selected.height||"MP4",mimeType:proof.mimeType,signature:proof.signature,bytes:proof.bytes||null}));
