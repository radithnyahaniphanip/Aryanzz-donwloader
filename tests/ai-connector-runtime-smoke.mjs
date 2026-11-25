import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
 getAiConnectorCatalog,connectorChatContext,connectorPlannerSystem,isConnectorIntent,
 parseConnectorPlan,executeConnectorAction,confirmPendingConnectorAction,handleAiConnectorRoutes
} from "../src/ai-connector-runtime.js";
import {
 capabilityCatalog,capabilityTaskGuidance,UNIVERSAL_INTELLIGENCE_GROUP_IDS,CAPABILITY_MATCHER_IDS
} from "../src/ai-capability-registry.js";
import {PERSONAL_SKILLS,personalSkillContext} from "../src/ai-tool-config.js";

function mockDb(rows=[]){
 return {
  prepare(sql){
   return {
    args:[],
    bind(...args){this.args=args;return this;},
    async run(){return {success:true};},
    async all(){return {results:rows};},
    async first(){return null;}
   };
  }
 };
}
const user={id:"ARY-TEST-USER",role:"member"};
const rawKey=btoa("A".repeat(32));
const env={
 ARYANZZ_CONNECTOR_ENCRYPTION_KEY:rawKey,
 GOOGLE_CLIENT_ID:"google-client-id",
 GOOGLE_CLIENT_SECRET:"google-client-secret",
 GITHUB_OAUTH_CLIENT_ID:"github-client-id",
 GITHUB_OAUTH_CLIENT_SECRET:"github-client-secret",
 ARYANZZ_PUBLIC_ORIGIN:"https://aryanzz.test"
};
const emptyDb=mockDb();
const testKeyBytes=Uint8Array.from(atob(rawKey),c=>c.charCodeAt(0));
const testCryptoKey=await crypto.subtle.importKey("raw",testKeyBytes,{name:"AES-GCM"},false,["encrypt"]);
const testB64url=bytes=>btoa(Array.from(bytes,x=>String.fromCharCode(x)).join("")).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");
async function connectedRow(provider,scopes,accountId=provider+"-account",tokenOverrides={}){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const cipher=await crypto.subtle.encrypt({name:"AES-GCM",iv},testCryptoKey,new TextEncoder().encode(JSON.stringify({
  access_token:"test-access-token",refresh_token:"test-refresh-token",account_id:accountId,expires_at:Date.now()+3600000,...tokenOverrides
 })));
 return {provider,account_email:"owner@example.com",scopes_json:JSON.stringify(scopes),
  token_cipher:testB64url(new Uint8Array(cipher)),token_iv:testB64url(iv)};
}
const runtimeSource=readFileSync(new URL("../src/ai-connector-runtime.js",import.meta.url),"utf8");
assert.ok(runtimeSource.includes('if(!scopeList.length)return fail("oauth_scopes_missing")'),
 "OAuth must not infer granted scopes when the provider omits its scope response.");
assert.ok(runtimeSource.includes("DELETE FROM ai_connector_oauth_states WHERE state_hash=?1 AND user_id=?2 AND provider=?3 AND expires_at>=?4 RETURNING"),
 "OAuth callback state must be claimed once and rejected after expiry.");
assert.ok(runtimeSource.includes("refresh_token:tokenData.refresh_token||(sameAccount?previous.refresh_token:null)"),
 "A refresh token may only be carried forward when the newly authorized account matches the previous account.");
assert.ok(runtimeSource.includes("DELETE FROM ai_connector_pending_actions WHERE id=?1 AND user_id=?2 AND expires_at>=?3 RETURNING"),
 "Pending writes must be claimed with one atomic delete before execution.");
const catalog=await getAiConnectorCatalog({},emptyDb,user.id);
assert.equal(catalog.length,35,"Directory preserves all third-party connector entries");
assert.equal(catalog.find(x=>x.id==="gmail").available,false,"OAuth without server credentials must remain unavailable");
assert.equal(catalog.find(x=>x.id==="gmail").connected,false,"No connection is inferred from a catalog item");
const configured=await getAiConnectorCatalog(env,emptyDb,user.id);
assert.equal(configured.find(x=>x.id==="gmail").available,true);
assert.equal(configured.find(x=>x.id==="gmail").connected,false);
assert.equal(configured.find(x=>x.id==="gmail").connectUrl,"/api/ai/connectors/google/start?connector=gmail");
assert.equal(configured.find(x=>x.id==="github").available,true);
assert.equal((await getAiConnectorCatalog({...env,ARYANZZ_CONNECTOR_ENCRYPTION_KEY:"bad"},emptyDb,user.id)).find(x=>x.id==="gmail").available,false,
 "Invalid encryption keys must not enable OAuth");

const googleScopes=[
 "https://www.googleapis.com/auth/gmail.readonly",
 "https://www.googleapis.com/auth/gmail.send"
];
const connectedDb=mockDb([await connectedRow("google",googleScopes)]);
const connected=await getAiConnectorCatalog(env,connectedDb,user.id);
assert.equal(connected.find(x=>x.id==="gmail").connected,true);
assert.equal(connected.find(x=>x.id==="drive").connected,false,"Google connection scopes must not imply access to other products");
const unreadableDb=mockDb([{provider:"google",account_email:"owner@example.com",scopes_json:JSON.stringify(googleScopes),token_cipher:"not-a-valid-token",token_iv:"bad"}]);
const unreadable=await getAiConnectorCatalog(env,unreadableDb,user.id);
assert.equal(unreadable.find(x=>x.id==="gmail").connected,false,"Unreadable encrypted tokens must not be shown as connected");
assert.equal(unreadable.find(x=>x.id==="gmail").status,"reconnect_required");
const expiredNoRefreshDb=mockDb([await connectedRow("google",googleScopes,"google-expired",{
 expires_at:Date.now()-60000,refresh_token:null
})]);
const expiredCatalog=await getAiConnectorCatalog(env,expiredNoRefreshDb,user.id);
assert.equal(expiredCatalog.find(x=>x.id==="gmail").connected,false,
 "Expired provider tokens without a refresh token must not remain falsely connected.");
assert.equal(expiredCatalog.find(x=>x.id==="gmail").status,"reconnect_required");
const runtime=await connectorChatContext(env,connectedDb,user.id);
assert.equal(runtime.hasConnected,true);
assert.ok(runtime.actions.some(x=>x.id==="gmail.search"));
assert.ok(runtime.actions.some(x=>x.id==="gmail.send"&&x.write));
assert.ok(!runtime.actions.some(x=>x.id==="drive.search"));
assert.match(runtime.context,/Gmail/);
assert.match(connectorPlannerSystem(runtime),/gmail.search/);
assert.match(connectorPlannerSystem(runtime),/gmail.send/);
assert.match(connectorPlannerSystem(runtime),/konfirmasi/i);
assert.match(connectorPlannerSystem(runtime),/secara eksplisit meminta email dikirim/i);

assert.equal(isConnectorIntent("Tolong cari email invoice di Gmail"),true);
assert.equal(isConnectorIntent("Buat event di Google Calendar"),true);
assert.equal(isConnectorIntent("Lihat agenda saya besok"),true);
assert.equal(isConnectorIntent("Apa itu Gmail?"),false);
assert.deepEqual(parseConnectorPlan('{"actions":[{"action":"gmail.search","args":{"query":"from:finance"}}]}'),
 [{action:"gmail.search",args:{query:"from:finance"}}]);
assert.deepEqual(parseConnectorPlan('{"actions":[{"action":"fetch arbitrary URL","args":{"url":"https://evil.test"}}]}'),[]);
assert.deepEqual(parseConnectorPlan('{"actions":[{"action":"gmail.search","args":{}},{"action":"gmail.search","args":{}}]}'),
 [{action:"gmail.search",args:{} }]);
assert.deepEqual(parseConnectorPlan('{"actions":[{"action":"gmail.search","args":{}},{"action":"drive.search","args":{}},{"action":"github.repos.search","args":{}}]}'),[]);
assert.deepEqual(parseConnectorPlan("not json"),[]);

const pending=await executeConnectorAction(env,connectedDb,user.id,"gmail.send",{
 to:"recipient@example.com",subject:"Test ARYANZZ",body:"Baris pertama\nBaris kedua"
});
assert.equal(pending.ok,true);
assert.equal(pending.requiresConfirmation,true,"Email sending must wait for explicit confirmation");
assert.equal(pending.pending.action,"gmail.send");
assert.match(pending.pending.summary,/recipient@example.com/);
assert.equal(pending.pending.preview,"Baris pertama\nBaris kedua","The complete email body must be visible before confirmation");

// Confirming a pending write must consume it atomically: concurrent clicks may
// produce at most one provider-side write.
function pendingStoreDb(connection){
 let pending=null;
 return {
  prepare(sql){
   let args=[];
   return {
    bind(...values){args=values;return this;},
    async run(){
     if(sql.includes("INSERT INTO ai_connector_pending_actions")){
      pending={id:args[0],provider:args[2],action:args[3],payload_cipher:args[4],payload_iv:args[5],expires_at:args[6]};
     }
     return {success:true,meta:{changes:1}};
    },
    async all(){return {results:sql.includes("FROM ai_connector_connections")?[connection]:[]};},
    async first(){
     if(sql.includes("FROM ai_connector_connections"))return connection;
     if(sql.includes("DELETE FROM ai_connector_pending_actions")&&pending&&
       pending.id===args[0]&&args[1]===user.id&&pending.expires_at>=args[2]){
      const claimed=pending;pending=null;return claimed;
     }
     return null;
    }
   };
  }
 };
}
const singleUseDb=pendingStoreDb(await connectedRow("google",googleScopes));
const singleUseProposal=await executeConnectorAction(env,singleUseDb,user.id,"gmail.send",{
 to:"recipient@example.com",subject:"One-use confirmation",body:"Only send once."
});
assert.equal(singleUseProposal.requiresConfirmation,true);
const savedFetch=globalThis.fetch;let actualSends=0;
try{
 globalThis.fetch=async(url,options)=>{
  assert.ok(String(url).includes("gmail.googleapis.com/gmail/v1/users/me/messages/send"));
  assert.equal(options.method,"POST");actualSends++;
  return Response.json({id:"sent-once",threadId:"thread-once"});
 };
 const attempts=await Promise.all([
  confirmPendingConnectorAction(env,singleUseDb,user.id,singleUseProposal.pending.id),
  confirmPendingConnectorAction(env,singleUseDb,user.id,singleUseProposal.pending.id)
 ]);
 assert.equal(attempts.filter(x=>x.ok&&x.sent).length,1,"Exactly one concurrent confirmation may send the email");
 assert.equal(actualSends,1,"The provider must receive only one write request");
}finally{globalThis.fetch=savedFetch;}

const driveDb=mockDb([await connectedRow("google",[
 "https://www.googleapis.com/auth/drive.readonly","https://www.googleapis.com/auth/drive.file"
])]);
const drivePending=await executeConnectorAction(env,driveDb,user.id,"drive.create_text_file",{name:"Catatan ARYANZZ.txt",content:"Isi catatan uji"});
assert.equal(drivePending.requiresConfirmation,true,"Google Drive writes must wait for explicit confirmation");
assert.equal(drivePending.pending.action,"drive.create_text_file");
assert.equal(drivePending.pending.preview,"Isi catatan uji","The complete Drive file content must be visible before confirmation");
const invalidCalendar=await executeConnectorAction(env,emptyDb,user.id,"calendar.create",{
 summary:"Rapat ARYANZZ",start:"2026-11-25T19:00:00",end:"2026-11-25T20:00:00"
});
assert.equal(invalidCalendar.ok,false,"Naive local calendar times must not silently shift to UTC");
assert.match(invalidCalendar.error,/zona waktu/i);
const invalidCalendarList=await executeConnectorAction(env,emptyDb,user.id,"calendar.list",{
 timeMin:"2026-11-25T00:00:00",timeMax:"2026-11-26T00:00:00"
});
assert.equal(invalidCalendarList.ok,false,"Calendar search ranges must include an explicit timezone");
assert.match(invalidCalendarList.error,/zona waktu/i);
const malformedCalendarList=await executeConnectorAction(env,emptyDb,user.id,"calendar.list",{
 timeMin:"bukan-tanggal+07:00",timeMax:"2026-11-26T00:00:00+07:00"
});
assert.equal(malformedCalendarList.ok,false,"Invalid explicit dates must not silently become a different search window.");
assert.match(malformedCalendarList.error,/tidak valid/i);
const calendarDb=mockDb([await connectedRow("google",[
 "https://www.googleapis.com/auth/calendar.readonly","https://www.googleapis.com/auth/calendar.events"
])]);
const validCalendar=await executeConnectorAction(env,calendarDb,user.id,"calendar.create",{
 summary:"Rapat ARYANZZ",start:"2026-11-25T19:00:00+07:00",end:"2026-11-25T20:00:00+07:00"
});
assert.equal(validCalendar.requiresConfirmation,true);
assert.equal(validCalendar.pending.action,"calendar.create");
const oversizedSheet=await executeConnectorAction(env,emptyDb,user.id,"sheets.update",{
 spreadsheetId:"12345678901234567890",range:"Sheet1!A1:G1",values:[Array.from({length:7},()=>"x".repeat(900))]
});
assert.equal(oversizedSheet.ok,false,"Spreadsheet writes must remain fully reviewable before confirmation");
assert.match(oversizedSheet.error,/6.000 karakter/);
const invalid=await executeConnectorAction(env,connectedDb,user.id,"gmail.send",{
 to:"not-an-email",subject:"",body:""
});
assert.equal(invalid.ok,false);
assert.equal(invalid.error,"Email memerlukan alamat tujuan, subjek, dan isi yang valid.");
assert.equal((await executeConnectorAction(env,emptyDb,user.id,"gmail.search",{query:"invoice"})).ok,false,
 "A connector action cannot run until its own account and scopes are connected");
assert.equal((await executeConnectorAction(env,connectedDb,user.id,"arbitrary.fetch",{url:"https://evil.test"})).ok,false);

const catalogResponse=await handleAiConnectorRoutes(
 new Request("https://aryanzz.test/api/ai/connectors",{method:"GET"}),env,user,emptyDb
);
assert.equal(catalogResponse.status,200);
assert.equal((await catalogResponse.json()).connectors.length,35);
const startMissing=await handleAiConnectorRoutes(
 new Request("https://aryanzz.test/api/ai/connectors/google/start?connector=gmail"),{},user,emptyDb
);
assert.equal(startMissing.status,503,"OAuth must fail closed when provider secrets are absent");
const crossOrigin=await handleAiConnectorRoutes(
 new Request("https://aryanzz.test/api/ai/connectors/action",{method:"POST",headers:{origin:"https://evil.test","content-type":"application/json"},body:JSON.stringify({action:"gmail.search",args:{query:"invoice"}})}),
 env,user,emptyDb
);
assert.equal(crossOrigin.status,403,"Connector actions must enforce same-origin requests");

// Disconnecting GitHub must revoke the provider-side OAuth grant as well as
// deleting the encrypted local token, without exposing the token in logs.
const githubScopes=["read:user","user:email","public_repo"];
const githubConnection=await connectedRow("github",githubScopes,"github-user-1");
let localGithubDeleted=false,providerRevocationCalls=0;
const disconnectDb={
 prepare(sql){
  let args=[];
  return {
   bind(...values){args=values;return this;},
   async run(){
    if(sql.includes("DELETE FROM ai_connector_connections"))localGithubDeleted=true;
    return {success:true,meta:{changes:1}};
   },
   async first(){
    return sql.includes("FROM ai_connector_connections")&&args[0]===user.id&&args[1]==="github"?githubConnection:null;
   },
   async all(){return {results:[]};}
  };
 }
};
const savedDisconnectFetch=globalThis.fetch;
try{
 globalThis.fetch=async(url,options)=>{
  providerRevocationCalls++;
  assert.equal(String(url),"https://api.github.com/applications/github-client-id/grant");
  assert.equal(options.method,"DELETE");
  assert.equal(options.headers.authorization,"Basic "+btoa("github-client-id:github-client-secret"));
  assert.equal(JSON.parse(options.body).access_token,"test-access-token");
  return new Response(null,{status:204});
 };
 const disconnected=await handleAiConnectorRoutes(
  new Request("https://aryanzz.test/api/ai/connectors/disconnect",{
   method:"POST",headers:{origin:"https://aryanzz.test","content-type":"application/json"},
   body:JSON.stringify({connector:"github"})
  }),env,user,disconnectDb
 );
 const result=await disconnected.json();
 assert.equal(disconnected.status,200);
 assert.equal(result.providerRevoked,true);
 assert.equal(providerRevocationCalls,1);
 assert.equal(localGithubDeleted,true);
}finally{globalThis.fetch=savedDisconnectFetch;}

// GitHub OAuth Apps with expiring tokens rotate both access and refresh tokens.
// A refresh must persist the rotated pair before the API action proceeds.
const expiredGithubConnection=await connectedRow("github",githubScopes,"github-user-2",{
 expires_at:Date.now()-60000,refresh_token:"old-refresh-token"
});
let persistedGithubRefresh=false;
const refreshDb={
 prepare(sql){
  let args=[];
  return {
   bind(...values){args=values;return this;},
   async run(){
    if(sql.includes("UPDATE ai_connector_connections")&&sql.includes("provider='github'"))persistedGithubRefresh=true;
    return {success:true,meta:{changes:1}};
   },
   async all(){return {results:sql.includes("FROM ai_connector_connections")?[expiredGithubConnection]:[]};},
   async first(){return sql.includes("FROM ai_connector_connections")?expiredGithubConnection:null;}
  };
 }
};
let refreshCalls=0,searchCalls=0;
const savedRefreshFetch=globalThis.fetch;
try{
 globalThis.fetch=async(url,options)=>{
  if(String(url)==="https://github.com/login/oauth/access_token"){
   refreshCalls++;
   const form=new URLSearchParams(options.body);
   assert.equal(form.get("grant_type"),"refresh_token");
   assert.equal(form.get("refresh_token"),"old-refresh-token");
   return Response.json({access_token:"github-refreshed-access",refresh_token:"github-rotated-refresh",expires_in:28800});
  }
  assert.ok(String(url).startsWith("https://api.github.com/search/repositories?"));
  searchCalls++;
  assert.equal(options.headers.authorization,"Bearer github-refreshed-access");
  return Response.json({items:[{full_name:"owner/repository",html_url:"https://github.com/owner/repository",stargazers_count:3}]});
 };
 const refreshed=await executeConnectorAction(env,refreshDb,user.id,"github.repos.search",{query:"aryanzz"});
 assert.equal(refreshed.ok,true);
 assert.equal(refreshCalls,1);
 assert.equal(searchCalls,1);
 assert.equal(persistedGithubRefresh,true,"Rotated GitHub access and refresh tokens must be encrypted and persisted");
}finally{globalThis.fetch=savedRefreshFetch;}


assert.equal(UNIVERSAL_INTELLIGENCE_GROUP_IDS.length,37);
assert.equal(CAPABILITY_MATCHER_IDS.length,37);
assert.deepEqual([...CAPABILITY_MATCHER_IDS].sort(),[...UNIVERSAL_INTELLIGENCE_GROUP_IDS].sort(),
 "Every Universal Intelligence group must have a task matcher");
assert.equal(capabilityCatalog().length,37);
assert.match(capabilityTaskGuidance("Tolong lanjutkan repository GitHub dan buat issue"),/Repository Coding Agent/);
assert.match(capabilityTaskGuidance("Tolong lanjutkan repository GitHub dan buat issue"),/Plugin Intelligence/);
assert.match(capabilityTaskGuidance("Buat desain gambar dan video untuk presentasi"),/Visual Design Intelligence/);
assert.equal(capabilityTaskGuidance("Halo"),"");
const known=new Set(UNIVERSAL_INTELLIGENCE_GROUP_IDS);
assert.ok(PERSONAL_SKILLS.every(skill=>(skill.capabilities||[]).every(id=>known.has(id))),
 "Every built-in Skill must map only to known Universal Intelligence groups");
const skillContext=personalSkillContext({activeSkills:["deep_architect_coder"],customSkills:[]},"Lanjutkan repository");
assert.match(skillContext,/codex/);
assert.match(skillContext,/orchestration/);

const chatUi=readFileSync(new URL("../public/ai-studio.js",import.meta.url),"utf8");
assert.match(chatUi,/Tinjau isi lengkap sebelum menjalankan/);
assert.match(chatUi,/review\.addEventListener\("change"/);
console.log("PASS connector OAuth gating, encrypted pending writes, scoped Google/GitHub actions, task planning, and all 37 Universal Intelligence/Skill mappings");
