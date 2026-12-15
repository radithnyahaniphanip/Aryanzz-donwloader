import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {conversationContext} from "../src/ai-enhancements.js";
import {classifyAiInput,verifyAiInput,aiModerationState,AI_COOLDOWNS} from "../src/ai-content-moderation.js";
import {qaAiEligible,qaAiDayKey,qaAiBalance,reserveQaAiCredits,QA_AI_ACCOUNT_ID,QA_AI_END,QA_AI_BUDGET_PERIOD} from "../src/ai-membership.js";
const file=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const latestFirst=[
 {role:"user",content:"Berapa ibu kota Jepang?"},
 {role:"assistant",content:"2+3=5."},
 {role:"user",content:"Berapa 2+3?"}
];
assert.deepEqual(conversationContext(latestFirst).map(m=>m.content),
 ["Berapa 2+3?","2+3=5.","Berapa ibu kota Jepang?"],"DB DESC messages must become chronological once, not twice");
const manyShortTurns=Array.from({length:60},(_,i)=>({
 role:i%2===0?"assistant":"user",content:"turn-"+i
}));
const expandedHistory=conversationContext(manyShortTurns,34000);
assert.equal(expandedHistory.length,40,"Long conversations should retain up to 40 recent short turns within the same character budget.");
assert.equal(expandedHistory[0].content,"turn-39","Retained turns must be chronological after selecting the latest 40.");
assert.equal(expandedHistory.at(-1).content,"turn-0","The most recent prior turn must remain last.");

assert.equal(classifyAiInput("Apa arti kata 'anjing' dalam bahasa Indonesia?"),null,"Quoted language-study request is benign");
assert.equal(classifyAiInput("Tolong blokir https://pornhub.com/ untuk keamanan"),null,"Abuse report is benign");
assert.equal(classifyAiInput("buat analisis ekonomi dan sejarah"),null);
assert.equal(classifyAiInput("lihat https://pornhub.com/video")?.category,"EXPLICIT_ADULT_URL");
assert.equal(classifyAiInput("dasar bangsat lo")?.category,"ABUSIVE_LANGUAGE");
assert.deepEqual(AI_COOLDOWNS.map(n=>Math.round(n/86400000)),[3,7,370,2190]);
class FakeDB {
 constructor(){this.people=new Map();}
 prepare(sql){
  const db=this;return {sql,args:[],bind(...args){this.args=args;return this;},
   async first(){
    if(sql.includes("sqlite_master"))return {name:"ai_content_warnings"};
    if(sql.includes("SELECT warning_count AS warnings")){const x=db.people.get(this.args[0]);return x?{
      warnings:x.warnings,strikes:x.strikes,disabledUntil:x.disabledUntil}:null;}
    throw Error("Unmocked moderation read: "+sql);
   },
   async run(){
    const a=this.args;
    if(sql.startsWith("INSERT OR IGNORE INTO ai_content_warnings")){
     if(!db.people.has(a[0]))db.people.set(a[0],{warnings:0,strikes:0,disabledUntil:0});
     return {meta:{changes:1}};
    }
    if(sql.startsWith("UPDATE ai_content_warnings SET warning_count=CASE")){
     const x=db.people.get(a[0]);
     if(x.disabledUntil>a[1])return {meta:{changes:0}};
     if(x.warnings>=4){const duration=a[2+Math.min(x.strikes,3)];x.warnings=0;x.strikes++;x.disabledUntil=a[1]+duration;}
     else{x.warnings++;x.disabledUntil=0;}
     return {meta:{changes:1}};
    }
    throw Error("Unmocked moderation update: "+sql);
   }
  };
 }
}
const db=new FakeDB(),now=Date.parse("2026-11-23T02:00:00+07:00");
for(let n=1;n<=4;n++){
 const result=await verifyAiInput(db,"ARY-TESTUSER","dasar bangsat lo",now+n);
 assert.equal(result.ok,false);assert.equal(result.code,"AI_CONTENT_WARNING");
 assert.equal(result.warnings,n);assert.equal(result.maxWarnings,5);
}
let fifth=await verifyAiInput(db,"ARY-TESTUSER","lihat https://pornhub.com/video",now+10);
assert.equal(fifth.code,"AI_CHAT_COOLDOWN");
assert.ok(fifth.disabledUntil>=now+AI_COOLDOWNS[0],"First suspension lasts 3 days");
assert.equal((await verifyAiInput(db,"ARY-TESTUSER","Halo",now+100)).code,"AI_CHAT_COOLDOWN","Block applies to harmless prompts too during cooldown");
assert.equal((await verifyAiInput(db,"ARY-TESTUSER","Halo",fifth.disabledUntil+1)).ok,true,"Unlock after cooldown");
for(const [i,days] of [[1,7],[2,370],[3,2190]]){
 const step=fifth.disabledUntil+5;
 for(let n=1;n<=4;n++)await verifyAiInput(db,"ARY-TESTUSER","dasar bangsat lo",step+n);
 fifth=await verifyAiInput(db,"ARY-TESTUSER","dasar bangsat lo",step+10);
 assert.equal(fifth.code,"AI_CHAT_COOLDOWN");
 assert.ok(fifth.disabledUntil>=step+days*86400000);
}
const server=file("src/ai-studio.js"),ui=file("public/ai-studio.js"),html=file("public/index.html");
assert.equal(server.split("const denied=await enforceContent(").length-1,5,
 "The bounded creative planner and all four media-generation routes must enforce moderation.");
const mediaRoutePairs=[
 ['if(path==="/api/ai/image"','if(path==="/api/ai/music"'],
 ['if(path==="/api/ai/music"','if(path==="/api/ai/voice"'],
 ['if(path==="/api/ai/voice"','if(path==="/api/ai/video"'],
 ['if(path==="/api/ai/video"','return reply({ok:false,error:"Endpoint AI atau metode tidak didukung."},405);']
];
for(const [startMarker,endMarker] of mediaRoutePairs){
 const start=server.indexOf(startMarker),end=server.indexOf(endMarker,start+startMarker.length);
 assert.ok(start>=0&&end>start&&server.slice(start,end).includes("enforceContent("),
  "Each image, music, voice and video generation route must moderate its prompt before provider execution.");
}
assert.ok(server.includes('if(path==="/api/ai/creative/plan"')&&
 server.slice(server.indexOf('if(path==="/api/ai/creative/plan"'),server.indexOf('if(path==="/api/ai/customise-catalog"')).includes("enforceContent("),
 "The creative planning endpoint must moderate its prompt.");
assert.ok(server.includes("const moderationError=await enforceContent(text)"),"Chat messages moderated before model spend");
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
console.log("PASS chronological AI chat history, 5-warning moderation and escalating cooldown, saved media, no QA test panel, expiring trial credits");
