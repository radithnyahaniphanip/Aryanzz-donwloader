import assert from "node:assert/strict";
import {Readable,PassThrough} from "node:stream";
import {writeFile,rm} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {createVideoStitchService} from "../integrations/scrapr-bridge/ai-video-stitch.cjs";

const jobId="33333333-3333-4333-8333-333333333333";
const now=Date.now();
const urls=["https://s3-one.r2.dev/clip.mp4","https://s3-two.r2.dev/clip.mp4"];
let records=[{id:jobId,urls,ratio:"16:9",clipDurations:[15,15],expectedSeconds:30,
 createdAt:now-1000,status:"processing",progress:45,stage:"FFmpeg",size:null,error:null,storageKey:null}];
const objects=new Map();
const objectStore={
 async init(){return records.map(x=>({...x}));},
 async saveIndex(next){records=next.map(x=>({...x}));},
 async uploadVideo(key,file,size){
  const {readFile}=await import("node:fs/promises");
  const data=await readFile(file);assert.equal(data.length,size);objects.set(key,data);
 },
 async headVideo(key){const value=objects.get(key);if(!value)throw Error("missing");return {ContentLength:value.length};},
 async getVideo(key){const value=objects.get(key);if(!value)throw Error("missing");return {Body:Readable.from([value]),ContentLength:value.length};},
 async deleteVideo(key){objects.delete(key);},
 storageStatus(minFreeBytes){return {persistent:true,available:true,freeBytes:5*1024*1024*1024,usedBytes:[...objects.values()].reduce((n,x)=>n+x.length,0),minFreeBytes};}
};
const root=await import("node:fs/promises").then(x=>x.mkdtemp(path.join(os.tmpdir(),"aryanzz-object-jobs-")));
function response(){
 return {status:0,headers:null,body:null,
  writeHead(status,headers){this.status=status;this.headers=headers;},
  end(body){this.body=JSON.parse(body);}
 };
}
function request(){
 const req=Readable.from([]);req.method="GET";req.headers={};req.socket={remoteAddress:"127.0.0.1"};return req;
}
async function status(service){
 const res=response();await service.handle(request(),res,new URL("http://bridge/ai/video/stitch/"+jobId));
 assert.equal(res.status,200);return res.body;
}
async function waitReady(service){
 for(let i=0;i<200;i++){
  const data=await status(service);if(data.status==="ready")return data;
  if(data.status==="failed")throw Error(data.error||"S3-backed job failed");
  await new Promise(resolve=>setTimeout(resolve,10));
 }
 throw Error("S3-backed job did not complete");
}
const options={
 storageRoot:root,objectStore,trustedProxy:true,
 safeUrlCheck:value=>new URL(value),
 downloadVideoFile:async(url,destination)=>writeFile(destination,Buffer.alloc(2048,5)),
 probeClipFile:async file=>file.endsWith("aryanzz-video.mp4")?
  {duration:30,hasAudio:true,width:1280,height:720}:
  {duration:15,hasAudio:file.endsWith("clip-0.mp4"),width:1280,height:720},
 runFfmpegJob:async(files,target,ratio,job)=>{
  assert.equal(files.length,2);assert.equal(ratio,"16:9");assert.equal(job.expectedSeconds,30);
  await writeFile(target,Buffer.alloc(12288,8));
 }
};
let first,second;
try{
 first=createVideoStitchService(options);
 await first.ready;
 const completed=await waitReady(first);
 assert.equal(completed.fileReady,true);
 assert.equal(records.length,1);assert.equal(records[0].status,"ready");
 assert.equal(records[0].storageKey,"videos/"+jobId+".mp4");
 assert.equal(objects.get(records[0].storageKey).length,12288);
 await first.dispose();
 second=createVideoStitchService(options);
 await second.ready;
 const reloaded=await status(second);
 assert.equal(reloaded.status,"ready","job status must be rehydrated from the S3 job index");
 assert.equal(reloaded.fileReady,true);
 const file=new PassThrough();file.status=0;file.headers=null;
 file.writeHead=(code,headers)=>{file.status=code;file.headers=headers;return file;};
 await second.handle(request(),file,new URL("http://bridge/ai/video/stitch/"+jobId+"/file"));
 const chunks=[];for await(const chunk of file)chunks.push(Buffer.from(chunk));
 assert.equal(file.status,200);assert.equal(Buffer.concat(chunks).length,12288,
  "MP4 must be streamed from object storage after the Railway process restarts");
 assert.equal((await second.storageStatus()).persistent,true);
 console.log("PASS S3-backed video jobs: interrupted job resumes, final MP4 uploads, job index survives process reconstruction, and download streams from object storage.");
}finally{
 if(first)await first.dispose();
 if(second)await second.dispose();
 await rm(root,{recursive:true,force:true});
}
