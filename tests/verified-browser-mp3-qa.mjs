import assert from "node:assert/strict";
import {createServer} from "node:http";
import {execFileSync} from "node:child_process";
import {mkdtempSync,readFileSync,rmSync,statSync} from "node:fs";
import {tmpdir} from "node:os";
import {dirname,extname,resolve,sep} from "node:path";
import {fileURLToPath} from "node:url";
import {verifyExactMp3Output} from "../public/exact-mp3-output.mjs";

// This starts only a disposable local test app. The provider-shaped URL is a
// UI fixture, never fetched. Browser FFmpeg responses are pinned local npm assets.
const {chromium}=await import(process.env.ARYANZZ_TAP_PLAYWRIGHT);
const assets=resolve(dirname(fileURLToPath(import.meta.url)),"../public");
const ffmpegFixtures=process.env.ARYANZZ_TEST_FFMPEG_PACKAGES;
assert.ok(ffmpegFixtures,"Pin local @ffmpeg/ffmpeg and @ffmpeg/core 0.12.10 fixtures");
const build="2.0.9498";
const audioPost="https://soundcloud.com/aryanzz-test-fixture/owned-synthetic-audio";
const videoPost="https://www.tiktok.com/@aryanzz-test/video/1234567890123456789";
const title="Authorized Synthetic Audio Transfer";
// A seekable file has exact RIFF sizes. Pipe: WAV advertises unknown
// lengths and the strict decoder correctly rejects it as a partial input.
const wav=(()=>{
 const dir=mkdtempSync(resolve(tmpdir(),"aryanzz-browser-mp3-"));
 try{
  const file=resolve(dir,"input.wav");
  execFileSync("ffmpeg",["-v","error","-f","lavfi","-i","sine=frequency=440:duration=2",
   "-ac","2","-ar","48000","-c:a","pcm_s16le",file]);
  return readFileSync(file);
 }finally{rmSync(dir,{recursive:true,force:true});}
})();
const mp4=(()=>{
 const dir=mkdtempSync(resolve(tmpdir(),"aryanzz-browser-mp4-"));
 try{
  const file=resolve(dir,"input.mp4");
  execFileSync("ffmpeg",["-v","error","-f","lavfi","-i","color=c=black:s=160x90:r=12:d=2",
   "-f","lavfi","-i","sine=frequency=440:duration=2","-c:v","mpeg4","-q:v","5",
   "-ac","2","-ar","48000","-c:a","aac","-b:a","96k","-shortest","-movflags","+faststart",file]);
  return readFileSync(file);
 }finally{rmSync(dir,{recursive:true,force:true});}
})();
const bad=Buffer.alloc(wav.length,0x41);
const types={".html":"text/html; charset=utf-8",".js":"application/javascript",".mjs":"application/javascript",
 ".json":"application/json",".css":"text/css",".svg":"image/svg+xml",".wasm":"application/wasm"};
let scenario;
const sendJson=(res,value)=>{res.writeHead(200,{"content-type":"application/json"});res.end(JSON.stringify(value));};
const server=createServer((req,res)=>{
 const u=new URL(req.url,"http://localhost");
 req.resume();
 if(u.pathname==="/api/platform/info"||u.pathname==="/api/info"){
  const video=scenario.kind==="video";
  const media=video
   ?{mode:"video",ext:"mp4",mimeType:"video/mp4",height:360,videoOnly:false,hasAudio:true,
     downloadUrl:origin+"/api/social-file?fixture=owned",filesize:mp4.length,duration:2}
   :{mode:"audio",ext:"wav",mimeType:"audio/wav",verified:true,
     downloadUrl:origin+"/api/social-file?fixture=owned",filesize:wav.length,duration:2};
  return sendJson(res,{ok:true,title,platform:video?"tiktok":"soundcloud",providerName:"Public API",providerReady:true,
   formats:[media],type:video?"video":"audio",duration:2});
 }
 if(u.pathname==="/api/social-file"){
  const video=scenario.kind==="video",source=video?mp4:wav,mime=video?"video/mp4":"audio/wav",extension=video?"mp4":"wav";
  if(u.searchParams.get("probe")==="1")return sendJson(res,{ok:true,valid:true,mimeType:mime,extension,bytes:source.length,signature:"valid"});
  const task=scenario,bytes=task.corrupt?bad:source,half=Math.floor(bytes.length/2);
  task.receives++;
  res.writeHead(200,{"content-type":mime,"content-length":bytes.length,"connection":"close"});
  res.write(bytes.subarray(0,half));
  task.unblock.then(()=>{if(!res.destroyed)res.end(bytes.subarray(half));});return;
 }
 if(u.pathname.startsWith("/api/"))return sendJson(res,{ok:true,results:[]});
 const file=resolve(assets,u.pathname==="/"?"index.html":"."+u.pathname);
 if(!file.startsWith(assets+sep)){res.writeHead(404).end();return;}
 try{
  if(!statSync(file).isFile()){res.writeHead(404).end();return;}
  let data=readFileSync(file);
  if(u.pathname==="/"||u.pathname==="/index.html")data=Buffer.from(data.toString().replaceAll("__ARYANZZ_VERSION__",build));
  res.writeHead(200,{"content-type":types[extname(file)]||"application/octet-stream"});res.end(data);
 }catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const origin="http://127.0.0.1:"+server.address().port;
const browser=await chromium.launch({executablePath:process.env.ARYANZZ_TAP_CHROME||undefined,headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
try{
 for(const testCase of [{kind:"audio",corrupt:false},{kind:"video",corrupt:false},{kind:"audio",corrupt:true}]){
  let release;
  scenario={...testCase,receives:0,unblock:new Promise(resolve=>release=resolve)};
  const context=await browser.newContext({viewport:{width:393,height:852},isMobile:true,hasTouch:true,acceptDownloads:true,serviceWorkers:"block"});
  try{
   await context.route("**/*",async route=>{
    const url=new URL(route.request().url());
    if(url.origin===origin)return route.continue();
    const artifact=url.origin==="https://cdn.jsdelivr.net"&&url.pathname.match(/^\/npm\/@ffmpeg\/(ffmpeg|core)@0\.12\.10\/dist\/esm\/([\w.-]+)$/);
    if(!artifact)return route.abort();
    const file=resolve(ffmpegFixtures,"@ffmpeg",artifact[1],"dist","esm",artifact[2]);
    const body=readFileSync(file);
    return route.fulfill({body,contentType:types[extname(file)]||"application/octet-stream",
     headers:{"access-control-allow-origin":"*","content-length":String(body.length)}});
   });
   const page=await context.newPage(),downloads=[],requests=[],diagnostics=[];
   page.on("pageerror",error=>diagnostics.push(String(error)));
   page.on("console",message=>{if(message.type()==="error")diagnostics.push(message.text());});
   page.on("requestfailed",request=>{if(/ffmpeg|exact-mp3-output/.test(request.url()))diagnostics.push(request.url()+": "+request.failure()?.errorText);});
   page.on("download",d=>downloads.push(d));
   page.on("request",r=>{const u=new URL(r.url());if(u.origin===origin)requests.push(u.pathname+u.search);});
   await page.goto(origin+"/",{waitUntil:"domcontentloaded"});
   await page.evaluate(async()=>{await window.aryanzzAuthReady;});
   if(await page.locator("#aryAuthClose").isVisible())await page.locator("#aryAuthClose").tap();
   await page.locator("#url").fill(scenario.kind==="video"?videoPost:audioPost);
   await page.locator("#analyze").tap();
   const result=page.locator("#downloadResult");
   try{
    await result.locator("#aryMode").waitFor({state:"attached",timeout:scenario.kind==="video"?25000:12000});
   }catch{
    throw new Error("Media inspector did not render: "+JSON.stringify({kind:scenario.kind,url:page.url(),
     ui:(await result.innerText()).slice(0,2600),diagnostics,requests:requests.slice(-18)}));
   }
   await result.locator("#aryMode").selectOption("audio");
   await result.locator("#aryAudioFormat").selectOption("mp3");
   await result.locator("#aryAudioBitrate").selectOption("320");
   await result.getByRole("button",{name:"⬇ Unduh MP3",exact:true}).tap();
   const progress=result.locator(".download-progress-meta");
   await page.waitForFunction(()=>/Terunduh.*\//.test(document.querySelector("#downloadResult .download-progress-meta")?.textContent||""),null,{timeout:12000});
   const received=Number((await progress.textContent()).match(/Total (\d+)%/)?.[1]);
   assert.ok(received>0&&received<=50);
   assert.equal(scenario.receives,1);
   assert.equal(downloads.length,0,"No native save before the source arrives");
   const pending=!scenario.corrupt?Promise.race([
    page.waitForEvent("download",{timeout:45000}),
    result.getByRole("button",{name:"Coba lagi",exact:true}).waitFor({state:"visible",timeout:45000})
      .then(async()=>{throw Error(JSON.stringify({ui:(await result.innerText()).slice(-1050),diagnostics,requests:requests.filter(x=>/social-file|exact-mp3-output|vendor/.test(x))}));})
   ]):null;
   release();
   if(pending){
    const download=await pending;
    assert.equal(await download.failure(),null);
    assert.match(download.suggestedFilename(),/\.mp3$/);
    const file=await download.path(),bytes=readFileSync(file);
    const proof=verifyExactMp3Output(bytes,{bitrate:320,sampleRate:44100,durationSeconds:2});
    const catalog=JSON.parse(execFileSync("ffprobe",["-v","error","-show_streams","-show_format","-of","json",file]));
    assert.equal(catalog.streams[0].codec_name,"mp3");assert.equal(catalog.streams[0].bit_rate,"320000");
    assert.equal(catalog.streams[0].sample_rate,"44100");assert.equal(catalog.streams[0].channels,2);
    execFileSync("ffmpeg",["-v","error","-xerror","-err_detect","explode","-i",file,"-f","null","-"]);
    assert.match(await progress.textContent(),/320 kbps terverifikasi.*Chrome/);
    assert.equal(downloads.length,1);
    console.log("PASS real Chromium + WASM ("+scenario.kind+"): actual 320 kbps Chrome MP3, "+bytes.length+" bytes, "+proof.frames+" frames, full native FFmpeg decode.");
   }else{
    await result.getByRole("button",{name:"Coba lagi",exact:true}).waitFor({state:"visible",timeout:45000});
    assert.equal(downloads.length,0,"A corrupt source must not produce native output or fallback");
    assert.match(await result.innerText(),/Encoder MP3 gagal/);
    assert.equal(await result.locator("#aryAudioBitrate").inputValue(),"320");
    assert.equal(await result.locator(".v851-complete-copy").count(),0);
    console.log("PASS real Chromium + WASM: corrupt WAV receives no MP3 or alternate native save.");
   }
   assert.equal(requests.filter(path=>path==="/exact-mp3-output.mjs?v="+build).length,1);
   assert.equal(page.url(),origin+"/");assert.equal(context.pages().length,1);
  }finally{release();await context.close();}
 }
}finally{await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
