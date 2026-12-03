import assert from "node:assert/strict";
import {buildShiroAgentPlan,classifyShiroTask,shiroAgentInstructions} from "../src/ai-agent-orchestrator.js";

const video=buildShiroAgentPlan("buatkan animasi 3D dengan referensi video ini",{hasVideo:true});
assert.equal(video.mode,"video_reference");
assert.ok(video.steps.includes("sample_reference_frames"));
assert.ok(video.steps.includes("render_video_if_available"));
assert.ok(video.steps.includes("verify_playable_mp4"));
assert.match(video.context,/konsep yang berbeda|berbeda/i);
assert.match(shiroAgentInstructions(video),/first-party ARYANZZ/i);
assert.match(shiroAgentInstructions(video),/verifikasi hasil nyata/i);

assert.equal(classifyShiroTask("analisis video ini",{hasVideo:true}),"video_analysis");
assert.equal(classifyShiroTask("buat variasi desain ini",{hasImages:true}),"image_reference");
assert.equal(classifyShiroTask("revisi file PDF terlampir",{hasFile:true}),"file_work");
assert.equal(classifyShiroTask("perbaiki bug di repository"),"code_work");
assert.equal(classifyShiroTask("hubungkan Gmail dan Google Drive"),"connector_action");
assert.equal(classifyShiroTask("bandingkan jurnal terbaru"),"research");
assert.equal(classifyShiroTask("halo"),"conversation");

const connector=shiroAgentInstructions(buildShiroAgentPlan("kirim email lewat Gmail"));
assert.match(connector,/periksa otorisasi/i);
assert.match(connector,/jangan mengarang status tersambung/i);
console.log("PASS Shiro first-party planner: video/image references, file/code work, research, connector permissions and verified execution.");
