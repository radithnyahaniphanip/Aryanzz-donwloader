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
async function ask(model,effort="low"){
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
 sqlite.prepare("INSERT INTO ai_free_windows(user_id,window_started_at,used) VALUES(?,?,9)").run(userId,now);
 sqlite.prepare("UPDATE ai_credit_wallet SET balance=37 WHERE user_id=?").run(userId);
 let balance=37;
 for(const model of ["rollz17","early20","ary22"]){
  sqlite.prepare("UPDATE ai_free_windows SET used=9 WHERE user_id=?").run(userId);
  const trial=await ask(model);
  assert.equal(trial.status,200,JSON.stringify(trial.body));
  assert.equal(trial.body.model,model);
  assert.equal(trial.body.provider,"aryanzz");
  assert.equal(trial.body.unmetered,true);
  assert.equal(trial.body.spent,0);
  assert.equal(trial.body.freeMode,true);
  assert.equal(trial.body.credits,balance);
  assert.equal(trial.body.free.remaining,0);
  assert.equal(sqlite.prepare("SELECT used FROM ai_free_windows WHERE user_id=?").get(userId).used,10);
  const charged=await ask(model);
  assert.equal(charged.status,200,JSON.stringify(charged.body));
  assert.equal(charged.body.spent,1,"After 10 trial messages charge exactly one credit");
  assert.equal(charged.body.limitedPaid,true);
  assert.equal(charged.body.freeMode,false);
  assert.equal(charged.body.unmetered,false);
  balance-=1;
  assert.equal(charged.body.credits,balance);
  assert.equal(sqlite.prepare("SELECT used FROM ai_free_windows WHERE user_id=?").get(userId).used,10);
 }
 const advanced=await ask("ary22","high");
 assert.equal(advanced.status,200,JSON.stringify(advanced.body));
 assert.equal(advanced.body.spent,3,"High reasoning requires 3 credits immediately");
 balance-=3;
 assert.equal(advanced.body.credits,balance);
 sqlite.prepare("UPDATE ai_credit_wallet SET balance=0 WHERE user_id=?").run(userId);
 const exhausted=await ask("rollz17");
 assert.equal(exhausted.status,429);
 assert.equal(exhausted.body.code,"AI_FREE_QUOTA_EXHAUSTED");
 assert.equal(exhausted.body.free.remaining,0);
 const advancedDenied=await ask("ary22","high");
 assert.equal(advancedDenied.status,402);
 assert.equal(advancedDenied.body.code,"AI_PREMIUM_EFFORT_CREDITS_REQUIRED");
 // A five-hour boundary renews free usage; only real completed responses count.
 sqlite.prepare("UPDATE ai_free_windows SET window_started_at=? WHERE user_id=?")
  .run(now-5*60*60*1000-1000,userId);
 const renewed=await ask("early20");
 assert.equal(renewed.status,200,JSON.stringify(renewed.body));
 assert.equal(renewed.body.spent,0);
 assert.equal(renewed.body.freeMode,true);
 assert.equal(renewed.body.free.remaining,9);
 assert.equal(aiCalls,8,"Only the 8 successful chats invoke a model");
 console.log("PASS: 3 legacy models 10/5h limited, 1-credit continuation, paid High effort, 429 at zero, and timer renewal");
}finally{sqlite.close();}
