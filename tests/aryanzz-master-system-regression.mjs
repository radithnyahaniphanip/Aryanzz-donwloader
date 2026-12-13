import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {getCustomiseCatalogPayload} from "../src/ai-tool-config.js";
import {resolveTierExecutionPlan,profileOf,effortOf} from "../src/ai-models.js";
const catalog=getCustomiseCatalogPayload();
assert.deepEqual(catalog.sections.map(x=>x.id),["discover","connectors","skills"]);
assert.equal(catalog.connectorStatus,"not-configured");
assert.deepEqual(catalog.connectors,[]);
assert.ok(catalog.skills.length>=6);
assert.ok(catalog.skills.every(x=>!Object.hasOwn(x,"instruction")));
const profile=profileOf("hourfix"),effort=effortOf("astra-max");
assert.ok(profile&&effort);
assert.equal(resolveTierExecutionPlan(profile,effort,{active:false,tier:"free",period:"free"}),null);
const plan=resolveTierExecutionPlan(profile,effort,{active:true,tier:"max",period:"yearly"});
assert.ok(plan&&plan.maxTokens<=12000);
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const backend=read("src/ai-studio.js"),hub=read("public/ai-plugin-hub.js");
assert.ok(backend.indexOf('const user=await session(request,env)')<backend.indexOf('if(path==="/api/ai/customise-catalog")'));
assert.ok(hub.includes('fetch("/api/ai/customise-catalog"'));
assert.ok(hub.includes("drawConnectors(list,q)")&&!hub.includes("OPTIONAL_PLUGINS"));
assert.ok(backend.includes("runFederatedChat(env"));
assert.ok(backend.includes("visibleAiCredits"));
console.log("PASS Master System catalog synchronization and existing entitlement integration");

const {runAryanzzUnifiedPipeline}=await import("../src/ai-unified-core.js");
const events=[];
let persisted=false;
const final=await runAryanzzUnifiedPipeline({prompt:"Buat artikel untuk canvas",emit:e=>events.push(e),
 generate:async()=>({text:"Artikel lengkap"}),
 complete:async model=>{persisted=true;return Response.json({ok:true,message:{content:model.text}});}});
assert.equal(persisted,true);assert.equal(final.message.content,"Artikel lengkap");
assert.deepEqual(events.map(e=>e.type==="status"?e.stage:e.type),["perceive","plan","generate","verify","artifact","finalize","done"]);
assert.equal(events.find(e=>e.type==="artifact").data.ready,false);
const failureEvents=[];
await assert.rejects(runAryanzzUnifiedPipeline({prompt:"Buat PDF",emit:e=>failureEvents.push(e),
 generate:async()=>({text:"x"}),complete:async()=>{throw Error("storage failure");}}));
assert.ok(!failureEvents.some(e=>e.type==="artifact"||e.type==="done"));
console.log("PASS unified pipeline persists before artifact metadata or final completion");

const {capabilityCatalog,capabilityTaskGuidance}=await import("../src/ai-capability-registry.js");
const {AI_PROFILES,AI_EFFORTS,BASIC_EFFORT}=await import("../src/ai-models.js");
const capabilities=capabilityCatalog({AI:{run(){},websearch(){}}});
assert.equal(capabilities.length,37);
assert.equal(new Set(capabilities.map(x=>x.id)).size,37);
assert.ok(capabilities.every(x=>x.liveVerified===false));
assert.equal(capabilities.find(x=>x.id==="plugins").status,"planned");
assert.equal(capabilities.find(x=>x.id==="image").status,"configured");
assert.equal(capabilityCatalog().find(x=>x.id==="image").status,"unconfigured");
assert.equal(capabilityCatalog({OPENAI_API_KEY:"fake-secret"}).find(x=>x.id==="language").status,"unconfigured");
assert.equal(capabilityCatalog({OPENAI_API_KEY:"fake-secret",ARYANZZ_EXTERNAL_AI_ENABLED:"true"}).find(x=>x.id==="language").status,"configured");
assert.ok(!JSON.stringify(capabilityCatalog({OPENAI_API_KEY:"fake-secret"})).includes("fake-secret"));
assert.deepEqual(getCustomiseCatalogPayload().capabilities,capabilityCatalog());
assert.match(capabilityTaskGuidance("Buat presentasi PPTX"),/heading Markdown/);
assert.match(capabilityTaskGuidance("Aku ingin curhat"),/empati/);
assert.equal(capabilityTaskGuidance("Halo"),"");
assert.ok(backend.includes("capabilityTaskGuidance(taskText)"));
assert.ok(hub.includes("serverCapabilities"));
assert.equal(AI_PROFILES.length,12);assert.equal(BASIC_EFFORT,null);assert.equal(AI_EFFORTS.length,7);
console.log("PASS 37 universal intelligence groups, truthful status and shared task guidance");

const {summarizeAnalysisCSV,analysisCSVContext}=await import("../src/ai-data-analysis.js");
const summary=summarizeAnalysisCSV('Nama,Nilai,Catatan\r\n"A, B",10,"baik"\r\nC,20,"dua ""kutipan"""\r\nD,30,\r\nE,,=2+2');
assert.equal(summary.rowCount,4);
assert.deepEqual(summary.columns[1],{name:"Nilai",nonempty:3,missing:1,unique:3,type:"numeric",sum:60,mean:20,min:10,max:30,median:20,sampleStdDev:10});
assert.equal(summary.columns[2].type,"text");
assert.equal(summarizeAnalysisCSV("nama;nilai\nA;1\nB;2").columns[1].mean,1.5);
assert.throws(()=>summarizeAnalysisCSV('a,b\n1,2,3'),/CSV_INCONSISTENT_COLUMNS/);
assert.throws(()=>summarizeAnalysisCSV('a,a\n1,2'),/CSV_INVALID_HEADER/);
assert.match(analysisCSVContext({name:"data.csv",content:"x\n1\n2"},"Analisis data"),/"mean":1.5/);
assert.equal(analysisCSVContext({name:"data.csv",content:"x\n1\n2"},"Edit file"),"");
assert.ok(backend.includes("analysisCSVContext(file,text,dataAnalysis)"));
console.log("PASS real CSV descriptive statistics, quoted data, missing values and no formula execution");

assert.ok(backend.includes("dataAnalysis:dataAnalysis||undefined"));
assert.ok(read("public/ai-studio.js").includes("addVerifiedDataSummary(response,data.dataAnalysis,data.dataAnalysisExport)"));

const {publicAiCatalog,modelCapabilityGuide,tierUpgradeHint,researchPageBudget}=await import("../src/ai-models.js");
const freeAccount={active:false,tier:"free",period:null},creditOnlyAccount={active:false,tier:"free",period:null,creditOnly:true},
 maxAccount={active:true,tier:"max",period:"yearly"};
const freeGuides=publicAiCatalog(freeAccount).guides,paidGuides=publicAiCatalog(maxAccount).guides;
assert.equal(freeGuides.length,7,"A non-member with Credits can see the seven metered Shiro reasoning levels.");
assert.equal(paidGuides.length,7,"An active member sees the seven Shiro reasoning levels.");
assert.equal(freeGuides.filter(g=>g.allowed).length,7);
assert.equal(paidGuides.filter(g=>g.allowed).length,7);
assert.equal(modelCapabilityGuide(profileOf("topux"),effortOf("low"),creditOnlyAccount).chatCredits,1);
assert.equal(modelCapabilityGuide(profileOf("hourfix"),effortOf("astra-max"),maxAccount).outputBudget,12000);
assert.deepEqual(tierUpgradeHint(profileOf("hourfix"),effortOf("astra-max"),freeAccount),{kind:"membership",period:"yearly",tier:"max",model:"shiro",effort:"astra-max"});
assert.equal(tierUpgradeHint(profileOf("topux"),effortOf("medium"),freeAccount).period,"weekly");
assert.equal(tierUpgradeHint(profileOf("hourfix"),effortOf("low"),maxAccount),null);
assert.deepEqual([BASIC_EFFORT,...AI_EFFORTS].map(researchPageBudget),[1,1,2,2,3,3,4,4]);
const {runChatInference}=await import("../src/ai-inference.js");
let requestTokens=[];
await runChatInference({AI:{run:async(engine,input)=>{requestTokens.push(input.max_completion_tokens);if(requestTokens.length===1)throw Object.assign(Error("unsupported model"),{code:410});return {response:"Cadangan berhasil."};}}},"primary",{messages:[],max_tokens:12000},{fallback:"backup",strictBudget:true});
assert.deepEqual(requestTokens,[12000,4200]);
requestTokens=[];
await runChatInference({AI:{run:async(engine,input)=>{requestTokens.push(input.max_completion_tokens);return {response:"Dasar berhasil."};}}},"primary",{messages:[],max_tokens:1000},{strictBudget:true});
assert.deepEqual(requestTokens,[1000]);
assert.ok(read("public/index.html").includes('id="aryAiTierCompare"'));
assert.ok(read("public/ai-studio.js").includes("renderTierGuide()"));
assert.match(backend,/\brunShiroReadOnlyAgent\s*\(\s*\{[^}]*\bpageBudget\s*:\s*researchPageBudget\(effort\)/,
 "AI Studio must forward the tier-specific page budget to the research adapter.");
console.log("PASS credit-only and membership reasoning guides, actual entitlement, strict primary budget, bounded fallback and research limits");

const {requestedVideoSettings}=await import("../src/ai-video-options.js");
assert.deepEqual(requestedVideoSettings({prompt:"Pantai",duration:5,effort:"basic",aspectRatio:"16:9"}),
 {ok:true,duration:5,ratio:"16:9",credits:20});
assert.equal(requestedVideoSettings({prompt:"Pantai",duration:5,effort:"low",aspectRatio:"16:9"}).credits,20);
assert.equal(requestedVideoSettings({prompt:"Pantai",duration:5,effort:"unknown",aspectRatio:"16:9"}).code,"AI_VIDEO_EFFORT_INVALID");
assert.match(backend,/requestedEffort==="basic"\s*\?\s*"low"/,"Basic video selection must map to the lowest paid Shiro effort.");
assert.ok(read("public/ai-studio.js").includes("effort:videoEffortNow(),duration:"));
console.log("PASS free Basic text selector maps to paid lowest video render, never a free premium render");

assert.ok(read("public/ai-studio.js").includes('select.setAttribute("aria-label","Pilih kolom statistik")'));
assert.ok(read("public/ai-studio.js").includes('select.addEventListener("change",draw)'));
assert.ok(read("public/ai-studio.css").includes(".ary-ai-stat-chart"));
