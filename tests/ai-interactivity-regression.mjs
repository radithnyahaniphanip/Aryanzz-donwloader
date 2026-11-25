import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {AI_EFFORTS,profileOf,priceForAI} from "../src/ai-models.js";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
await import("../public/apk-source-parser.js");
const parse=globalThis.ARYANZZParseApkSource.parse;
const fence=String.fromCharCode(96).repeat(3);
const game=[
 "Berikut game satu halaman:",
 fence+"html",
 "<!doctype html><html><head><title>Game ARYANZZ</title></head><body><canvas id=\"game\"></canvas></body></html>",
 fence,
 fence+"css",
 "canvas { width: 100%; display: block; }",
 fence,
 fence+"javascript",
 "document.getElementById('game').addEventListener('pointerdown', () => {});",
 fence
].join("\n");
const compiled=parse(game);
assert.deepEqual(compiled.errors,[]);
assert.equal(compiled.language,"html");
assert.ok(compiled.source.includes("<canvas id=\"game\">"));
assert.ok(compiled.source.includes("<style>"));
assert.ok(compiled.source.includes("<script>"));
assert.ok(compiled.source.includes("pointerdown"));
const html=read("public/index.html"),chat=read("public/ai-studio.js"),apk=read("public/code-to-apk.js");
const css=read("public/ai-studio.css"),textGuard=read("public/text-protection.js"),api=read("src/ai-studio.js");
assert.ok(textGuard.includes("#aiStudio"),"AI chat must opt in to native long-press selection");
assert.ok(textGuard.includes("withinAllowed(selection?.anchorNode)"),"selectionchange must keep chat selection");
assert.ok(textGuard.includes("withinAllowed(selection.anchorNode)")&&textGuard.includes('["copy","cut","keydown","contextmenu"]'),"Copy from document/body must honor the current AI text selection");
assert.ok(css.includes("#aiStudio .ary-ai-message-actions"),"Message controls need responsive styling");
assert.ok(css.includes("#aryAiCodePreview")&&css.includes("100dvh"),"Game preview must occupy the device screen");
assert.ok(html.includes('sandbox="allow-scripts allow-pointer-lock allow-modals allow-forms"'),"Game preview must support sample alerts and user form actions");
for(const word of ["Salin","Edit & kirim ulang","Hapus","⇢ Code to APK"]){
 assert.ok(chat.includes(word),"Message actions missing: "+word);
}
assert.ok(chat.includes('post("delete-message"'),"Deletion must persist on the server");
assert.ok(api.includes('path==="/api/ai/delete-message"'),"Server message deletion route missing");
assert.ok(api.includes('ownerThread(db,user,id)'),"Message deletion must check ownership");
assert.ok(api.includes("userMessageId"),"Chat must return the saved user-message ID");
assert.ok(chat.includes("requestedView===viewVersion"),"Pending response cannot switch the current chat");
assert.ok(chat.includes("requestedThread"),"Pending request must keep its original thread");
assert.ok(chat.includes("if(openingThread)")&&chat.includes("openingThread=false"),"Sending must wait for in-flight thread navigation to settle");
assert.ok(chat.includes("addMessage(msg.role,msg.content,msg.id,threadId)"),"Historical messages need IDs");
assert.ok(chat.includes("window.ARYANZZParseApkSource?.parse"),"Code preview must use the shared parser");
assert.ok(apk.includes("importSource(source)"),"Code to APK needs a public validated import");
assert.ok(apk.includes("storeDraft();schedulePreview(true)"),"Import must autosave and update preview");
assert.ok(chat.includes('$("aryAiToApk")')&&html.includes('id="aryAiToApk"'),"AI-to-APK button not wired");
assert.ok(!chat.includes('addEventListener("click",downloadCode)'),"Code download handler cannot receive a UI Event as code");
assert.ok(!chat.includes('addEventListener("click",previewCode)'),"Code preview handler cannot receive a UI Event as code");
assert.deepEqual(AI_EFFORTS.map(e=>e.id),
 ["low","medium","high","extreme","hard-extreme","ultra-extreme","astra-max"]);
assert.ok(html.includes('id="aryAiEffort"')&&html.includes('value="high"'),"Chat uses one hidden automatic reasoning setting.");
assert.ok(!html.includes('value="ultra-extreme"')&&!html.includes('value="astra-max"'),"The chat UI must not expose separate reasoning tiers.");
assert.ok(priceForAI(profileOf("astrarail"),AI_EFFORTS.at(-1),"image")<=500);
const engine=read("src/ai-inference.js");
assert.ok(engine.includes("fast?3200:6000")&&engine.includes("requested+(fast?180:350)"),"Only explicit fast chat should use shorter generation limits; premium requests must be bounded to prevent provider errors");
assert.ok(api.includes('fast:effort.id==="low"'),"Planner and reviewer must retain full token budget");
for(const flag of ["ARYANZZ_VIDEO_ENABLED","ARYANZZ_VOICE_ENABLED","ARYANZZ_MUSIC_ENABLED"]){
 assert.ok(read("wrangler.toml").includes(flag+' = "true"'),"Owner-authorized media flag missing: "+flag);
 assert.ok(api.includes(flag+'!=="true"'),"Media service must remain admin-configurable: "+flag);
}
assert.ok(api.includes("const creditsRefunded=await refundFailedAi(charged,reserved)")&&api.includes("refundPending:!creditsRefunded"),
 "Failed premium media requests must retry and confirm credit restoration before claiming success");
console.log("PASS: AI chat selection, per-message actions, safe thread switching, combined game preview, APK bridge, tiered effort, and gated media generation");
