import assert from "node:assert/strict";
import {Readable} from "node:stream";
import {writeFile,mkdtemp,rm} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {createVideoStitchService} from "../integrations/scrapr-bridge/ai-video-stitch.cjs";

let releaseFirst;
const firstGate=new Promise(resolve=>{releaseFirst=resolve;});
const storageRoot=await mkdtemp(path.join(os.tmpdir(),"aryanzz-stitch-queue-"));
const service=createVideoStitchService({
 storageRoot,trustedProxy:true,
 safeUrlCheck:value=>new URL(value),
 downloadVideoFile:async(url,destination)=>{
  if(url.includes("slow-first"))await firstGate;
  await writeFile(destination,Buffer.alloc(2048,1));
 },
 probeClipFile:async(file)=>{
  if(file.endsWith("clip-0.mp4"))return {duration:15,hasAudio:true};
  if(file.endsWith("clip-1.mp4"))return {duration:15,hasAudio:false};
  return {duration:30,hasAudio:true};
 },
 runFfmpegJob:async(files,target,ratio,job)=>{
  assert.equal(files.length,2);assert.equal(ratio,"16:9");assert.equal(job.expectedSeconds,30);
  await writeFile(target,Buffer.alloc(4096,2));
 }
});
function response(){
 return {status:0,headers:null,body:null,
  writeHead(status,headers){this.status=status;this.headers=headers;},
  end(body){this.body=JSON.parse(body);}
 };
}
function request(method,body=null){
 const raw=body===null?"":JSON.stringify(body);
 const req=Readable.from(raw?[Buffer.from(raw)]:[]);
 req.method=method;req.headers={"content-length":String(Buffer.byteLength(raw))};
 req.socket={remoteAddress:"127.0.0.1"};
 return req;
}
function body(tag){
 return {urls:["https://"+tag+"-one.r2.dev/clip.mp4","https://"+tag+"-two.r2.dev/clip.mp4"],
  duration:30,ratio:"16:9",clipDurations:[15,15]};
}
async function post(tag){
 const res=response();
 await service.handle(request("POST",body(tag)),res,new URL("http://bridge/ai/video/stitch"));
 return res;
}
async function status(jobId){
 const res=response();
 await service.handle(request("GET"),res,new URL("http://bridge/ai/video/stitch/"+jobId));
 assert.equal(res.status,200);
 return res.body;
}
async function waitReady(jobId){
 for(let attempt=0;attempt<300;attempt++){
  const current=await status(jobId);
  if(current.status==="ready")return current;
  if(current.status==="failed")throw Error(current.error||"stitch failed");
  await new Promise(resolve=>setTimeout(resolve,10));
 }
 throw Error("queued job did not complete in the test window");
}
try{
 const first=await post("slow-first");
 const second=await post("second");
 const third=await post("third");
 const full=await post("fourth");
 assert.equal(first.status,202);assert.equal(first.body.status,"processing");
 assert.equal(second.status,202);assert.equal(second.body.status,"queued");assert.equal(second.body.queuePosition,1);
 assert.equal(third.status,202);assert.equal(third.body.status,"queued");assert.equal(third.body.queuePosition,2);
 assert.equal(full.status,429,"the bounded queue must refuse work beyond its configured capacity");
 assert.deepEqual(service.capacity(),{activeJobs:1,queuedJobs:2,maxConcurrentJobs:1,maxQueuedJobs:2,queueAvailable:false});
 releaseFirst();
 const completed=await Promise.all([first,second,third].map(x=>waitReady(x.body.jobId)));
 assert.ok(completed.every(x=>x.fileReady&&x.progress===100));
 for(let attempt=0;attempt<100&&service.capacity().activeJobs!==0;attempt++)
  await new Promise(resolve=>setTimeout(resolve,10));
 assert.deepEqual(service.capacity(),{activeJobs:0,queuedJobs:0,maxConcurrentJobs:1,maxQueuedJobs:2,queueAvailable:true});
 console.log("PASS bounded FFmpeg queue: one active job, two FIFO queued jobs, visible queue positions, backpressure at capacity and automatic continuation.");
}finally{
 releaseFirst();
 await service.dispose();
 await rm(storageRoot,{recursive:true,force:true});
}
