import assert from "node:assert/strict";
import {buildAiProductCatalog,buildAiProductBrainContext} from "../src/ai-product-catalog.js";
import {AI_PROFILES,AI_EFFORTS,profileOf,effortOf} from "../src/ai-models.js";
import {directCapabilityAnswer,asksAboutAryanzzModels,aryanzzSelfKnowledge} from "../src/ai-self-knowledge.js";
import {PLANS} from "../src/membership-store.js";

const free={active:false,tier:"free",period:"free"};
const runtime={AI:{run:async()=>({response:"ok"}),websearch:async()=>({})},ARYANZZ_LOCAL_VISUAL_ONLY:"true"};
const catalog=buildAiProductCatalog(runtime,free);
assert.equal(catalog.models.length,15,"All fifteen branded model profiles must be shown.");
assert.equal(catalog.efforts.length,8,"The free level and seven paid reasoning levels must be shown.");
assert.equal(catalog.guides.length,120,"Every model/effort combination must have an explicit access guide.");
assert.equal(catalog.capabilities.length,37,"All 37 registered capability groups must be included.");
assert.equal(catalog.upgradePlans.length,12,"All four tiers across three billing periods must be included.");
assert.deepEqual(catalog.models.filter(x=>x.freeChat).map(x=>x.id),["rollz17","early20","ary22"]);
assert.equal(catalog.guides.find(x=>x.model==="ary22"&&x.effort==="basic").allowed,true);
assert.equal(catalog.guides.find(x=>x.model==="ary22"&&x.effort==="low").allowed,false);
assert.equal(catalog.guides.find(x=>x.model==="topux"&&x.effort==="basic").allowed,false);

const weeklyStarter=buildAiProductCatalog(runtime,{active:true,tier:"starter",period:"weekly"});
assert.equal(weeklyStarter.models.find(x=>x.id==="topux").unlocked,true);
assert.equal(weeklyStarter.models.find(x=>x.id==="arzrall").unlocked,false);
assert.equal(weeklyStarter.guides.find(x=>x.model==="topux"&&x.effort==="astra-max").allowed,true);
const monthlyStarter=buildAiProductCatalog(runtime,{active:true,tier:"starter",period:"monthly"});
assert.equal(monthlyStarter.models.find(x=>x.id==="throls37").unlocked,true);
assert.equal(monthlyStarter.models.find(x=>x.id==="astrail40").unlocked,false);
const yearlyMax=buildAiProductCatalog(runtime,{active:true,tier:"max",period:"yearly"});
assert.ok(yearlyMax.models.every(x=>x.unlocked),"Yearly Max must retain cumulative access to every model profile.");
for(const model of AI_PROFILES)for(const effort of AI_EFFORTS)
 assert.equal(yearlyMax.guides.find(x=>x.model===model.id&&x.effort===effort.id).allowed,true);

const video=catalog.capabilities.find(x=>x.id==="video");
assert.equal(video.status,"local-only");
assert.match(video.runtimeDetail,/premium nonaktif/i);
const videoContext=buildAiProductBrainContext({question:"Kenapa aku tidak bisa membuat video?",env:runtime,membership:free,profile:profileOf("ary22"),effort:effortOf("basic")});
assert.match(videoContext,/Generator video AI premium nonaktif/i);
assert.match(videoContext,/Upgrade membership saja tidak mengaktifkannya/i);
assert.doesNotMatch(videoContext,/PILIHAN MEMBERSHIP DAN MANFAAT RESMI/,"A disabled provider must not trigger an upgrade upsell.");
const complexContext=buildAiProductBrainContext({question:"Buatkan website HTML lengkap dengan login dan dashboard",env:runtime,membership:free,profile:profileOf("ary22"),effort:effortOf("basic")});
assert.match(complexContext,/PILIHAN MEMBERSHIP DAN MANFAAT RESMI/,"A complex task on Basic should explain paid upgrade benefits.");
assert.match(complexContext,/Starter Mingguan/);
assert.match(complexContext,/Pro Bulanan/);
assert.match(complexContext,/Ultra Tahunan/);
assert.match(complexContext,/Max Tahunan/);

const directVideo=directCapabilityAnswer("Kenapa aku tidak bisa membuat video?",runtime,free,profileOf("ary22"),effortOf("basic"));
assert.match(directVideo,/Generator video AI premium nonaktif/i);
assert.match(directVideo,/Membership tidak otomatis mengaktifkan provider/i);
const directFeatures=directCapabilityAnswer("Apa saja fitur ARYANZZ AI?",runtime,free,profileOf("ary22"),effortOf("basic"));
assert.match(directFeatures,/ARYANZZ 1.7 Rollz/);
assert.match(directFeatures,/Astra Max/);
assert.match(directFeatures,/Dasar gratis/);
assert.match(directFeatures,/belum tersedia atau belum dikonfigurasi/i);
assert.equal(asksAboutAryanzzModels("Kenapa model Hour Fix terkunci?"),true);
assert.match(aryanzzSelfKnowledge("Daftar semua model ARYANZZ",{env:runtime,membership:free,profile:profileOf("ary22"),effort:effortOf("basic")}),/PROFIL MODEL/i);

const html=await (await import("node:fs/promises")).readFile(new URL("../public/index.html",import.meta.url),"utf8");
const client=await (await import("node:fs/promises")).readFile(new URL("../public/ai-studio.js",import.meta.url),"utf8");
const server=await (await import("node:fs/promises")).readFile(new URL("../src/ai-studio.js",import.meta.url),"utf8");
assert.ok(html.includes("Semua model &amp; tingkat penalaran"));
assert.ok(html.includes("Semua kemampuan &amp; status fitur"));
assert.ok(html.includes("Manfaat paket membership"));
assert.ok(html.includes('id="aryAiThinkingPanel" hidden></div>'),"The + menu keeps a compact, empty reasoning hook without long copy.");
assert.ok(client.includes("function renderProductMatrices")&&client.includes("appendProductTable"));
assert.ok(!client.includes("tanpa batas 10 chat/5 jam"),"Free chat copy must not advertise an inactive five-hour quota.");
assert.ok(server.includes("buildAiProductBrainContext")&&server.includes("productBrain"));
assert.ok(server.includes("catalog:buildAiProductCatalog(env,membership)"));
assert.equal(PLANS.length,4);
console.log("PASS ARYANZZ AI product brain: 15 models, 8 efforts, 37+ capability statuses, 12 membership options, live access gates and mobile matrix.");
