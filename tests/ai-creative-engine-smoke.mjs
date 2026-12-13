import assert from "node:assert/strict";
import {
 classifyCreativeIntent,creativeCapabilities,buildCreativePlan,verifyCreativeArtifact
} from "../src/ai-creative-engine.js";

const ai={run:async()=>({})};
const ready={AI:ai,ARYANZZ_VIDEO_ENABLED:"true",ARYANZZ_VOICE_ENABLED:"true",ARYANZZ_MUSIC_ENABLED:"true"};
assert.equal(classifyCreativeIntent("Jelaskan cara membuat video animasi"),null);
assert.equal(classifyCreativeIntent("Jangan buatkan musik"),null);
assert.equal(classifyCreativeIntent('"Buatkan gambar kucing"'),null);
assert.equal(classifyCreativeIntent("Buatkan gambar kucing")?.id,"image");
assert.equal(classifyCreativeIntent("Buat video dokumenter 60 detik")?.durationSeconds,60);
assert.equal(classifyCreativeIntent("Buat voice over MP3 tentang keselamatan")?.id,"voice");
assert.equal(classifyCreativeIntent("Buat musik original instrumental")?.id,"music");
assert.equal(classifyCreativeIntent("Buat sound effect ledakan dan langkah kaki")?.id,"sfx");
assert.equal(classifyCreativeIntent("Buat efek visual hologram dan ledakan")?.id,"vfx");
assert.equal(classifyCreativeIntent("Buat model 3D mobil futuristik")?.id,"3d");
assert.equal(classifyCreativeIntent("Buat website toko online")?.id,"website");
assert.equal(classifyCreativeIntent("Buat dokumen PDF tentang energi")?.id,"document");
assert.equal(classifyCreativeIntent("Buat presentasi PPTX tentang biologi")?.id,"presentation");
assert.equal(classifyCreativeIntent("Buat spreadsheet Excel stok barang")?.id,"spreadsheet");

const caps=creativeCapabilities(ready);
assert.equal(caps.find(x=>x.id==="image").status,"configured");
assert.equal(caps.find(x=>x.id==="video").status,"configured");
assert.equal(caps.find(x=>x.id==="voice").status,"configured");
assert.equal(caps.find(x=>x.id==="music").status,"configured");
assert.equal(caps.find(x=>x.id==="sfx").status,"planned");
assert.equal(caps.find(x=>x.id==="3d").status,"partial");
assert.ok(caps.every(x=>x.liveVerified===false),"Environment configuration is not live provider verification");

const image=buildCreativePlan("Buat gambar poster film 9:16",ready);
assert.equal(image.intent,"image");assert.equal(image.route,"/api/ai/image");
assert.equal(image.execution,"ready");assert.equal(image.blockers.length,0);
const video=buildCreativePlan("Buat video dokumenter 60 detik",ready);
assert.equal(video.intent,"video");assert.equal(video.durationSeconds,60);
assert.equal(video.execution,"partial");assert.ok(video.blockers.includes("AI_VIDEO_STITCH_UNAVAILABLE"));
assert.ok(video.steps.some(x=>x.id==="split-scenes"));
const selectedDuration=buildCreativePlan("Buat video dokumenter",ready,{duration:45});
assert.equal(selectedDuration.durationSeconds,45);
assert.ok(selectedDuration.blockers.includes("AI_VIDEO_STITCH_UNAVAILABLE"));
const voice=buildCreativePlan("Buat voice over MP3 tentang pendidikan",ready);
assert.equal(voice.execution,"ready");assert.equal(voice.route,"/api/ai/voice");
const music=buildCreativePlan("Buat musik original instrumental",ready);
assert.equal(music.execution,"ready");assert.equal(music.route,"/api/ai/music");
const sfx=buildCreativePlan("Buat sound effect langkah kaki dan hujan",ready);
assert.equal(sfx.execution,"plan_only");assert.equal(sfx.route,"chat-production-plan");
assert.ok(sfx.blockers.includes("AI_SFX_GENERATOR_MISSING"));
const vfx=buildCreativePlan("Buat VFX hologram untuk film",ready);
assert.equal(vfx.execution,"plan_only");assert.ok(vfx.blockers.includes("AI_VFX_RENDERER_MISSING"));
const threeD=buildCreativePlan("Buat model 3D karakter robot",ready);
assert.equal(threeD.execution,"plan_only");assert.ok(threeD.blockers.includes("AI_3D_RENDERER_NOT_INTEGRATED"));
const website=buildCreativePlan("Buat website toko online",ready);
assert.equal(website.route,"chat-code");assert.ok(website.steps.some(x=>x.id==="deploy"&&x.status==="blocked"));
const doc=buildCreativePlan("Buat dokumen PDF tentang energi",ready);
assert.equal(doc.execution,"ready");assert.equal(doc.route,"chat-local-export");
const unknown=buildCreativePlan("Apa itu efek suara?");
assert.equal(unknown.recognized,false);assert.equal(unknown.route,"chat");

const png="iVBORw0KGgo=";
const imageArtifact=verifyCreativeArtifact("image",{base64:png,mimeType:"image/png",format:"png"});
assert.equal(imageArtifact.verified,true);assert.equal(imageArtifact.verificationLevel,"file-signature");
assert.throws(()=>verifyCreativeArtifact("image",{base64:png,mimeType:"image/jpeg"}),/AI_CREATIVE_ARTIFACT_INVALID/);
assert.throws(()=>verifyCreativeArtifact("image",{base64:"not-a-real-image",mimeType:"image/png"}),/AI_CREATIVE_ARTIFACT_INVALID/);
const audioArtifact=verifyCreativeArtifact("audio",{url:"https://media.example.com/voice.mp3",probeOk:true,contentType:"audio/mpeg"});
assert.equal(audioArtifact.format,"mp3");assert.equal(audioArtifact.verificationLevel,"https-media-response-probe");
const videoArtifact=verifyCreativeArtifact("video",{url:"https://media.example.com/render.mp4",probeOk:true,contentType:"video/mp4"});
assert.equal(videoArtifact.format,"mp4");
assert.throws(()=>verifyCreativeArtifact("audio",{url:"http://media.example.com/voice.mp3",probeOk:true}),/AI_CREATIVE_ARTIFACT_INVALID/);
assert.throws(()=>verifyCreativeArtifact("video",{url:"https://media.example.com/render.mp4",probeOk:false}),/AI_CREATIVE_ARTIFACT_INVALID/);

console.log("PASS Shiro Creative Engine: explicit intent, honest capability status, route plans, long-video stitch gate and media artifact verification.");
