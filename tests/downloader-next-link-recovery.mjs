import assert from "node:assert/strict";
import {inspectMedia,receiveFile,pastedLinks} from "../public/next-core.js";
const origin="https://next.example",short="https://vt.tiktok.com/ZSG8EUDAW/",post="https://www.tiktok.com/@fixture/video/7717377771890101512";
const file=origin+"/api/social-file?m=fixture";
assert.deepEqual(pastedLinks("Bagikan: "+short+"\n"+post+"\n"+short),[short,post]);
let calls=[];
const use=fn=>async(u,opts)=>{const url=new URL(u);assert.equal(url.origin,origin);calls.push({url,body:opts.body?JSON.parse(opts.body):null});return fn(url,opts)};
const response=(data,status=200)=>Response.json(data,{status});
const mp4=Uint8Array.from([0,0,0,24,102,116,121,112,109,112,52,50]);
let result=await inspectMedia(short,{origin,fetcher:use((url,opts)=>{
 if(url.pathname==="/api/social-file")return response({ok:true,valid:true,signature:"valid",mimeType:"video/mp4",bytes:mp4.length});
 if(JSON.parse(opts.body).fast)return response({ok:false,error:"Timeout",canonicalUrl:post},502);
 return response({ok:true,title:"Fixture",canonicalUrl:post,formats:[{ext:"mp4",height:480,downloadUrl:file},{ext:"mp4",height:1080,downloadUrl:"https://outside.example/api/social-file"}]});
})});
assert.equal(result.options.length,1);assert.equal(result.options[0].height,480);assert.equal(calls[1].body.url,post);assert.equal(calls[1].body.fast,false);
calls=[];
result=await inspectMedia(short,{origin,fetcher:use(()=>response({ok:false,error:"Postingan privat",canonicalUrl:post},403))});
assert.equal(calls.length,1);assert.equal(result.options.length,0);assert.match(result.note,/privat/);
const insta="https://www.instagram.com/reel/VALID123/";
const badFile=origin+"/api/social-file?m=expired";
const probeOK={valid:true,signature:"valid",mimeType:"video/mp4",totalBytes:mp4.length};
calls=[];
result=await inspectMedia(insta,{origin,kind:"video",fetcher:use((url,opts)=>{
 if(url.pathname==="/api/social-file")return url.searchParams.get("m")==="expired"?response({valid:false},502):response(probeOK);
 return JSON.parse(opts.body).fast
   ?response({ok:true,canonicalUrl:insta,formats:[{ext:"mp4",height:720,downloadUrl:badFile}]})
   :response({ok:true,canonicalUrl:insta,formats:[{ext:"mp4",height:720,downloadUrl:file}]});
})});
assert.deepEqual(calls.filter(x=>x.body).map(x=>x.body.fast),[true,false]);
assert.equal(result.options[0].href,file);
calls=[];
result=await inspectMedia(post,{origin,kind:"video",fetcher:use((url,opts)=>{
 if(url.pathname==="/api/social-file")return response(probeOK);
 const b=JSON.parse(opts.body);
 if(b.fast)return response({ok:true,title:"Metadata only",canonicalUrl:post,formats:[]});
 assert.notEqual(b.verifyTikTokAlternates,true);
 return response({ok:true,canonicalUrl:post,formats:[{ext:"mp4",height:480,downloadUrl:file}]});
})});
assert.equal(result.options.length,1);
assert.deepEqual(calls.filter(x=>x.body).map(x=>x.body.fast),[true,false]);
calls=[];
result=await inspectMedia(insta,{origin,fetcher:use((url,opts)=>{
 assert.equal(url.pathname,"/api/platform/info");
 return response({ok:true,canonicalUrl:JSON.parse(opts.body).fast?insta:insta.replace("VALID123","OTHER123"),formats:JSON.parse(opts.body).fast?[]:[{ext:"mp4",height:720,downloadUrl:file}]});
})});
assert.equal(result.options.length,0,"do not use another post's file");
calls=[];
result=await inspectMedia(post,{origin,fetcher:use((url,opts)=>{
 const b=JSON.parse(opts.body);
 assert.notEqual(b.verifyTikTokAlternates,true,"respect a provider 429");
 return b.fast?response({ok:true,canonicalUrl:post,formats:[]}):response({error:"Rate limit"},429);
})});
assert.equal(result.options.length,0);assert.equal(calls.length,2);assert.match(result.note,/membatasi permintaan/);
const photo="https://www.tiktok.com/@purrasx/photo/7713588415211638036";
calls=[];
result=await inspectMedia(photo,{origin,fetcher:use(url=>url.pathname==="/api/image/extract"?response({ok:false,code:"PROVIDER_TEMPORARILY_UNAVAILABLE",error:"Sumber sedang dibatasi"},503):response({ok:true,canonicalUrl:photo,embedUrl:"https://www.tiktok.com/player/v1/7713588415211638036"}))});
assert.equal(result.options.length,0);assert.match(result.note,/Simpan foto/);
assert.equal(result.embed,"https://www.tiktok.com/player/v1/7713588415211638036?controls=1&autoplay=0");
calls=[];
const png=Uint8Array.from([137,80,78,71,13,10,26,10,0,0,0,13]);
const direct="https://licensed-fixture.example/owned.png?signature=public";
const f=use(url=>{assert.equal(url.pathname,"/api/image/file");assert.equal(url.searchParams.get("url"),direct);
 return new Response(png,{headers:{"content-type":"image/png","content-length":String(png.length)}});});
result=await inspectMedia(direct,{origin,fetcher:f});assert.equal(result.options[0].ext,"png");
assert.deepEqual(new Uint8Array(await (await receiveFile(result.options[0],{origin,fetcher:f})).arrayBuffer()),png);
result=await inspectMedia(direct,{origin,fetcher:use(()=>new Response("<html>",{headers:{"content-type":"text/html"}}))});
assert.equal(result.options.length,0);
const wave=Uint8Array.from([82,73,70,70,24,0,0,0,87,65,86,69,1,2,3,4]);
result=await inspectMedia("https://licensed-fixture.example/owned.wav",{origin,fetcher:use(()=>new Response(wave,{headers:{"content-type":"audio/x-wav","content-length":String(wave.length)}}))});
assert.equal(result.options[0].ext,"wav");
const commons="https://upload.wikimedia.org/wikipedia/commons/4/47/PNG_transparency_demonstration_1.png";
const publicFile=async(url,opts)=>{
 assert.equal(new URL(url).href,commons);assert.equal(opts.credentials,"omit");
 return new Response(png,{headers:{"content-type":"image/png","content-length":String(png.length)}});
};
result=await inspectMedia(commons,{origin,fetcher:publicFile});
assert.equal(result.options[0].ext,"png");
assert.equal((await receiveFile(result.options[0],{origin,fetcher:publicFile})).size,png.length);
await assert.rejects(receiveFile({...result.options[0],href:commons.replace(".org",".org.invalid")},{origin,fetcher:publicFile}),/tidak sah/);
console.log("PASS TikTok canonical retry, denied no retry, official preview-only, PNG/WAV, no HTML as media or third-party file URL.");
