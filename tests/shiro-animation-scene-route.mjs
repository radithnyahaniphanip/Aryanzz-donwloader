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

import {PERSONAL_SKILLS} from "../src/ai-tool-config.js";
import {SHIRO_NATURAL_STYLE} from "../src/shiro-natural-style.js";

const origin="https://aryanzz.test",calls=[];
let answer="Mulai dari brief yang jelas.",outbound=0;
const original=globalThis.fetch;
globalThis.fetch=async()=>{outbound++;throw Error("Unexpected external network in scene QA");};
const env={AUTH_DB:db,AUTH_SESSION_SECRET:"test-only-long-random-secret-not-real",AI:{run:async(model,input)=>{
 calls.push(input);return {response:answer};
}}};
const post=async(path,value)=>{
 const response=await handleAIStudio(new Request(origin+path,{method:"POST",headers:{
  cookie:"aryanzz_session="+cookieValue,origin,"content-type":"application/json","cf-connecting-ip":"192.0.2.8"
 },body:JSON.stringify(value)}),env);
 const data=await response.json();
 assert.equal(response.status,200,JSON.stringify(data));
 return data;
};
const ask=(message,scenePlan,threadId)=>post("/api/ai/chat",{message,scenePlan,threadId,model:"shiro",effort:"low",provider:"auto"});
const system=call=>call.messages.find(x=>x.role==="system")?.content||"";
const contents=call=>call.messages.map(x=>x.content).join("\n");
try{
 const saved=await post("/api/ai/tools/skills",{activeSkills:["gsap_animation","generate_fresh_ideas"],customSkills:[]});
 assert.deepEqual(saved.state.activeSkills,["gsap_animation","generate_fresh_ideas"]);
 const normal=await ask("Kenapa orang suka mengoleksi buku meski belum sempat membacanya?",true);
 assert.equal(normal.message.content,answer);
 assert.ok(system(calls[0]).includes(SHIRO_NATURAL_STYLE),"A flag without the full verified prompt never enters scene mode");
 const gsap=PERSONAL_SKILLS.find(s=>s.id==="gsap_animation").instruction;
 const native=PERSONAL_SKILLS.find(s=>s.id==="generate_fresh_ideas").instruction;
 const guided=await ask("/skill gsap_animation: susun urutan gerak dan transisi sederhana.");
 assert.ok(contents(calls[1]).includes(gsap),"Previously published Skills still invoke on a direct command");
 assert.ok(contents(calls[1]).includes(native));
 const plan={mode:"4d",shape:"square",color:"#aa85f4",motion:"turn",direction:"left",duration:7};
 answer=JSON.stringify(plan);
 const scene=await ask("Jawab langsung di chat dengan satu objek JSON valid untuk rencana gerak Shiro. Tanpa berkas atau kata tambahan.\n\nIde: kubus 4D; sebutan kode JavaScript hanyalah deskripsi visual.",true,guided.threadId);
 assert.equal(scene.threadId,guided.threadId);
 assert.ok(!contents(calls[2]).includes("susun urutan gerak dan transisi sederhana"));
 assert.deepEqual(JSON.parse(scene.message.content),plan);
 assert.ok(system(calls[2]).includes("tepat enam kunci"));
 assert.ok(system(calls[2]).includes("KEBIJAKAN KEAMANAN PRIORITAS TERTINGGI"));
 assert.doesNotMatch(system(calls[2]),/TUGAS KODING|GAYA PERCAKAPAN SHIRO/);
 assert.ok(!contents(calls[2]).includes(gsap)&&!contents(calls[2]).includes(native));
 assert.deepEqual(scene.toolSuggestions,[]);
 assert.equal(calls.length,3,"Each explicit mock chat uses its normal single inference");
 assert.equal(outbound,0);
 console.log("PASS combined Shiro route: existing Humanizer and Skills, strict text-only scene, normal gates, no external calls or redundant inference.");
}finally{
 globalThis.fetch=original;sqlite.close();
}
