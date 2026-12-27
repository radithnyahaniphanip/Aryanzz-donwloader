import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const origin=new URL(process.env.WORKER_URL||"https://aryanzz-donwloader.aryanz.workers.dev").origin;
if(!/ARYANZZ_AGE_GATE\s*=\s*"enabled"/.test(readFileSync("wrangler.toml","utf8"))){console.log("Age policy not enabled; skipped.");process.exit(0);}
const req=(path,init={})=>fetch(origin+path,{cache:"no-store",signal:AbortSignal.timeout(20000),redirect:"manual",...init});
const blocked=await req("/tools/my-profile");assert.equal(blocked.status,428);const html=await blocked.text();assert.equal((html.match(/<option value="\d+"/g)||[]).length,100);
const declare=age=>req("/api/age/declare",{method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify({age})});
const denied=await declare(16);assert.equal(denied.status,403);assert.match(denied.headers.get("set-cookie"),/v1\.0\./);assert.doesNotMatch(denied.headers.get("set-cookie"),/v1\.16\./);
const underCookie=denied.headers.get("set-cookie").split(";")[0];assert.equal((await req("/api/auth/config",{headers:{cookie:underCookie}})).status,403);
const eligible=await declare(17);assert.equal(eligible.status,200);const ageCookie=eligible.headers.get("set-cookie").split(";")[0];assert.equal((await req("/api/age/status",{headers:{cookie:ageCookie}})).status,200);
const home=await req("/",{headers:{cookie:ageCookie}});assert.equal(home.status,200);const page=await home.text();assert.match(page,/data-ary-ui="glass"/);
const config=await req("/api/auth/config",{headers:{cookie:ageCookie}});assert.equal(config.status,200);assert.equal((await config.json()).loginReady,true);
console.log("PASS live age gate: 100 choices; unconfirmed/16 denied, 17 allowed; no accounts or payment transactions created.");
