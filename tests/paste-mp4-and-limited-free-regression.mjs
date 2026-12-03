import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {priceForAI,profileOf,effortOf,canUseChatEffort} from "../src/ai-models.js";
const download=readFileSync(new URL("../public/downloader.js",import.meta.url),"utf8");
const ui=readFileSync(new URL("../public/ai-studio.js",import.meta.url),"utf8");
const backend=readFileSync(new URL("../src/ai-studio.js",import.meta.url),"utf8");
const worker=readFileSync(new URL("../src/scrapr-integration.js",import.meta.url),"utf8");
// Pasted links must never require users to manually reverse a previous picker.
assert.ok(download.includes('window.aryanzzAutoSelectPlatform?.(detectedKey)'),
 "A pasted supported URL overrides the stale title-search platform selection");
assert.ok(download.includes('window.aryanzzAutoSelectPlatform?.("all")'),
 "Direct file URLs must restore All Platforms before inspection");
assert.ok(download.includes('postJson("/api/info",{url:url.href}')&&download.includes("legacyResult.status===\"fulfilled\""),
 "Restore public source fallback for normal pasted YouTube MP4 links");
assert.ok(download.includes("requestYoutubeMp4Qualities")&&download.includes("downloadYoutubeMp4Server")&&
 download.includes("/api/scrapr/youtube/mp4/qualities?id=")&&download.includes("/api/scrapr/youtube/mp4/jobs")&&
 !download.includes("scrapr-node-production.up.railway.app")&&!download.includes("addRailwayYoutubeMp4Panel")&&!download.includes("Railway"),
 "Pasted YouTube links use the same-origin source-quality and MP4 job proxy without exposing backend infrastructure");
assert.ok(worker.includes('data.engine="yt-dlp + FFmpeg"')&&
 worker.includes('Layanan MP4 HD belum terhubung.')&&
 !worker.includes('Server MP4 HD Railway belum terhubung.')&&
 !worker.includes('Railway sedang membatasi pemeriksaan kualitas MP4')&&
 !worker.includes('Railway mengirim halaman error'),
 "Public MP4 health and error responses hide backend vendor labels");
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
assert.ok(!backend.includes("reserveFreeMessage(db,user.id)")&&backend.includes('chooseModel(body,membership,{chatAccess:true,autoEffort:autoEffort.id})'));
assert.ok(!backend.includes("unmeteredChat")&&!ui.includes("basicFree")&&!ui.includes("Dasar gratis"));
console.log("PASS pasted link MP4 source choice, verified fallback, membership-only Shiro and paid reasoning credits");
