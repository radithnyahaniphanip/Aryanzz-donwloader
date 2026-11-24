import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {getCustomiseCatalogPayload} from "../src/ai-tool-config.js";
import {resolveTierExecutionPlan,profileOf,effortOf} from "../src/ai-models.js";
const catalog=getCustomiseCatalogPayload();
assert.deepEqual(catalog.sections.map(x=>x.id),["discover","connectors","skills"]);
assert.ok(catalog.connectors.length>=5);
assert.ok(catalog.skills.length>=6);
assert.ok(catalog.connectors.every(x=>x.connected===false&&x.available===false));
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
assert.ok(hub.includes("serverConnectors||OPTIONAL_PLUGINS"));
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
