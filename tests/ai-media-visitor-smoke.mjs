import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {AI_EFFORTS,videoCostForEffort,publicAiCatalog,profileOf} from "../src/ai-models.js";
import {verifyGeneratedMedia,verifyGeneratedMediaReady} from "../src/ai-media-probe.js";
import {deviceSummaryFromHeaders} from "../src/visitor-analytics.js";
import {hasIncompleteCode,isIncompleteAnswer} from "../src/ai-studio.js";
import {handleAuthRequest} from "../src/auth.js";
const read=file=>readFileSync(new URL("../"+file,import.meta.url),"utf8");
const videoPrices={low:20,medium:24,high:28,extreme:32,"hard-extreme":40,"ultra-extreme":44,"astra-max":60};
for(const effort of AI_EFFORTS)assert.equal(videoCostForEffort(effort),videoPrices[effort.id]);
const catalog=publicAiCatalog({active:true,tier:"max",period:"yearly"});
for(const row of catalog.costs)assert.equal(row.video,row.effort==="basic"?null:videoPrices[row.effort],
 "Server-published video price must not depend on premium profile multiplier");
assert.ok(profileOf("astrarail"));

const yes=async()=>new Response("fake-bytes",{status:200,headers:{"content-type":"audio/mpeg","content-length":"10"}});
assert.equal((await verifyGeneratedMedia("https://media.example.com/a.mp3","audio",{fetcher:yes})).ok,true);
const methods=[];
const fallback=async(_url,options)=>{methods.push(options.method);
 return options.method==="HEAD"?new Response(null,{status:405}):
  new Response("x",{status:206,headers:{"content-type":"video/mp4","content-length":"1"}});
};
assert.equal((await verifyGeneratedMedia("https://media.example.com/a.mp4","video",{fetcher:fallback})).ok,true);
assert.deepEqual(methods,["HEAD","GET"],"Unsupported HEAD must use safe bounded range GET");
await assert.rejects(verifyGeneratedMedia("http://127.0.0.1/private","audio",{fetcher:yes}),/AI_MEDIA_URL_INVALID/);
await assert.rejects(verifyGeneratedMedia("https://media.example.com/a.mp3","audio",{
 fetcher:async()=>new Response("<html>Error</html>",{headers:{"content-type":"text/html"}})
}),/AI_MEDIA_LINK_NOT_PLAYABLE/);
await assert.rejects(verifyGeneratedMedia("https://media.example.com/a.mp4","video",{
 fetcher:async()=>new Response(null,{status:302,headers:{location:"https://127.0.0.1/private"}})
}),/AI_MEDIA_REDIRECT_UNSAFE/);


let readinessCalls=0,readinessWaits=0;
const lateFile=async(_url,options)=>{
 readinessCalls++;
 return readinessCalls<=3?new Response("not ready",{status:404,headers:{"content-type":"text/plain"}}):
  new Response(null,{status:200,headers:{"content-type":"audio/mpeg","content-length":"4500"}});
};
assert.equal((await verifyGeneratedMediaReady("https://media.example.com/late-audio.mp3","audio",{
 fetcher:lateFile,attempts:2,delayMs:0,wait:async()=>{readinessWaits++;}
})).ok,true,"Generated audio should survive a transient 404 before R2 object propagation");
assert.equal(readinessCalls,4,"Retry must recheck the URL, not invoke generation");
assert.equal(readinessWaits,1,"Only one retry for the default two-attempt budget");
let unsafeCalls=0;
await assert.rejects(verifyGeneratedMediaReady("http://127.0.0.1/private","audio",{
 fetcher:async()=>{unsafeCalls++;throw Error("No network");},attempts:3,wait:async()=>{}
}),/AI_MEDIA_URL_INVALID/);
assert.equal(unsafeCalls,0,"Unsafe URLs are rejected without retries");

const ua="Mozilla/5.0 (Linux; Android 13; itel A666LN Build/TP1A.220624.014) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36";
const device=deviceSummaryFromHeaders(new Headers({"user-agent":ua}));
assert.equal(device.deviceType,"HP");assert.equal(device.operatingSystem,"Android");assert.equal(device.browser,"Chrome");
assert.equal(device.deviceModel,"itel A666LN");
const consented=deviceSummaryFromHeaders(new Headers({"user-agent":ua}),"Pixel 8 Pro");
assert.equal(consented.deviceModel,"Pixel 8 Pro");
assert.equal(deviceSummaryFromHeaders(new Headers({"user-agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/123"})).deviceType,"Komputer / lainnya");

const screenshotCut="Ini ARYANZZ Downloader V2, ini buat pusat media online yang fokusnya buat download konten. F";
assert.equal(isIncompleteAnswer(screenshotCut,null),true,"The user's real truncated screenshot must be rejected");
assert.equal(isIncompleteAnswer("Jawaban yang lengkap dan jelas berakhir dengan kalimat penuh.",null),false);
assert.equal(isIncompleteAnswer("Kodenya lengkap.", "length"),true,"Finish reason must override plausible punctuation");
assert.equal(hasIncompleteCode("<html><body><script>bad("),true);
assert.equal(hasIncompleteCode("<html><body><h1>Hai</h1></body></html>"),false);

const code=read("src/ai-studio.js"),browser=read("public/ai-studio.js"),auth=read("src/auth.js"),
 owner=read("public/owner.js"),html=read("public/index.html"),schema=read("src/auth-d1-bootstrap.js");
assert.ok(code.includes("await verifyGeneratedMediaReady(audio.href,\"audio\")"),"Music/voice media must be verified");
assert.ok(code.includes("await verifyGeneratedMediaReady(video.href,\"video\")"),"Video URL must be verified before success");
assert.ok(code.includes("refundFailedAi(charged,reserved)"),"Provider failures must retry credit restoration");
assert.ok(code.includes("creditsRefunded")&&code.includes("refundPending"),"Refund status must not be falsely reported as successful");
assert.ok(browser.includes("const videoPriceMap={low:20,medium:24,high:28"),"Front-end video price must match server");
assert.ok(browser.includes("Menyusun jawaban")&&browser.includes("Math.floor((Date.now()-started)/1000)")&&!browser.includes("countdown=5-(elapsed%5)"),"AI status must be concise without an invented five-second retry countdown");
assert.ok(auth.includes('path==="/api/auth/admin/visitors"')&&auth.includes("adminVisitorReport"),"Admin dashboard must have authenticated endpoint");
assert.ok(auth.includes('path==="/api/auth/visitor-device"')&&auth.includes("visitorDeviceConsent"),"Device collection must require explicit opt-in and support revocation");
const guestBody=auth.slice(auth.indexOf("async function guestBootstrap"),auth.indexOf("async function claimGuestAccount"));
assert.ok(!guestBody.includes("recordVisitorDevice("),"Guest bootstrap may not silently collect device analytics");
assert.ok(owner.includes("getHighEntropyValues")&&owner.includes("aryanzz.visitor-device-consent.v1"));
assert.ok(html.includes('id="aryVisitorConsentAllow"')&&html.includes('id="aryVisitorConsentRevoke"'));
assert.ok(html.includes('id="aryMembersAdmin" hidden'),"Private dashboard must remain hidden in initial HTML");
assert.ok(schema.includes("auth_visitor_devices"),"D1 deployment must be able to provision visitor analytics tables");
assert.ok(!read("src/visitor-analytics.js").includes("cf-connecting-ip"),"Visitor analytics must not store raw IPs");

const base="https://aryanzz.example/api/auth/admin/visitors";
const env={AUTH_SESSION_SECRET:"x".repeat(40),AUTH_DB:{prepare(){throw Error("D1 should not be queried for missing session")}}};
const unauthorized=await handleAuthRequest(new Request(base),env);
assert.equal(unauthorized.status,401,"Visitor IDs must not be exposed to nonlogged-in visitors");
const sessionCookie="aryanzz_session="+"a".repeat(64);
function fakeAdminDb(role){
 return {prepare(sql){
  return {bind(...args){this.params=args;return this;},
   async run(){return {meta:{changes:1}};},
   async first(){
    if(sql.includes("FROM auth_sessions s JOIN auth_users u"))return {id:role==="guest"?"ARY-GUEST1234":"ARY-ZFTLQPEX92",role};
    if(sql.startsWith("SELECT COUNT(*) AS total"))return {total:12,guests:9,members:3};
    if(sql.startsWith("SELECT COUNT(DISTINCT"))return {active24:5,active7:8,trackedDevices:9};
    return null;
   },
   async all(){
    if(sql.startsWith("SELECT u.id AS id"))return {results:[{id:"ARY-GUEST1234",role:"guest",name:"Pengunjung ARYANZZ",lastSeen:Date.now(),deviceType:"HP",operatingSystem:"Android",browser:"Chrome",model:"itel A666LN",plan:"free"}]};
    if(sql.startsWith("SELECT operating_system AS name"))return {results:[{name:"Android",devices:9}]};
    return {results:[]};
   }
  };
 }};
}
const fakeCookie={cookie:sessionCookie};
const guest=await handleAuthRequest(new Request(base,{headers:fakeCookie}),{AUTH_SESSION_SECRET:"x".repeat(40),AUTH_DB:fakeAdminDb("guest")});
assert.equal(guest.status,403,"Authenticated guest must not read others' account IDs");
const admin=await handleAuthRequest(new Request(base,{headers:fakeCookie}),{AUTH_SESSION_SECRET:"x".repeat(40),AUTH_DB:fakeAdminDb("owner")});
assert.equal(admin.status,200,"Authenticated owner must get limited member/visitor statistics");
const data=await admin.json();
assert.equal(data.counts.total,12);
assert.equal(data.visitors[0].model,"itel A666LN");
assert.ok(!JSON.stringify(data).includes("Mozilla/5.0"),"Raw browser User-Agent must not appear in dashboard response");
console.log("PASS: fixed MP4 credit prices, real media URL checks, screenshot truncation, explicit opt-in and owner-only visitor/device statistics");
