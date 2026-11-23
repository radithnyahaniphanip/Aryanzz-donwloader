/* Deterministic, ZERO-UPSTREAM-BILLING ARYANZZ soak test.
 * This simulates 800,000 separate 1-turn conversations across the 12 branded
 * profiles, 7 efforts and all 22 first-party tool descriptions. A fake Workers
 * AI binding responds in memory. NEVER point this harness at production or
 * use provider secrets: 800k real requests would be expensive and disruptive.
 */
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync} from "node:fs";
import {performance} from "node:perf_hooks";
import {AI_PROFILES,AI_EFFORTS,modelRunOptions,canUseProfile,priceForAI} from "../src/ai-models.js";
import {runChatInference} from "../src/ai-inference.js";
import {toolBrainFor,FIRST_PARTY_TOOL_DIRECTORY} from "../src/ai-tool-brain.js";
import {conversationContext} from "../src/ai-enhancements.js";
import {selectChatProvider} from "../src/aryanzz-provider-router.js";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const window={};
vm.runInNewContext(read("public/ai-tools-catalog.js"),{window});
const catalog=window.ARYANZZ_AI_TOOLS;
assert.equal(AI_PROFILES.length,12,"Expected 12 distinct ARYANZZ models");
assert.equal(AI_EFFORTS.length,7,"Expected all 7 reasoning levels");
assert.equal(catalog.length,22,"Audit every AI panel tool, not just a sample");
assert.equal(FIRST_PARTY_TOOL_DIRECTORY.length,20,"Every server tool suggestion has separate UI");
assert.equal(new Set(catalog.map(x=>x.id)).size,catalog.length);
assert.equal(new Set(AI_PROFILES.map(x=>x.id)).size,AI_PROFILES.length);
assert.equal(new Set(FIRST_PARTY_TOOL_DIRECTORY.map(x=>x.panel)).size,FIRST_PARTY_TOOL_DIRECTORY.length);
for(const tool of catalog){
 assert.ok(tool.name&&tool.description&&tool.prompt,"Tool must have actionable copy: "+tool.id);
 assert.ok(["chat","image","video","voice","music"].includes(tool.mode),"Unsupported tool mode "+tool.id);
 if(tool.open)assert.match(tool.open,/^\/[a-z0-9-/]+$/i);
}
const ownerPlan={active:true,period:"yearly",tier:"max"};
for(const profile of AI_PROFILES){
 assert.ok(canUseProfile(profile,ownerPlan),profile.id+" incorrectly locked for yearly MAX");
 for(const effort of AI_EFFORTS){
  assert.ok(priceForAI(profile,effort,"chat")>0);
  assert.ok(priceForAI(profile,effort,"image")>0);
 }
}
const requested=Number(process.env.ARYANZZ_SOAK_COUNT||800000);
if(!Number.isSafeInteger(requested)||requested<1||requested>800000)
 throw new Error("ARYANZZ_SOAK_COUNT must be 1..800000");
const fakeCalls={total:0,providers:new Map()};
const env={AI:{async run(engine,options){
 fakeCalls.total++;
 fakeCalls.providers.set(engine,(fakeCalls.providers.get(engine)||0)+1);
 assert.ok(Array.isArray(options.messages)&&options.messages.at(-1)?.role==="user");
 assert.ok(options.max_completion_tokens>=1000);
 return {response:"Jawaban simulasi untuk pesan terakhir: "+options.messages.at(-1).content.slice(0,120),
  finish_reason:"stop"};
}}};
const toolsCount=Object.fromEntries(catalog.map(x=>[x.id,0]));
const modelCount=Object.fromEntries(AI_PROFILES.map(x=>[x.id,0]));
const effortCount=Object.fromEntries(AI_EFFORTS.map(x=>[x.id,0]));
const topics=[
 "Halo, bantu saya memahami topik baru",
 "Review keamanan login dan CSRF yang saya miliki",
 "Buat kode HTML game sederhana untuk layar HP",
 "Jelaskan langkah membuat gambar yang detail",
 "Susun cerita video original untuk YouTube",
 "Buat narasi yang siap dijadikan voice over",
 "Rancang musik original tanpa mengambil lagu orang lain",
 "Buat contoh pemrosesan data dengan Python",
 "Bagaimana cara mengatasi bug di aplikasi saya?",
 "Analisis perbandingan dua pendekatan teknis"
];
const begun=performance.now();
for(let i=0;i<requested;i++){
 const profile=AI_PROFILES[i%AI_PROFILES.length];
 const effort=AI_EFFORTS[Math.floor(i/AI_PROFILES.length)%AI_EFFORTS.length];
 const tool=catalog[(i*13)%catalog.length]; // 13 coprime to 22
 modelCount[profile.id]++;effortCount[effort.id]++;toolsCount[tool.id]++;
 const topic=topics[i%topics.length];
 const userPrompt=topic+" — "+tool.name+". Soal #"+i;
 const prior=[
  {role:"assistant",content:"Berikut jawaban terdahulu atas topik lain.",created_at:100},
  {role:"user",content:"Pertanyaan lama.",created_at:99}
 ];
 const context=conversationContext(prior,10000);
 assert.ok(context.length===2&&context[context.length-1].role==="assistant");
 const recommendations=toolBrainFor(userPrompt).recommendations;
 assert.ok(recommendations.length<=3);
 const selection=selectChatProvider(env,"auto",userPrompt,{allowExternal:false});
 assert.equal(selection,"aryanzz","Never route to a non-configured or unauthorized paid provider");
 const options=modelRunOptions(profile,effort,"Kamu ARYANZZ AI",[
  ...context,{role:"user",content:userPrompt}
 ]);
 assert.equal(options.messages.at(-1).content,userPrompt);
 assert.ok(options.max_tokens>=950);
 const answer=await runChatInference(env,profile.engine,options,{fast:effort.id==="low"});
 assert.ok(answer.text.includes("Soal #"+i),"Answer must belong to the current turn, not a stale one");
 assert.equal(answer.model,profile.engine);
 if((i+1)%200000===0)console.log("[ARYANZZ_QA_SOAK] completed "+(i+1)+"/"+requested);
}
const seconds=(performance.now()-begun)/1000;
assert.equal(fakeCalls.total,requested,"Every simulated chat requires one mocked AI inference");
assert.ok(Object.values(toolsCount).every(x=>x>0),"One or more tools were never exercised");
assert.ok(Object.values(modelCount).every(x=>x>0),"One or more models were never exercised");
assert.ok(Object.values(effortCount).every(x=>x>0),"One or more efforts were never exercised");
const result={mode:"offline_simulated_no_billing",simulatedConversations:requested,
 models:AI_PROFILES.length,efforts:AI_EFFORTS.length,tools:catalog.length,
 mockProviderRequests:fakeCalls.total,upstreamNetworkRequests:0,
 upstreamCreditsSpent:0,assertionFailures:0,seconds:Number(seconds.toFixed(2)),
 syntheticConversationsPerSecond:Number((requested/seconds).toFixed(0)),
 modelCounts:modelCount,effortCounts:effortCount,toolCounts:toolsCount};
console.log("[ARYANZZ_QA_SOAK_RESULT] "+JSON.stringify(result));
