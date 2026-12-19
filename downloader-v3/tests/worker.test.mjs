import assert from "node:assert/strict";
import test from "node:test";
import worker,{catalog} from "../worker.mjs";
const env={ASSETS:{fetch:()=>new Response("V3")}};
const get=(url,opts)=>worker.fetch(new Request("https://test.example"+url,opts),env);
test("V3 exposes a closed catalog with genuine originals, no mutable provider/proxy URL",async()=>{
 const data=await (await get("/api/v3/catalog")).json();
 assert.deepEqual(data,catalog);
 assert.deepEqual(data[0].formats.map(f=>f.label),["480p","720p","1080p"]);
 assert.equal(data[1].formats.at(-1).label,"2160p");
 assert.equal((await get("/api/v3/file?id=no-such-media")).status,404);
 assert.equal((await get("/api/v3/file?id=sintel-480p&url=https%3A%2F%2Fexample.com")).status,400);
 assert.equal((await get("/api/v3/file?id=sintel-480p&id=earthrise-720p")).status,400);
 assert.equal((await get("/api/v3/file?id=sintel-480p",{headers:{range:"bytes=5000000-"}})).status,416);
});
test("Wrong file bytes cannot result in a native attachment",async()=>{
 const old=globalThis.fetch;let requested;
 globalThis.fetch=async u=>{requested=u;return new Response(new Uint8Array(4372373));};
 try{
  const r=await get("/api/v3/file?id=sintel-480p");
  assert.equal(r.status,502);assert.equal(r.headers.get("content-disposition"),null);
  assert.equal(requested,"https://download.blender.org/durian/trailer/sintel_trailer-480p.mp4");
 }finally{globalThis.fetch=old;}
});

test("Cloudflare-compatible manual fetch never follows a non-pinned redirect",async()=>{
 const old=globalThis.fetch;let calls=0;
 globalThis.fetch=async(_url,options)=>{
  ++calls;
  assert.equal(options.redirect,"manual");
  return new Response(null,{status:302,headers:{location:"https://unlisted.example/other.mp4"}});
 };
 try{
  const r=await get("/api/v3/file?id=sintel-480p");
  assert.equal(r.status,502);
  assert.equal(calls,1);
  assert.equal(r.headers.get("content-disposition"),null);
 }finally{globalThis.fetch=old;}
});
