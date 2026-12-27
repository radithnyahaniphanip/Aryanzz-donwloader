import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {handleAuthRequest} from "../src/auth.js";
import {readFileSync} from "node:fs";
const db=new DatabaseSync(":memory:");
db.exec("PRAGMA foreign_keys=ON");
const records=[];
let batchQueue=Promise.resolve();
const d1={batch(stmts){const task=batchQueue.then(async()=>{db.exec("BEGIN");try{const out=[];for(const s of stmts)out.push(await s.run());db.exec("COMMIT");return out;}catch(error){db.exec("ROLLBACK");throw error;}});batchQueue=task.catch(()=>{});return task;},prepare(sql){let bind=[];const indexes=[...sql.matchAll(/\?(\d+)/g)].map(m=>+m[1]-1);
 const statement=sql.replace(/\?\d+/g,"?");
 const args=()=>indexes.length?indexes.map(i=>bind[i]):bind;
 return {bind(...v){bind=v;return this;},
  async first(){records.push(sql);return db.prepare(statement).get(...args())||null;},
  async all(){return {results:db.prepare(statement).all(...args())};},
  async run(){const result=db.prepare(statement).run(...args());records.push(sql);
   // A Cloudflare D1 compatibility layer need not expose .meta.changes.
   if(sql.includes("UPDATE auth_users SET full_name"))return {success:true};
   return {success:true,meta:{changes:result.changes}};
  }};
}};
const env={AUTH_DB:d1,AUTH_SESSION_SECRET:"a".repeat(64),ARYANZZ_D1_SCHEMA_BOOTSTRAP:"enabled"};
const jar=new Map(),origin="https://aryanzz.example";
async function request(path,method="GET",payload){
 const headers={origin,"cf-connecting-ip":"198.51.100.110"};
 if(jar.size)headers.cookie=[...jar].map(([k,v])=>k+"="+v).join("; ");
 if(payload)headers["content-type"]="application/json";
 const res=await handleAuthRequest(new Request(origin+"/api/auth/"+path,{method,headers,...(payload?{body:JSON.stringify(payload)}:{})}),env);
 for(const raw of res.headers.getSetCookie?.()||[]){
  const [name,value]=raw.split(";")[0].split("=");
  if(value)jar.set(name,value);else jar.delete(name);
 }
 return {status:res.status,data:await res.json()};
}
try{
 const cfg=await request("config");
 assert.equal(cfg.data.schemaColumnsReady,true,JSON.stringify(cfg.data));
 const guest=await request("guest/bootstrap");
 assert.equal(guest.status,200,JSON.stringify(guest.data));
 const p="StrongForQA!2026";
 const claim=await request("guest/claim","POST",{fullName:"QA Generated ID",password:p,passwordConfirm:p});
 assert.equal(claim.status,200,JSON.stringify(claim.data));
 assert.equal(claim.data.user.role,"member");
 assert.ok(records.some(x=>x.includes("UPDATE auth_users SET full_name")),"Persisted role was updated");
 assert.equal((await request("me")).data.user.id,guest.data.user.id);
 db.exec("ALTER TABLE auth_users ADD COLUMN legacy_qa TEXT");
 assert.equal((await request("config")).data.schemaColumnsReady,true);
 // A schema drift is reported without exposing any user data or claiming success.
 db.exec("ALTER TABLE auth_users DROP COLUMN updated_at");
 const missing=await request("config");
 assert.equal(missing.data.schemaColumnsReady,false);
 assert.ok(missing.data.schemaColumnGaps.includes("auth_users.updated_at"));
 const client=readFileSync(new URL("../public/auth-gate.js",import.meta.url),"utf8");
 assert.ok(client.includes("installProfileSocial")&&!/if\(!window\.aryanzzAuthUser[^\n]+\{\n\s*openAccount\("register"\)/.test(client),"Public first visit stays open, with social access on Profile.");
 assert.ok(client.includes('error.code||"UNKNOWN"'),"Show useful error category");
 console.log("PASS: account activation is persisted without meta.changes; schema drift detected; first-visit social profile opt-in");
}finally{db.close();}
