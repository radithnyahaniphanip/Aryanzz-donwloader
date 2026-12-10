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


import {shiroNativePlanningHint} from "../src/shiro-native-planning.js";
import {PERSONAL_SKILLS,personalSkillContext} from "../src/ai-tool-config.js";
const marker="Panduan perencanaan bawaan Shiro (teks saja)";
const samples=[
 ["Buatkan prompt gambar cangkir merah","komposisi/rasio"],
 ["Tolong buat storyboard animasi rubah di hutan","kesinambungan subjek"],
 ["Susun rencana video 9:16 selama enam detik","aksi utama"],
 ["Tulis naskah voice-over tentang kebun","jeda/intonasi"],
 ["Rancang konsep musik untuk pembuka pertunjukan","kisaran tempo"],
 ["Bikin kerangka laporan mingguan","isi awal yang mudah diedit"]
];
for(const [text,snippet] of samples){
 const hint=shiroNativePlanningHint(text);
 assert.ok(hint.includes(marker)&&hint.includes(snippet),text);
 assert.ok(!hint.includes(text),"Template must not copy user text into the trusted system role.");
 assert.equal(shiroNativePlanningHint(text,{restricted:true}),"");
}
for(const text of [
  "Buat video 9:16 selama enam detik","Buat file PDF tentang kebun","Buat storyboard lalu unduh MP4",
  "Buat prompt gambar tanpa penjelasan","Buatkan storyboard, output JSON","/skill gsap_animation: buat storyboard",
  "/security help","Jangan buat storyboard animasi","Aku sedang membuat storyboard animasi",
  "Buat prompt gambar sesuai https://example.invalid/","Buat rencana video lalu bikin video",
  "Lanjutkan", "Jelaskan caranya", "Buat storyboard "+("a".repeat(680))
])assert.equal(shiroNativePlanningHint(text),"",text);

const prefs={activeSkills:["gsap_animation"],customSkills:[]};
const imported=PERSONAL_SKILLS.find(v=>v.id==="gsap_animation").instruction;
assert.equal(personalSkillContext(prefs,samples[1][0]),"");
assert.ok(personalSkillContext(prefs,"/skill gsap_animation: susun transisi").includes(imported));
assert.equal(shiroNativePlanningHint("/skill gsap_animation: susun transisi"),"");

const calls=[],offsite=[];
const originalFetch=globalThis.fetch;
globalThis.fetch=async(...args)=>{offsite.push(args);throw Error("External call denied by test");};
const env={AUTH_DB:db,AUTH_SESSION_SECRET:"test-only-long-random-secret-not-real",AI:{async run(_model,input){
 calls.push(input.messages||[]);return {response:"Bagi cerita menjadi awal, inti, dan penutup."};
}}};
const origin="https://aryanzz.test";
async function chat(message,extra={}){
 const before=calls.length;
 const res=await handleAIStudio(new Request(origin+"/api/ai/chat",{method:"POST",headers:{
  cookie:"aryanzz_session="+cookieValue,origin,"content-type":"application/json","cf-connecting-ip":"192.0.2.8"
 },body:JSON.stringify({message,effort:"low",...extra})}),env);
 const payload=await res.json();assert.equal(res.status,200,JSON.stringify(payload));
 assert.equal(calls.length,before+1,"Only the normal isolated text inference call is allowed.");
 assert.equal(payload.message.content,"Bagi cerita menjadi awal, inti, dan penutup.");
 return {system:calls.at(-1).find(m=>m.role==="system")?.content||"",payload,user:calls.at(-1).at(-1)?.content||""};
}
try{
 const creative=await chat(samples[1][0]);
 assert.ok(creative.system.includes(marker)&&creative.system.includes(samples[1][1]));
 assert.ok(creative.user.includes(samples[1][0]));
 assert.ok(!creative.user.includes(imported)&&!creative.user.includes(marker));
 assert.ok(!creative.payload.mediaAction&&!creative.payload.mediaLookup);
 const follow=await chat("Tolong bantu lanjutkan ide tadi.",{threadId:creative.payload.threadId});
 assert.ok(!follow.system.includes(marker),"Prior thread text cannot turn on a hint on a new turn.");
 const exact=await chat("Susun kerangka laporan, output JSON saja.");
 assert.ok(!exact.system.includes(marker));
 const files=await chat("Buat kerangka laporan mingguan",{file:{name:"catatan.txt",mimeType:"text/plain",content:"Contoh isi."}});
 assert.ok(!files.system.includes(marker));
 assert.deepEqual(offsite,[]);
 console.log("PASS Shiro native planning: six bounded text patterns, exact-output/security/imported scope guards, real handler with one fixture inference and no network");
}finally{globalThis.fetch=originalFetch;sqlite.close();}
