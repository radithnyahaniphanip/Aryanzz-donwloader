import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import worker from "../src/index.js";
import {accountAgeEligibility,ageGate} from "../src/age-gate.js";
import {readFileSync} from "node:fs";
const db=new DatabaseSync(":memory:");
db.exec("PRAGMA foreign_keys=ON;");db.exec(readFileSync(new URL("../migrations/0001_auth.sql",import.meta.url),"utf8"));
const d1={prepare(sql){let args=[];const indexes=[...sql.matchAll(/\?(\d+)/g)].map(m=>+m[1]-1),query=sql.replace(/\?\d+/g,"?");const values=()=>indexes.length?indexes.map(i=>args[i]):args;return {bind(...x){args=x;return this},async first(){return db.prepare(query).get(...values())||null},async all(){return {results:db.prepare(query).all(...values())}},async run(){return {meta:{changes:db.prepare(query).run(...values()).changes}}}}}};
const origin="https://aryanzz.test";
const env={AUTH_DB:d1,AUTH_SESSION_SECRET:"age-test-secret-".repeat(4),ARYANZZ_AGE_GATE:"enabled",ASSETS:{fetch:async()=>new Response("<html>main</html>",{headers:{"content-type":"text/html"}})}};
let requests=0;
const fakeIP=()=>"198.51.100."+((requests++%200)+1);
const jar=new Map();
async function send(path,{method="GET",body,cookies=jar,host=origin,form}={}){
 const headers={origin:host,"cf-connecting-ip":fakeIP()};
 if(cookies.size)headers.cookie=[...cookies].map(([k,v])=>k+"="+v).join("; ");
 if(body!==undefined)headers["content-type"]="application/json";
 const res=await worker.fetch(new Request(origin+path,{method,headers,...(body!==undefined?{body:JSON.stringify(body)}:form?{body:form}:{})}),env);
 for(const raw of res.headers.getSetCookie?.()||[]){const [n,v]=raw.split(";")[0].split("=");if(v)cookies.set(n,v);}
 return res;
}
let r=await send("/");assert.equal(r.status,428);const html=await r.text();assert.equal((html.match(/<option value="\d+"/g)||[]).length,100);assert.match(html,/bukan verifikasi identitas/);assert.match(html,/type="range" min="1" max="100"/);assert.match(html,/data-stage="unset"/);assert.match(html,/id="age-controls" hidden/);assert.doesNotMatch(html,/Hubungi dukungan|Bantuan dan koreksi usia/);
for(const path of ["/tools/my-profile","/motion-studio.html","/api/ui/latest","/api/auth/config","/api/auth/guest/bootstrap","/api/auth/me","/api/membership/me","/api/download","/api/info"]){r=await send(path);assert.equal(r.status,428,path);}
for(const age of [0,101,16.1,"17",null])assert.equal((await send("/api/age/declare",{method:"POST",body:{age}})).status,400);
assert.equal((await send("/api/age/declare",{method:"POST",body:{age:17},host:"https://evil.test"})).status,403);
r=await send("/api/age/declare",{method:"POST",body:{age:16}});assert.equal(r.status,403);assert.match(r.headers.get("set-cookie"),/v1\.0\./);assert.doesNotMatch(r.headers.get("set-cookie"),/v1\.16\./);
assert.equal(db.prepare("SELECT COUNT(*) n FROM auth_users").get().n,0);
const minorOne=await send("/api/age/declare",{method:"POST",body:{age:1},cookies:new Map()});assert.equal(minorOne.status,403);assert.match(minorOne.headers.get("set-cookie"),/v1\.0\./);assert.doesNotMatch(minorOne.headers.get("set-cookie"),/v1\.1\./);
const centenarian=await send("/api/age/declare",{method:"POST",body:{age:100},cookies:new Map()});assert.equal(centenarian.status,200);assert.match(centenarian.headers.get("set-cookie"),/v1\.100\./);
assert.equal((await send("/api/age/declare",{method:"POST",body:{age:100}})).status,403);
assert.equal((await send("/api/auth/login",{method:"POST",body:{identifier:"x",password:"unused"}})).status,403);
assert.equal((await send("/api/health")).status,200);
const freshForm=new FormData();freshForm.set("age","21");freshForm.set("return","/api/ui/latest");
const fresh=await send("/api/age/declare",{method:"POST",form:freshForm,cookies:new Map()});assert.equal(fresh.headers.get("location"),origin+"/api/ui/latest");
const eligible=new Map();
const form=new FormData();form.set("age","17");form.set("return","/tools/my-profile");
r=await send("/age-check",{method:"POST",form,cookies:eligible});assert.equal(r.status,303);assert.equal(r.headers.get("location"),origin+"/tools/my-profile");
assert.match(r.headers.get("set-cookie"),/HttpOnly; SameSite=Lax/);assert.equal((await send("/",{cookies:eligible})).status,200);
assert.equal((await send("/api/age/status",{cookies:eligible})).status,200);
const tampered=new Map([...eligible].map(([k,v])=>[k,v.replace("v1.17.","v1.100.")]));
assert.equal((await send("/api/age/status",{cookies:tampered})).status,428);
const token="f".repeat(64);const hash=Buffer.from(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token))).toString("hex");
db.prepare("INSERT INTO auth_users (id,email,full_name,password_salt,password_hash,role,created_at,updated_at) VALUES ('account-fixture','fixture@example.invalid','Fixture','salt','hash','member',0,0)").run();
db.prepare("INSERT INTO auth_sessions VALUES (?, 'account-fixture',0,?)").run(hash,Date.now()+3600000);
eligible.set("aryanzz_session",token);
const req=()=>new Request(origin+"/api/auth/me",{headers:{cookie:[...eligible].map(([k,v])=>k+"="+v).join("; ")}});
assert.deepEqual(await accountAgeEligibility(req(),env,{id:"account-fixture",role:"member"}),{ok:true,age:17});
assert.equal(db.prepare("SELECT age FROM auth_age_eligibility").get().age,17);
r=await send("/api/age/declare",{method:"POST",body:{age:15},cookies:eligible});assert.equal(r.status,403);
assert.deepEqual({...db.prepare("SELECT eligible,age FROM auth_age_eligibility").get()},{eligible:0,age:null});
assert.equal(db.prepare("SELECT COUNT(*) n FROM auth_users").get().n,1);assert.equal(db.prepare("SELECT COUNT(*) n FROM auth_sessions").get().n,1);
const other=new Map();await send("/api/age/declare",{method:"POST",body:{age:100},cookies:other});
other.set("aryanzz_session",token);
assert.equal((await send("/api/auth/me",{cookies:other})).status,403);
assert.equal((await send("/api/membership/me",{cookies:other})).status,403);
assert.equal((await accountAgeEligibility(new Request(origin,{headers:{cookie:[...other].map(([k,v])=>k+"="+v).join("; ")}}),env,{id:"account-fixture",role:"member"})).ok,false);
// Installed-app metadata remains available; no age bypass for Downloader sign-in, payments or downloads.
assert.equal(await ageGate(new Request(origin+"/api/youtube/home-feed"),env),null);
assert.equal(await ageGate(new Request(origin+"/api/donghua/catalog"),env),null);
assert.equal(await ageGate(new Request(origin+"/api/search",{method:"POST"}),env),null);
assert.equal((await ageGate(new Request(origin+"/api/youtube/hybrid/file"),env)).status,428);
assert.equal((await ageGate(new Request(origin+"/api/membership/orders",{method:"POST"}),env)).status,428);
console.log("Age gate worker+SQLite: all checks passed");
// Gate is opt-in; existing app/preview tests without the setting are unchanged.
assert.equal(await ageGate(new Request(origin),{...env,ARYANZZ_AGE_GATE:"disabled"}),null);
