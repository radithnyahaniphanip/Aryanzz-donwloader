import assert from "node:assert/strict";

// Exercise the real FFmpeg bridge with local synthetic media, no model or network.
{
 const {createRequire}=await import("node:module");
 const require=createRequire(import.meta.url);
 const {execFileSync}=require("node:child_process"),{createServer}=require("node:http"),
  {mkdtemp,readFile,writeFile,rm}=require("node:fs/promises"),{tmpdir}=require("node:os"),
  {join}=require("node:path"),dns=require("node:dns/promises");
 const {createVideoStitchService}=require("../integrations/scrapr-bridge/ai-video-stitch.cjs");
 const dir=await mkdtemp(join(tmpdir(),"shiro-stitch-audio-test-"));
 const oldFetch=globalThis.fetch,oldLookup=dns.lookup,oldTmp=process.env.TMPDIR;
 const audioByClip=[370,0,690],colors=["red","green","blue"],files=[];
 let server;
 try{
  process.env.TMPDIR=dir;
  for(let i=0;i<3;i++){
   const file=join(dir,"source-"+i+".mp4"), hz=audioByClip[i];
   execFileSync("ffmpeg",["-nostdin","-v","error","-f","lavfi","-i","color=c="+colors[i]+":s=160x90:r=30:d=1",
    ...(hz?["-f","lavfi","-i","sine=frequency="+hz+":sample_rate=44100:duration="+(i===2?"0.45":"1"),"-c:a","aac"]:[]),
    "-c:v","libx264","-threads","1","-pix_fmt","yuv420p",file]);
   files.push(await readFile(file));
  }
  const urls=files.map((_,i)=>"https://fixture.r2.dev/source-"+i+".mp4");
  dns.lookup=async host=>{
   assert.equal(host,"fixture.r2.dev");
   return [{address:"192.0.2.40",family:4}];
  };
  globalThis.fetch=async value=>{
   const i=urls.indexOf(String(value));assert.ok(i>=0);
   return new Response(files[i],{headers:{"content-type":"video/mp4"}});
  };
  const bridge=createVideoStitchService({
   verifyProof:async payload=>payload.authorizationToken==="b".repeat(64)&&payload.duration===3
  });
  server=createServer((req,res)=>void bridge.handle(req,res,new URL(req.url,"http://stitch.test")));
  await new Promise((resolve,reject)=>server.once("error",reject).listen(0,"127.0.0.1",resolve));
  const root="http://127.0.0.1:"+server.address().port+"/ai/video/stitch";
  const created=await oldFetch(root,{method:"POST",body:JSON.stringify({
   urls,duration:3,ratio:"16:9",authorizationToken:"b".repeat(64)
  })});
  assert.equal(created.status,202);
  const {jobId}=await created.json();
  let state;
  for(let i=0;i<180;i++){
   state=await (await oldFetch(root+"/"+jobId)).json();
   if(state.status!=="processing")break;
   await new Promise(resolve=>setTimeout(resolve,100));
  }
  assert.equal(state.status,"ready",state.error);
  const response=await oldFetch(root+"/"+jobId+"/file");
  assert.equal(response.status,200);
  const output=join(dir,"joined.mp4");
  await writeFile(output,Buffer.from(await response.arrayBuffer()));
  const info=JSON.parse(execFileSync("ffprobe",["-v","error","-show_entries",
   "format=duration:stream=codec_name,sample_rate,channels","-of","json",output],{encoding:"utf8"}));
  assert.ok(Math.abs(Number(info.format.duration)-3)<.06,"audio must not extend the joined video");
  assert.ok(info.streams.some(s=>s.codec_name==="aac"&&s.channels===2&&s.sample_rate==="48000"));
  function inspect(ss){
   const pcm=execFileSync("ffmpeg",["-nostdin","-v","error","-ss",String(ss),"-i",output,
    "-t","0.15","-vn","-ar","8000","-ac","1","-f","s16le","-"]);
   assert.equal(pcm.length,2400);
   let energy=0,cross=0,previous=0;
   for(let i=0;i<pcm.length;i+=2){
    const value=pcm.readInt16LE(i);energy+=value*value;
    if(i&&value>=0&&previous<0)cross++;
    previous=value;
   }
   return {rms:Math.sqrt(energy/(pcm.length/2)),hz:cross/.15};
  }
  const first=inspect(.2),missing=inspect(1.2),last=inspect(2.15),tail=inspect(2.7);
  assert.ok(first.rms>200&&Math.abs(first.hz-370)<20,"first source tone retained");
  assert.ok(missing.rms<30,"clip without a sound track is silent");
  assert.ok(last.rms>200&&Math.abs(last.hz-690)<20,"last source tone retained after silence");
  assert.ok(tail.rms<30,"short source audio padded instead of stretching video");
  console.log("PASS real FFmpeg H.264/AAC stitch, ordered tones, silent clip and short audio");
 }finally{
  globalThis.fetch=oldFetch;dns.lookup=oldLookup;
  if(oldTmp===undefined)delete process.env.TMPDIR;else process.env.TMPDIR=oldTmp;
  if(server)await new Promise(resolve=>server.close(resolve));
  await rm(dir,{recursive:true,force:true});
 }
}
