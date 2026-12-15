import assert from "node:assert/strict";
import {Readable} from "node:stream";
import {mkdtemp,writeFile,rm} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {createMediaObjectStore} from "../integrations/scrapr-bridge/media-object-store.cjs";

class ListObjectsV2Command{constructor(input){this.input=input;}}
class GetObjectCommand{constructor(input){this.input=input;}}
class PutObjectCommand{constructor(input){this.input=input;}}
class HeadObjectCommand{constructor(input){this.input=input;}}
class DeleteObjectCommand{constructor(input){this.input=input;}}
const commands={ListObjectsV2Command,GetObjectCommand,PutObjectCommand,HeadObjectCommand,DeleteObjectCommand};
const objects=new Map([["jobs/index.json",Buffer.from("[]")]]);
const fakeClient={async send(command){
 const {Bucket,Key,Prefix}=command.input;
 assert.equal(Bucket,"aryanzz-media");
 if(command instanceof ListObjectsV2Command){
  return {Contents:[...objects].filter(([key])=>key.startsWith(Prefix)).map(([Key,Body])=>({Key,Size:Body.length})),IsTruncated:false};
 }
 if(command instanceof GetObjectCommand){
  const body=objects.get(Key);
  if(!body)throw Object.assign(Error("missing"),{name:"NoSuchKey",$metadata:{httpStatusCode:404}});
  return {Body:Key==="jobs/index.json"?{transformToString:async()=>body.toString("utf8")}:Readable.from([body]),ContentLength:body.length};
 }
 if(command instanceof PutObjectCommand){
  const chunks=[];
  if(typeof command.input.Body==="string"||Buffer.isBuffer(command.input.Body))chunks.push(Buffer.from(command.input.Body));
  else for await(const chunk of command.input.Body)chunks.push(Buffer.from(chunk));
  objects.set(Key,Buffer.concat(chunks));
  return {ETag:"test-etag"};
 }
 if(command instanceof HeadObjectCommand){
  const body=objects.get(Key);
  if(!body)throw Object.assign(Error("missing"),{name:"NotFound",$metadata:{httpStatusCode:404}});
  return {ContentLength:body.length};
 }
 if(command instanceof DeleteObjectCommand){objects.delete(Key);return {};}
 throw Error("Unexpected S3 command");
}};
const env={S3_ENDPOINT:"https://t3.storage.dev",S3_REGION:"auto",S3_BUCKET:"aryanzz-media",
 S3_ACCESS_KEY_ID:"test-access",S3_SECRET_ACCESS_KEY:"test-secret",S3_MAX_STORAGE_BYTES:String(5*1024*1024*1024)};
assert.equal(createMediaObjectStore({...env,S3_ENDPOINT:"http://t3.storage.dev"},{client:fakeClient,commands}),null,
 "object storage must reject non-HTTPS endpoints");
assert.equal(createMediaObjectStore({...env,S3_SECRET_ACCESS_KEY:""},{client:fakeClient,commands}),null,
 "object storage must remain disabled when a required credential is missing");
const store=createMediaObjectStore(env,{client:fakeClient,commands});
assert.ok(store,"complete S3 configuration should create the adapter");
const records=await store.init();
assert.deepEqual(records,[]);
const dir=await mkdtemp(path.join(os.tmpdir(),"aryanzz-s3-store-"));
try{
 const file=path.join(dir,"final.mp4");
 await writeFile(file,Buffer.alloc(8192,4));
 await store.uploadVideo("videos/job-1.mp4",file,8192,{jobid:"job-1"});
 await store.saveIndex([{id:"job-1",status:"ready",storageKey:"videos/job-1.mp4",size:8192}]);
 const head=await store.headVideo("videos/job-1.mp4");
 assert.equal(head.ContentLength,8192);
 const downloaded=await store.getVideo("videos/job-1.mp4");
 const chunks=[];for await(const chunk of downloaded.Body)chunks.push(Buffer.from(chunk));
 assert.equal(Buffer.concat(chunks).length,8192);
 const status=store.storageStatus(1024*1024);
 assert.equal(status.persistent,true);assert.equal(status.available,true);
 assert.equal(status.usedBytes,8192);
 await store.deleteVideo("videos/job-1.mp4",8192);
 assert.equal(store.storageStatus(1024*1024).usedBytes,0);
 const budgetObjects=new Map([["jobs/index.json",Buffer.from("[]")]]);
 const budgetClient={async send(command){
  const {Key,Prefix}=command.input;
  if(command instanceof ListObjectsV2Command)return {Contents:[...budgetObjects].filter(([key])=>key.startsWith(Prefix)).map(([Key,Body])=>({Key,Size:Body.length})),IsTruncated:false};
  if(command instanceof GetObjectCommand){const body=budgetObjects.get(Key);if(!body)throw Object.assign(Error("missing"),{name:"NoSuchKey",$metadata:{httpStatusCode:404}});return {Body:{transformToString:async()=>body.toString("utf8")},ContentLength:body.length};}
  if(command instanceof PutObjectCommand){budgetObjects.set(Key,Buffer.from(command.input.Body));return {};}
  if(command instanceof HeadObjectCommand)return {ContentLength:1};
  if(command instanceof DeleteObjectCommand){budgetObjects.delete(Key);return {};}
  throw Error("Unexpected budget-test command");
 }};
 const budgetStore=createMediaObjectStore({...env,S3_MAX_CLASS_A_REQUESTS:"3",S3_MAX_CLASS_B_REQUESTS:"2"},{client:budgetClient,commands});
 await budgetStore.init();
 assert.equal(budgetStore.storageStatus(1024).available,true);
 await budgetStore.saveIndex([]);
 assert.equal(budgetStore.storageStatus(1024).available,true);
 await budgetStore.saveIndex([]);
 assert.equal(budgetStore.storageStatus(1024).available,false,
  "new paid video jobs must stop before the configured free-tier Class A request cap");
 await budgetStore.headVideo("videos/already-existing.mp4");
 assert.equal(budgetStore.storageStatus(1024).available,false,
  "the Class B read cap must also block new paid video jobs before overage");
 console.log("PASS S3-compatible object storage: HTTPS-only endpoint, private job index, streaming MP4 upload/download, capacity accounting and expiry deletion.");
}finally{await rm(dir,{recursive:true,force:true});}
