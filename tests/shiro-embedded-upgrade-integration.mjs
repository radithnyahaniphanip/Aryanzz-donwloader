import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {createHash} from "node:crypto";
import {handleAIStudio} from "../src/ai-studio.js";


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
const calls=[];
let blocked=false;
const env={AUTH_DB:db,AUTH_SESSION_SECRET:"test-only-long-random-secret-not-real",AI:{run:async(model,input)=>{
 calls.push(input);
 return blocked?{response:"blocked fixture",finish_reason:"content_filter"}:{response:"Contoh kode lengkap. Ini hasil fixture pengujian, bukan build yang sudah dijalankan."};
}}};
const save=globalThis.fetch;globalThis.fetch=async()=>{throw Error("No external network")};
const ask=async(message,threadId)=>{const r=await handleAIStudio(new Request("https://aryanzz.example/api/ai/chat",{method:"POST",headers:{cookie:"aryanzz_session="+cookieValue,origin:"https://aryanzz.example","cf-connecting-ip":"192.0.2.8","content-type":"application/json"},body:JSON.stringify({message,model:"shiro",effort:"low",provider:"auto",threadId})}),env);return {status:r.status,body:await r.json()};};
try{
 for(const [prompt,stack] of [
 ["Bisa ga kamu buat website toko dengan 4 halaman?","web"],
 ["Bikin game Roblox memancing","roblox"],
 ["Buat game Unity C#","unity"],
 ["Buat Unreal Engine 5 C++","unreal"],["Buat aplikasi Android Kotlin","android"],["Buat script Python 3","python"]
 ]){
  calls.length=0;const r=await ask(prompt);assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(calls.length,1);
  assert.ok(calls[0].messages[0].content.includes("TUGAS KODING ["+stack+"]"),prompt);
  if(stack==="roblox"){calls.length=0;const continued=await ask("lanjut woy",r.body.threadId);assert.equal(continued.status,200,JSON.stringify(continued.body));assert.ok(calls[0].messages[0].content.includes("TUGAS KODING [roblox]"));}
 }
 blocked=true;calls.length=0;const r=await ask("Jelaskan konsep pengujian perangkat lunak sederhana");assert.equal(r.status,502);assert.equal(r.body.category,"SAFETY");assert.equal(r.body.creditsRefunded,true);assert.equal(calls.length,1);
 console.log("PASS real embedded /api/ai/chat handler with six stack routes, continuation and blocked-result credit refund (mock models).");
}finally{globalThis.fetch=save;sqlite.close();}
