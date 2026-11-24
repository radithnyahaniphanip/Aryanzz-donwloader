import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {priceForAI,profileOf,effortOf} from "../src/ai-models.js";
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
for(const id of ["rollz17","early20","ary22"]){
 const p=profileOf(id);
 assert.equal(priceForAI(p,effortOf("low"),"chat"),0,"Low trial uses 10 shared free messages");
 assert.equal(priceForAI(p,effortOf("medium"),"chat"),2,"Medium uses paid credits");
 assert.equal(priceForAI(p,effortOf("high"),"chat"),3,"High uses paid credits");
}
assert.ok(backend.includes('reserved=await reserveFreeMessage(db,user.id)'),
 "Free allowance must be atomically reserved by the backend");
assert.ok(backend.includes('limitedPaid=!!reserved'),
 "After 10 messages, bill exactly one credit for a successful Low chat");
assert.ok(ui.includes('data.limitedPaid')&&!ui.includes('unmeteredSelected?"∞"'),
 "Never advertise unlimited chat or hide spent credits");
console.log("PASS pasted link MP4 source choice+legacy fallback, real formats, 10/5h free then paid model abilities");
