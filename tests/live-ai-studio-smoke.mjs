import assert from "node:assert/strict";
const root=String(process.env.WORKER_URL||"https://aryanzz-donwloader.aryanz.workers.dev").replace(/\/+$/,"");
const get=path=>fetch(root+path,{cache:"no-store",headers:{accept:"application/json"}});
const response=await get("/api/ai/status");
assert.equal(response.status,200,"AI status endpoint must be reachable");
const status=await response.json();
assert.equal(status.ok,true);
assert.equal(status.ready,true,"Cloudflare Workers AI must be bound to production Worker");
assert.equal(status.storage,"Cloudflare D1");
assert.equal(status.imagesPermanent,false,"Do not claim image permanence without R2");
console.log("PASS AI production: Workers AI models are bound, account D1 is configured.");
const guest=await get("/api/auth/guest/bootstrap");
assert.equal(guest.status,200,"Guest identity required for private AI conversations");
const guestJson=await guest.json();
assert.equal(guestJson.ok,true);
const cookies=(guest.headers.getSetCookie?.()||[guest.headers.get("set-cookie")])
 .filter(Boolean).map(x=>x.split(";")[0]).join("; ");
assert.ok(cookies.includes("aryanzz_session="),"Guest account should receive secure session cookie");
const threads=await fetch(root+"/api/ai/threads",{cache:"no-store",headers:{cookie:cookies,accept:"application/json"}});
const data=await threads.json();
assert.equal(threads.status,200,"AI thread listing must load for a real D1-backed account: "+JSON.stringify(data));
assert.equal(data.ok,true);
assert.ok(Array.isArray(data.threads));
const blocked=await fetch(root+"/api/ai/chat",{method:"POST",headers:{"content-type":"application/json"},
 body:JSON.stringify({message:"Unauthorized test"})});
assert.equal(blocked.status,401,"AI inference must be protected by account session");
console.log("PASS AI production: guest D1 conversation schema, secure authorization, and blocked anonymous inference.");
