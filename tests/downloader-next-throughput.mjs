import assert from "node:assert/strict";
import {createTransferMeter,receiveFile} from "../public/next-core.js";
let now=0;
const meter=createTransferMeter(()=>now);
assert.deepEqual(meter(0,800e6),{paint:true,rate:0,percent:0});
now=100;assert.equal(meter(80e6,800e6).paint,false);
now=500;assert.deepEqual(meter(400e6,800e6),{paint:true,rate:800e6,percent:50});
now=1000;assert.deepEqual(meter(800e6,800e6),{paint:true,rate:800e6,percent:100});
const mp3=Uint8Array.of(255,251,144,100,0,0,0,0,0,0,0,0);
const origin="https://next.example";
const choice={ext:"mp3",mime:"audio/mpeg",href:origin+"/api/direct-file"};
const trace=[];
await receiveFile(choice,{origin,fetcher:async(_u,opts)=>{
 assert.equal(opts.redirect,"error");
 return new Response(mp3,{headers:{"content-type":"audio/mpeg","content-length":String(mp3.length)}});
},onProgress:(n,t)=>trace.push([n,t]),onVerify:()=>trace.push("verify")});
assert.deepEqual(trace,[[12,12],"verify"]);
await assert.rejects(receiveFile(choice,{origin,
 fetcher:async()=>new Response(mp3,{headers:{"content-type":"audio/mpeg","content-length":"13"}}),
 onVerify:()=>assert.fail("truncated transfer must never enter completion")
}),/terpotong/);
console.log("PASS actual bytes/sec, true transfer stage, fast UI coalescing, truncated file never completes");
