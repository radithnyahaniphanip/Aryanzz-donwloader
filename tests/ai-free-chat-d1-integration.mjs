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
async function ask(model,effort="basic"){
 const response=await handleAIStudio(new Request(url,{
  method:"POST",headers:{
   cookie:"aryanzz_session="+cookieValue,
   origin:"https://aryanzz.example",
   "cf-connecting-ip":"192.0.2.8","content-type":"application/json"
  },
  body:JSON.stringify({message:"Aku ingin curhat tentang hubungan dan perasaanku.",model,effort,provider:"auto"})
 }),env);
 return {status:response.status,body:await response.json()};
}
try{
 assert.equal(await creditBalance(db,userId),1000);
 await freeWindow(db,userId);
 sqlite.prepare("INSERT INTO ai_free_windows(user_id,window_started_at,used) VALUES(?,?,10)").run(userId,now);
 sqlite.prepare("UPDATE ai_credit_wallet SET balance=37 WHERE user_id=?").run(userId);
 for(let i=0;i<12;i++){
  const model=["rollz17","early20","ary22"][i%3],trial=await ask(model);
  assert.equal(trial.status,200,JSON.stringify(trial.body));
  assert.equal(trial.body.model,model);assert.equal(trial.body.provider,"aryanzz");
  assert.equal(trial.body.spent,0);assert.equal(trial.body.unmetered,true);assert.equal(trial.body.freeMode,true);
  assert.equal(trial.body.credits,37);assert.equal(trial.body.free.windowLimit,false);
 }
 assert.equal(sqlite.prepare("SELECT used FROM ai_free_windows WHERE user_id=?").get(userId).used,10,"Legacy rolling counter must not change");
 for(const effort of ["low","medium","high","extreme","hard-extreme","ultra-extreme","astra-max"]){
  const locked=await ask("ary22",effort);assert.equal(locked.status,403);assert.equal(locked.body.code,"AI_EFFORT_LOCKED");
 }
 assert.equal((await ask("topux","basic")).status,403);
 assert.equal((await ask("hxultra49","high")).status,403);
 assert.equal(await creditBalance(db,userId),37);
 sqlite.prepare("UPDATE ai_credit_wallet SET balance=0 WHERE user_id=?").run(userId);
 assert.equal((await ask("early20")).status,200);
 assert.equal(aiCalls,13,"Locked requests never invoke model inference");
 sqlite.prepare("INSERT INTO ai_membership_access(user_id,tier,period,expires_at,updated_at,source_order_id) VALUES(?,?,?,?,?,?)").run(userId,"starter","weekly",now+86400000,now,"verified-test-order");
 sqlite.prepare("UPDATE ai_credit_wallet SET balance=37 WHERE user_id=?").run(userId);
 const paid=await ask("ary22","low");assert.equal(paid.status,200,JSON.stringify(paid.body));assert.equal(paid.body.spent,1);assert.equal(paid.body.credits,36);
 assert.equal(paid.body.freeMode,false);
 sqlite.prepare("UPDATE ai_credit_wallet SET balance=0 WHERE user_id=?").run(userId);
 const empty=await ask("ary22","medium");assert.equal(empty.status,402);assert.equal(empty.body.code,"AI_PREMIUM_EFFORT_CREDITS_REQUIRED");
 assert.equal((await ask("ary22")).status,200);
 console.log("PASS real D1: 13 free Basic messages beyond retired window, 7 paid efforts locked, membership unlock and wallet protection");
}finally{sqlite.close();}
