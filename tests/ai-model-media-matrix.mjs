import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import {AI_PROFILES,AI_EFFORTS,AI_PLAN_MODELS,canUseProfile,featuredAiProfile,priceForAI} from "../src/ai-models.js";
import {runChatInference,aiErrorCategory} from "../src/ai-inference.js";
import {generateImageWithFallback,FAST_IMAGE_MODEL,IMAGE_FALLBACK_MODEL,IMAGE_PREMIUM_MODEL} from "../src/ai-image-providers.js";
import {requestedVideoSettings} from "../src/ai-video-options.js";
import {verifyGeneratedMedia} from "../src/ai-media-probe.js";
import {handleAIStudio} from "../src/ai-studio.js";
import {providerStatus,selectChatProvider} from "../src/aryanzz-provider-router.js";
import {FIRST_PARTY_TOOL_DIRECTORY} from "../src/ai-tool-brain.js";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const win={};vm.runInNewContext(read("public/ai-tools-catalog.js"),{window:win});
const tools=win.ARYANZZ_AI_TOOLS;
assert.equal(tools.length,22);
const modes=new Set(["chat","image","video","voice","music"]);
for(const tool of tools){
 assert.ok(modes.has(tool.mode),tool.id+" has no real route");
 assert.ok(String(tool.prompt||"").trim(),tool.id+" lacks a prompt");
 if(tool.open)assert.match(tool.open,/^\/[a-z0-9/\-]+$/i);
}
const ui=read("public/ai-studio.js"),server=read("src/ai-studio.js"),toolBrain=read("src/ai-tool-brain.js");
for(const mode of ["chat","image","video","voice","music"]){
 assert.ok(ui.includes('post("'+mode+'"'),"Missing unified chat dispatch "+mode);
 assert.ok(server.includes('path==="/api/ai/'+mode+'"'),"Missing authenticated server handler "+mode);
}
assert.ok(ui.includes('syncWebsiteTools()'),"All website tools must be included in the AI toolbar");
assert.ok(ui.includes('window.aryanzzShowPanel?.(panel)'),"Website tools need real click navigation");
assert.ok(toolBrain.includes("bukan semua alat otomatis dieksekusi"),"Do not mislabel UI tools as model-executable plugins");
for(const t of FIRST_PARTY_TOOL_DIRECTORY){
 assert.ok(t.panel&&t.name&&t.pattern instanceof RegExp);
}
for(const [period,tiers] of Object.entries(AI_PLAN_MODELS)){
 for(const [tier,id] of Object.entries(tiers)){
  assert.equal(featuredAiProfile({active:true,period,tier}),id);
  assert.ok(AI_PROFILES.some(p=>p.id===id));
  assert.ok(canUseProfile(AI_PROFILES.find(p=>p.id===id),{active:true,period,tier}));
 }
}
for(const model of AI_PROFILES){
 for(const effort of AI_EFFORTS){
  assert.ok(priceForAI(model,effort,"chat")>0);
  assert.ok(priceForAI(model,effort,"image")>0);
  for(const duration of [5,10,20]){
   const setting=requestedVideoSettings({prompt:"Video kucing "+duration+" detik rasio 9:16",effort:effort.id});
   assert.equal(setting.ok,true,model.id+"/"+effort.id+"/"+duration);
   assert.equal(setting.duration,duration);
   assert.equal(setting.ratio,"9:16");
   assert.ok(setting.credits>0);
  }
 }
}
let fallbackCount=0;
for(const profile of AI_PROFILES){
 const engines=[];
 const result=await runChatInference({AI:{run:async engine=>{
  engines.push(engine);
  if(engines.length<=2)throw Object.assign(new Error("Model temporarily unavailable"),{status:503});
  return {response:"Simulated final answer via tertiary model"};
 }}},profile.engine,{messages:[{role:"user",content:"Uji model "+profile.name}],max_tokens:1400},{
  fallback:profile.engine==="@cf/google/gemma-4-26b-a4b-it"?"@cf/openai/gpt-oss-20b":"@cf/google/gemma-4-26b-a4b-it"
 });
 assert.equal(result.text,"Simulated final answer via tertiary model");
 assert.equal(result.fallback,true);
 assert.equal(engines.length,3,"At most three model attempts (no retry storm)");
 assert.equal(new Set(engines).size,3,"Tertiary engine must not repeat a failed engine");
 fallbackCount++;
}
for(const status of [429,403]){
 let tries=0;
 await assert.rejects(runChatInference({AI:{run:async()=>{tries++;throw Object.assign(new Error(status===429?"rate limited":"permission denied"),{status});}}},
  "@cf/zai-org/glm-5.3",{messages:[{role:"user",content:"Hello"}],max_tokens:1200},
  {fallback:"@cf/google/gemma-4-26b-a4b-it"}),e=>e.category===(status===429?"QUOTA":"AUTH"));
 assert.equal(tries,status===429?1:3,"Quota must not retry; auth may be engine-scoped but bounded");
}
const png=Buffer.concat([Buffer.from("89504e470d0a1a0a","hex"),Buffer.alloc(256)]).toString("base64");
for(const premium of [false,true]){
 const seen=[];
 const result=await generateImageWithFallback({run:async(model,input)=>{
  seen.push(model);
  if(seen.length===1)throw Object.assign(new Error("capacity exceeded"),{status:503});
  if(model!==FAST_IMAGE_MODEL)assert.ok(input.multipart?.body,"Klein requires multipart");
  return {image:png};
 }},"A red cat on a neutral background",{premium});
 assert.equal(result.format,"png");
 assert.equal(result.usingFallback,true);
 assert.deepEqual(seen,premium?[IMAGE_PREMIUM_MODEL,FAST_IMAGE_MODEL]:[FAST_IMAGE_MODEL,IMAGE_FALLBACK_MODEL]);
}
let imageQuotaCalls=0;
await assert.rejects(generateImageWithFallback({run:async()=>{imageQuotaCalls++;throw Object.assign(new Error("quota"),{status:429})}},"cat"),
 e=>e.category==="QUOTA");
assert.equal(imageQuotaCalls,1,"Do not multiply paid image requests on quota exhaustion");
const verifiedAudio=await verifyGeneratedMedia("https://cdn.example.com/test.mp3","audio",{
 fetcher:async()=>new Response(null,{status:200,headers:{"content-type":"audio/mpeg","content-length":"1024"}})
});
assert.equal(verifiedAudio.ok,true);
await assert.rejects(verifyGeneratedMedia("https://cdn.example.com/error.mp4","video",{
 fetcher:async()=>new Response("<html>error</html>",{headers:{"content-type":"text/html","content-length":"18"}})
}),e=>e.category==="MEDIA");
const mockD1={prepare(){throw Error("Status must not query DB or customer wallet");}};
let status=await (await handleAIStudio(new Request("https://aryanzz.test/api/ai/status"),{AUTH_DB:mockD1,
 ARYANZZ_VIDEO_ENABLED:"true",ARYANZZ_VOICE_ENABLED:"true",ARYANZZ_MUSIC_ENABLED:"true"})).json();
assert.equal(status.ready,false);
for(const key of ["videoEnabled","voiceEnabled","musicEnabled"])assert.equal(status[key],false);
assert.equal(status.providerReadiness.liveInferenceVerified,false);
status=await (await handleAIStudio(new Request("https://aryanzz.test/api/ai/status"),{AUTH_DB:mockD1,
 AI:{run:async()=>{}},ARYANZZ_VIDEO_ENABLED:"true",ARYANZZ_VOICE_ENABLED:"true",ARYANZZ_MUSIC_ENABLED:"true"})).json();
for(const key of ["videoEnabled","voiceEnabled","musicEnabled"])assert.equal(status[key],true);
assert.equal(status.providerReadiness.probeType,"configuration-only");
assert.equal(status.providerReadiness.liveInferenceVerified,false);
const externalOnly=await (await handleAIStudio(
 new Request("https://aryanzz.test/api/ai/status"),{
  AUTH_DB:mockD1,ARYANZZ_EXTERNAL_AI_ENABLED:"true",
  OPENAI_API_KEY:"test_secret_only",ARYANZZ_VIDEO_ENABLED:"true",
  ARYANZZ_VOICE_ENABLED:"true",ARYANZZ_MUSIC_ENABLED:"true"
 })).json();
assert.equal(externalOnly.ready,true,"External API alone must keep chat available");
assert.equal(externalOnly.providers.openai,true);
for(const key of ["videoEnabled","voiceEnabled","musicEnabled"])
 assert.equal(externalOnly[key],false,"External text API does not make Cloudflare media available");
const noPaidProviders={AI:{run:async()=>{}},OPENAI_API_KEY:"secret-no-opt-in"};
assert.equal(providerStatus(noPaidProviders).openai,false);
assert.equal(selectChatProvider(noPaidProviders,"auto","Buat coding",{allowExternal:false}),"aryanzz");
assert.equal(aiErrorCategory(Object.assign(new Error("rate limit"),{status:429})),"QUOTA");
console.log("[ARYANZZ_AI_MATRIX] "+JSON.stringify({modelProfiles:AI_PROFILES.length,efforts:AI_EFFORTS.length,
 modelEffortPairs:AI_PROFILES.length*AI_EFFORTS.length,
 videoConfigurations:AI_PROFILES.length*AI_EFFORTS.length*3,
 aiToolPlugins:tools.length,websiteToolRoutes:FIRST_PARTY_TOOL_DIRECTORY.length,
 tertiaryFallbacksRecovered:fallbackCount,imageFallbackCases:2,
 mediaUrlTypeChecks:2,providerReadinessChecked:true,networkBilling:0,result:"PASS"}));
