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
assert.ok(!download.includes("/api/scrapr/")&&!download.includes("Railway")&&
 download.includes("function downloadSelfHostedFile")&&download.includes("function downloadServerMp4"),
 "YouTube MP4 must use native public streams or the configured same-origin yt-dlp backend, never an unverified third-party bridge");
assert.ok(download.includes("Pilih kualitas MP4 lain yang tersedia")&&download.includes("Buka video di YouTube"),
 "Failed MP4 attempts offer a genuine quality retry or official playback fallback");
assert.ok(download.includes('const direct=qualityFormats.filter('),
 "Use actual provider formats, never invented 720p/1080p");
assert.equal(profileOf("ary22"),null,"The retired free AI profile must stay unavailable.");
assert.equal(profileOf("rollz17"),null,"Retired 1.7 must not be available");
assert.equal(profileOf("early20"),null,"Retired 2.0 must not be available");
assert.equal(priceForAI(profileOf("topux"),effortOf("low"),"chat"),1,"Starter chat uses ARYANZZ Credits.");
assert.equal(canUseChatEffort(profileOf("topux"),effortOf("low"),{active:false}),false);
assert.equal(canUseChatEffort(profileOf("topux"),effortOf("low"),{active:true,period:"weekly",tier:"starter"}),true);
assert.equal(canUseChatEffort(profileOf("topux"),effortOf("low"),{active:false,creditOnly:true}),true);
assert.ok(!backend.includes("reserveFreeMessage(db,user.id)")&&
 backend.includes('chooseModel(body,chatEntitlement,{chatAccess:true,autoEffort:autoEffort.id})')&&
 backend.includes("chatEntitlementFor(membership)"));
assert.ok(!backend.includes("unmeteredChat")&&!ui.includes("basicFree")&&!ui.includes("Dasar gratis"));
assert.ok(ui.includes("const allowed=effort.unlocked!==false;"));
console.log("PASS pasted link MP4 source choice, verified fallback, credit-only Shiro and paid reasoning credits");
