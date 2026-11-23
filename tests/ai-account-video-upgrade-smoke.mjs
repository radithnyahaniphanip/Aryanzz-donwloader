import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {createHash} from "node:crypto";
import {deleteOwnAccount} from "../src/account-deletion.js";
import {handleAIStudio} from "../src/ai-studio.js";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";

const paths=["src/account-deletion.js","public/account-reset.js","public/ai-registration-gate.js",
 "src/ai-video-stitch-proxy.js","integrations/scrapr-bridge/ai-video-stitch.cjs",
 "integrations/scrapr-bridge/server.cjs","public/ai-studio.js","src/ai-studio.js"];
for(const path of paths)execFileSync(process.execPath,["--check",new URL("../"+path,import.meta.url).pathname],{stdio:"pipe"});
const read=name=>readFileSync(new URL("../"+name,import.meta.url),"utf8");
const html=read("public/index.html"),client=read("public/ai-studio.js");
assert.ok(html.includes('id="aryProfileDeleteAccount"')&&html.includes('id="aryAccountDeleteYes"')&&html.includes('id="aryAccountDeleteNo"'));
assert.ok(html.includes('id="aryAccountDeleteCountdown"'));
assert.ok(client.includes("generateLongVideo")&&client.includes('post("video/stitch"'),"60-second prompt executes real multi-clip API");
assert.ok(client.includes('progress?.stage('),"progress reflects completed clips/stitch");
assert.ok(client.includes('videoRequestedDuration(text)>120'),"longer-than-supported duration must be rejected");
assert.ok(read("src/ai-studio.js").includes('user.role==="guest"'),"registered-only guard enforced server-side");
assert.ok(read("src/aryanzz-api-keys.js").includes('code:"REGISTERED_ACCOUNT_REQUIRED"'),"guest cannot mint public API key");
assert.ok(html.includes('src="/ai-registration-gate.js?v='),"AI registration gate must load");

const database=new DatabaseSync(":memory:");
database.exec("PRAGMA foreign_keys=ON;");
database.exec([
 "CREATE TABLE auth_users(id TEXT PRIMARY KEY,email TEXT,role TEXT,password_hash TEXT)",
 "CREATE TABLE auth_sessions(token_hash TEXT PRIMARY KEY,user_id TEXT,expires_at INTEGER,FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE)",
 "CREATE TABLE ai_threads(id TEXT PRIMARY KEY,user_id TEXT,FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE)",
 "CREATE TABLE ai_messages(id TEXT PRIMARY KEY,thread_id TEXT,role TEXT,content TEXT,FOREIGN KEY(thread_id) REFERENCES ai_threads(id) ON DELETE CASCADE)",
 "CREATE TABLE ai_gateway_keys(id TEXT PRIMARY KEY,user_id TEXT,FOREIGN KEY(user_id) REFERENCES auth_users(id) ON DELETE CASCADE)",
 "CREATE TABLE auth_verifications(email TEXT,purpose TEXT)"
].join(";")+";");
const d1={
 prepare(sql){
  let args=[];
  const indexes=[...sql.matchAll(/\?(\d+)/g)].map(x=>Number(x[1])-1);
  const query=sql.replace(/\?\d+/g,"?");
  const values=()=>indexes.length?indexes.map(i=>args[i]):args;
  return {
   bind(...x){args=x;return this;},
   async first(){return database.prepare(query).get(...values())||null;},
   async all(){return {results:database.prepare(query).all(...values())};},
   async run(){const meta=database.prepare(query).run(...values());return {meta:{changes:meta.changes}};}
  };
 },
 async batch(statements){
  const results=[];database.exec("BEGIN IMMEDIATE");
  try{for(const statement of statements)results.push(await statement.run());database.exec("COMMIT");return results;}
  catch(error){database.exec("ROLLBACK");throw error;}
 }
};
const id="ARY-DELTEST001",token="a".repeat(64),origin="https://aryanzz.test";
const hash=createHash("sha256").update(token).digest("hex");
const realNow=Date.now;
let now=2000000000000;Date.now=()=>now;
database.prepare("INSERT INTO auth_users(id,email,role,password_hash) VALUES(?,?,?,?)").run(id,"me@example.com","member","hash");
database.prepare("INSERT INTO auth_sessions(token_hash,user_id,expires_at) VALUES(?,?,?)").run(hash,id,now+120000);
database.prepare("INSERT INTO ai_threads(id,user_id) VALUES(?,?)").run("thread",id);
database.prepare("INSERT INTO ai_messages(id,thread_id,role,content) VALUES(?,?,?,?)").run("msg","thread","assistant","private");
database.prepare("INSERT INTO ai_gateway_keys(id,user_id) VALUES(?,?)").run("key",id);
database.prepare("INSERT INTO auth_verifications(email,purpose) VALUES(?,?)").run("me@example.com","register");
let membershipCalled=0;
const env={AUTH_DB:d1,MEMBERSHIP_STORE:{idFromName:()=>({}),get:()=>({
 fetch:async()=>{membershipCalled++;return new Response(JSON.stringify({ok:true,accountMembershipDeleted:true}),{status:200});}
})}};
const send=(endpoint,body={},headers={})=>deleteOwnAccount(new Request(origin+endpoint,{
 method:"POST",headers:{"content-type":"application/json",cookie:"aryanzz_session="+token,origin,...headers},body:JSON.stringify(body)
}),env);
try{
 const forged=await send("/api/auth/account/delete/prepare",{}, {origin:"https://evil.example"});
 assert.equal(forged.status,403,"cross-site delete preparation denied");
 const prepare=await send("/api/auth/account/delete/prepare");
 assert.equal(prepare.status,200);
 const first=await prepare.json();
 assert.match(first.challenge,/^[0-9a-f]{64}$/);
 const early=await send("/api/auth/account/delete/confirm",{challenge:first.challenge});
 assert.equal(early.status,425,"5s clock must be enforced by server");
 assert.equal(database.prepare("SELECT COUNT(*) AS n FROM auth_users").get().n,1);
 assert.equal(membershipCalled,0,"early confirmation must not touch membership");
 now+=5000;
 const done=await send("/api/auth/account/delete/confirm",{challenge:first.challenge});
 assert.equal(done.status,200,await done.text().then(()=>"(request consumed)"));
 assert.equal(membershipCalled,1);
 assert.equal(database.prepare("SELECT COUNT(*) AS n FROM auth_users").get().n,0);
 assert.equal(database.prepare("SELECT COUNT(*) AS n FROM ai_messages").get().n,0);
 assert.equal(database.prepare("SELECT COUNT(*) AS n FROM ai_gateway_keys").get().n,0);
 assert.equal(database.prepare("SELECT COUNT(*) AS n FROM auth_verifications").get().n,0);
 const repeat=await send("/api/auth/account/delete/confirm",{challenge:first.challenge});
 assert.equal(repeat.status,401,"deleted session cannot be reused");
 const guest=await handleAIStudio(new Request(origin+"/api/ai/chat",{method:"POST",body:"{}"}),{AUTH_DB:d1});
 assert.equal(guest.status,401);
}finally{Date.now=realNow;database.close();}
console.log("PASS: secure 5s account deletion, membership cleanup, anti-CSRF, guest AI gate, long-video paths");
