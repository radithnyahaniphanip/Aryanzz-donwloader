import assert from "node:assert/strict";
import worker from "../src/index.js";

const endpoint="https://aryanzz.example/api/direct-file?url="+encodeURIComponent("https://cdn.example/video.mp4");
const originalFetch=globalThis.fetch;
const expected=new Uint8Array([23,24,25,26]);
try {
  for(const advertised of [undefined,"none","bytes"]){
    globalThis.fetch=async(_url,init)=>{
      assert.equal(new Headers(init.headers).get("range"),"bytes=23-26");
      const headers=new Headers({"content-type":"video/mp4","content-range":"bytes 23-26/40","content-length":"4"});
      if(advertised!==undefined)headers.set("accept-ranges",advertised);
      return new Response(expected,{status:206,headers});
    };
    const result=await worker.fetch(new Request(endpoint,{headers:{range:"bytes=23-26"}}),{});
    assert.equal(result.status,206);
    assert.equal(result.headers.get("accept-ranges"),"bytes");
    assert.equal(result.headers.get("content-range"),"bytes 23-26/40");
    assert.match(result.headers.get("content-disposition"),/^attachment;/);
    assert.deepEqual(new Uint8Array(await result.arrayBuffer()),expected);
  }

  globalThis.fetch=async()=>new Response(expected,{headers:{"content-type":"video/mp4","content-length":"4"}});
  const plain=await worker.fetch(new Request(endpoint),{});
  assert.equal(plain.status,200);
  assert.equal(plain.headers.get("accept-ranges"),"none");
  await plain.arrayBuffer();

  globalThis.fetch=async()=>new Response(expected,{headers:{"content-type":"application/octet-stream","content-length":"4"}});
  const preview=await worker.fetch(new Request(endpoint+"&preview=1"),{});
  assert.equal(preview.status,200);
  assert.equal(preview.headers.get("content-type"),"video/mp4");
  assert.equal(preview.headers.get("x-content-type-options"),"nosniff");
  assert.match(preview.headers.get("content-disposition"),/^inline;/);
  assert.deepEqual(new Uint8Array(await preview.arrayBuffer()),expected);

  globalThis.fetch=async()=>new Response("<html>not a video</html>",{headers:{"content-type":"text/html"}});
  const badPreview=await worker.fetch(new Request(endpoint+"&preview=1"),{});
  assert.equal(badPreview.status,422);
  assert.equal(badPreview.headers.get("content-disposition"),null);

  globalThis.fetch=async()=>new Response(expected,{status:206,headers:{"content-type":"video/mp4","content-range":"bytes 22-25/40","content-length":"4"}});
  const invalid=await worker.fetch(new Request(endpoint,{headers:{range:"bytes=23-26"}}),{});
  assert.equal(invalid.status,502);
  assert.equal(invalid.headers.get("content-disposition"),null);
  assert.equal((await invalid.json()).code,"DIRECT_MEDIA_INVALID_RANGE");
  console.log("PASS valid partial responses advertise resumability; full and invalid responses do not invent it.");
} finally { globalThis.fetch=originalFetch; }
