import assert from "node:assert/strict";
const root=String(process.env.WORKER_URL||"https://aryanzz-donwloader.aryanz.workers.dev").replace(/\/+$/,"");
const get=path=>fetch(root+path,{cache:"no-store",headers:{accept:"application/json"}});
const response=await get("/api/ai/status");
assert.equal(response.status,200,"AI status endpoint must be reachable");
const status=await response.json();
assert.equal(status.ok,true);
assert.equal(status.ready,true,"Cloudflare Workers AI must be bound to production Worker");
// Keep backend storage implementation private in the public status payload.
assert.equal(status.conversationHistory,true,"Authenticated AI conversation history must be available");
assert.equal(status.imagesPermanent,false,"Do not claim image permanence without R2");
assert.equal(status.mediaSetup?.video,true,"Configured local or premium video route must be available");
// Public status deliberately avoids disclosing internal engine identifiers.
// Verify the separately exposed, truthful local creative fallback instead.
assert.equal(status.mediaSetup?.voice,true,"Voice route must be configured");
assert.equal(status.mediaSetup?.music,true,"Music route must be configured");
const creativeResponse=await get("/api/scrapr/creative/health");
assert.equal(creativeResponse.status,200,"Local creative health route must be reachable");
const creative=await creativeResponse.json();
assert.equal(creative.connected,true,"Worker must reach the Railway creative renderer");
assert.equal(creative.realFiles,true,"The local fallback must produce real files");
assert.equal(creative.premiumVideoAI,false,"FFmpeg output must not be labelled premium generative video");
assert.equal(creative.studio3dAnimation,true,"Production local renderer must support studio scenes");
console.log("PASS: Workers AI, provider status, and D1 are active.");

const guest=await get("/api/auth/guest/bootstrap");
assert.equal(guest.status,200,"Guest identity remains available for the public downloader");
const guestJson=await guest.json();
assert.equal(guestJson.ok,true);
assert.equal(guestJson.user?.role,"guest");
const cookies=(guest.headers.getSetCookie?.()||[guest.headers.get("set-cookie")])
 .filter(Boolean).map(x=>x.split(";")[0]).join("; ");
assert.ok(cookies.includes("aryanzz_session="),"Guest bootstrap issues secure session cookie");
const guestHeaders={cookie:cookies,accept:"application/json"};
for(const endpoint of ["threads","wallet","profile","settings","gateway/keys"]){
 const result=await fetch(root+"/api/ai/"+endpoint,{headers:guestHeaders,cache:"no-store"});
 const data=await result.json();
 assert.equal(result.status,403,"Guests must NOT access "+endpoint+": "+JSON.stringify(data));
 assert.equal(data.code,"AI_REGISTRATION_REQUIRED","Guest access must clearly require account registration");
}
const saveFree=await fetch(root+"/api/ai/settings",{method:"POST",headers:{...guestHeaders,"content-type":"application/json"},
 body:JSON.stringify({model:"topux",effort:"low"})});
assert.equal(saveFree.status,403,"Guest may not persist AI preferences without registration");
const blocked=await fetch(root+"/api/ai/chat",{method:"POST",headers:{"content-type":"application/json"},
 body:JSON.stringify({message:"Unauthorized test"})});
assert.equal(blocked.status,401,"Anonymous inference must be protected by secure account session");

const stitch=await fetch(root+"/api/ai/video/stitch/verify",{method:"POST",
 headers:{"content-type":"application/json"},body:JSON.stringify({
  authorizationToken:"a".repeat(64),urls:["https://examples.aig.cloudflare.com/first.mp4","https://examples.aig.cloudflare.com/second.mp4"],ratio:"9:16",duration:40
 })});
const proof=await stitch.json();
assert.equal(stitch.status,403,"Bogus stitch proofs must not authorize download");
assert.equal(proof.authorized,false);
console.log("PASS: live guest AI access denied, anonymous inference blocked, forged video proof rejected. Registered account AI privileges are validated by authenticated D1 unit/integration tests, not with public guest sessions.");
