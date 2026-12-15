import assert from "node:assert/strict";
import {mkdtemp,mkdir,writeFile,stat,rm} from "node:fs/promises";
import {Readable,PassThrough} from "node:stream";
import os from "node:os";
import path from "node:path";
import {createVideoStitchService} from "../integrations/scrapr-bridge/ai-video-stitch.cjs";

const root=await mkdtemp(path.join(os.tmpdir(),"aryanzz-video-persistence-"));
const now=Date.now();
const readyId="11111111-1111-4111-8111-111111111111";
const processingId="22222222-2222-4222-8222-222222222222";
const urls=["https://persist-one.r2.dev/clip.mp4","https://persist-two.r2.dev/clip.mp4"];
const record=(id,status)=>({id,urls,ratio:"16:9",clipDurations:[15,15],expectedSeconds:30,
 createdAt:now-1000,status,progress:status==="ready"?100:42,
 stage:status==="ready"?"MP4 siap":"Menggabungkan",size:status==="ready"?4096:null,error:null});
function jsonResponse(){
 return {status:0,headers:null,body:null,
  writeHead(status,headers){this.status=status;this.headers=headers;},
  end(body){this.body=JSON.parse(body);}
 };
}
function request(url){
 const req=Readable.from([]);req.method="GET";req.headers={};req.socket={remoteAddress:"127.0.0.1"};return req;
}
async function readStatus(service,id){
 const res=jsonResponse();
 await service.handle(request("GET"),res,new URL("http://bridge/ai/video/stitch/"+id));
 assert.equal(res.status,200);
 return res.body;
}
async function waitReady(service,id){
 for(let i=0;i<200;i++){
  const current=await readStatus(service,id);
  if(current.status==="ready")return current;
  if(current.status==="failed")throw Error(current.error||"recovered job failed");
  await new Promise(resolve=>setTimeout(resolve,10));
 }
 throw Error("persisted processing job did not recover");
}
try{
 const readyDir=path.join(root,readyId),processingDir=path.join(root,processingId);
 await Promise.all([mkdir(readyDir,{recursive:true}),mkdir(processingDir,{recursive:true})]);
 await writeFile(path.join(readyDir,"aryanzz-video.mp4"),Buffer.alloc(4096,7),{mode:0o600});
 await Promise.all([
  writeFile(path.join(readyDir,"job.json"),JSON.stringify(record(readyId,"ready")),{mode:0o600}),
  writeFile(path.join(processingDir,"job.json"),JSON.stringify(record(processingId,"processing")),{mode:0o600})
 ]);
 const service=createVideoStitchService({
  storageRoot:root,trustedProxy:true,
  safeUrlCheck:value=>new URL(value),
  downloadVideoFile:async(url,destination)=>writeFile(destination,Buffer.alloc(2048,3),{mode:0o600}),
  probeClipFile:async file=>file.endsWith("aryanzz-video.mp4")?
   {duration:30,hasAudio:true,width:1280,height:720}:
   {duration:15,hasAudio:file.endsWith("clip-0.mp4"),width:1280,height:720},
  runFfmpegJob:async(files,target,ratio,job)=>{
   assert.equal(files.length,2);assert.equal(ratio,"16:9");assert.equal(job.expectedSeconds,30);
   await writeFile(target,Buffer.alloc(8192,9),{mode:0o600});
  }
 });
 await service.ready;
 const recoveredReady=await readStatus(service,readyId);
 assert.equal(recoveredReady.status,"ready","completed MP4 jobs must be reloaded from the Railway volume");
 assert.equal(recoveredReady.fileReady,true);
 assert.equal(recoveredReady.expiresAt,now-1000+7*24*60*60*1000);
 const recoveredProcessing=await waitReady(service,processingId);
 assert.equal(recoveredProcessing.fileReady,true,"interrupted processing jobs must resume from saved metadata without new provider generation");
 const output=path.join(processingDir,"aryanzz-video.mp4");
 assert.ok((await stat(output)).size>1000,"the resumed job must persist the assembled MP4 on the volume");
 const file=new PassThrough();
 file.status=0;file.headers=null;
 file.writeHead=(status,headers)=>{file.status=status;file.headers=headers;return file;};
 await service.handle(request("GET"),file,new URL("http://bridge/ai/video/stitch/"+readyId+"/file"));
 const chunks=[];for await(const chunk of file)chunks.push(chunk);
 const bytes=Buffer.concat(chunks);
 assert.equal(file.status,200);assert.equal(file.headers["content-type"],"video/mp4");
 assert.equal(bytes.length,4096,"the same MP4 must remain downloadable after service reconstruction");
 assert.equal(service.capacity().activeJobs,0);
 await service.dispose();
 console.log("PASS local persistent-storage fallback: ready MP4 survives service restart, interrupted jobs resume, and the same output remains downloadable.");
}finally{
 await rm(root,{recursive:true,force:true});
}
