import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {AI_PROFILES,AI_EFFORTS,priceForAI,videoCostForEffort,profileOf} from "../src/ai-models.js";
import {QA_AI_LIMITS,QA_AI_DAILY_CREDITS,qaAiEligible} from "../src/ai-membership.js";
const file=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const backend=file("src/ai-studio.js"),ui=file("public/ai-qa-selftest.js"),markup=file("public/index.html");
const specs=[
 {id:"models",messages:12},
 {id:"efforts",messages:7},
 {id:"code",messages:1}
];
assert.equal(AI_PROFILES.length,12,"QA needs all 12 official model profiles");
assert.equal(AI_EFFORTS.length,7,"QA needs all 7 reasoning presets");
assert.ok(QA_AI_LIMITS.chat>=specs.reduce((n,v)=>n+v.messages,0),
 "QA daily chat quota must cover complete single-pass tests");
assert.equal(QA_AI_DAILY_CREDITS,900,"QA must use capped virtual credits and not mint purchases");
const sumModels=AI_PROFILES.reduce((sum,p)=>sum+priceForAI(p,AI_EFFORTS[0],"chat"),0);
const sumEfforts=AI_EFFORTS.reduce((sum,e)=>sum+priceForAI(AI_PROFILES[0],e,"chat"),0);
const sum=sumModels+sumEfforts+2+priceForAI(profileOf("throxfolr"),AI_EFFORTS[0],"chat")+
 priceForAI(profileOf("topux"),AI_EFFORTS[0],"image")+8+60+videoCostForEffort("high");
assert.equal(sum,248,"Single full QA pass estimated credits must match browser confirmation");
assert.ok(sum<=QA_AI_DAILY_CREDITS,"Complete one-pass QA must fit daily virtual-credit budget");
assert.ok(qaAiEligible("ARY-CHGMF8JNUF",Date.parse("2026-11-23T08:00:00+07:00")));
assert.ok(!qaAiEligible("ARY-SOMEOTHERID",Date.parse("2026-11-23T08:00:00+07:00")));
assert.ok(!qaAiEligible("ARY-CHGMF8JNUF",Date.parse("2026-11-26T08:00:00+07:00")));
assert.ok(backend.includes('if(body?.qaTest!==true)return normal'),"Paid membership remains default when QA testing not requested");
assert.ok(backend.includes('if(!qaAiEligible(user.id))return null'),"Only signed-in account ID can use the isolated QA budget");
assert.ok(backend.includes("if(!membership)return qaDenied()"),"Every testing endpoint must reject unauthorized QA body");
assert.equal(backend.split("if(!membership)return qaDenied()").length-1,5,
 "All chat, image, music, voice, and video POST routes must require verified test access");
assert.ok(backend.includes("qaTestAvailable:qaAvailable,qaBalance"),"Browser must have trustworthy wallet-access check");
assert.ok(backend.includes("memberForMode(db,user,body)"));
assert.ok(ui.includes('qaTest:true'),"Browser QA actions must use the isolated virtual-credit wallet");
assert.ok(ui.includes('panel.querySelectorAll("[data-ary-ai-qa]")'),"QA buttons must be bound to real actions");
assert.ok(ui.includes("stopRequested"),"Stopping must prevent future test requests without cancelling in-flight bills");
assert.ok(ui.includes("refunded===true")&&ui.includes("refundPending"),"Failed tests must report unconfirmed refunds");
assert.ok(ui.includes("response.usingFallback"),"QA must distinguish actual named model from fallback answers");
assert.ok(ui.includes("ARYANZZParseApkSource"),"Generated HTML test must use same parser as Code to APK");
assert.ok(ui.includes("if(response?.threadId)"),"Temporary QA conversations must be cleaned up");
assert.ok(ui.includes("window.confirm"),"Owner must authorize provider-expense tests explicitly");
assert.ok(ui.includes('credentials:"same-origin"'),"QA must use signed-in session, not user-entered ID");
for(const id of ["aryAiQaToggle","aryAiQaPanel","aryAiQaClose","aryAiQaResults","aryAiQaProgress","aryAiQaStop","aryAiQaMedia"]){
 assert.ok(markup.includes('id="'+id+'"'),"Missing QA interface "+id);
}
for(const id of ["config","tools","models","efforts","web","gaul","code","image","voice","music","video","all"]){
 assert.ok(markup.includes('data-ary-ai-qa="'+id+'"'),"Missing real QA action: "+id);
}
assert.ok(markup.includes('/ai-qa-selftest.js?v=__ARYANZZ_VERSION__'));
assert.ok(markup.includes('/ai-qa-selftest.css?v=__ARYANZZ_VERSION__'));
console.log("PASS: QA 12-model/7-effort isolated wallet, exact budget, authorized account, real media buttons, refunds and HTML/code smoke");
