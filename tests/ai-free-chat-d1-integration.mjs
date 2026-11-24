import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {createHash} from "node:crypto";
import {handleAIStudio} from "../src/ai-studio.js";
import {creditBalance} from "../src/ai-enhancements.js";
import {freeWindow} from "../src/ai-membership.js";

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
   async run(){const r=sqlite.prepare(query).run(...params());return {meta:{changes:r.changes}};}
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
 .run(userId,"free-test@example.invalid","member",now);
sqlite.prepare("INSERT INTO auth_sessions(token_hash,user_id,expires_at) VALUES(?,?,?)")
 .run(createHash("sha256").update(cookieValue).digest("hex"),userId,now+3600000);
let aiCalls=0;
const env={AUTH_DB:db,AUTH_SESSION_SECRET:"test-only-long-random-secret-not-real",
 AI:{run:async()=>{
  aiCalls++;
  return {response:"Aku siap mendengarkan ceritamu dengan empati, membantumu melihat situasi dengan tenang, dan memberikan saran praktis jika kamu menginginkannya."};
 }}};
const url="https://aryanzz.example/api/ai/chat";
async function ask(model){
 const response=await handleAIStudio(new Request(url,{
  method:"POST",headers:{
   cookie:"aryanzz_session="+cookieValue,
   origin:"https://aryanzz.example",
   "cf-connecting-ip":"192.0.2.8","content-type":"application/json"
  },
  body:JSON.stringify({message:"Aku ingin curhat tentang hubungan dan perasaanku.",model,effort:"low",provider:"auto"})
 }),env);
 return {status:response.status,body:await response.json()};
}
try{
 assert.equal(await creditBalance(db,userId),1000);
 await freeWindow(db,userId);
 sqlite.prepare("INSERT INTO ai_free_windows(user_id,window_started_at,used) VALUES(?,?,10)").run(userId,now);
 sqlite.prepare("UPDATE ai_credit_wallet SET balance=37 WHERE user_id=?").run(userId);
 for(const model of ["rollz17","early20","ary22"]){
  const response=await ask(model);
  assert.equal(response.status,200,JSON.stringify(response.body));
  assert.equal(response.body.model,model);
  assert.equal(response.body.provider,"aryanzz");
  assert.equal(response.body.unmetered,true);
  assert.equal(response.body.spent,0);
  assert.equal(response.body.freeMode,false);
  assert.equal(response.body.credits,37);
  assert.equal(sqlite.prepare("SELECT used FROM ai_free_windows WHERE user_id=?").get(userId).used,10);
  assert.equal(sqlite.prepare("SELECT balance FROM ai_credit_wallet WHERE user_id=?").get(userId).balance,37);
 }
 assert.equal(aiCalls,3,"Each free model must generate an actual Workers AI reply");
 console.log("PASS: 3 free models do real text inference, spend zero credits, and ignore exhausted 10/5h window");
}finally{sqlite.close();}
