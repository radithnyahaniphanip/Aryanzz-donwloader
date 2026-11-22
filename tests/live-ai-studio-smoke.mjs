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
const walletResponse=await fetch(root+"/api/ai/wallet",{headers:{cookie:cookies,accept:"application/json"},cache:"no-store"});
const wallet=await walletResponse.json();
assert.equal(walletResponse.status,200,"ARYANZZ Credits wallet must be available on D1: "+JSON.stringify(wallet));
assert.equal(wallet.ok,true);
assert.ok(Number.isInteger(wallet.balance)&&wallet.balance>=0,"Account credits must be nonnegative");
assert.equal(wallet.costs.chat,1);
assert.equal(wallet.costs.image,5);
assert.equal(wallet.costs.webExtra,0);
assert.equal(wallet.purchasesEnabled,false,"Paid credit topups are not launched");
const profileResponse=await fetch(root+"/api/ai/profile",{headers:{cookie:cookies,accept:"application/json"},cache:"no-store"});
const profile=await profileResponse.json();
assert.equal(profileResponse.status,200,"AI profile should be account-scoped and available: "+JSON.stringify(profile));
assert.equal(profile.name,"ARYANZZ AI");
assert.ok(["adaptive","concise","detailed","friendly","professional"].includes(profile.persona?.style));
console.log("PASS AI production: D1 Credits and profile preferences present, no paid topups.");
const settingsResponse=await fetch(root+"/api/ai/settings",{headers:{cookie:cookies,accept:"application/json"},cache:"no-store"});
const settings=await settingsResponse.json();
assert.equal(settingsResponse.status,200,"D1 AI model preferences must be readable: "+JSON.stringify(settings));
assert.ok(["topux","arzrall","ox30","tirl36","throls37","astrail40","ultra44","hxultra49","astrarail","zouxultra","throxfolr","hourfix"].includes(settings.model));
assert.ok(["low","medium","high","extreme","hard-extreme"].includes(settings.effort));
const saveFree=await fetch(root+"/api/ai/settings",{method:"POST",headers:{cookie:cookies,"content-type":"application/json"},
  body:JSON.stringify({model:"topux",effort:"low"})});
assert.equal(saveFree.status,200,"Free user should save low-effort Topus AI settings");
const denyHigher=await fetch(root+"/api/ai/settings",{method:"POST",headers:{cookie:cookies,"content-type":"application/json"},
  body:JSON.stringify({model:"astrarail",effort:"hard-extreme"})});
assert.equal(denyHigher.status,403,"Free user must not persist a locked model");
console.log("PASS AI production: model preferences persist in D1; locked premium models reject free access.");


const blocked=await fetch(root+"/api/ai/chat",{method:"POST",headers:{"content-type":"application/json"},
 body:JSON.stringify({message:"Unauthorized test"})});
assert.equal(blocked.status,401,"AI inference must be protected by account session");
console.log("PASS AI production: guest D1 conversation schema, secure authorization, and blocked anonymous inference.");
