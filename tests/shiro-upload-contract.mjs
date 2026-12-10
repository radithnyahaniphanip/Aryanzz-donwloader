import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {createHash} from "node:crypto";
import {handleAIStudio} from "../src/ai-studio.js";
import worker from "../src/index.js";

const sqlite=new DatabaseSync(":memory:");
sqlite.exec("PRAGMA foreign_keys=ON");
const db={
 prepare(sql){
  let args=[];
  const indexes=[...sql.matchAll(/\?(\d+)/g)].map(m=>Number(m[1])-1);
  const query=sql.replace(/\?\d+/g,"?");
  const params=()=>indexes.length?indexes.map(i=>args[i]):args;
  return {bind(...values){args=values;return this;},
   async first(){return sqlite.prepare(query).get(...params())||null;},
   async all(){return {results:sqlite.prepare(query).all(...params())};},
   async run(){const result=sqlite.prepare(query).run(...params());return {meta:{changes:result.changes}};}
  };
 },
 async batch(statements){
  sqlite.exec("BEGIN IMMEDIATE");
  try{const results=[];for(const statement of statements)results.push(await statement.run());sqlite.exec("COMMIT");return results;}
  catch(error){sqlite.exec("ROLLBACK");throw error;}
 }
};
const userId="ARY-FREEMODE",cookieValue="f".repeat(64),now=Date.now();
sqlite.exec("CREATE TABLE auth_users(id TEXT PRIMARY KEY,email TEXT,role TEXT,created_at INTEGER)");
sqlite.exec("CREATE TABLE auth_sessions(token_hash TEXT PRIMARY KEY,user_id TEXT,expires_at INTEGER)");
sqlite.exec("CREATE TABLE auth_user_bans(user_id TEXT PRIMARY KEY)");
sqlite.prepare("INSERT INTO auth_users(id,email,role,created_at) VALUES(?,?,?,?)")
 .run(userId,"shiro-test@example.invalid","member",now);
sqlite.prepare("INSERT INTO auth_sessions(token_hash,user_id,expires_at) VALUES(?,?,?)")
 .run(createHash("sha256").update(cookieValue).digest("hex"),userId,now+3600000);


import "../public/ai-document-import.js";
import {AI_CHAT_BODY_LIMIT,AI_VISION_BODY_LIMIT,validateAiChatDocument,isAiPhotoDataUrl} from "../src/ai-upload-validation.js";

const origin="https://aryanzz.test",threadId="cb810e86-9ea2-4fae-89a2-dd768ed277f7";
let providerCalls=0;
const env={AUTH_DB:db,AUTH_SESSION_SECRET:"test-only-long-random-secret-not-real",AI:{async run(){
 providerCalls++;throw new Error("Inference must not run in upload ingress tests");
}}};
const headers={"cookie":"aryanzz_session="+cookieValue,"origin":origin,"content-type":"application/json","cf-connecting-ip":"192.0.2.8"};
const send=(path,payload,overrideEnv=env)=>handleAIStudio(new Request(origin+path,{method:"POST",headers,body:JSON.stringify(payload)}),overrideEnv);
const invalidEnvelope=async(path,payload,code,status)=>{
 const result=await send(path,payload);assert.equal(result.status,status);
 assert.equal((await result.json()).code,code);
};
const filename=(name,txt,type)=>new File([txt],name,{type});
const bundle=await globalThis.ARYANZZDocumentImport.parseMany([
 filename("Perjalanan.txt","Contoh rencana perjalanan yang disusun bersama.","text/plain"),
 filename("Daftar.md","# Catatan\nIni contoh teks dokumen.","text/markdown")
]);
assert.equal(bundle.name,"2 dokumen");
const {name,content,mimeType}=bundle; // FileWorkspace's actual wire shape.
const file={name,content,mimeType};
assert.deepEqual(validateAiChatDocument(file),{valid:true,isPdf:false});
const walletReq=()=>handleAIStudio(new Request(origin+"/api/ai/wallet",{headers}),env);
const balance=async()=>{const response=await walletReq();assert.equal(response.status,200);return (await response.json()).balance;};
const initial=await balance();
try {
 const chat="/api/ai/chat",vision="/api/ai/vision",message="Ringkas isi dokumen.";
 // Exercise the exported Worker, not only its inner handler. Declared lengths
 // model a browser's known-length serialized JSON without inference or billing.
 const edge=(path,bytes,{originHeader=origin,method="POST"}={})=>worker.fetch(new Request(origin+path,{method,
  headers:{origin:originHeader,"content-type":"application/json; charset=utf-8","content-length":String(bytes)},
  ...(method==="POST"?{body:"{}"}:{})
 }),env);
 for(const [path,aligned,limit] of [[chat,2800000,AI_CHAT_BODY_LIMIT],[vision,2600000,AI_VISION_BODY_LIMIT]]){
  for(const accepted of [aligned,limit]){
   const result=await edge(path,accepted);
   assert.equal(result.status,401,"Valid declared size still requires account authentication.");
   assert.equal((await result.json()).code,"AI_LOGIN_REQUIRED");
  }
  const tooLarge=await edge(path,limit+1);
  assert.equal(tooLarge.status,413);
  assert.match((await tooLarge.json()).error,/batas keamanan/);
 }
 for(const path of ["/api/ai/status","/api/ai/chat/extra","/api/ai/vision/"]){
  const result=await edge(path,2097153);
  assert.equal(result.status,413,"Other API routes keep the 2 MiB JSON cap.");
 }
 const crossOrigin=await edge(chat,2800000,{originHeader:"https://elsewhere.invalid"});
 assert.equal(crossOrigin.status,403);
 assert.match((await crossOrigin.json()).error,/lintas situs/);
 // A valid upload reaches thread authorization instead of being rejected as a
 // filename error. An intentionally unavailable thread ends it before billing.
 const accepted=await send(chat,{message,file,threadId});
 assert.equal(accepted.status,404,JSON.stringify(await accepted.clone().json()));
 assert.match((await accepted.json()).error,/bukan milik/);
 const single=await send(chat,{message,threadId,file:{name:"Info.txt",mimeType:"text/plain",content:"Contoh dokumen."}});
 assert.equal(single.status,404);
 for(const bad of [
  {...file,name:"6 dokumen"}, {...file,mimeType:"application/octet-stream"},
  {...file,base64:"c2FtcGxl"}, {...file,content:"a".repeat(12001)},
  {name:"fake.pdf",mimeType:"application/pdf",content:"sample",base64:"JVBERi0%%%"},
  {name:"fake.pdf",mimeType:"text/plain",content:"sample"}
 ])await invalidEnvelope(chat,{message,file:bad},"AI_FILE_INVALID",400);
 await assert.rejects(()=>globalThis.ARYANZZDocumentImport.parseMany([
   filename("Tes.pdf","%PDF-1.7","application/pdf"),filename("catatan.txt","test","text/plain")
 ]),/PDF dilampirkan satu per permintaan/);

 // Owned synthetic 1x1 PNG. No customer photos or camera data are used.
 const pixel="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/2ioAAAAASUVORK5CYII=";
 assert.equal(isAiPhotoDataUrl(pixel),true);
 const photoRequest=await send(vision,{message:"Apa yang terlihat pada foto?",images:[pixel],threadId});
 assert.equal(photoRequest.status,404,JSON.stringify(await photoRequest.clone().json()));
 assert.match((await photoRequest.json()).error,/bukan milik/);
 const offline=await send(vision,{images:[pixel]},{AUTH_DB:db,AUTH_SESSION_SECRET:env.AUTH_SESSION_SECRET});
 assert.equal(offline.status,503);assert.equal((await offline.json()).code,"AI_VISION_NOT_READY");
 await invalidEnvelope(vision,{images:[pixel.replace("image/png","image/jpeg")]},"AI_IMAGE_INVALID",400);
 await invalidEnvelope(vision,{images:Array(11).fill(pixel)},"AI_IMAGE_INVALID",400);
 await invalidEnvelope(vision,{images:["data:image/png;base64,AAAA===="]},"AI_IMAGE_INVALID",400);
 for(const [path,max,code] of [[chat,AI_CHAT_BODY_LIMIT,"AI_FILE_TOO_LARGE"],[vision,AI_VISION_BODY_LIMIT,"AI_IMAGE_TOO_LARGE"]]){
  let reads=0,cancelled=false;const chunk=new Uint8Array(512*1024).fill(32);
  const stream=new ReadableStream({pull(controller){
   reads++;if(reads>40)controller.close();else controller.enqueue(chunk);
  },cancel(){cancelled=true;}});
  const oversize=await worker.fetch(new Request(origin+path,{method:"POST",headers,body:stream,duplex:"half"}),env);
  assert.equal(oversize.status,413);assert.equal((await oversize.json()).code,code);
  assert.equal(cancelled,true);assert.ok(reads<=Math.floor(max/chunk.length)+2,"Reader stops near the bound even with no Content-Length.");
 }
 assert.equal(providerCalls,0);
 assert.equal(await balance(),initial);
 assert.equal(sqlite.prepare("SELECT COUNT(*) AS c FROM ai_daily_usage").get().c,0);
 console.log("PASS Worker and Shiro upload handlers: multi-document importer matches server; valid synthetic PNG reaches auth, malformed and oversized attachments stop before billing.");
}finally{sqlite.close();}
