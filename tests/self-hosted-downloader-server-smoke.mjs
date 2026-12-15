import assert from "node:assert/strict";
import {spawn,spawnSync} from "node:child_process";
import {chmod, mkdtemp, readFile, rm, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
import net from "node:net";
import {fileURLToPath} from "node:url";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const token="aryanzz-test-platform-token";
const sourceUrl="https://archive.org/details/aryanzz-authorized-generated-fixture";
const temp=await mkdtemp(path.join(tmpdir(),"aryanzz-downloader-server-smoke-"));
const fakeYtDlp=path.join(temp,"fake-yt-dlp");
const outputMp3=path.join(temp,"verified-output.mp3");
const unchangedMp3=path.join(temp,"generated-open-input.mp3");
const outputMp4=path.join(temp,"verified-output.mp4");
const argsCapture=path.join(temp,"yt-dlp-args.jsonl");
let server;

async function freePort(){
  const listener=net.createServer();
  await new Promise((resolve,reject)=>listener.once("error",reject).listen(0,"127.0.0.1",resolve));
  const port=listener.address().port;
  await new Promise(resolve=>listener.close(resolve));
  return port;
}
async function waitForServer(base,child){
  for(let attempt=0;attempt<50;attempt++){
    if(child.exitCode!==null)throw new Error("Downloader backend exited early.");
    try{
      const response=await fetch(base+"/api/health",{signal:AbortSignal.timeout(1000)});
      if(response.ok)return;
    }catch{}
    await new Promise(resolve=>setTimeout(resolve,200));
  }
  throw new Error("Downloader backend did not become healthy within 10 seconds.");
}
function probe(file){
  const result=spawnSync("ffprobe",["-v","error","-show_entries","format=format_name","-of","default=noprint_wrappers=1:nokey=1",file],{encoding:"utf8"});
  assert.equal(result.status,0,"ffprobe must accept the downloaded file: "+String(result.stderr||"").slice(-500));
  return String(result.stdout||"").trim();
}
function probeBitrate(file){
  const result=spawnSync("ffprobe",["-v","error","-select_streams","a:0","-show_entries","stream=bit_rate","-of","default=noprint_wrappers=1:nokey=1",file],{encoding:"utf8"});
  assert.equal(result.status,0,"ffprobe must inspect the MP3 stream");
  return Number(String(result.stdout||"").trim());
}
function probeHeight(file){
  const result=spawnSync("ffprobe",["-v","error","-select_streams","v:0","-show_entries","stream=height","-of","default=noprint_wrappers=1:nokey=1",file],{encoding:"utf8"});
  assert.equal(result.status,0,"ffprobe must inspect the MP4 video stream: "+String(result.stderr||"").slice(-500));
  return Number(String(result.stdout||"").trim());
}
function assertTransferTuning(args){
  for(const [flag,value] of [["--retries","5"],["--fragment-retries","10"],["--extractor-retries","3"],["--concurrent-fragments","4"],["--socket-timeout","20"]]){
    const index=args.indexOf(flag);
    assert.ok(index>=0,"yt-dlp must receive "+flag);
    assert.equal(args[index+1],value,"yt-dlp "+flag+" must use the bounded configured value");
  }
}

try{
  const renderConfig=await readFile(path.join(root,"render.yaml"),"utf8");
assert.match(renderConfig,/key:\s*ALLOWED_ORIGINS\s*\n\s*value:\s*https:\/\/aryanzz-donwloader\.aryanz\.workers\.dev/,"Render backend CORS must allow the exact production Cloudflare Worker origin");

const dockerfile=await readFile(path.join(root,"Dockerfile"),"utf8");
assert.match(dockerfile,/FROM node:22-bookworm-slim/,"Render backend must provide a supported Node.js 22 runtime for yt-dlp EJS");
assert.match(dockerfile,/yt-dlp-ejs/,"Render backend must install yt-dlp-ejs for full YouTube JavaScript challenge support");

const original=spawnSync("ffmpeg",["-nostdin","-v","error","-f","lavfi","-i","sine=frequency=440:duration=1",
  "-c:a","libmp3lame","-b:a","128k",unchangedMp3],{encoding:"utf8"});
assert.equal(original.status,0,original.stderr);
const originalBytes=await readFile(unchangedMp3);

const fakeScript=`#!/usr/bin/env node
const {spawnSync}=require("node:child_process");
const fs=require("node:fs");
const args=process.argv.slice(2);
fs.appendFileSync(process.env.ARGV_CAPTURE_PATH,JSON.stringify(args)+String.fromCharCode(10));
if(args[0]!=="--no-js-runtimes"||args[1]!=="--js-runtimes"||args[2]!=="node"){
  console.error("yt-dlp must use the configured Node.js JavaScript runtime");
  process.exit(2);
}
if(args.includes("--dump-single-json")){
  process.stdout.write(JSON.stringify({
    title:"ARYANZZ Test Clip",extractor_key:"Test",duration:2,
    formats:[
      ...[144,180,240,360,480,720,1080,1440,2160,4320].map(height=>({height,vcodec:"h264",acodec:"none"})),
      {vcodec:"none",acodec:"mp3"}
    ]
  }),()=>process.exit(0));
  process.exitCode=0;
} else {
const outputIndex=args.indexOf("-o");
const output=outputIndex>=0?args[outputIndex+1]:"";
if(!output)throw new Error("Missing output path");
const audio=args.includes("--audio-format");
const formatIndex=args.indexOf("--format");
const format=formatIndex>=0?String(args[formatIndex+1]||""):"";
const requestedHeight=Number(format.match(/height=(\\d+)/)?.[1]||720);
const forcedWrongHeight=args.at(-1).includes("fixture_wrong_height");
const dimensions={144:"256x144",180:"320x180",240:"426x240",360:"640x360",480:"854x480",720:"1280x720",1080:"1920x1080",1440:"2560x1440",2160:"3840x2160",4320:"7680x4320"};
const requestedBitrate=Number(String(args[args.indexOf("--audio-quality")+1]||"").replace(/K$/i,""));
if(audio&&(requestedBitrate===128||requestedBitrate===320)){
  // Model an extractor that kept the already-encoded, explicitly eligible original.
  fs.copyFileSync(process.env.FIXTURE_MP3,output);
  process.exit(0);
}
const command=audio
  ? ["-hide_banner","-loglevel","error","-f","lavfi","-i","sine=frequency=440:duration=1","-codec:a","libmp3lame","-b:a",String(requestedBitrate)+"k","-y",output]
  : ["-hide_banner","-loglevel","error","-f","lavfi","-i","color=c=black:s="+(forcedWrongHeight?"320x182":(dimensions[requestedHeight]||"1280x720"))+":r=1:d=1","-f","lavfi","-i","sine=frequency=440:duration=1","-frames:v","1","-c:v","mpeg4","-q:v","5","-c:a","aac","-movflags","+faststart","-y",output];
const result=spawnSync("ffmpeg",command,{stdio:"ignore"});
if(result.status!==0)throw new Error("ffmpeg failed to create test media");
}
`;
  // The fake extractor delegates actual container creation to FFmpeg.
  await writeFile(fakeYtDlp,fakeScript);
  await chmod(fakeYtDlp,0o755);
  const port=await freePort();
  server=spawn(process.execPath,["server/index.js"],{
    cwd:root,
    env:{...process.env,PORT:String(port),PLATFORM_API_TOKEN:token,YTDLP_PATH:fakeYtDlp,YTDLP_JS_RUNTIME:"node",ARGV_CAPTURE_PATH:argsCapture,FIXTURE_MP3:unchangedMp3,PLATFORM_RATE_LIMIT:"60",ALLOWED_ORIGINS:"*"},
    stdio:["ignore","pipe","pipe"]
  });
  let stdout="",stderr="";
  server.stdout.on("data",chunk=>{stdout=(stdout+chunk.toString()).slice(-4000)});
  server.stderr.on("data",chunk=>{stderr=(stderr+chunk.toString()).slice(-4000)});
  const base="http://127.0.0.1:"+port;
  await waitForServer(base,server);
  // Health probes (including Render's periodic check) must not exhaust the API quota.
  for(let i=0;i<12;i++){
    const health=await fetch(base+"/api/health");
    assert.equal(health.status,200,"Public health probes must remain available without rate-limit consumption");
  }

  const infoResponse=await fetch(base+"/api/info",{
    method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+token},
    body:JSON.stringify({url:sourceUrl})
  });
  assert.equal(infoResponse.status,200,await infoResponse.clone().text());
  const info=await infoResponse.json();
  assert.equal(info.ok,true);
  assert.equal(info.audioAvailable,true);
  assert.deepEqual(info.mp3TargetBitrates,[128,192,256,320]);
  assert.equal(info.mp3TargetBitratesDescribeSource,false);
  assert.deepEqual(info.formats.map(item=>item.height),[144,180,240,360,480,720,1080,1440,2160,4320]);

  const unauthorized=await fetch(base+"/api/download?"+new URLSearchParams({url:sourceUrl,mode:"audio"}));
  assert.equal(unauthorized.status,401,"Backend downloads must require the private bearer token");
  const rejected=await fetch(base+"/api/download?"+new URLSearchParams({url:"https://evil.example/private",mode:"audio"}),{
    headers:{authorization:"Bearer "+token}
  });
  assert.equal(rejected.status,400,"Backend must reject source domains outside the allowlist");

  const executionsBeforeInvalid=await readFile(argsCapture,"utf8");
  for(const requested of [{mode:"unknown",quality:"720"},{mode:"video",quality:"999"},
      {mode:"audio",bitrate:"500"},{mode:"audio",bitrate:""},{mode:"video",quality:"720.0"}]){
    const rejected=await fetch(base+"/api/download?"+new URLSearchParams({url:sourceUrl,...requested}),{
      headers:{authorization:"Bearer "+token}
    });
    assert.equal(rejected.status,400,"Explicit unsupported choices must fail, not return the default");
    assert.match((await rejected.json()).error,/tidak didukung/i);
  }
  assert.equal(await readFile(argsCapture,"utf8"),executionsBeforeInvalid,"Invalid choices must not trigger extraction");
  const defaultRequest=await fetch(base+"/api/download?"+new URLSearchParams({url:sourceUrl,mode:"audio"}),{
    headers:{authorization:"Bearer "+token}
  });
  assert.equal(defaultRequest.status,200,"Omitted legacy bitrate keeps the existing default");
  assert.equal(defaultRequest.headers.get("x-aryanzz-output-bitrate"),"192");
  await defaultRequest.arrayBuffer();

  for(const bitrate of [128,192,256,320]){
    const beforeExtraction=(await readFile(argsCapture,"utf8")).trim().split(/\r?\n/).length;
    const mp3Response=await fetch(base+"/api/download?"+new URLSearchParams({url:sourceUrl,mode:"audio",bitrate:String(bitrate),title:"ARYANZZ Test Clip"}),{
      headers:{authorization:"Bearer "+token}
    });
    assert.equal(mp3Response.status,200,await mp3Response.clone().text());
    assert.match(mp3Response.headers.get("content-type")||"",/audio\/mpeg/i);
    assert.match(String(mp3Response.headers.get("content-disposition")||""),/\.mp3/i);
    assert.equal(mp3Response.headers.get("x-aryanzz-output-bitrate"),String(bitrate));
    assert.equal(mp3Response.headers.get("x-aryanzz-audio-encoding"),bitrate===320?"re-encoded-target":"verified-target");
    const executions=(await readFile(argsCapture,"utf8")).trim().split(/\r?\n/).map(line=>JSON.parse(line));
    assert.equal(executions.length,beforeExtraction+1,"Conversion correction must reuse the local output without a second extractor call");
    const args=executions.at(-1);
    assertTransferTuning(args);
    const qualityIndex=args.indexOf("--audio-quality");
    assert.ok(qualityIndex>=0,"yt-dlp must receive an explicit MP3 bitrate");
    assert.equal(args[qualityIndex+1],bitrate+"K","Selected MP3 bitrate must reach yt-dlp");
    assert.equal(args[args.indexOf("--format")+1],"bestaudio/best","MP3 conversion must fetch audio only");
    const received=Buffer.from(await mp3Response.arrayBuffer());
    await writeFile(outputMp3,received);
    if(bitrate===128)assert.deepEqual(received,originalBytes,"An exact existing MP3 must reach the browser unchanged");
    if(bitrate===320)assert.notDeepEqual(received,originalBytes,"Do not present the untouched 128 kbps original as a requested 320 kbps MP3");
    assert.ok((await readFile(outputMp3)).length>1000,"MP3 output must contain real audio bytes");
    assert.match(probe(outputMp3),/mp3/i,"MP3 output must be recognized by ffprobe");
    assert.equal(probeBitrate(outputMp3),bitrate*1000,"FFprobe must confirm actual MP3 bitrate");
  }

  for(const quality of [144,180,240,360,480,720,1080,1440,2160,4320]){
    const mp4Response=await fetch(base+"/api/download?"+new URLSearchParams({url:sourceUrl,mode:"video",quality:String(quality),title:"ARYANZZ Test Clip"}),{
      headers:{authorization:"Bearer "+token}
    });
    assert.equal(mp4Response.status,200,await mp4Response.clone().text());
    assert.match(mp4Response.headers.get("content-type")||"",/video\/mp4/i);
    assert.match(String(mp4Response.headers.get("content-disposition")||""),/\.mp4/i);
    assert.equal(mp4Response.headers.get("x-aryanzz-output-height"),String(quality));
    await writeFile(outputMp4,new Uint8Array(await mp4Response.arrayBuffer()));
    assert.ok((await readFile(outputMp4)).length>1000,"MP4 output must contain real video/audio bytes at "+quality+"p");
    assert.match(probe(outputMp4),/mp4|mov/i,"MP4 output must be recognized by ffprobe at "+quality+"p");
    assert.equal(probeHeight(outputMp4),quality,"FFprobe must confirm the exact requested "+quality+"p output.");
    const videoArgs=(await readFile(argsCapture,"utf8")).trim().split(/\r?\n/).map(line=>JSON.parse(line)).at(-1);
    assertTransferTuning(videoArgs);
    assert.equal(videoArgs[videoArgs.indexOf("--format")+1],`bv[height=${quality}]+ba/b[height=${quality}]`,"MP4 must request exact "+quality+"p video with a separate audio fallback");
    assert.ok(videoArgs.includes("--remux-video")&&videoArgs[videoArgs.indexOf("--remux-video")+1]==="mp4","MP4 should remux compatible streams without re-encoding");
    assert.equal(videoArgs.includes("--recode-video"),false,"MP4 should not force a slow full video re-encode");
  }



  const wrongHeight=await fetch(base+"/api/download?"+new URLSearchParams({
    url:sourceUrl+"?case=fixture_wrong_height",mode:"video",quality:"180"
  }),{headers:{authorization:"Bearer "+token}});
  assert.equal(wrongHeight.status,400);
  assert.match((await wrongHeight.json()).error,/182p.*180p/,"Media with a nearby but wrong height must not be saved");

  console.log("PASS self-hosted downloader backend: yt-dlp metadata, authenticated MP3 extraction, MP4 merge, real media signatures and ffprobe validation.");
}finally{
  if(server&&server.exitCode===null){
    server.kill("SIGTERM");
    await Promise.race([new Promise(resolve=>server.once("exit",resolve)),new Promise(resolve=>setTimeout(resolve,3000))]);
    if(server.exitCode===null)server.kill("SIGKILL");
  }
  await rm(temp,{recursive:true,force:true});
}
