import assert from "node:assert/strict";
import http from "node:http";
import {Readable} from "node:stream";
import {pipeline} from "node:stream/promises";
import {createHash} from "node:crypto";
import {mkdtemp,readFile,rm,stat} from "node:fs/promises";
import {spawnSync} from "node:child_process";
import {tmpdir} from "node:os";
import path from "node:path";
import {searchCuratedVideos,getCuratedVideoFile} from "../src/curated-open-video.js";
import {searchCuratedAudio,getCuratedAudioFile} from "../src/curated-open-audio.js";

import worker from "../src/index.js";

const {chromium}=await import(process.env.ARYANZZ_LIVE_PLAYWRIGHT);
const dir=await mkdtemp(path.join(tmpdir(),"aryanzz-authorized-originals-"));
const failures=[];
const server=http.createServer(async(req,res)=>{
  try{
    const request=new Request("http://127.0.0.1:"+server.address().port+req.url,{method:req.method,headers:req.headers});
    const pathname=new URL(request.url).pathname;
    if(pathname==="/"){res.writeHead(200,{"content-type":"text/html"});res.end("<!doctype html><title>Authorized original test</title>");return;}
    const response=pathname==="/api/open-video/file"?await getCuratedVideoFile(request):
      pathname==="/api/open-audio/file"?await getCuratedAudioFile(request):
      pathname==="/api/download"?await worker.fetch(request,{}):new Response("Not found",{status:404});
    res.writeHead(response.status,Object.fromEntries(response.headers));
    if(response.body)await pipeline(Readable.fromWeb(response.body),res);
    else res.end();
  }catch(error){if(!res.headersSent){res.writeHead(502);res.end(String(error.message));}else res.destroy(error);}
});
let browser;
function probe(file){
  const p=spawnSync("ffprobe",["-v","error","-show_streams","-show_format","-of","json",file],{encoding:"utf8",timeout:20000});
  assert.equal(p.status,0,p.stderr);return JSON.parse(p.stdout);
}
function decode(file){
  const p=spawnSync("ffmpeg",["-nostdin","-v","error","-xerror","-err_detect","explode","-i",file,"-f","null","-"],{encoding:"utf8",timeout:90000});
  assert.equal(p.status,0,p.stderr);
}
try{
  await new Promise((resolve,reject)=>server.once("error",reject).listen(0,"127.0.0.1",resolve));
  const base="http://127.0.0.1:"+server.address().port;
  browser=await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
  const context=await browser.newContext({acceptDownloads:true,isMobile:true,hasTouch:true,viewport:{width:360,height:780}});
  const page=await context.newPage();
  await page.goto(base);
  async function save(format,name){
    const url=new URL(format.downloadUrl,base).href;
    const started=Date.now();
    let fail;
    const rejected=new Promise((_,reject)=>{fail=reject});
    const onResponse=response=>{if(response.url()===url&&response.status()>=400)fail(new Error("Worker handler HTTP "+response.status()));};
    page.on("response",onResponse);
    try{
      const pending=Promise.race([page.waitForEvent("download",{timeout:45000}),rejected]);
      await page.evaluate(href=>{const a=document.createElement("a");a.href=href;a.download="";document.body.append(a);a.click();a.remove();},url);
      const download=await pending;
      const file=path.join(dir,name);
      await download.saveAs(file);
      assert.equal(await download.failure(),null);
      const bytes=await readFile(file);
      assert.equal(bytes.length,format.bytes);
      assert.equal(createHash("sha256").update(bytes).digest("hex"),format.sha256);
      const proof=probe(file);
      decode(file);
      console.log("PASS_ORIGINAL_NATIVE_SAVE",JSON.stringify({name,bytes:bytes.length,seconds:(Date.now()-started)/1000,duration:Number(proof.format.duration)}));
      return {file,proof};
    }finally{page.off("response",onResponse);}
  }
  for(const query of ["Sintel official trailer","Klip Earthrise NASA"]){
    const {results:[item]}=await searchCuratedVideos(new Request(base+"/api/open-video/search?q="+encodeURIComponent(query))).json();
    for(const format of item.formats.filter(f=>f.height>=480&&f.height<=2160)){
      try{
        const {file,proof}=await save(format,item.id+"-"+format.height+".mp4");
        const video=proof.streams.find(s=>s.codec_type==="video");
        assert.equal(video.height,format.height);
        assert.equal(video.width,format.width);
        assert.ok(Math.abs(Number(proof.format.duration)-item.durationSeconds)<1);
        if(format.audioChannels)assert.ok(proof.streams.some(s=>s.codec_type==="audio"));
        await rm(file,{force:true});
        if(item.id==="sintel-official-trailer"){
          const direct="https://download.blender.org/durian/trailer/sintel_trailer-"+format.height+"p.mp4";
          const checked=await worker.fetch(new Request(base+"/api/info",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({url:direct})}),{});
          assert.equal(checked.status,200);
          const details=await checked.json();
          assert.equal(details.extension,"mp4");
          assert.equal(details.size,format.bytes);
          const downloadUrl="/api/download?"+new URLSearchParams({url:direct});
          const verified=await save({...format,downloadUrl},"direct-sintel-"+format.height+".mp4");
          assert.equal(verified.proof.streams.find(s=>s.codec_type==="video")?.height,format.height);
          await rm(verified.file,{force:true});
        }
      }catch(error){failures.push({query,height:format.height,error:String(error.message)});}
    }
  }
  const {results:[audio]}=await searchCuratedAudio(new Request(base+"/api/open-audio/search?q="+encodeURIComponent("Sintel trailer audio"))).json();
  try{
    const {file,proof}=await save(audio.formats[0],"sintel-original.flac");
    // Server-side FFmpeg reference test; not a claim about the app's MP3 UI or a social platform.
    for(const rate of [128,192,256,320]){
      const out=path.join(dir,"reference-"+rate+".mp3");
      const encode=spawnSync("ffmpeg",["-nostdin","-v","error","-i",file,"-vn","-c:a","libmp3lame","-b:a",rate+"k","-metadata","comment="+audio.mp3Conversion.metadata.comment,out],{encoding:"utf8",timeout:90000});
      assert.equal(encode.status,0,encode.stderr);
      const result=probe(out);
      const track=result.streams.find(s=>s.codec_type==="audio");
      assert.equal(track.codec_name,"mp3");
      assert.equal(Number(track.bit_rate),rate*1000);
      assert.ok(Math.abs(Number(result.format.duration)-Number(proof.format.duration))<.5);
      decode(out);
      console.log("PASS_FFMPEG_REFERENCE_CONVERSION",JSON.stringify({rate,bytes:(await stat(out)).size,duration:Number(result.format.duration)}));
    }
  }catch(error){failures.push({source:"Sintel original audio",error:String(error.message)});}
  console.log("AUTHORIZED_ORIGINAL_FAILURES",JSON.stringify(failures));
  assert.equal(failures.length,0,"Real official-source transfer or reference conversion failed");
}finally{
  await browser?.close();
  server.closeAllConnections?.();
  await new Promise(resolve=>server.close(resolve));
  await rm(dir,{recursive:true,force:true});
}
