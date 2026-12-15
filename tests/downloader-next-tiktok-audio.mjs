import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const moduleText=await readFile(new URL("../public/next-core.js",import.meta.url),"utf8");
const {mp4AudioVideoTracks,receiveFile}=await import("data:text/javascript;base64,"+Buffer.from(moduleText).toString("base64"));
function box(type,...chunks){
  const body=Buffer.concat(chunks),head=Buffer.alloc(8);
  head.writeUInt32BE(body.length+8);head.write(type,4,"ascii");
  return Buffer.concat([head,body]);
}
function trak(t){return box("trak",box("mdia",box("hdlr",Buffer.alloc(8),Buffer.from(t))));}
const header=box("ftyp",Buffer.from("isom"),Buffer.alloc(4));
const av=Buffer.concat([header,box("moov",trak("vide"),trak("soun"))]);
const mute=Buffer.concat([header,box("moov",trak("vide")),box("mdat",Buffer.from("soun"))]);
const bad=Buffer.concat([av,Buffer.from([0,0,0,16,109,100,97,116])]);
assert.deepEqual(mp4AudioVideoTracks(av),{audio:true,video:true});
assert.deepEqual(mp4AudioVideoTracks(mute),{audio:false,video:true});
assert.deepEqual(mp4AudioVideoTracks(bad),{audio:false,video:false});
const origin="https://downloader.example";
const choice={href:origin+"/api/social-file",ext:"mp4",mime:"video/mp4",requiresAudio:true};
const tryReceive=(data,opts=choice)=>receiveFile(opts,{origin,fetcher:async()=>new Response(data,{headers:{"Content-Type":"video/mp4","Content-Length":String(data.length)}})});
assert.equal((await tryReceive(av)).size,av.length);
await assert.rejects(tryReceive(mute),/trek video dan audio/);
await assert.rejects(tryReceive(bad),/trek video dan audio/);
assert.equal((await tryReceive(mute,{...choice,requiresAudio:false})).size,mute.length);
console.log("TikTok MP4 audio/video validation: 7 checks passed");
