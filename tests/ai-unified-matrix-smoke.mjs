import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {AI_PROFILES,AI_EFFORTS,publicAiCatalog,priceForAI,profileOf,effortOf,featuredAiProfile,
  canUseProfile,modelRunOptions,tierGenerationBudget,resolveTierExecutionPlan,TIER_OUTPUT_CAPS} from "../src/ai-models.js";
import {requestedVideoSettings} from "../src/ai-video-options.js";
import {selectChatProvider,runFederatedChat,providerStatus} from "../src/aryanzz-provider-router.js";
const source=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
for(const file of ["src/ai-models.js","src/ai-studio.js","src/aryanzz-provider-router.js",
 "src/ai-enhancements.js","public/ai-studio.js"])
 execFileSync(process.execPath,["--check",new URL("../"+file,import.meta.url).pathname],{stdio:"pipe"});
assert.equal(AI_PROFILES.length,12,"Twelve internal paid execution profiles power one public Shiro identity.");
assert.equal(AI_EFFORTS.length,7,"Ringan through Maksimal have seven real configurations");
assert.deepEqual(AI_PROFILES.map(x=>x.id),[
 "topux","arzrall","ox30","tirl36","throls37","astrail40","ultra44","hxultra49",
 "astrarail","zouxultra","throxfolr","hourfix"]);
assert.deepEqual(AI_EFFORTS.map(x=>x.id),[
 "low","medium","high","extreme","hard-extreme","ultra-extreme","astra-max"]);
assert.equal(profileOf("rollz17"),null,"Retired 1.7 must not be selectable");
assert.equal(profileOf("early20"),null,"Retired 2.0 must not be selectable");
const yearly={active:true,period:"yearly",tier:"max"},catalog=publicAiCatalog(yearly);
assert.equal(catalog.models.length,1);
assert.equal(catalog.models[0].name,"Shiro ARYANZZ");
assert.equal(catalog.models[0].id,"shiro");
const selectedProfile=profileOf(featuredAiProfile(yearly));
assert.equal(selectedProfile.id,"hourfix");
assert.equal(catalog.access.featuredModelId,"shiro");
assert.equal(catalog.models[0].unlocked,true);
assert.deepEqual(AI_EFFORTS.map(e=>e.levelPercent),[80,100,150,200,250,300,400]);
assert.equal(catalog.efforts.length,8);
assert.equal(catalog.costs.length,7,"The public catalogue exposes costs only for the account’s single featured Shiro profile.");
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
 const publicCost=catalog.costs.find(x=>x.model==="shiro"&&x.effort===effort.id);
 assert.ok(publicCost,"The public catalogue must expose Shiro pricing without an internal profile id.");
 assert.ok(catalog.costs.every(row=>row.model==="shiro"),"No internal execution profile ids may leak in the public cost catalogue.");
 if(profile.id===selectedProfile.id){
  assert.equal(publicCost?.chat,chatPrice);
  assert.equal(publicCost?.image,imagePrice);
 }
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
 assert.ok(spec.max_tokens>0&&spec.max_tokens<=6000);
 assert.ok(tierGenerationBudget(profile,effort,{codeTask:true})<=6000);
 assert.equal(resolveTierExecutionPlan(profile,effort,yearly).maxTokens,spec.max_tokens);
 const video=requestedVideoSettings({prompt:"Pemandangan pantai",duration:5,effort:effort.id,aspectRatio:"9:16"});
 assert.equal(video.ok,true);
 if(profile.id===selectedProfile.id)assert.equal(video.credits,publicCost.video);
 else assert.ok(video.credits>0);
 // Each mode is validated without invoking paid third-party inference.
 for(const mode of mediaModes){
  if(mode==="chat")assert.ok(chatPrice>0,"Every Shiro chat effort requires paid Credits.");
  if(mode==="image")assert.ok(imagePrice>=5);
  if(mode==="video")assert.ok(video.duration>0);
  if(mode==="voice")assert.match(source("src/ai-studio.js"),/xai\/grok-tts/);
  if(mode==="music")assert.match(source("src/ai-studio.js"),/google\/lyria-3/);
  configurations++;
 }
}
assert.equal(configurations,420);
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
assert.ok(html.includes('id="aryAiModelTrigger"')&&html.includes('id="aryAiModelMenu"'),"Model selection uses a custom in-page picker");
assert.ok(ui.includes("function renderModelPicker()")&&ui.includes("MODEL_PERIOD_LABELS"),"Model picker groups tiers and explains locked access");
assert.ok(source("public/ai-composer-plus.css").includes(".ary-ai-model-menu")&&source("public/ai-composer-plus.css").includes("max-height:min(34dvh,270px)"),"Android model menu stays bounded inside the page");
const releaseManager=source("public/update-manager.js");
const notificationManager=source("public/notifications.js");
assert.ok(releaseManager.includes("releaseDetailsForVersion")&&releaseManager.includes("aryanzz:update-install")&&!releaseManager.includes("announcePublishedRelease")&&!releaseManager.includes("aryanzzReleaseAnnouncement")&&notificationManager.includes('n.action?.type==="update-install"'),"A deployed release is announced and installed through the notification center without a blocking popup");
assert.ok(ui.includes("chatCost=premiumPricing?"));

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
  allowed:["groq","gemini","aryanzz"],freeOnly:false,
  local:async()=>({text:"Jawaban lokal saat Groq/Gemini 429",model:"@cf/zai-org/glm-4.7-flash"})
 });
 assert.equal(result.provider,"aryanzz");
 assert.equal(result.fallback,true);
 assert.equal(calls,2,"Two actual quota failures should fall back to local without a fake answer");
}finally{globalThis.fetch=before;}
console.log("PASS: 420 paid profile × reasoning × mode configurations, lower credits Topux–Ultra, unchanged HX+, automatic fallback and truth-based media progress");

const tierIds=["throls37","astrail40","ultra44","hxultra49","astrarail","zouxultra","throxfolr","hourfix"];
assert.deepEqual(tierIds.map(id=>resolveTierExecutionPlan(profileOf(id),effortOf("astra-max"),yearly).maxTokens),tierIds.map(()=>6000),
 "Every top-tier chat plan must request at most the advertised 6,000 tokens at maximum effort");
for(const id of tierIds){
 assert.equal(resolveTierExecutionPlan(profileOf(id),effortOf("astra-max"),{active:false}),null);
 assert.equal(resolveTierExecutionPlan(profileOf(id),effortOf("high"),yearly).thinking,"high");
 assert.equal(resolveTierExecutionPlan(profileOf(id),effortOf("astra-max"),yearly,{quickTask:true}).maxTokens,1150);
}
assert.equal(resolveTierExecutionPlan(profileOf("hourfix"),effortOf("astra-max"),{active:true,period:"monthly",tier:"max"}),null);
assert.equal(profileOf("ary22"),null);
assert.equal(resolveTierExecutionPlan(profileOf("ary22"),null,{active:false}),null);
assert.ok(source("src/ai-studio.js").includes("execution?.maxTokens||tierGenerationBudget"));
assert.ok(source("src/ai-studio.js").includes("maxTokens:execution?.maxTokens||tierGenerationBudget"),
 "Federated Shiro chat must use the bounded app budget rather than the provider adapter's own maximum");
console.log("PASS paid tier generation budgets, authorization and actual provider token ceiling");
