"use strict";
const fs=require("node:fs");
const path=require("node:path");

function createMediaObjectStore(env=process.env,{client=null,commands=null}={}){
 const endpoint=String(env.S3_ENDPOINT||"").trim();
 const bucket=String(env.S3_BUCKET||"").trim();
 const accessKeyId=String(env.S3_ACCESS_KEY_ID||"").trim();
 const secretAccessKey=String(env.S3_SECRET_ACCESS_KEY||"").trim();
 if(!endpoint||!bucket||!accessKeyId||!secretAccessKey)return null;
 let parsed;
 try{parsed=new URL(endpoint);}catch{return null;}
 if(parsed.protocol!=="https:"||parsed.username||parsed.password||parsed.port||parsed.pathname!=="/"||parsed.search||parsed.hash)return null;
 if(!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket))return null;
 let sdk=commands;
 if(!client||!sdk){
  try{sdk=require("@aws-sdk/client-s3");}catch{return null;}
 }
 const s3=client||new sdk.S3Client({
  region:String(env.S3_REGION||"auto"),
  endpoint:parsed.origin,
  forcePathStyle:String(env.S3_FORCE_PATH_STYLE||"true")!=="false",
  credentials:{accessKeyId,secretAccessKey},
  maxAttempts:3
 });
 const maxBytes=Math.max(256*1024*1024,Number(env.S3_MAX_STORAGE_BYTES)||5*1024*1024*1024);
 let usedBytes=0,initialized=false;
 async function readBody(body){
  if(body?.transformToString)return body.transformToString();
  const chunks=[];for await(const chunk of body||[])chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8");
 }
 async function init(){
  let token=null,total=0;
  do{
   const page=await s3.send(new sdk.ListObjectsV2Command({Bucket:bucket,Prefix:"videos/",ContinuationToken:token||undefined}));
   for(const item of page.Contents||[])total+=Math.max(0,Number(item.Size)||0);
   token=page.IsTruncated?page.NextContinuationToken:null;
  }while(token);
  usedBytes=total;
  let records=[];
  try{
   const result=await s3.send(new sdk.GetObjectCommand({Bucket:bucket,Key:"jobs/index.json"}));
   const raw=await readBody(result.Body);
   const parsedIndex=JSON.parse(raw);
   if(!Array.isArray(parsedIndex))throw Error("S3_JOB_INDEX_INVALID");
   records=parsedIndex;
  }catch(error){
   const status=Number(error?.$metadata?.httpStatusCode||0);
   if(status!==404&&error?.name!=="NoSuchKey"&&error?.name!=="NotFound")throw error;
  }
  initialized=true;
  return records;
 }
 async function saveIndex(records){
  if(!initialized)throw Error("S3_STORAGE_NOT_INITIALIZED");
  await s3.send(new sdk.PutObjectCommand({
   Bucket:bucket,Key:"jobs/index.json",Body:JSON.stringify(records),
   ContentType:"application/json",CacheControl:"private, no-store"
  }));
 }
 async function uploadVideo(key,file,size,metadata={}){
  if(!initialized)throw Error("S3_STORAGE_NOT_INITIALIZED");
  await s3.send(new sdk.PutObjectCommand({
   Bucket:bucket,Key:key,Body:fs.createReadStream(file),ContentLength:size,
   ContentType:"video/mp4",CacheControl:"private, max-age=604800",Metadata:metadata
  }));
  usedBytes+=size;
 }
 async function headVideo(key){
  return s3.send(new sdk.HeadObjectCommand({Bucket:bucket,Key:key}));
 }
 async function getVideo(key){
  return s3.send(new sdk.GetObjectCommand({Bucket:bucket,Key:key}));
 }
 async function deleteVideo(key,size=0){
  await s3.send(new sdk.DeleteObjectCommand({Bucket:bucket,Key:key}));
  usedBytes=Math.max(0,usedBytes-Math.max(0,Number(size)||0));
 }
 function storageStatus(minFreeBytes){
  const freeBytes=Math.max(0,maxBytes-usedBytes);
  return {persistent:true,available:initialized&&freeBytes>=minFreeBytes,
   freeBytes,usedBytes,maxBytes};
 }
 return {bucket,init,saveIndex,uploadVideo,headVideo,getVideo,deleteVideo,storageStatus};
}
module.exports={createMediaObjectStore};
