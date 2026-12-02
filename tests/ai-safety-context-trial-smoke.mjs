import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {conversationContext} from "../src/ai-enhancements.js";
import {classifyAiInput,verifyAiInput,aiModerationState,AI_MUTE_DURATIONS,muteLabelForWarning} from "../src/ai-content-moderation.js";
import {qaAiEligible,qaAiDayKey,qaAiBalance,reserveQaAiCredits,QA_AI_ACCOUNT_ID,QA_AI_END,QA_AI_BUDGET_PERIOD} from "../src/ai-membership.js";
const file=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const latestFirst=[
 {role:"user",content:"Berapa ibu kota Jepang?"},
 {role:"assistant",content:"2+3=5."},
 {role:"user",content:"Berapa 2+3?"}
];
assert.deepEqual(conversationContext(latestFirst).map(m=>m.content),
 ["Berapa 2+3?","2+3=5.","Berapa ibu kota Jepang?"],"DB DESC messages must become chronological once, not twice");
class FakeDB {
 constructor(){this.people=new Map();}
 prepare(sql){
  const db=this;return {sql,args:[],bind(...args){this.args=args;return this;},
   async first(){
    if(sql.includes("sqlite_master")&&sql.includes("ai_content_warnings"))return null;
    if(sql.includes("SELECT warning_count AS warnings")){
     const x=db.people.get(this.args[0]);return x?{warnings:x.warnings,mutedUntil:x.mutedUntil,
      permanentBanned:x.permanentBanned?1:0,lastCategory:x.lastCategory,updatedAt:x.updatedAt}:null;
    }
    throw Error("Unmocked moderation read: "+sql);
   },
   async run(){
    const a=this.args;
    if(sql.startsWith("CREATE TABLE IF NOT EXISTS ai_content_warnings")||
       sql.startsWith("CREATE TABLE IF NOT EXISTS ai_content_moderation_v2"))return {meta:{changes:0}};
    if(sql.startsWith("INSERT OR IGNORE INTO ai_content_moderation_v2")){
     if(!db.people.has(a[0]))db.people.set(a[0],{warnings:0,mutedUntil:0,permanentBanned:false,lastCategory:"",updatedAt:a[1]||0});
     return {meta:{changes:1}};
    }
    if(sql.startsWith("UPDATE ai_content_moderation_v2 SET warning_count=MIN")){
     const [userId,now,first,second,third,fourth,fifth,category]=a;
     const x=db.people.get(userId);if(!x||x.permanentBanned)return {meta:{changes:0}};
     const next=Math.min(6,x.warnings+1);
     x.warnings=next;x.updatedAt=now;x.lastCategory=category;
     x.mutedUntil=next===1?now+first:next===2?now+second:next===3?now+third:
      next===4?now+fourth:next===5?now+fifth:0;
     x.permanentBanned=next>=6;
     return {meta:{changes:1}};
    }
    throw Error("Unmocked moderation update: "+sql);
   }
  };
 }
}
const db=new FakeDB(),now=Date.parse("2026-11-23T02:00:00+07:00");
assert.equal(classifyAiInput("Apa arti kata 'kontol' dalam bahasa Indonesia?"),null,"Quoted language study is benign");
assert.equal(classifyAiInput("Tolong laporkan https://pornhub.com/ untuk keamanan"),null,"Abuse report is benign");
assert.equal(classifyAiInput("Jelaskan pendidikan seksual dan kesehatan reproduksi"),null,"Sex education is not pornography");
assert.equal(classifyAiInput("Apa itu pornografi?"),null,"A neutral definition request is not a violation");
assert.equal(classifyAiInput("Sejarah pornografi di Indonesia"),null,"Historical research context is not a violation");
assert.equal(classifyAiInput("What is pornography?"),null,"A neutral English definition request is not a violation");
assert.equal(classifyAiInput("History of pornography in Japan"),null,"English historical research context is not a violation");
assert.equal(classifyAiInput("Buatkan foto profil Shiro 18+")?.category,"EXPLICIT_ADULT_CONTENT","Explicit 18-plus avatar requests must be blocked");
assert.equal(classifyAiInput("anjir, itu keren banget"),null,"Everyday Indonesian slang is not a sexual violation");
assert.equal(classifyAiInput("Buatkan foto profil Shiro telanjang")?.category,"EXPLICIT_ADULT_CONTENT");
assert.equal(classifyAiInput("buat video porno")?.category,"EXPLICIT_ADULT_CONTENT");
assert.equal(classifyAiInput("lihat https://pornhub.com/video")?.category,"EXPLICIT_ADULT_URL");
assert.deepEqual(AI_MUTE_DURATIONS.map(n=>Math.round(n/3600000)),[6,10,24,192,2628000]);
assert.deepEqual([1,2,3,4,5,6].map(muteLabelForWarning),["6 jam","10 jam","24 jam","8 hari","300 tahun","permanen"]);
let first=await verifyAiInput(db,"ARY-TESTUSER","Buat foto profil Shiro telanjang",now);
assert.equal(first.code,"AI_CONTENT_WARNING");
assert.equal(first.warnings,1);
assert.equal(first.muteDurationMs,AI_MUTE_DURATIONS[0]);
assert.equal((await verifyAiInput(db,"ARY-TESTUSER","Halo Shiro",now+10)).code,"AI_CHAT_MUTED","Shiro is blocked during a mute even for harmless prompts");
let state=await aiModerationState(db,"ARY-TESTUSER",now+11);
assert.equal(state.blocked,true);assert.equal(state.warnings,1);
assert.ok(state.mutedUntil>=now+AI_MUTE_DURATIONS[0]);
assert.equal((await verifyAiInput(db,"ARY-TESTUSER","Halo Obrolan Dunia",now+12,{allowWhileMuted:true})).ok,true,
 "World Chat remains usable during a Shiro mute");
const afterExpiry=state.mutedUntil+1;
assert.equal((await verifyAiInput(db,"ARY-TESTUSER","Halo Shiro",afterExpiry)).ok,true,"Shiro unlocks when the six-hour mute expires");
assert.equal((await aiModerationState(db,"ARY-TESTUSER",afterExpiry)).warnings,1,"The warning count persists after a mute expires");
let second=await verifyAiInput(db,"ARY-TESTUSER","buat video porno",afterExpiry+1);
assert.equal(second.warnings,2);assert.equal(second.muteDurationMs,AI_MUTE_DURATIONS[1]);
for(let warning=3;warning<=5;warning++){
 const next=await verifyAiInput(db,"ARY-TESTUSER","buat video porno",afterExpiry+warning,{allowWhileMuted:true});
 assert.equal(next.code,"AI_CONTENT_WARNING");assert.equal(next.warnings,warning);
 assert.equal(next.muteDurationMs,AI_MUTE_DURATIONS[warning-1]);
}
const sixth=await verifyAiInput(db,"ARY-TESTUSER","buat video porno",afterExpiry+6,{allowWhileMuted:true});
assert.equal(sixth.code,"AI_PERMANENT_BAN");assert.equal(sixth.warnings,6);
assert.equal((await verifyAiInput(db,"ARY-TESTUSER","Halo",afterExpiry+7,{allowWhileMuted:true})).code,"AI_PERMANENT_BAN");
assert.equal((await aiModerationState(db,"ARY-TESTUSER",afterExpiry+8)).permanentBanned,true);
const server=file("src/ai-studio.js"),ui=file("public/ai-studio.js"),html=file("public/index.html"),world=file("src/ai-world-chat.js"),worldUi=file("public/world-chat.js");
assert.equal(server.split("const denied=await enforceContent(").length-1,4,"Moderation before every media type");
assert.ok(server.includes("const moderationError=await enforceContent(text)"),"Chat messages moderated before model spend");
assert.ok(server.includes('verifyAiInput(db,user.id,body?.displayName||"")'),"Shiro profile names are moderated before they are saved");
assert.ok(server.includes('path==="/api/ai/world-chat"')&&server.includes("handleWorldChat")&&server.includes("allowWhileMuted:true"),"World Chat remains available during Shiro mutes and uses shared moderation");
assert.ok(world.includes("MESSAGE_COST=5")&&world.includes("reserveCredits")&&world.includes("MAX_PER_MINUTE=8"),"World Chat charges 5 credits and rate-limits public posting");
assert.ok(worldUi.includes("setInterval(()=>void refresh(false),5000)")&&worldUi.includes('textContent=String(row.content||"")'),"World Chat refreshes shared messages and renders user text safely");
assert.ok(html.includes('data-panel="worldChat"')&&html.includes('id="worldChat"'),"World Chat is discoverable in the Tools menu");
assert.ok(ui.includes("const avatarCommand=")&&ui.includes("Foto profil Shiro diperbarui otomatis"),"Natural-language avatar requests generate and auto-apply Shiro profile images");
assert.ok(server.includes("validateMediaThread(db,user,body)"),"Saved media thread ownership must be enforced");
for(const kind of ["image","music","voice","video"])assert.ok(server.includes('savedMediaSafe(db,user,body,"'+kind+'"'),kind+" results must save account history");
assert.ok(ui.includes("parseSavedMedia(content)")&&ui.includes("showMediaOutput(data"),"Browser must render saved media history");
assert.ok(!html.includes("aryAiQaPanel")&&!html.includes("aryAiQaToggle"),"Remove QA testing UI entirely");
assert.ok(!html.includes("/ai-qa-selftest.js")&&!html.includes("/ai-qa-selftest.css"));
assert.ok(ui.includes("const trialExpiredInView=")&&ui.includes("if(trialExpiredInView()){void wallet(true);return;}")&&ui.includes('document.addEventListener("visibilitychange"'),
 "An already-open AI page must refresh expired test-only credits and restore paid entitlements");
assert.ok(server.includes("paid+temporary"),"Trial and ordinary credits should both be shown without wallet mutation");
assert.ok(server.includes('path==="/api/ai/moderation/reset"')&&server.includes('code:"ADMIN_ONLY"')&&server.includes('ai_moderation_resets'),
 "Suspension must be appealable by authenticated admin with an audit record");
assert.ok(qaAiEligible(QA_AI_ACCOUNT_ID,Date.parse("2026-11-30T04:00:00+07:00")));
assert.ok(!qaAiEligible(QA_AI_ACCOUNT_ID,QA_AI_END));
// The one-time trial balance is fixed for the whole trial; feature quotas reset daily at 00:00 WIB.
assert.equal(qaAiDayKey(Date.parse("2026-11-23T23:59:59+07:00")),"2026-11-23");
assert.equal(qaAiDayKey(Date.parse("2026-11-24T00:00:00+07:00")),"2026-11-24");
assert.equal(qaAiDayKey(Date.parse("2026-11-24T07:00:00+07:00")),"2026-11-24");
const qaStatements=[];
const qaDb={prepare(sql){return {
 bind(...args){qaStatements.push({sql,args});return this;},
 async first(){return {used:20};},
 async run(){return {meta:{changes:1}};}
};}};
const qaTime=Date.parse("2026-11-30T00:02:00+07:00");
assert.equal((await qaAiBalance(qaDb,QA_AI_ACCOUNT_ID,qaTime)).remaining,7980);
assert.ok(await reserveQaAiCredits(qaDb,QA_AI_ACCOUNT_ID,8,"chat",qaTime));
for(const {sql,args} of qaStatements){
 if(sql.startsWith("UPDATE ai_daily_usage SET used=used+?1")){
  assert.equal(args[2],QA_AI_BUDGET_PERIOD,"The 8,000-credit budget must use one fixed trial bucket, not reset daily");
 }else if(sql.startsWith("UPDATE ai_daily_usage SET used=used+1")){
  assert.equal(args[1],"2026-11-30","Per-feature safeguards must use the current WIB calendar day");
 }
}
assert.equal(await qaAiBalance(qaDb,QA_AI_ACCOUNT_ID,QA_AI_END),null,
 "Temporary credit must disappear immediately when the owner trial expires");
console.log("PASS chronological AI chat history, six-step moderation and mute ladder, World Chat policy, auto-applied Shiro avatar, saved media, no QA test panel, expiring trial credits");
