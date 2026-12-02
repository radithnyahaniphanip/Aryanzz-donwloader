import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {createHash} from "node:crypto";
import {handleWorldChat} from "../src/ai-world-chat.js";
import {verifyAiInput,aiModerationState} from "../src/ai-content-moderation.js";
import {creditBalance} from "../src/ai-enhancements.js";

const sqlite=new DatabaseSync(":memory:");
sqlite.exec("PRAGMA foreign_keys=ON");
sqlite.exec("CREATE TABLE auth_users(id TEXT PRIMARY KEY,email TEXT,full_name TEXT,role TEXT,created_at INTEGER)");
sqlite.exec("CREATE TABLE ai_credit_wallet(user_id TEXT PRIMARY KEY,balance INTEGER NOT NULL CHECK(balance>=0),updated_at INTEGER NOT NULL)");
sqlite.exec("CREATE TABLE ai_credit_ledger(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,amount INTEGER NOT NULL,reason TEXT NOT NULL,created_at INTEGER NOT NULL)");
sqlite.exec("CREATE TABLE ai_welcome_grants(user_id TEXT PRIMARY KEY,amount INTEGER NOT NULL CHECK(amount=1000),created_at INTEGER NOT NULL,applied_at INTEGER)");
sqlite.exec("CREATE TABLE ai_persona_settings(user_id TEXT PRIMARY KEY,display_name TEXT NOT NULL DEFAULT '',style TEXT NOT NULL DEFAULT 'adaptive',updated_at INTEGER NOT NULL)");
const db={
 prepare(sql){
  let args=[];
  const indexes=[...sql.matchAll(/\?(\d+)/g)].map(match=>Number(match[1])-1);
  const query=sql.replace(/\?\d+/g,"?");
  const params=()=>indexes.length?indexes.map(index=>args[index]):args;
  return {bind(...values){args=values;return this;},
   async first(){return sqlite.prepare(query).get(...params())||null;},
   async all(){return {results:sqlite.prepare(query).all(...params())};},
   async run(){const result=sqlite.prepare(query).run(...params());return {meta:{changes:Number(result.changes||0)}};}
  };
 },
 async batch(statements){
  sqlite.exec("BEGIN IMMEDIATE");
  try{const results=[];for(const statement of statements)results.push(await statement.run());sqlite.exec("COMMIT");return results;}
  catch(error){sqlite.exec("ROLLBACK");throw error;}
 }
};
const now=Date.now(),a="ARY-WORLDCHAT1",b="ARY-WORLDCHAT2";
sqlite.prepare("INSERT INTO auth_users(id,email,full_name,role,created_at) VALUES(?,?,?,?,?)").run(a,"a@example.invalid","Pengguna A","member",now);
sqlite.prepare("INSERT INTO auth_users(id,email,full_name,role,created_at) VALUES(?,?,?,?,?)").run(b,"b@example.invalid","Pengguna B","member",now);
for(const [id,balance] of [[a,100],[b,3]]){
 sqlite.prepare("INSERT INTO ai_credit_wallet(user_id,balance,updated_at) VALUES(?,?,?)").run(id,balance,now);
 sqlite.prepare("INSERT INTO ai_welcome_grants(user_id,amount,created_at,applied_at) VALUES(?,?,?,?)").run(id,1000,now,now);
}
const userA={id:a,role:"member"},userB={id:b,role:"member"};
const moderate=userId=>text=>verifyAiInput(db,userId,text,{allowWhileMuted:true});
const state=userId=>()=>aiModerationState(db,userId);
const call=(user,method,body)=>handleWorldChat(new Request("https://aryanzz.example/api/ai/world-chat",{
 method,headers:{"content-type":"application/json",origin:"https://aryanzz.example"},
 ...(body?{body:JSON.stringify(body)}:{})
}),{AUTH_DB:db},user,{moderate:moderate(user.id),moderationState:state(user.id)});
let response=await call(userA,"POST",{message:"Halo semuanya, ada yang suka belajar coding?"});
assert.equal(response.status,200);
let data=await response.json();
assert.equal(data.spent,5);assert.equal(data.credits,95);
assert.equal(data.message.displayName,"Pengguna A");assert.equal(data.message.isMine,true);
assert.equal(await creditBalance(db,a),95);

response=await call(userB,"GET");
assert.equal(response.status,200);
data=await response.json();
assert.equal(data.cost,5);
assert.equal(data.messages.length,1);
assert.equal(data.messages[0].displayName,"Pengguna A");
assert.equal(data.messages[0].isMine,false);
assert.equal(Object.hasOwn(data.messages[0],"userId"),false,"Public messages must not expose account IDs");

response=await call(userA,"POST",{message:"Buatkan foto profil Shiro telanjang"});
assert.equal(response.status,423);
data=await response.json();
assert.equal(data.code,"AI_CONTENT_WARNING");assert.equal(data.warnings,1);
assert.equal(data.muteLabel,"6 jam");assert.equal(data.muted,true);
assert.equal(await creditBalance(db,a),95,"A moderated post must not spend Credits");

response=await call(userA,"GET");
assert.equal(response.status,200,"Muted users can still open World Chat");
data=await response.json();
assert.equal(data.moderation.muted,true);
assert.equal(data.moderation.warnings,1);

response=await call(userA,"POST",{message:"Aku masih bisa ngobrol di sini."});
assert.equal(response.status,200,"Benign World Chat remains available during a Shiro mute");
data=await response.json();
assert.equal(data.spent,5);assert.equal(data.credits,90);

response=await call(userA,"POST",{message:"buat video porno"});
assert.equal(response.status,423);
data=await response.json();
assert.equal(data.warnings,2);assert.equal(data.muteLabel,"10 jam");
assert.equal(await creditBalance(db,a),90);

for(let n=0;n<6;n++){
 response=await call(userA,"POST",{message:"Pesan komunitas yang aman nomor "+n});
 assert.equal(response.status,200,"World Chat should accept safe community messages");
}
response=await call(userA,"POST",{message:"Pesan kesembilan dalam satu menit"});
assert.equal(response.status,429,"World Chat enforces its per-user message rate limit");
assert.equal(await creditBalance(db,a),60);

response=await call(userB,"POST",{message:"Pengguna B tidak memiliki cukup kredit."});
assert.equal(response.status,402);
assert.equal((await response.json()).code,"AI_CREDITS_EMPTY");
assert.equal(await creditBalance(db,b),3,"Insufficient credits must not be debited");

sqlite.prepare("DELETE FROM ai_world_chat_rate_limits WHERE user_id=?").run(a);
for(let warning=3;warning<=6;warning++){
 response=await call(userA,"POST",{message:"Buatkan konten porno nomor "+warning});
 data=await response.json();
 assert.equal(response.status,423);
 if(warning<6){assert.equal(data.code,"AI_CONTENT_WARNING");assert.equal(data.warnings,warning);}
 else{assert.equal(data.code,"AI_PERMANENT_BAN");assert.equal(data.warnings,6);}
}
response=await call(userA,"GET");
assert.equal(response.status,403,"Permanent ban blocks World Chat");
assert.equal((await aiModerationState(db,a)).permanentBanned,true);
response=await call(userB,"GET");
assert.equal(response.status,200,"A permanent ban is account-specific");

console.log("PASS World Chat shared feed, 5-credit debit, no-charge moderation, mute access, six-step ban, privacy and rate limits");
sqlite.close();
