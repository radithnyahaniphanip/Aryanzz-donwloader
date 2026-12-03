import assert from "node:assert/strict";
import {buildShiroAgentPlan,classifyShiroTask,shiroAgentInstructions,shiroAttachmentContext} from "../src/ai-agent-orchestrator.js";
import {readFileSync} from "node:fs";

const videoUpload=shiroAttachmentContext({media:{mimeType:"video/mp4"}});
assert.deepEqual(videoUpload,{hasImages:false,hasVideo:true,hasVideoReference:true,hasFile:true});
assert.equal(buildShiroAgentPlan("buat animasi 3D berdasarkan video ini",videoUpload).mode,"video_reference");
const oneFrameVideo=buildShiroAgentPlan("buat animasi 3D dengan referensi video ini",{hasImages:true,hasVideoReference:true});
assert.equal(oneFrameVideo.mode,"video_reference","A short clip may yield only one sampled frame and must still be classified as a video reference.");
const transformedVideo=buildShiroAgentPlan("ubah video ini menjadi animasi 3D",{hasVideo:true});
assert.equal(transformedVideo.mode,"video_reference","Transformation language must trigger original video rendering for an attached clip.");
const video3d=buildShiroAgentPlan("video versi 3D",{hasVideo:true});
assert.equal(video3d.mode,"video_reference","A video request phrased as a 3D version must still be recognized.");
const audioUpload=shiroAttachmentContext({media:{mimeType:"audio/mpeg"}});
assert.equal(audioUpload.hasVideo,false);
assert.equal(audioUpload.hasFile,true);
const studioSource=readFileSync(new URL("../src/ai-studio.js",import.meta.url),"utf8");
const studioClient=readFileSync(new URL("../public/ai-studio.js",import.meta.url),"utf8");
assert.ok(studioClient.includes("ubah|jadikan|adaptasikan|transform|convert"),"Client routing must recognize transformation requests for an attached video.");
assert.ok(studioSource.includes("shiroAttachmentContext({images,media})"),"The vision route must pass real video MIME metadata into Shiro task planning.");
assert.ok(studioClient.includes('mediaKind:"video_frames"')&&studioSource.includes('body?.mediaKind==="video_frames"'),"Even a one-frame short video must retain its video-reference task context.");

const video=buildShiroAgentPlan("buatkan animasi 3D dengan referensi video ini",{hasVideo:true});
assert.equal(video.mode,"video_reference");
assert.ok(video.steps.includes("sample_reference_frames"));
assert.ok(video.steps.includes("render_video_if_available"));
assert.ok(video.steps.includes("verify_playable_mp4"));
assert.match(video.context,/ubah tema/i);
assert.match(shiroAgentInstructions(video),/first-party ARYANZZ/i);
assert.match(shiroAgentInstructions(video),/verifikasi hasil nyata/i);

assert.equal(classifyShiroTask("analisis video ini",{hasVideo:true}),"video_analysis");
assert.equal(classifyShiroTask("buat variasi gambar ini",{hasImages:true}),"image_reference");
assert.equal(classifyShiroTask("revisi file PDF terlampir",{hasFile:true}),"file_work");
assert.equal(classifyShiroTask("perbaiki bug di repository"),"code_work");
assert.equal(classifyShiroTask("hubungkan Gmail dan Google Drive"),"connector_action");
assert.equal(classifyShiroTask("bandingkan jurnal terbaru"),"research");
assert.equal(classifyShiroTask("halo"),"conversation");

const connector=shiroAgentInstructions(buildShiroAgentPlan("kirim email lewat Gmail"));
assert.match(connector,/periksa otorisasi/i);
assert.match(connector,/jangan mengarang status tersambung/i);
console.log("PASS Shiro first-party planner: video/image references, file/code work, research, connector permissions and verified execution.");
