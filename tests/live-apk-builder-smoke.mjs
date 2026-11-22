import assert from "node:assert/strict";
import { deflateSync } from "node:zlib";

const origin=process.env.ARYANZZ_ORIGIN||"https://aryanzz-donwloader.aryanz.workers.dev";
const sleep=n=>new Promise(resolve=>setTimeout(resolve,n));

function crc(buf){
 let v=0xffffffff;
 for(const byte of buf){
  v^=byte;
  for(let j=0;j<8;j++)v=(v>>>1)^((v&1)?0xedb88320:0);
 }
 return (v^0xffffffff)>>>0;
}
function pngChunk(name,data){
 const t=Buffer.from(name,"ascii"),s=Buffer.alloc(4),c=Buffer.alloc(4);
 s.writeUInt32BE(data.length);c.writeUInt32BE(crc(Buffer.concat([t,data])));
 return Buffer.concat([s,t,data,c]);
}
function testIcon(){
 const w=32,h=32,ihdr=Buffer.alloc(13),pixels=Buffer.alloc(h*(1+w*4));
 ihdr.writeUInt32BE(w,0);ihdr.writeUInt32BE(h,4);ihdr[8]=8;ihdr[9]=6;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const at=y*(1+w*4)+1+x*4;
  pixels[at]=90;pixels[at+1]=125;pixels[at+2]=226;pixels[at+3]=255;
 }
 return Buffer.concat([
  Buffer.from("89504e470d0a1a0a","hex"),
  pngChunk("IHDR",ihdr),pngChunk("IDAT",deflateSync(pixels)),pngChunk("IEND",Buffer.alloc(0))
 ]).toString("base64");
}

const configResponse=await fetch(origin+"/api/apk-builder/config",{signal:AbortSignal.timeout(12000)});
assert.equal(configResponse.status,200,"APK config endpoint");
const config=await configResponse.json();
assert.equal(config.enabled,true,"Worker must see the live Android SDK compiler");

const payload={
 language:"html",source:'<!doctype html><html lang="id"><meta name="viewport" content="width=device-width,initial-scale=1"><body><h1>ARYANZZ APK Smoke</h1></body></html>',
 appName:"Tes ARYANZZ",packageName:"app.aryanzz.smoketest",versionName:"1.0.0",versionCode:1,minSdk:23,internet:false,iconBase64:testIcon()
};
const started=await fetch(origin+"/api/apk-builder/build",{
 method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(payload),signal:AbortSignal.timeout(20000)
});
const start=await started.json();
assert.equal(started.status,202,"APK job accepted: "+JSON.stringify(start));
assert.match(start.jobId,/^[a-f0-9-]{36}$/);
console.log("APK build accepted",start.jobId);
let done=null;
for(let i=0;i<60;i++){
 await sleep(5000);
 const status=await fetch(origin+"/api/apk-builder/build/"+start.jobId,{signal:AbortSignal.timeout(15000)});
 const data=await status.json();
 assert.equal(status.status,200,"APK job status: "+JSON.stringify(data));
 if(data.state==="failed")throw new Error("Actual Gradle build failed: "+data.error);
 if(data.state==="completed"){done=data;break;}
}
assert.ok(done,"Actual Gradle APK build should complete within 5 minutes");
assert.equal(done.percent,100,"100% is emitted only for real APK");
assert.match(done.downloadUrl,/^\/api\/apk-builder\/download\/[a-f0-9-]{36}$/);
const file=await fetch(origin+done.downloadUrl,{signal:AbortSignal.timeout(60000)});
assert.equal(file.status,200,"APK downloadable");
assert.match(file.headers.get("content-type")||"",/android\.package-archive/);
const apk=Buffer.from(await file.arrayBuffer());
assert.ok(apk.length>1024,"APK is a substantial binary file");
assert.equal(apk.subarray(0,2).toString(),"PK","APK must be a ZIP-format Android package");
assert.ok(apk.includes(Buffer.from("AndroidManifest.xml")),"APK must have a manifest");
assert.ok(apk.includes(Buffer.from("classes.dex")),"APK must contain compiled bytecode");
console.log("PASS live APK: real Gradle-built binary",apk.length,"bytes, 100% and verified download.");
