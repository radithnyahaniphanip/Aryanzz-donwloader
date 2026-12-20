import assert from "node:assert/strict";
import {spawn,spawnSync} from "node:child_process";
import {chmod, mkdtemp, readFile, rm, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
import net from "node:net";
import {fileURLToPath} from "node:url";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const token="aryanzz-test-platform-token";
const sourceUrl="https://youtu.be/aqz-KE-bpKQ";
const temp=await mkdtemp(path.join(tmpdir(),"aryanzz-downloader-server-smoke-"));
const fakeYtDlp=path.join(temp,"fake-yt-dlp");
const outputMp3=path.join(temp,"verified-output.mp3");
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
function probeHeight(file){
  const result=spawnSync("ffprobe",["-v","error","-select_streams","v:0","-show_entries","stream=height","-of","default=noprint_wrappers=1:nokey=1",file],{encoding:"utf8"});
  assert.equal(result.status,0,"ffprobe must inspect the MP4 video stream: "+String(result.stderr||"").slice(-500));
  return Number(String(result.stdout||"").trim());
}
function assertTransferTuning(args){
  for(const [flag,value] of [["--retries","2"],["--fragment-retries","2"],["--extractor-retries","1"],["--concurrent-fragments","4"],["--socket-timeout","10"]]){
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
  const failureCases=[
    ["source-429-regression","ERROR: HTTP Error 429: Too Many Requests"],
    ["source-unavailable-regression","ERROR: [youtube] This content isn’t available."],
    ["source-denied-regression","ERROR: HTTP Error 403: Forbidden"],
    ["source-restricted-regression","ERROR: Downloading is disabled"],
    ["source-network-regression","ERROR: Connection reset by peer"],
    ["source-unsupported-regression","ERROR: Unsupported URL"],
    ["source-format-regression","ERROR: Requested format is not available"],
    ["source-unknown-regression","ERROR: unexpected extractor details at https://example.invalid/private?token=fixture"]
  ];
  const selectedFailure=failureCases.find(([name])=>args.some(arg=>arg.includes(name)));
  if(selectedFailure){console.error(selectedFailure[1]);process.exit(1);}

  if(args.some(arg=>arg.includes("info-timeout-regression")||arg.includes("info-requires-login-regression"))){
    console.error(args.some(arg=>arg.includes("info-timeout-regression"))?"ERROR: read timed out (read timeout=8.0)":"ERROR: Sign in to see this private video");
    process.exit(1);
  }
  if(args.some(arg=>arg.includes("mixed-drm-regression")||arg.includes("drm-only-regression"))){
    const mixed=args.some(arg=>arg.includes("mixed-drm-regression"));
    const formats=[{height:2160,width:3840,vcodec:"h264",acodec:"aac",has_drm:true},...(mixed?[{height:1920,width:1080,vcodec:"h264",acodec:"aac"}]:[])];
    process.stdout.write(JSON.stringify({title:"Media format fixture",formats}),()=>process.exit(0));
    return;
  }
  if(args.some(arg=>arg.includes("collection-regression")||arg.includes("empty-formats-regression"))){
    const info=args.some(arg=>arg.includes("collection-regression"))?{_type:"playlist",entries:[{title:"Clip"}]}:{title:"No supported formats",formats:[]};
    process.stdout.write(JSON.stringify(info),()=>process.exit(0));
    return;
  }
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
const portrait=args.some(arg=>arg.includes("portrait-regression"));
const dimensions={144:"256x144",180:"320x180",240:"426x240",360:"640x360",480:"854x480",720:"1280x720",1080:"1920x1080",1440:"2560x1440",2160:"3840x2160",4320:"7680x4320"};
const command=audio
  ? ["-hide_banner","-loglevel","error","-f","lavfi","-i","sine=frequency=440:duration=1","-codec:a","libmp3lame","-q:a","5","-y",output]
  : ["-hide_banner","-loglevel","error","-f","lavfi","-i","color=c=black:s="+(portrait?(dimensions[requestedHeight]||"1280x720").split("x").reverse().join("x"):(dimensions[requestedHeight]||"1280x720"))+":r=1:d=1","-f","lavfi","-i","sine=frequency=440:duration=1","-frames:v","1","-c:v","mpeg4","-q:v","5","-c:a","aac","-movflags","+faststart","-y",output];
const result=spawnSync("ffmpeg",command,{stdio:"ignore"});
if(result.status!==0)throw new Error("ffmpeg failed to create test media");
}
`;
  // The fake extractor delegates actual container creation to FFmpeg.
  await writeFile(fakeYtDlp,fakeScript);
  await chmod(fakeYtDlp,0o755);
  const port=await freePort();
  // Start the exact Railway bridge router around the actual Express backend.
  // The unrelated Scrapr package is not needed for these routes.
  const launchBridge=`
    import {app} from "./server/index.js";
    import bridge from "./integrations/scrapr-bridge/server.cjs";
    const service=bridge.createApp({library:{},token:process.env.PLATFORM_API_TOKEN,platformApp:app});
    service.listen(Number(process.env.PORT),"127.0.0.1");
  `;
  server=spawn(process.execPath,["--input-type=module","-e",launchBridge],{
    cwd:root,
    env:{...process.env,PORT:String(port),PLATFORM_API_TOKEN:token,YTDLP_PATH:fakeYtDlp,YTDLP_JS_RUNTIME:"node",ARGV_CAPTURE_PATH:argsCapture,ALLOWED_ORIGINS:"*",PLATFORM_RATE_LIMIT:"60"},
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
  assert.deepEqual(info.formats.map(item=>item.height),[144,180,240,360,480,720,1080,1440,2160,4320]);

  for(const [name,code] of [["collection-regression","MEDIA_COLLECTION"],["empty-formats-regression","MEDIA_FORMAT_UNAVAILABLE"]]){
    const response=await fetch(base+"/api/info",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+token},body:JSON.stringify({url:"https://archive.org/details/"+name})});
    assert.equal(response.status,422);
    const result=await response.json();
    assert.equal(result.ok,false);
    assert.equal(result.code,code);
  }

  for(const [name,status,code] of [["info-timeout-regression",504,"MEDIA_INFO_TIMEOUT"],["info-requires-login-regression",422,"MEDIA_SOURCE_LOGIN_REQUIRED"]]){
    const response=await fetch(base+"/api/info",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+token},body:JSON.stringify({url:"https://youtu.be/"+name})});
    assert.equal(response.status,status);
    const result=await response.json();
    assert.equal(result.code,code);
    assert.doesNotMatch(result.error,/kualitas lebih rendah|timeout=|ERROR:/i);
  }
  // Regression of platform error mapping: these are simulated extractor failures,
  // not proof that a live platform can currently supply downloadable media.
  for(const [name,status,code] of [
    ["source-429-regression",429,"MEDIA_SOURCE_RATE_LIMIT"],
    ["source-unavailable-regression",422,"MEDIA_SOURCE_UNAVAILABLE"],
    ["source-denied-regression",422,"MEDIA_SOURCE_ACCESS_DENIED"],
    ["source-restricted-regression",422,"MEDIA_SOURCE_RESTRICTED"],
    ["source-network-regression",502,"MEDIA_SOURCE_NETWORK"],
    ["source-unsupported-regression",422,"MEDIA_SOURCE_UNSUPPORTED"],
    ["source-format-regression",422,"MEDIA_FORMAT_UNAVAILABLE"],
    ["source-unknown-regression",502,"MEDIA_EXTRACTION_FAILED"]
  ]){
    const response=await fetch(base+"/api/info",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+token},body:JSON.stringify({url:"https://youtu.be/"+name})});
    assert.equal(response.status,status);
    const result=await response.json();
    assert.equal(result.code,code);
    assert.equal(result.ok,false);
    assert.doesNotMatch(result.error,/ERROR:|example.invalid|token=fixture/i);
  }
  const mixedResponse=await fetch(base+"/api/info",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+token},body:JSON.stringify({url:"https://archive.org/details/mixed-drm-regression"})});
  assert.equal(mixedResponse.status,200);
  const mixedInfo=await mixedResponse.json();
  assert.deepEqual(mixedInfo.formats.map(item=>item.height),[1080],"Protected formats must not be advertised; portrait resolution uses the short side");
  assert.equal(mixedInfo.audioAvailable,true);
  const protectedResponse=await fetch(base+"/api/info",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+token},body:JSON.stringify({url:"https://archive.org/details/drm-only-regression"})});
  assert.equal(protectedResponse.status,422);
  assert.equal((await protectedResponse.json()).code,"MEDIA_SOURCE_RESTRICTED");
  const unsupportedMode=await fetch(base+"/api/download?"+new URLSearchParams({url:sourceUrl,mode:"photo"}),{headers:{authorization:"Bearer "+token}});
  assert.equal(unsupportedMode.status,400);
  assert.equal((await unsupportedMode.json()).code,"MEDIA_MODE_INVALID");
  const unauthorized=await fetch(base+"/api/download?"+new URLSearchParams({url:sourceUrl,mode:"audio"}));
  assert.equal(unauthorized.status,401,"Backend downloads must require the private bearer token");
  const rejected=await fetch(base+"/api/download?"+new URLSearchParams({url:"https://evil.example/private",mode:"audio"}),{
    headers:{authorization:"Bearer "+token}
  });
  assert.equal(rejected.status,400,"Backend must reject source domains outside the allowlist");

  for(const invalid of [{mode:"video",quality:"999"},{mode:"audio",bitrate:"999"}]){
    const response=await fetch(base+"/api/download?"+new URLSearchParams({url:sourceUrl,...invalid}),{headers:{authorization:"Bearer "+token}});
    assert.equal(response.status,400,"Unsupported settings must not silently use defaults");
  }

  for(const bitrate of [128,192,256,320]){
    const mp3Response=await fetch(base+"/api/download?"+new URLSearchParams({url:sourceUrl,mode:"audio",bitrate:String(bitrate),title:"ARYANZZ Test Clip"}),{
      headers:{authorization:"Bearer "+token}
    });
    assert.equal(mp3Response.status,200,await mp3Response.clone().text());
    assert.match(mp3Response.headers.get("content-type")||"",/audio\/mpeg/i);
    assert.match(String(mp3Response.headers.get("content-disposition")||""),/\.mp3/i);
    const args=(await readFile(argsCapture,"utf8")).trim().split(/\r?\n/).map(line=>JSON.parse(line)).at(-1);
    assertTransferTuning(args);
    const qualityIndex=args.indexOf("--audio-quality");
    assert.ok(qualityIndex>=0,"yt-dlp must receive an explicit MP3 bitrate");
    assert.equal(args[qualityIndex+1],bitrate+"K","Selected MP3 bitrate must reach yt-dlp");
    assert.equal(args[args.indexOf("--format")+1],"bestaudio/best","MP3 conversion must fetch audio only");
    await writeFile(outputMp3,new Uint8Array(await mp3Response.arrayBuffer()));
    assert.ok((await readFile(outputMp3)).length>1000,"MP3 output must contain real audio bytes");
    assert.match(probe(outputMp3),/mp3/i,"MP3 output must be recognized by ffprobe");
    const actual=spawnSync("ffprobe",["-v","error","-select_streams","a:0","-show_entries","stream=bit_rate","-of","default=noprint_wrappers=1:nokey=1",outputMp3],{encoding:"utf8"});
    assert.equal(actual.status,0);
    assert.equal(Number(actual.stdout.trim()),bitrate*1000,"Output bitrate must match selected bitrate, even when extractor returns VBR");
  }

  for(const quality of [144,180,240,360,480,720,1080,1440,2160,4320]){
    const mp4Response=await fetch(base+"/api/download?"+new URLSearchParams({url:sourceUrl,mode:"video",quality:String(quality),title:"ARYANZZ Test Clip"}),{
      headers:{authorization:"Bearer "+token}
    });
    assert.equal(mp4Response.status,200,await mp4Response.clone().text());
    assert.match(mp4Response.headers.get("content-type")||"",/video\/mp4/i);
    assert.match(String(mp4Response.headers.get("content-disposition")||""),/\.mp4/i);
    await writeFile(outputMp4,new Uint8Array(await mp4Response.arrayBuffer()));
    assert.ok((await readFile(outputMp4)).length>1000,"MP4 output must contain real video/audio bytes at "+quality+"p");
    assert.match(probe(outputMp4),/mp4|mov/i,"MP4 output must be recognized by ffprobe at "+quality+"p");
    assert.equal(probeHeight(outputMp4),quality,"FFprobe must confirm the exact requested "+quality+"p output.");
    const videoArgs=(await readFile(argsCapture,"utf8")).trim().split(/\r?\n/).map(line=>JSON.parse(line)).at(-1);
    assertTransferTuning(videoArgs);
    assert.equal(videoArgs[videoArgs.indexOf("--format")+1],`bv[height=${quality}][width>=${quality}]+ba/b[height=${quality}][width>=${quality}]/bv[width=${quality}][height>${quality}]+ba/b[width=${quality}][height>${quality}]`,"MP4 must request exact "+quality+"p video with a separate audio fallback");
    assert.ok(videoArgs.includes("--remux-video")&&videoArgs[videoArgs.indexOf("--remux-video")+1]==="mp4","MP4 should remux compatible streams without re-encoding");
    assert.equal(videoArgs.includes("--recode-video"),false,"MP4 should not force a slow full video re-encode");
  }



  const portrait=await fetch(base+"/api/download?"+new URLSearchParams({url:"https://www.tiktok.com/@portrait-regression/video/1234567890",mode:"video",quality:"480"}),{headers:{authorization:"Bearer "+token}});
  assert.equal(portrait.status,200,await portrait.clone().text());
  await writeFile(outputMp4,new Uint8Array(await portrait.arrayBuffer()));
  assert.equal(probeHeight(outputMp4),854,"Portrait source should retain portrait orientation");
  const width=spawnSync("ffprobe",["-v","error","-select_streams","v:0","-show_entries","stream=width","-of","default=noprint_wrappers=1:nokey=1",outputMp4],{encoding:"utf8"});
  assert.equal(Number(width.stdout.trim()),480,"Portrait quality must be exact short-side resolution");
  const fullDecode=spawnSync("ffmpeg",["-v","error","-xerror","-i",outputMp4,"-f","null","-"],{encoding:"utf8"});
  assert.equal(fullDecode.status,0,"Full saved file must decode");
  console.log("PASS portrait 480p and complete decode");

  // Run the real Worker handler against the real local HTTP backend. Only the
  // transport origin is mapped to loopback; authorization and response bodies
  // travel through the backend. No Cloudflare or Railway account is contacted.
  const {default:worker}=await import("../src/index.js");
  const originalFetch=globalThis.fetch;
  const qaOrigin="https://backend-fixture.example";
  const localWorkerOrigin="https://aryanzz-fixture.example";
  const explicit={PLATFORM_API_ORIGIN:qaOrigin,PLATFORM_API_TOKEN:token};
  const bridge={PLATFORM_USE_SCRAPR_BRIDGE:"true",SCRAPR_BRIDGE_URL:qaOrigin,SCRAPR_BRIDGE_TOKEN:token};
  const standalone={...bridge,...explicit,PLATFORM_STANDALONE_ONLY:"true"};
  const calls=[];
  const request=(mode,value)=>new Request(localWorkerOrigin+"/api/download?"+new URLSearchParams({url:sourceUrl,mode,[mode==="audio"?"bitrate":"quality"]:String(value)}));
  globalThis.fetch=async(input,init={})=>{
    const target=new URL(typeof input==="string"?input:input instanceof URL?input.href:input.url);
    assert.equal(target.origin,qaOrigin);
    assert.ok(["/api/info","/api/download"].includes(target.pathname));
    assert.equal(init.redirect,"manual");
    calls.push({path:target.pathname,params:target.searchParams});
    return originalFetch(base+target.pathname+target.search,init);
  };
  try{
    const rules=[{env:{...bridge,PLATFORM_USE_SCRAPR_BRIDGE:"false"},expected:503},{env:{...bridge,PLATFORM_API_ORIGIN:qaOrigin},expected:503}];
    for(const {env,expected} of rules){
      const rejected=await worker.fetch(request("video",1080),env);
      assert.equal(rejected.status,expected,"Disabled or partial configuration must not fall into an unintended backend");
    }
    assert.equal(calls.length,0);
    const deny=await worker.fetch(request("video",1080),{...explicit,PLATFORM_API_TOKEN:"incorrect-test-token"});
    assert.ok([401,403].includes(deny.status),"Refuse bad credentials without a media attachment");
    assert.equal(deny.headers.has("content-disposition"),false);
    await deny.body?.cancel();
    const infoRes=await worker.fetch(new Request(localWorkerOrigin+"/api/platform/info",{
      method:"POST",headers:{"content-type":"application/json"},
      body:JSON.stringify({url:sourceUrl,expectedPlatform:"youtube"})
    }),bridge);
    assert.equal(infoRes.status,200);
    const result=await infoRes.json();
    assert.equal(result.providerReady,true);
    assert.ok(result.serverMp4Heights.includes(1080));
    assert.equal(result.serverMp3Available,true);
    for(const {mode,value,env,file,mime} of [
      {mode:"video",value:1080,env:standalone,file:outputMp4,mime:"video/mp4"},
      {mode:"audio",value:320,env:standalone,file:outputMp3,mime:"audio/mpeg"}
    ]){
      const response=await worker.fetch(request(mode,value),env);
      assert.equal(response.status,200,await response.clone().text());
      assert.equal(response.headers.get("content-type"),mime);
      assert.match(response.headers.get("content-disposition")||"",/^attachment;/i);
      const bytes=new Uint8Array(await response.arrayBuffer());
      assert.equal(bytes.length,Number(response.headers.get("content-length")));
      assert.ok(bytes.length>1000);
      assert.equal(calls.at(-1).params.get(mode==="audio"?"bitrate":"quality"),String(value));
      await writeFile(file,bytes);
      if(mode==="video")assert.equal(probeHeight(file),value);
      else{
        const actual=spawnSync("ffprobe",["-v","error","-select_streams","a:0","-show_entries","stream=bit_rate","-of","default=noprint_wrappers=1:nokey=1",file],{encoding:"utf8"});
        assert.equal(actual.status,0);
        assert.equal(Number(actual.stdout.trim()),value*1000);
      }
      const decoded=spawnSync("ffmpeg",["-v","error","-xerror","-i",file,"-f","null","-"],{encoding:"utf8"});
      assert.equal(decoded.status,0,"The full transfer through Worker must decode");
    }
  }finally{globalThis.fetch=originalFetch;}
  console.log("PASS Worker to local backend: standalone and bridge setup, unauthorized and misconfigured rejection, real exact MP4/MP3 bytes and full decode.");

  console.log("PASS self-hosted downloader backend: yt-dlp metadata, authenticated MP3 extraction, MP4 merge, real media signatures and ffprobe validation.");
}finally{
  if(server&&server.exitCode===null){
    server.kill("SIGTERM");
    await Promise.race([new Promise(resolve=>server.once("exit",resolve)),new Promise(resolve=>setTimeout(resolve,3000))]);
    if(server.exitCode===null)server.kill("SIGKILL");
  }
  await rm(temp,{recursive:true,force:true});
}
