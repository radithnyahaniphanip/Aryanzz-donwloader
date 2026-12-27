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

/* A correction can only be used deliberately and once, even across a signed
   browser-token replay or multiple authenticated sessions of one account. */
const deniedJar=async age=>{const cookies=new Map();const page=await send("/tools/my-profile",{cookies});assert.equal(page.status,428);assert.match(page.headers.get("set-cookie"),/__Host-aryanzz_age_device=v1\.[a-f0-9]{64}\./);const res=await send("/api/age/declare",{method:"POST",cookies,body:{age}});assert.equal(res.status,403);return cookies;};
const correction=async(cookies,age,confirm=true)=>send("/api/age/correct",{method:"POST",cookies,body:{age,confirm}});
const lockedJar=await deniedJar(16);
const firstDenial=await send("/",{cookies:lockedJar});assert.match(await firstDenial.text(),/Koreksi usia \(1 kesempatan\)/);
const correctionPage=await send("/age-check?correction=1",{cookies:lockedJar});assert.equal(correctionPage.status,200);const correctionHTML=await correctionPage.text();assert.match(correctionHTML,/action="\/api\/age\/correct"/);assert.match(correctionHTML,/name="confirm" value="yes" required/);
assert.equal((await correction(lockedJar,100,false)).status,400);assert.equal((await correction(lockedJar,101)).status,400);
assert.equal((await send("/api/age/correct",{method:"POST",body:{age:100,confirm:true},cookies:lockedJar,host:"https://evil.test"})).status,403);
assert.equal((await send("/api/age/declare",{method:"POST",cookies:lockedJar,body:{age:100}})).status,403);
const beforeLock=new Map(lockedJar);assert.equal((await correction(lockedJar,1)).status,403);
assert.equal((await correction(beforeLock,100)).status,403);
const finalDenial=await send("/age-check?correction=1",{cookies:lockedJar});assert.equal(finalDenial.status,403);const finalHTML=await finalDenial.text();assert.match(finalHTML,/Kesempatan koreksi telah digunakan/);assert.doesNotMatch(finalHTML,/Koreksi usia \(1 kesempatan\)/);assert.match(finalHTML,/Hubungi dukungan/);
const deviceOnly=new Map(lockedJar);deviceOnly.delete("__Host-aryanzz_eligibility");assert.equal((await send("/api/age/status",{cookies:deviceOnly})).status,403);assert.equal((await send("/api/age/declare",{method:"POST",cookies:deviceOnly,body:{age:100}})).status,403);
const correctedJar=await deniedJar(1);const staleBefore=new Map(correctedJar);
assert.equal((await correction(correctedJar,17)).status,200);assert.equal((await send("/api/age/status",{cookies:correctedJar})).status,200);assert.equal((await correction(staleBefore,100)).status,403);
assert.equal((await send("/api/age/declare",{method:"POST",cookies:correctedJar,body:{age:16}})).status,403);
assert.equal((await correction(correctedJar,100)).status,403);
const raceJar=await deniedJar(16),usageBefore=db.prepare("SELECT COUNT(*) n FROM auth_age_correction_usage").get().n;
const races=await Promise.all([correction(new Map(raceJar),16),correction(new Map(raceJar),100)]);
const outcomes=await Promise.all(races.map(r=>r.json()));assert.equal(outcomes.filter(x=>x.code==="AGE_CORRECTION_USED").length,1);assert.equal(outcomes.filter(x=>x.code==="AGE_INELIGIBLE"||x.corrected===true).length,1);assert.equal(db.prepare("SELECT COUNT(*) n FROM auth_age_correction_usage").get().n,usageBefore+1);
// An already-identified member is shared across sessions/devices. Both keys
// are atomically reserved by the winner; the losing device receives no row.
const acct="correction-account-fixture",tokenA="a".repeat(64),tokenB="b".repeat(64);
db.prepare("INSERT INTO auth_users (id,email,full_name,password_salt,password_hash,role,created_at,updated_at) VALUES (?,?,?,'salt','hash','member',0,0)").run(acct,"correction-fixture@example.invalid","Correction Fixture");
for(const token of [tokenA,tokenB]){
 const digest=Buffer.from(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token))).toString("hex");db.prepare("INSERT INTO auth_sessions VALUES (?,?,0,?)").run(digest,acct,Date.now()+3600000);
}
const deviceA=new Map([["aryanzz_session",tokenA]]),deviceB=new Map([["aryanzz_session",tokenB]]);
await send("/",{cookies:deviceA});await send("/",{cookies:deviceB});
assert.equal((await send("/api/age/declare",{method:"POST",cookies:deviceA,body:{age:16}})).status,403);
const accountBefore=db.prepare("SELECT COUNT(*) n FROM auth_age_correction_usage").get().n;
const accountRace=await Promise.all([correction(deviceA,1),correction(deviceB,16)]);
const accountOutcomes=await Promise.all(accountRace.map(r=>r.json()));assert.equal(accountOutcomes.filter(x=>x.code==="AGE_CORRECTION_USED").length,1);assert.equal(accountOutcomes.filter(x=>x.code==="AGE_INELIGIBLE").length,1);
assert.equal(db.prepare("SELECT COUNT(*) n FROM auth_age_correction_usage").get().n,accountBefore+2);
assert.deepEqual({...db.prepare("SELECT eligible,age FROM auth_age_eligibility WHERE user_id=?").get(acct)},{eligible:0,age:null});
const freshDevice=new Map();assert.equal((await send("/api/age/declare",{method:"POST",cookies:freshDevice,body:{age:100}})).status,200);freshDevice.set("aryanzz_session",tokenB);
assert.equal((await send("/api/auth/me",{cookies:freshDevice})).status,403);
assert.equal((await correction(freshDevice,100)).status,403);
assert.equal(db.prepare("SELECT COUNT(*) n FROM auth_age_correction_usage").get().n,accountBefore+2);
assert.equal((await accountAgeEligibility(new Request(origin,{headers:{cookie:[...freshDevice].map(([k,v])=>k+"="+v).join("; ")}}),env,{id:acct,role:"member"})).ok,false);
assert.deepEqual(db.prepare("PRAGMA table_info(auth_age_device_denial)").all().map(x=>x.name),["device_id","updated_at"]);
assert.deepEqual(db.prepare("PRAGMA table_info(auth_age_correction_usage)").all().map(x=>x.name),["identity","account_id","used_at"]);
console.log("One-time age correction: explicit confirmation, invalid/cross-origin rejection, corrected eligible, denied replay, cookie deletion except signed device, concurrent device/account atomicity, cross-device permanent member denial, and minimized storage PASS");

const legacy=await deniedJar(16);legacy.delete("__Host-aryanzz_age_device");
const migrated=await send("/",{cookies:legacy});assert.equal(migrated.status,403);assert.match(await migrated.text(),/Koreksi usia \(1 kesempatan\)/);assert.ok(legacy.has("__Host-aryanzz_age_device"));
assert.equal((await correction(legacy,20)).status,200);
// Positive account correction updates the same record, then its one-time
// use follows that account when another authenticated browser later declares.
const recovered="recovered-account-fixture",tokenC="c".repeat(64),tokenD="d".repeat(64);
db.prepare("INSERT INTO auth_users (id,email,full_name,password_salt,password_hash,role,created_at,updated_at) VALUES (?,?,?,'salt','hash','member',0,0)").run(recovered,"recovered-fixture@example.invalid","Recovered Fixture");
for(const token of [tokenC,tokenD]){const h=Buffer.from(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token))).toString("hex");db.prepare("INSERT INTO auth_sessions VALUES (?,?,0,?)").run(h,recovered,Date.now()+3600000);}
const recoverBrowser=new Map([["aryanzz_session",tokenC]]);
await send("/",{cookies:recoverBrowser});assert.equal((await send("/api/age/declare",{method:"POST",body:{age:16},cookies:recoverBrowser})).status,403);
assert.equal((await correction(recoverBrowser,21)).status,200);
assert.deepEqual({...db.prepare("SELECT eligible,age FROM auth_age_eligibility WHERE user_id=?").get(recovered)},{eligible:1,age:21});
const nextBrowser=new Map([["aryanzz_session",tokenD]]);await send("/",{cookies:nextBrowser});
assert.equal((await send("/api/age/declare",{method:"POST",body:{age:21},cookies:nextBrowser})).status,200);
assert.equal((await send("/api/age/declare",{method:"POST",body:{age:16},cookies:nextBrowser})).status,403);
assert.equal((await correction(nextBrowser,100)).status,403);
console.log("Legacy blocked v1 browser migration and positive member correction with one-time cross-device account persistence PASS");

const sharedAnon=await deniedJar(16);assert.equal((await correction(sharedAnon,20)).status,200);
const established="established-account-fixture",tokenE="e".repeat(64);
db.prepare("INSERT INTO auth_users (id,email,full_name,password_salt,password_hash,role,created_at,updated_at) VALUES (?,?,?,'salt','hash','member',0,0)").run(established,"established-fixture@example.invalid","Established Fixture");
const hE=Buffer.from(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(tokenE))).toString("hex");db.prepare("INSERT INTO auth_sessions VALUES (?,?,0,?)").run(hE,established,Date.now()+3600000);
const establishedOwn=new Map([["aryanzz_session",tokenE]]);await send("/",{cookies:establishedOwn});
assert.equal((await send("/api/age/declare",{method:"POST",body:{age:21},cookies:establishedOwn})).status,200);
sharedAnon.set("aryanzz_session",tokenE);assert.equal((await send("/api/age/declare",{method:"POST",body:{age:21},cookies:sharedAnon})).status,200);
assert.equal(db.prepare("SELECT COUNT(*) n FROM auth_age_correction_usage WHERE identity=?").get("a:"+established).n,0);
assert.equal((await send("/api/age/declare",{method:"POST",body:{age:16},cookies:establishedOwn})).status,403);
assert.equal((await correction(establishedOwn,21)).status,200);
console.log("Existing legitimate account retains its independent allowance after a different anonymous visitor's shared-browser correction PASS");
