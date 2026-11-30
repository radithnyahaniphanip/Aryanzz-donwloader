import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {memberEntitlement,qaAiBalance,reserveQaAiCredits,QA_AI_ACCOUNT_ID,QA_AI_START,QA_AI_END,QA_AI_TOTAL_CREDITS} from "../src/ai-membership.js";
import {publicAiCatalog} from "../src/ai-models.js";
import {toolBrainFor,FIRST_PARTY_TOOL_DIRECTORY} from "../src/ai-tool-brain.js";
await import("../public/apk-source-parser.js");
await import("../public/ai-preview-runtime.js");
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const parser=globalThis.ARYANZZParseApkSource.parse;
const fence=String.fromCharCode(96).repeat(3);
const good=[fence+"html","<!doctype html><html><head></head><body><canvas id='g'></canvas></body></html>",fence,
 fence+"css","canvas { background: black; width: 100%; }",fence,
 fence+"javascript","document.getElementById('g').addEventListener('click',()=>{});",fence].join("\n");
const parsed=parser(good);
assert.deepEqual(parsed.errors,[]);
assert.ok(parsed.source.includes("background: black"));
assert.ok(parsed.source.includes("addEventListener"));
assert.ok(globalThis.ARYANZZPreviewRuntime.prepare(parsed.source).includes("aryPreviewRuntimeWarning"),
 "Preview must include actionable in-frame runtime diagnostics");
const previewHTML=globalThis.ARYANZZPreviewRuntime.prepare(parsed.source);
const executable=[...previewHTML.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\s*>/gi)].map(match=>match[1]);
assert.ok(executable.length>=2,"Preview must include both diagnostics and compiled game script");
for(const source of executable)assert.doesNotThrow(()=>new Function(source),
 "Injected diagnostic runtime and user-game JavaScript must parse after HTML compilation");

const broken=parser([fence+"html","<html><body><script>bad()",fence].join("\n"));
assert.ok(broken.errors.some(x=>/belum lengkap|tidak seimbang/i.test(x)),"Truncated HTML cannot be silently imported into APK preview");
assert.ok(FIRST_PARTY_TOOL_DIRECTORY.length>=18);
assert.equal(toolBrainFor("Buat game HTML lalu build APK").recommendations[0].panel,"codeToApk");
assert.equal(toolBrainFor("Cek EXIF foto").recommendations[0].panel,"v1LightTools");
const qaNow=Date.parse("2026-11-30T10:00:00+07:00");
assert.equal(QA_AI_ACCOUNT_ID,"ARY-QDXFE4EH3Z");
assert.equal(QA_AI_TOTAL_CREDITS,8000);
assert.equal(new Date(QA_AI_END).toISOString(),"2026-12-04T17:00:00.000Z","Trial remains active through 4 December WIB");
assert.equal((await memberEntitlement(makeDb(),QA_AI_ACCOUNT_ID,QA_AI_START-1)).tier,"free");
function makeDb(){
 const rows=new Map(),key=(sub,day,action)=>[sub,day,action].join("|");
 return {prepare(sql){return {async first(){return {n:3}},bind(...params){return {
  async first(){
   if(sql.includes("sqlite_master"))return {n:3};
   if(sql.includes("ai_membership_access"))return null;
   if(sql.includes("SELECT used"))return {used:rows.get(key(params[0],params[1],"qa_budget"))||0};
   return null;
  },
  async run(){
   if(sql.includes("INSERT OR IGNORE INTO ai_daily_usage")){
    const k=key(params[0],params[1],params[2]);if(!rows.has(k))rows.set(k,0);
    return {meta:{changes:1}};
   }
   if(sql.includes("UPDATE ai_daily_usage")){
    let k,inc,limit;
    if(sql.includes("used=used+?1")){inc=params[0];k=key(params[1],params[2],"qa_budget");limit=params[3];}
    else if(sql.includes("used=used+1")){inc=1;k=key(params[0],params[1],params[2]);limit=params[3]-1;}
    else if(sql.includes("MAX(0,used-?1)")){
     k=key(params[1],params[2],params[3]);rows.set(k,Math.max(0,(rows.get(k)||0)-params[0]));return {meta:{changes:1}};
    }
    const prev=rows.get(k)||0;
    if(prev>limit)return {meta:{changes:0}};
    rows.set(k,prev+inc);return {meta:{changes:1}};
   }
   return {meta:{changes:0}};
  }
 };}};},rows};
}
const db=makeDb();
const membership=await memberEntitlement(db,QA_AI_ACCOUNT_ID,qaNow);
assert.equal(membership.tier,"max");assert.equal(membership.period,"yearly");assert.equal(membership.testOnly,true);
assert.equal(publicAiCatalog(membership).models.length,1);
assert.equal(publicAiCatalog(membership).models[0].name,"Shiro ARYANZZ");
assert.equal(publicAiCatalog(membership).models[0].unlocked,true);
assert.equal((await memberEntitlement(db,"ARY-OTHER1234",qaNow)).tier,"free");
assert.equal((await memberEntitlement(db,QA_AI_ACCOUNT_ID,QA_AI_END)).tier,"free");
const trial=await reserveQaAiCredits(db,QA_AI_ACCOUNT_ID,180,"chat",qaNow);
assert.ok(trial);assert.equal((await qaAiBalance(db,QA_AI_ACCOUNT_ID,qaNow)).remaining,7820);
await trial.refund();await trial.refund();
assert.equal((await qaAiBalance(db,QA_AI_ACCOUNT_ID,qaNow)).remaining,8000);
const nextDay=Date.parse("2026-12-01T10:00:00+07:00");
assert.equal((await qaAiBalance(db,QA_AI_ACCOUNT_ID,nextDay)).remaining,8000,"The trial pool must not reset at midnight");
const nextDayDebit=await reserveQaAiCredits(db,QA_AI_ACCOUNT_ID,50,"chat",nextDay);
assert.ok(nextDayDebit);
assert.equal((await qaAiBalance(db,QA_AI_ACCOUNT_ID,nextDay)).remaining,7950);
await nextDayDebit.refund();
assert.equal(await reserveQaAiCredits(db,"ARY-OTHER1234",50,"video",qaNow),null);
const code=read("src/ai-studio.js"),ui=read("public/ai-studio.js"),apk=read("public/code-to-apk.js");
assert.ok(!code.includes("model.text.slice(0,11000)"),"AI must never truncate HTML source mid-file");
assert.ok(code.includes("MAX_AI_OUTPUT=60000"),"Server answer cap must exceed legacy 11k truncation");
assert.ok(code.includes("reserveAiRequest(db,user,membership,cost"),"QA requests must use account-scoped capped reservation");
assert.ok(ui.includes("thinkingIndicator()")&&ui.includes("Menyusun jawaban")&&ui.includes("Math.floor((Date.now()-started)/1000)")&& !ui.includes("pembaruan "+'"+countdown+"'),"UI should show truthful pending state, not an artificial retry countdown");
assert.ok(ui.includes("websiteTools=[...document.querySelectorAll"),"AI tools menu should integrate actual website tools");
assert.ok(ui.includes('if(open)syncWebsiteTools()'),"AI must refresh late-loading website tools when opened");
assert.ok(ui.includes('seen.has(panel)'),"AI tools list must not duplicate the same website panel");
assert.ok(ui.includes("tidyProse"),"UI should not show raw markdown emphasis on normal text");
assert.ok(read("public/index.html").includes('value="adaptive"')&&!read("public/index.html").includes('<option value="gaul">'),"AI UI must expose one combined adaptive style");
assert.ok(read("src/ai-enhancements.js").includes('adaptive:"Gunakan satu gaya Adaptif')&&read("src/ai-enhancements.js").includes('bahasa gaul yang natural'),"Adaptive AI must include natural slang and context-aware formality");
assert.ok(ui.includes('$1 $2'),"Removing repeated asterisks must preserve word spacing");
assert.ok(apk.includes("ARYANZZPreviewRuntime"),"APK preview must report runtime errors");
assert.ok(read("public/index.html").includes("/ai-preview-runtime.js"),"Live HTML must load preview inspector");
console.log("PASS: MAX QA single-account limits, unclipped code, diagnostics, tool brain, five-second chat status");
