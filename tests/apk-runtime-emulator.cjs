"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {execFileSync}=require("node:child_process"),{deflateSync}=require("node:zlib");
const {compileDirectWebview,available,containsMainActivity,dexFiles}=require("../integrations/apk-builder/direct-webview.cjs");
function cmd(bin,args=[],timeout=60000){return execFileSync(bin,args,{encoding:"utf8",timeout,stdio:["ignore","pipe","pipe"],maxBuffer:20*1024*1024}).trim()}
function crc(buf){let v=0xffffffff;for(const b of buf){v^=b;for(let j=0;j<8;j++)v=(v>>>1)^((v&1)?0xedb88320:0)}return(v^0xffffffff)>>>0}
function chunk(name,buf){const h=Buffer.from(name),size=Buffer.alloc(4),sum=Buffer.alloc(4);size.writeUInt32BE(buf.length);sum.writeUInt32BE(crc(Buffer.concat([h,buf])));return Buffer.concat([size,h,buf,sum])}
function icon(){
 const w=32,h=32,head=Buffer.alloc(13),pixels=Buffer.alloc(h*(1+4*w));
 head.writeUInt32BE(w,0);head.writeUInt32BE(h,4);head[8]=8;head[9]=6;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const at=y*(1+4*w)+1+4*x;
  pixels[at]=35;pixels[at+1]=110;pixels[at+2]=210;pixels[at+3]=255;
 }
 return Buffer.concat([Buffer.from("89504e470d0a1a0a","hex"),chunk("IHDR",head),chunk("IDAT",deflateSync(pixels)),chunk("IEND",Buffer.alloc(0))]);
}
(async()=>{
 assert.ok(available(),"Android tools, precompiled DEX, signer and debug keystore must be available");
 assert.ok(containsMainActivity(),"Compiled DEX must contain MainActivity, otherwise app crashes at launch");
 console.log("Runtime DEX files:",dexFiles().join(", "));
 const job=await fs.promises.mkdtemp(path.join(os.tmpdir(),"aryanzz-runtime-"));
 try{
  const appId="app.aryanzz.runtimeqa",html='<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="background:#0c1834;color:white"><h1>ARYANZZ QA GAME</h1><button onclick="document.body.dataset.play=1">MAIN</button></body></html>';
  const apk=await compileDirectWebview(job,{
   appName:"ARYANZZ QA Game",packageName:appId,versionCode:1,
   versionName:"1.0.0",minSdk:23,internet:false,icon:icon()
  },html,(percent,message)=>console.log(percent,message));
  assert.ok(fs.statSync(apk).size>10000,"APK must contain real Android bytecode");
  const classes=cmd("unzip",["-Z","-1",apk]);
  assert.match(classes,/classes\.dex/);
  assert.match(classes,/assets\/index\.html/);
  cmd("adb",["logcat","-c"]);
  cmd("adb",["install","-r",apk],120000);
  const start=cmd("adb",["shell","am","start","-W","-n",appId+"/app.aryanzz.warmup.MainActivity"],45000);
  console.log("Launch result:",start);
  await new Promise(resolve=>setTimeout(resolve,7000));
  let pid="";
  try{pid=cmd("adb",["shell","pidof",appId]).trim()}catch{}
  const logs=cmd("adb",["logcat","-d","-v","brief","-t","1800"],45000);
  fs.writeFileSync(path.join(process.cwd(),"aryanzz-runtime-logcat.txt"),logs);
  const fatal=logs.split("\n").filter(x=>/Process: app\.aryanzz\.runtimeqa|Unable to (?:instantiate|start) activity ComponentInfo\{app\.aryanzz\.runtimeqa|ClassNotFoundException:.*app\.aryanzz\.warmup\.MainActivity/i.test(x)).slice(-25);
  console.log("Android fatal logs:",fatal.join("\n")||"none");
  assert.ok(pid&&/^\d+(?:\s+\d+)*$/.test(pid),"Android app process exited immediately (crash).");
  assert.equal(fatal.length,0,"Android runtime reported an app launch failure.");
  console.log("PASS: signed, installed and launched generated HTML game on Android emulator. PID="+pid);
 }finally{await fs.promises.rm(job,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
