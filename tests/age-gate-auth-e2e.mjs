import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import worker from "../src/index.js";
const db=new DatabaseSync(":memory:");db.exec("PRAGMA foreign_keys=ON;");
const d1={async batch(stmts){db.exec("BEGIN");try{const out=[];for(const s of stmts)out.push(await s.run());db.exec("COMMIT");return out;}catch(e){db.exec("ROLLBACK");throw e;}},prepare(sql){let args=[];const indexes=[...sql.matchAll(/\?(\d+)/g)].map(m=>+m[1]-1),query=sql.replace(/\?\d+/g,"?");const values=()=>indexes.length?indexes.map(i=>args[i]):args;return {bind(...x){args=x;return this},async first(){return db.prepare(query).get(...values())||null},async all(){return {results:db.prepare(query).all(...values())}},async run(){return {meta:{changes:db.prepare(query).run(...values()).changes}}}}}};
const origin="https://aryanzz.test",env={AUTH_DB:d1,AUTH_SESSION_SECRET:"age-test-secret-".repeat(4),ARYANZZ_D1_SCHEMA_BOOTSTRAP:"enabled",ARYANZZ_AGE_GATE:"enabled",ASSETS:{fetch:async()=>new Response("<html>main</html>",{headers:{"content-type":"text/html"}})}};
let n=0;const jar=new Map();
async function call(path,method="GET",body){
 const req=new Request(origin+path,{method,headers:{origin,"cf-connecting-ip":"198.51.100."+(++n),"cookie":[...jar].map(([k,v])=>k+"="+v).join("; "),...(body?{"content-type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const res=await worker.fetch(req,env);
 for(const raw of res.headers.getSetCookie()){const [k,v]=raw.split(";")[0].split("=");if(v)jar.set(k,v);else jar.delete(k)}
 const data=await res.json();console.log(path,res.status,data.code||data.user?.role||"");return [res.status,data];
}
assert.equal((await call("/api/age/declare","POST",{age:21}))[0],200);
assert.equal((await call("/api/auth/config"))[0],200);
const [s,g]=await call("/api/auth/guest/bootstrap");assert.equal(s,200);assert.equal(g.user.age,21);
const password="StrongQA!Account2026";
const [ss,member]=await call("/api/auth/guest/claim","POST",{fullName:"ARYANZZ QA",username:"qa.age",password,passwordConfirm:password,deviceHash:"f".repeat(64)});assert.equal(ss,200);assert.equal(member.user.age,21);
const [sm,me]=await call("/api/auth/me");assert.equal(sm,200);assert.equal(me.user.age,21);
console.log("Enabled age declaration -> guest -> signup -> authenticated profile passed.");
