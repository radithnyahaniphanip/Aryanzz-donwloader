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
for(const retiredId of ["rollz17","early20"]){
 assert.equal(profileOf(retiredId),null,"Retired ARYANZZ 1.7/2.0 profiles must not be selectable");
}
const p=profileOf("ary22");
assert.equal(priceForAI(p,effortOf("basic"),"chat"),0,"ARYANZZ 2.2 Basic is free without a rolling window");
assert.equal(priceForAI(p,effortOf("low"),"chat"),1,"Low requires paid access");
assert.equal(canUseChatEffort(p,effortOf("low"),{active:false}),false);
assert.equal(priceForAI(p,effortOf("medium"),"chat"),2,"Medium uses paid credits");
assert.equal(priceForAI(p,effortOf("high"),"chat"),3,"High uses paid credits");
assert.ok(!backend.includes("reserveFreeMessage(db,user.id)")&&backend.includes('chooseModel(body,membership,{chatAccess:true})'));
assert.ok(ui.includes("basicFree")&&ui.includes("Dasar gratis"));
console.log("PASS pasted link MP4 source choice, actual formats, Basic free and paid reasoning access");
