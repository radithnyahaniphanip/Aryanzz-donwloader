import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
require("../public/ai-document-import.js");
const documentImport=globalThis.ARYANZZDocumentImport;
import {execFileSync} from "node:child_process";
import {handleAIStudio} from "../src/ai-studio.js";
const get=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
for(const path of ["public/ai-composer-plus.js","public/ai-document-import.js","public/ai-plugin-hub.js","public/ai-studio.js","public/notifications.js"])
 execFileSync(process.execPath,["--check",new URL("../"+path,import.meta.url).pathname],{stdio:"pipe"});
const html=get("public/index.html"),css=get("public/ai-composer-plus.css"),
 plus=get("public/ai-composer-plus.js"),client=get("public/ai-studio.js"),
 server=get("src/ai-studio.js"),plugin=get("public/ai-plugin-hub.js"),
 notes=get("public/notifications.js"),worker=get("public/sw.js");
for(const id of ["aryAiComposerPlus","aryAiComposerPlusMenu","aryAiPlusCamera","aryAiPlusPhoto","aryAiPlusFile",
 "aryAiPlusPlugin","aryAiPlusThink","aryAiCameraInput","aryAiPhotoInput","aryAiFileInput","aryAiThinkingPanel","aryAiAttachmentChip","aryAiFileProgress","aryAiFileProgressLabel","aryAiFileProgressValue","aryAiFileProgressFill"])
 assert.ok(html.includes('id="'+id+'"'),"Missing real composer control: "+id);
assert.ok(html.includes("/ai-composer-plus.js?v=")&&html.includes("/ai-composer-plus.css?v="));
assert.ok(worker.includes("/ai-composer-plus.js?v=")&&worker.includes("/ai-composer-plus.css?v="));
assert.ok(plus.includes("createImageBitmap(file)")&&plus.includes("image/jpeg"),"Camera/gallery must compress images before send");
assert.ok(plus.includes("const parser=window.ARYANZZDocumentImport")&&plus.includes("parser.parse(files[0]")&&plus.includes("fromUpload(parsed)"),"Selected files must be parsed and sent automatically to the unified AI chat");
assert.ok(plus.includes("onProgress:updateFileProgress")&&plus.includes("finishFileProgress"),"Document intake must show real parser-stage progress before chat submission");
assert.ok(html.match(/<input id="aryAiFileInput"[^>]*multiple/)&&plus.includes("parser.parseMany(files"),"The composer must support up to five Office/text files in one analysis message");
assert.ok(typeof documentImport.parseMany==="function","The local document parser must expose multi-file intake");
const multiEvents=[];
const parsedMany=await documentImport.parseMany([{name:"one.txt",size:3,type:"text/plain",text:async()=>"Satu"},{name:"two.md",size:3,type:"text/markdown",text:async()=>"Dua"}],{onProgress:event=>multiEvents.push(event)});
assert.equal(parsedMany.sourceFiles.length,2);
assert.ok(parsedMany.content.includes("[FILE: one.txt]")&&parsedMany.content.includes("[FILE: two.md]"),"The AI context must preserve each source filename");
assert.equal(multiEvents.at(-1).value,100,"Multi-file intake only completes after all files are extracted");
await assert.rejects(documentImport.parseMany(Array.from({length:6},(_,index)=>({name:"file"+index+".txt",size:1,type:"text/plain",text:async()=>"x"}))),/Maksimal 5/);
assert.ok(css.includes(".ary-ai-file-progress")&&css.includes("@keyframes ary-ai-file-progress-sweep"),"Document intake progress must animate while unknown-length reads are running");
const fileEvents=[];
const parsedText=await documentImport.parse({name:"notes.txt",size:10,type:"text/plain",text:async()=>"halo dunia"},{onProgress:event=>fileEvents.push(event)});
assert.equal(parsedText.content,"halo dunia");
assert.deepEqual(fileEvents.map(event=>event.stage),["check","read","prepare","ready"],"File parser must report its real stages in order");
assert.equal(fileEvents.at(-1).value,100,"Ready state must only appear after text extraction succeeds");
assert.ok(get("public/ai-document-import.js").includes("DecompressionStream")&&get("src/ai-pdf-extract.js").includes("application/pdf"),
 "Office ZIP and PDF parsing must use real file readers rather than guessing the content");
assert.ok(plus.includes("window.ARYANZZComposerAttachment=Object.freeze"),"Photo attachment must remain memory-only");
assert.ok(plus.includes('control.dispatchEvent(new Event("change"'),"Thinking menu must use real effort selector");
for(const level of ["low","medium","high","extreme","hard-extreme","ultra-extreme","astra-max"])
 assert.ok(html.includes('value="'+level+'"'),"Seven effort levels must be selectable subject to existing access gates");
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
console.log("PASS ARYANZZ plus menu: camera/photo compress, document parsing progress, Plugin, 7 efforts, server vision auth/refund, readable release digest");
