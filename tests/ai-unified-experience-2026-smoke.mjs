import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {readPdfWithGemini} from "../src/ai-pdf-extract.js";
await import("../public/ai-document-import.js");
const parser=globalThis.ARYANZZDocumentImport;
const get=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const read16=(b,o,v)=>b.writeUInt16LE(v,o),read32=(b,o,v)=>b.writeUInt32LE(v,o);
function storedZip(file,text){
 const name=Buffer.from(file),data=Buffer.from(text);
 const local=Buffer.alloc(30);read32(local,0,0x04034b50);read16(local,4,20);
 read32(local,18,data.length);read32(local,22,data.length);read16(local,26,name.length);
 const central=Buffer.alloc(46);read32(central,0,0x02014b50);read16(central,4,20);
 read16(central,6,20);read32(central,20,data.length);read32(central,24,data.length);
 read16(central,28,name.length);read32(central,42,0);
 const offset=local.length+name.length+data.length,cd=central.length+name.length;
 const end=Buffer.alloc(22);read32(end,0,0x06054b50);read16(end,8,1);read16(end,10,1);
 read32(end,12,cd);read32(end,16,offset);
 return Buffer.concat([local,name,data,central,name,end]);
}
const makeFile=(name,body)=>({name,size:body.length,arrayBuffer:async()=>
 body.buffer.slice(body.byteOffset,body.byteOffset+body.byteLength)});
const file=makeFile("catatan.docx",storedZip("word/document.xml",
 '<?xml version="1.0"?><w:document><w:body><w:p><w:r><w:t>Halo &amp; selamat</w:t></w:r></w:p><w:p><w:r><w:t>Datang</w:t></w:r></w:p></w:body></w:document>'));
const result=await parser.parse(file);
assert.equal(result.name,"catatan.docx");
assert.match(result.content,/Halo & selamat/);
assert.match(result.content,/Datang/);
const ods=await parser.parse(makeFile("sheet.ods",storedZip("content.xml",
 '<office:document><text:p>WPS Office</text:p></office:document>')));
assert.match(ods.content,/WPS Office/);
await assert.rejects(parser.parse(makeFile("legacy.wps",Buffer.from("old"))),/format belum didukung/i);
assert.match(parser.xmlText("<w:p><w:t>A &lt; B</w:t></w:p>"),/A < B/);
const before=globalThis.fetch;let called=false;
globalThis.fetch=async(url,init)=>{
 called=true;
 assert.match(String(url),/gemini-3\.1-flash-lite:generateContent/);
 assert.equal(init.headers["x-goog-api-key"],"test-key");
 const body=JSON.parse(init.body);
 assert.equal(body.contents[0].parts[1].inline_data.mime_type,"application/pdf");
 assert.equal(body.contents[0].parts[1].inline_data.data,Buffer.from("%PDF-1.4\n").toString("base64"));
 return Response.json({candidates:[{content:{parts:[{text:"Isi PDF berisi dua kalimat."}]}}]});
};
try{
 assert.equal(await readPdfWithGemini({GEMINI_API_KEY:"test-key"},Buffer.from("%PDF-1.4\n").toString("base64"),"Periksa"),"Isi PDF berisi dua kalimat.");
 assert.ok(called);
}finally{globalThis.fetch=before;}
const html=get("public/index.html"),server=get("src/ai-studio.js"),ui=get("public/ai-studio.js"),
 plus=get("public/ai-composer-plus.js"),workspace=get("public/ai-file-workspace.js"),
 notif=get("public/notifications.js"),style=get("public/notifications-readable.css");
for(const id of ["aryAiSelectAll","aryAiDeleteSelected","aryAiPhotoInput","aryAiPlusFile"])
 assert.ok(html.includes('id="'+id+'"'),id+" must exist");
assert.ok(html.includes('id="aryAiPhotoInput" type="file" accept="image/jpeg,image/png,image/webp" multiple'));
assert.ok(html.includes('src="/ai-document-import.js?v=__ARYANZZ_VERSION__"'));
assert.ok(plus.includes("const parser=window.ARYANZZDocumentImport")&&plus.includes("parser.parse(files[0]")&&plus.includes("parser.parseMany(files")&&plus.includes("fromUpload(parsed)"));
assert.ok(plus.includes('photos.length>10')||plus.includes('chosen.length+photos.length>10'));
assert.ok(workspace.includes("fileResult(source,answer,card)")&&workspace.includes("fromUpload(payload)"));
assert.ok(ui.includes('document.addEventListener("aryanzz:file-ready"')&&ui.includes('post("vision",{images:'));
assert.ok(server.includes('const images=Array.isArray(body?.images)')&&server.includes('const cost=media?(media.mimeType.startsWith("video/")?15:5):5*images.length'));
assert.ok(ui.includes("selectAllHistory")&&ui.includes('post("delete-bulk"'));
assert.ok(server.includes('path==="/api/ai/delete-bulk"')&&server.includes('DELETE FROM ai_threads WHERE user_id=?1'));
assert.ok(server.includes('const deepReview=provider==="ensemble"&&!quickTask&&!mergeCode&&!verifiedMath&&effortRank>=2&&externalModels.length>=2')&&server.includes('analysisInstructions'),"Cross-provider review is opt-in via Ensemble and reserved for complex authorized requests with two available external providers; Shiro Core stays internal-first");
assert.ok(!ui.includes('if(option.value!=="auto")option.remove()')&&ui.includes("opt.disabled=!configured||!allowed"),"Configured public providers must be selectable while server entitlements restrict access");
assert.ok(notif.includes("digestLine")&&notif.includes("tidyReleaseItem"));
assert.ok(style.includes("overflow-wrap:anywhere")&&style.includes("max-height:none!important"));
console.log("PASS notification wrapping, Office parser, Gemini PDF, automatic file review/download, ten photos, real thinking, unified provider, account-scoped bulk delete");
