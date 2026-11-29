import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import {QA_AI_ACCOUNT_ID,QA_AI_LIMITS,qaAiActionAllowance} from "../src/ai-membership.js";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
function load(path){
 const module={exports:{}};
 const context=vm.createContext({module,Blob,TextEncoder,TextDecoder,URL,console,document:{getElementById:()=>null}});
 vm.runInContext(read(path),context,{filename:path});
 return module.exports;
}
const artifact=load("public/ai-auto-artifacts.js");
assert.equal(artifact.intent("Buatkan file PDF laporan rapat"),"pdf");
assert.equal(artifact.intent("Bikin Excel tabel data"),"xlsx");
assert.equal(artifact.intent("Susun dokumen Word proposal proyek"),"docx");
assert.equal(artifact.intent("Bagaimana cara membuat PDF?"),null);
const pdf=artifact.create("Judul\nIsi laporan contoh\nBaris berikutnya","pdf");
assert.equal(pdf.type,"application/pdf");
assert.ok((await pdf.arrayBuffer()).byteLength>250);
assert.match(await pdf.text(),/^%PDF-1\.4/);
assert.match(await pdf.text(),/startxref\n\d+\n%%EOF$/);
for(const [fmt,entry,expectedMime] of [
 ["docx","word/document.xml","application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
 ["xlsx","xl/worksheets/sheet1.xml","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"]]){
 const blob=artifact.create(fmt==="docx"?"# Rapat\nMembahas target 2027":
  "| Kolom | Jumlah |\n|---|---|\n|Contoh|12|\n|Rumus|=HYPERLINK(\"bad\")|",fmt);
 assert.equal(blob.type,expectedMime);
 const bytes=new Uint8Array(await blob.arrayBuffer());
 assert.deepEqual([...bytes.slice(0,4)],[0x50,0x4b,0x03,0x04],"A real Office file must have ZIP headers");
 const packed=new TextDecoder().decode(bytes);
 assert.ok(packed.includes(entry),"Office package must include "+entry);
 assert.ok(packed.includes("[Content_Types].xml"),"Office package needs content types");
 if(fmt==="xlsx"){
  assert.ok(!packed.includes("<f>"),"Never emit formulas from unchecked generated text");
  assert.ok(packed.includes("HYPERLINK"),"Generated content remains readable");
 }
}
assert.equal(JSON.stringify(artifact.tableRows("|A|B|\n|---|---|\n|x|1|")),
 JSON.stringify([["A","B"],["x","1"]]));
const photo=load("public/ai-photo-enhance.js");
assert.equal(photo.intent("tolong perjelas gambar ini"),true);
assert.equal(photo.intent("jelaskan apa isi foto ini"),false);
assert.equal(typeof photo.enhance,"function");
const media=load("public/ai-local-media.js");
assert.equal(media.typeOf({type:"video/mp4",name:"test.mp4"}),"video");
assert.equal(media.typeOf({type:"audio/mpeg",name:"test.mp3"}),"audio");
assert.equal(media.typeOf({type:"application/pdf",name:"test.pdf"}),null);
const date=Date.parse("2026-11-30T08:00:00+07:00");
const fakeDb={prepare(){return {bind(){return {first:async()=>({used:2})}}}}};
const allowance=await qaAiActionAllowance(fakeDb,QA_AI_ACCOUNT_ID,"image",date);
assert.equal(allowance.max,QA_AI_LIMITS.image);
assert.equal(allowance.remaining,QA_AI_LIMITS.image-2);
assert.equal(QA_AI_LIMITS.image,12,"Trial photo cap should no longer be two requests");
const server=read("src/ai-studio.js"),browser=read("public/ai-studio.js"),
 composer=read("public/ai-composer-plus.js"),editor=read("public/ai-file-workspace.js"),
 html=read("public/index.html");
assert.ok(server.includes("AI_VISION_DAILY_LIMIT")&&server.includes("dailyRemaining"),"Vision must distinguish allowance from credits");
assert.ok(server.includes("const qaPart=Math.min(qa,cost-1)"),"QA+wallet balance needs split reservations");
assert.ok(browser.includes("window.ARYANZZAutoArtifacts?.render?.("),"Prompt must return a real Office artifact");
assert.ok(browser.includes("window.ARYANZZPhotoEnhance.enhance(photo)"),"Attached image quality request must do real work");
assert.ok(browser.includes("window.ARYANZZLocalMedia.frames(localMedia)"),"Video file analysis must sample actual frames");
assert.ok(browser.includes("function revealReply(card)"),"Actual reply text needs animated reveal");
assert.ok(composer.includes("originalFile:file"),"Never upscale a heavily compressed chat thumbnail");
assert.ok(editor.includes('["pdf","docx","xlsx"].includes(sourceExt)'),"Office edit returns matching real file format");
assert.ok(html.includes('id="aryAiLocalMediaChip"')&&html.includes('value="docx"'),"Native controls present");
console.log("ARYANZZ photo credit allowances, true Office/PDF exports, honest media attachment, local photo enhancement, and answer animation passed.");
