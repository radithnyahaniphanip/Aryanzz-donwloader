import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {priceForAI,profileOf,effortOf,canUseChatEffort} from "../src/ai-models.js";
const download=readFileSync(new URL("../public/downloader.js",import.meta.url),"utf8");
const ui=readFileSync(new URL("../public/ai-studio.js",import.meta.url),"utf8");
const backend=readFileSync(new URL("../src/ai-studio.js",import.meta.url),"utf8");
// Pasted links must never require users to manually reverse a previous picker.
assert.ok(download.includes('window.aryanzzAutoSelectPlatform?.(detectedKey)'),
 "A pasted supported URL overrides the stale title-search platform selection");
assert.ok(download.includes('window.aryanzzAutoSelectPlatform?.("all")'),
 "Direct file URLs must restore All Platforms before inspection");
assert.ok(download.includes('const recovered=await postJson("/api/info",{url:url.href}'),
 "Restore public source fallback for normal pasted YouTube MP4 links");
assert.ok(download.includes('addRailwayYoutubeMp4Panel(box,url.href,()=>runId===analysisRunId)'),
 "Keep Railway mux fallback when both public file providers are empty");
assert.ok(download.includes('setTimeout(()=>{if(runIsCurrent()&&panel.isConnected)check.click();},0)'),
 "Railway HD quality check should be automatic, not an empty button");
assert.ok(download.includes('const direct=qualityFormats.filter('),
 "Use actual provider formats, never invented 720p/1080p");
const freeProfile=profileOf("ary22");
assert.ok(freeProfile);
assert.equal(profileOf("rollz17"),null,"Retired 1.7 must not be available");
assert.equal(profileOf("early20"),null,"Retired 2.0 must not be available");
for(const effort of ["basic","low","medium","high","extreme","hard-extreme","ultra-extreme","astra-max"]){
 assert.equal(priceForAI(freeProfile,effortOf(effort),"chat"),0,effort+" must use the same free unified chat profile");
 assert.equal(canUseChatEffort(freeProfile,effortOf(effort),{active:false}),true,effort+" must not require Membership");
}
assert.ok(!backend.includes("reserveFreeMessage(db,user.id)")&&backend.includes('chooseModel(body,membership,{chatAccess:true})'));
assert.ok(ui.includes("basicFree")&&ui.includes("Chat gratis · kemampuan terpadu")&&ui.includes("const chatCost=0;"));
console.log("PASS pasted link MP4 source choice, actual formats, unified zero-credit chat and no Membership reasoning gate");
