import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {AI_PROFILES,AI_EFFORTS,publicAiCatalog,priceForAI,profileOf,effortOf,
  canUseProfile,modelRunOptions,tierGenerationBudget,resolveTierExecutionPlan,TIER_OUTPUT_CAPS} from "../src/ai-models.js";
import {requestedVideoSettings} from "../src/ai-video-options.js";
import {evaluateCapabilityAccess,capabilityRequestAnswer} from "../src/ai-product-catalog.js";
import {selectChatProvider,runFederatedChat,providerStatus} from "../src/aryanzz-provider-router.js";
const source=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
for(const file of ["src/ai-models.js","src/ai-studio.js","src/aryanzz-provider-router.js",
 "src/ai-enhancements.js","public/ai-studio.js","integrations/scrapr-bridge/ai-video-stitch.cjs",
 "src/ai-video-stitch-proxy.js"])
 execFileSync(process.execPath,["--check",new URL("../"+file,import.meta.url).pathname],{stdio:"pipe"});
assert.equal(AI_PROFILES.length,13,"ARYANZZ 2.2 base plus 12 paid model upgrades; 1.7 and 2.0 are retired");
assert.equal(AI_EFFORTS.length,7,"Rendah through Astra Max have seven real configurations");
assert.deepEqual(AI_PROFILES.map(x=>x.id),[
 "ary22","topux","arzrall","ox30","tirl36","throls37","astrail40","ultra44","hxultra49",
 "astrarail","zouxultra","throxfolr","hourfix"]);
assert.deepEqual(AI_EFFORTS.map(x=>x.id),[
 "low","medium","high","extreme","hard-extreme","ultra-extreme","astra-max"]);
const free={active:false,period:"free",tier:"free"};
const weeklyStarter={active:true,period:"weekly",tier:"starter"};
const visionFree=evaluateCapabilityAccess("vision",profileOf("ary22"),{id:"basic",label:"Dasar"},free,"configured");
assert.equal(visionFree.unlocked,false,"Vision must be locked on ARYANZZ 2.2 Basic");
assert.equal(evaluateCapabilityAccess("vision",profileOf("topux"),effortOf("low"),weeklyStarter,"configured").unlocked,true,
 "A qualifying model alone must unlock an OR-gated capability");
assert.equal(evaluateCapabilityAccess("vision",profileOf("ary22"),effortOf("medium"),weeklyStarter,"configured").unlocked,true,
 "A qualifying reasoning tier alone must unlock an OR-gated capability");
assert.equal(evaluateCapabilityAccess("speech",profileOf("ary22"),{id:"basic",label:"Dasar"},free,"partial").unlocked,true,
 "Browser dictation/read-aloud remains available on the free base model");
const videoNotConfigured=evaluateCapabilityAccess("video",profileOf("throls37"),effortOf("extreme"),
 {active:true,period:"monthly",tier:"starter"},"disabled");
assert.equal(videoNotConfigured.technicalAvailable,false,"A higher model must not unlock a disabled provider");
assert.match(capabilityRequestAnswer("Debug kode aplikasi ini",{},free,profileOf("ary22"),{id:"basic",label:"Dasar"}),/terkunci/i,
 "Advanced software tasks must receive a free lock explanation on Basic");
assert.match(capabilityRequestAnswer("Buatkan website HTML lengkap dengan login dan dashboard",{},free,profileOf("ary22"),{id:"basic",label:"Dasar"}),/terkunci/i,
 "Full website creation must not bypass the advanced software gate through Indonesian inflections");
assert.match(capabilityRequestAnswer("Analisis dan perbaiki file terlampir",{},free,profileOf("ary22"),{id:"basic",label:"Dasar"}),/terkunci/i,
 "Advanced file processing must be gated in normal chat");
const yearly={active:true,period:"yearly",tier:"max"},catalog=publicAiCatalog(yearly);
assert.equal(catalog.models.filter(p=>p.unlocked).length,13);
assert.equal(catalog.costs.length,92);
let configurations=0,priceReductions=0;
const mediaModes=["chat","image","video","voice","music"];
for(const [modelIndex,profile] of AI_PROFILES.entries())for(const effort of AI_EFFORTS){
 assert.equal(profileOf(profile.id),profile);
 assert.equal(effortOf(effort.id),effort);
 assert.ok(canUseProfile(profile,yearly));
 const chatPrice=priceForAI(profile,effort,"chat");
 const imagePrice=priceForAI(profile,effort,"image");
 const oldChat=profile.chatBase*effort.factor;
 const oldImage=profile.imageBase*effort.factor;
 assert.equal(catalog.costs.find(x=>x.model===profile.id&&x.effort===effort.id)?.chat,chatPrice);
 assert.equal(catalog.costs.find(x=>x.model===profile.id&&x.effort===effort.id)?.image,imagePrice);
 assert.ok(Number.isInteger(chatPrice)&&chatPrice>=0&&chatPrice<=500);
 assert.ok(Number.isInteger(imagePrice)&&imagePrice>0&&imagePrice<=500);
 assert.ok(chatPrice<=oldChat&&imagePrice<=oldImage,"No price increase is allowed");
 if(modelIndex<AI_PROFILES.findIndex(p=>p.id==="hxultra49")){
  if(chatPrice<oldChat)priceReductions++;
 }else{
  assert.equal(chatPrice,oldChat,"HX Ultra and above must retain their original chat prices");
  assert.equal(imagePrice,oldImage,"HX Ultra and above must retain original image prices");
 }
 const spec=modelRunOptions(profile,effort,"System",[{role:"user",content:"Uji coba"}]);
 assert.ok(spec.messages?.[0]?.content.includes("System"),"Model effort must change actual inference instructions");
 assert.equal(spec.max_tokens,tierGenerationBudget(profile,effort));
 assert.equal(resolveTierExecutionPlan(profile,effort,yearly).maxTokens,spec.max_tokens);
 const video=requestedVideoSettings({prompt:"Pemandangan pantai",duration:5,effort:effort.id,aspectRatio:"9:16"});
 assert.equal(video.ok,true);
 assert.equal(video.credits,catalog.costs.find(x=>x.model===profile.id&&x.effort===effort.id).video);
 // Each mode is validated without invoking paid third-party inference.
 for(const mode of mediaModes){
  if(mode==="chat"&&profile.freeChat)assert.equal(chatPrice,Math.min(8,AI_EFFORTS.indexOf(effort)+1));
  if(mode==="image")assert.ok(imagePrice>=5);
  if(mode==="video")assert.ok(video.duration>0);
  if(mode==="voice")assert.match(source("src/ai-studio.js"),/xai\/grok-tts/);
  if(mode==="music")assert.match(source("src/ai-studio.js"),/google\/lyria-3/);
  configurations++;
 }
}
assert.equal(configurations,455);
assert.ok(priceReductions>=25,"Low through Ultra should become more affordable");
assert.equal(priceForAI(profileOf("topux"),effortOf("low"),"chat"),1);
assert.equal(priceForAI(profileOf("ultra44"),effortOf("astra-max"),"chat"),39);
assert.equal(priceForAI(profileOf("hxultra49"),effortOf("astra-max"),"chat"),108);
for(const ratio of ["9:16","16:9","1:1"]){
 assert.equal(requestedVideoSettings({prompt:"Pantai",duration:20,effort:"low",aspectRatio:ratio}).ok,true);
}
assert.equal(requestedVideoSettings({prompt:"Buat video durasi 60 detik 9:16",duration:5,effort:"low"}).code,
 "AI_VIDEO_LONG_REQUEST","Single-clip backend must not pretend a 60s video is 5s");
const html=source("public/index.html");
assert.ok(html.includes('<select id="aryAiProvider" aria-label="Penyedia otomatis" hidden>'));
assert.ok(!html.includes("Cara menghubungkan penyedia AI"));
assert.ok(!html.includes("Endpoint server-to-server:"));
assert.ok(html.includes('id="aryAiKeyCreate"'));
assert.ok(html.includes('id="aryAiProviderSave" type="button" hidden'));
const ui=source("public/ai-studio.js");
assert.ok(!ui.includes("pembaruan \"+countdown+\" dtk lagi"),"Remove confusing fake retry timers");
assert.ok(ui.includes("chatCost=premiumPricing?"));
assert.ok(source("integrations/scrapr-bridge/ai-video-stitch.cjs").includes('square=ratio==="1:1"'));

const env={ARYANZZ_EXTERNAL_AI_ENABLED:"true",GROQ_API_KEY:"mock-secret",GEMINI_API_KEY:"mock-secret",
 AI:{run:async()=>({response:"Jawaban lokal"})}};
assert.equal(providerStatus(env).auto,true);
assert.equal(selectChatProvider(env,"auto","Halo",{allowed:["aryanzz","groq","gemini"]}),"aryanzz");
assert.equal(selectChatProvider(env,"auto","Analisis data",{allowed:["aryanzz","groq","gemini"]}),"gemini");
const before=globalThis.fetch;let calls=0;
globalThis.fetch=async()=>{calls++;return new Response(JSON.stringify({error:"rate_limited"}),{
 status:429,headers:{"content-type":"application/json"}})};
try{
 const result=await runFederatedChat(env,"groq",[{role:"user",content:"Tes kuota"}],{
  allowed:["groq","gemini","aryanzz"],freeOnly:true,
  local:async()=>({text:"Jawaban lokal saat Groq/Gemini 429",model:"@cf/zai-org/glm-4.7-flash"})
 });
 assert.equal(result.provider,"aryanzz");
 assert.equal(result.fallback,true);
 assert.equal(calls,2,"Two actual quota failures should fall back to local without a fake answer");
}finally{globalThis.fetch=before;}
console.log("PASS: 455 model × effort × mode configurations, lower credits Topux–Ultra, unchanged HX+, automatic fallback, truth-based media progress and minimal API key UI");

const tierIds=["throls37","astrail40","ultra44","hxultra49","astrarail","zouxultra","throxfolr","hourfix"];
assert.deepEqual(tierIds.map(id=>resolveTierExecutionPlan(profileOf(id),effortOf("astra-max"),yearly).maxTokens),[6144,8192,9000,10000,10500,11000,11500,12000]);
for(const id of tierIds){
 assert.equal(resolveTierExecutionPlan(profileOf(id),effortOf("astra-max"),{active:false}),null);
 assert.equal(resolveTierExecutionPlan(profileOf(id),effortOf("high"),yearly).thinking,"high");
 assert.equal(resolveTierExecutionPlan(profileOf(id),effortOf("astra-max"),yearly,{quickTask:true}).maxTokens,1150);
}
assert.equal(resolveTierExecutionPlan(profileOf("hourfix"),effortOf("astra-max"),{active:true,period:"monthly",tier:"max"}),null);
assert.equal(resolveTierExecutionPlan(profileOf("ary22"),effortOf("basic"),{active:false}).maxTokens,1000);
assert.equal(resolveTierExecutionPlan(profileOf("ary22"),effortOf("high"),{active:false}),null);
assert.ok(source("src/ai-studio.js").includes("execution?.maxTokens||tierGenerationBudget"));
assert.ok(source("src/aryanzz-provider-router.js").includes("Math.min(12000,Number(maxTokens)||1300)"));
console.log("PASS paid tier generation budgets, authorization and actual provider token ceiling");
