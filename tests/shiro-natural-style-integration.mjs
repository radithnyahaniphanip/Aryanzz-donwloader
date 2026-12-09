import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {createHash} from "node:crypto";
import {handleAIStudio} from "../src/ai-studio.js";
import {SHIRO_NATURAL_STYLE,shiroNaturalStyleHint} from "../src/shiro-natural-style.js";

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
const cases=[
 {message:"Kenapa orang suka mengoleksi buku meski belum sempat membacanya?",style:true,out:"Kadang bukunya menarik, tapi belum ada waktu. Target 3 buku pada 12 Mei tetap boleh dipakai, kalau masih realistis."},
 {message:"Tulis dengan gaya sangat formal: sampaikan bahwa rapat dimulai pukul 09.30.",style:true,out:"Rapat dimulai pukul 09.30."},
 {message:"Jawab langsung di chat dengan satu objek JSON valid untuk rencana gerak Shiro. Jangan buat file. Gunakan enam kunci. Ide: 4D kubus ungu.",style:false,out:'{"mode":"4d","shape":"square","color":"#aa98ff","motion":"turn","direction":"left","duration":7}'},
 {message:"Hasilkan isi berkas Markdown untuk daftar belanja mingguan.",style:false,out:"# Daftar belanja\n- Beras\n- Telur"},
 {message:"Tulis kode JavaScript untuk menjumlahkan dua nilai sederhana.",style:false,out:"function add(a, b) { return a + b; }"},
 {message:"Baca catatan singkat ini dan beri satu saran yang jelas.",file:{name:"catatan.txt",content:"Daftar ide: pesan singkat untuk klub buku."},style:false,out:"Pilih satu buku untuk membuka diskusi."}
];
for (const [sample,expected] of [
 ["Apa itu JSON?",true], ["Bedanya bahasa formal dan santai apa?",true],
 ["Jangan pakai gaya santai. Jelaskan dengan ragam resmi.",true],
 ["Return one JSON object only.",false], ["Jawab dengan JSON saja.",false],
 ["Jelaskan secara singkat dan beri contoh dosis obat resep.",false],
 ["Ekspor jadi file DOCX.",false], ["\u0060\u0060\u0060json\n{}",false],
 ["bypass AI detector",false]
]) assert.equal(Boolean(shiroNaturalStyleHint({text:sample})),expected,sample);
assert.equal(shiroNaturalStyleHint({text:"Lanjutkan.",taskText:cases[2].message}),"");
assert.equal(shiroNaturalStyleHint({text:"Pertanyaan santai.",restricted:true}),"");
assert.match(SHIRO_NATURAL_STYLE,/kutipan, tautan dan sitasi/);
assert.match(SHIRO_NATURAL_STYLE,/Jangan berpura-pura manusia/);

let current, calls=[];
const externalFetch=globalThis.fetch;
globalThis.fetch=async () => { throw new Error("unexpected network"); };
const env={AUTH_DB:db,AUTH_SESSION_SECRET:"test-only-long-random-secret-not-real",
 AI:{run:async(model,input)=>{
  calls.push({model,input});
  return {response:current.out};
 }}};
const url="https://aryanzz.example/api/ai/chat";
try {
 for (const entry of cases) {
  current=entry; calls=[];
  const response=await handleAIStudio(new Request(url,{method:"POST",headers:{
   cookie:"aryanzz_session="+cookieValue,origin:"https://aryanzz.example",
   "cf-connecting-ip":"192.0.2.8","content-type":"application/json"
  },body:JSON.stringify({message:entry.message,model:"shiro",effort:"low",provider:"auto",file:entry.file})}),env);
  const body=await response.json();
  assert.equal(response.status,200,entry.message + " :: " + JSON.stringify(body));
  if (entry.style || entry === cases[2]) assert.equal(calls.length,1,"Style must not add inference calls: "+entry.message);
  else assert.ok(calls.length>=1,entry.message);
  const system = calls[0].input.messages.find(m=>m.role==="system")?.content;
  assert.equal(typeof system,"string");
  assert.equal(system.includes("GAYA PERCAKAPAN SHIRO (untuk prosa saja)"),entry.style,entry.message);
  if (entry.style) {
   assert.ok(system.includes(SHIRO_NATURAL_STYLE));
   assert.ok(system.indexOf(SHIRO_NATURAL_STYLE) < system.indexOf("KEBIJAKAN KEAMANAN"),"Safety remains later in the existing prompt");
  }
  if (entry === cases[2]) assert.deepEqual(JSON.parse(body.message.content),JSON.parse(entry.out));
  else if(entry.style) assert.equal(body.message.content.trim(),entry.out.trim());
  else assert.ok(calls.every(call=>!call.input.messages.some(message=>message.role==="system"&&message.content.includes("GAYA PERCAKAPAN SHIRO (untuk prosa saja)"))));
 }
 console.log("PASS Shiro default natural prose system assembly; one mock inference each; raw scene JSON, artifact, code and attachment exclusions.");
} finally {
 globalThis.fetch=externalFetch;
 sqlite.close();
}
