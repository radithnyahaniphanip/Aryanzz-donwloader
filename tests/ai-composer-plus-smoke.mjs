import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {handleAIStudio} from "../src/ai-studio.js";
const get=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
for(const path of ["public/ai-composer-plus.js","public/ai-plugin-hub.js","public/ai-studio.js","public/notifications.js"])
 execFileSync(process.execPath,["--check",new URL("../"+path,import.meta.url).pathname],{stdio:"pipe"});
const html=get("public/index.html"),css=get("public/ai-composer-plus.css"),
 plus=get("public/ai-composer-plus.js"),client=get("public/ai-studio.js"),
 server=get("src/ai-studio.js"),plugin=get("public/ai-plugin-hub.js"),
 notes=get("public/notifications.js"),worker=get("public/sw.js");
for(const id of ["aryAiComposerPlus","aryAiComposerPlusMenu","aryAiPlusCamera","aryAiPlusPhoto","aryAiPlusFile",
 "aryAiPlusPlugin","aryAiCameraInput","aryAiPhotoInput","aryAiFileInput","aryAiAttachmentChip"])
 assert.ok(html.includes('id="'+id+'"'),"Missing real composer control: "+id);
assert.ok(html.includes("/ai-composer-plus.js?v=")&&html.includes("/ai-composer-plus.css?v="));
assert.ok(worker.includes("/ai-composer-plus.js?v=")&&worker.includes("/ai-composer-plus.css?v="));
assert.ok(plus.includes("createImageBitmap(file)")&&plus.includes("image/jpeg"),"Camera/gallery must compress images before send");
assert.ok(plus.includes("ARYANZZDocumentImport?.parse")&&plus.includes("fromUpload(parsed)"),"Selected files must be parsed and sent automatically to the unified AI chat");
assert.ok(get("public/ai-document-import.js").includes("DecompressionStream")&&get("src/ai-pdf-extract.js").includes("application/pdf"),
 "Office ZIP and PDF parsing must use real file readers rather than guessing the content");
assert.ok(plus.includes("window.ARYANZZComposerAttachment=Object.freeze"),"Photo attachment must remain memory-only");
assert.ok(!plus.includes("moveControls")&&!plus.includes("aryAiPlusThink"),"Legacy tiered thinking picker must not return");
assert.ok(html.includes('id="aryAiModel"')&&html.includes('value="ary22"')&&html.includes('id="aryAiEffort"')&&html.includes('value="high"'),
 "The unified composer must keep one server-selected model and automatic reasoning setting.");
assert.ok(!html.includes('id="aryAiPlusThink"')&&!html.includes('id="aryAiThinkingPanel"'),
 "No separate reasoning-tier menu is visible or accessible in the composer.");
assert.ok(css.includes("#aryAiComposerPlus")||css.includes(".ary-ai-composer-plus"));
assert.ok(css.includes("#aryAiPlugins .ary-plugin-text small{display:none!important}"),"Plugin subtitles hidden");
assert.ok(!plugin.includes("label.append(name,sub)"),"Plugin entry contains only name + icon");
assert.ok(client.includes('post("vision"')&&client.includes("ARYANZZComposerAttachment?.clear()"),
 "User-selected image must invoke real authenticated analysis and release memory afterward");
assert.ok(server.includes('path==="/api/ai/vision"')&&server.includes('@cf/meta/llama-3.2-11b-vision-instruct'),
 "Vision endpoint must invoke real Cloudflare model, not text-only guess");
assert.ok(server.includes("AI_IMAGE_INVALID")&&server.includes("await refundFailedAi(charged,reserved)"),
 "Vision route must validate image data and refund provider failures");
const unauth=await handleAIStudio(new Request("https://aryanzz.test/api/ai/vision",{method:"POST",body:"{}"}),{
 AUTH_DB:{prepare(){throw Error("No unverified D1 access permitted before auth");}},
 AI:{run(){throw Error("Must not call provider without session");}}
});
assert.equal(unauth.status,401,"Camera analysis requires account session, not arbitrary anonymous API calls");
assert.ok(notes.includes("ARYANZZ diperbarui")&&notes.includes("Fitur terdampak:"));
assert.ok(!notes.includes('countdown.className="ary-notif-countdown"'),"No 20-minute deletion countdown rendered");
console.log("PASS ARYANZZ plus menu: camera/photo compress, text-file extraction, Plugin, automatic reasoning, server vision auth/refund, readable release digest");
