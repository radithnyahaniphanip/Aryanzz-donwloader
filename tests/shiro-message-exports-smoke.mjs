import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
const context={window:{},Blob,TextEncoder,DataView,Uint8Array};
runInNewContext(readFileSync("public/ai-auto-artifacts.js","utf8"),context);
const artifacts=context.window.ARYANZZAutoArtifacts;
const answer="Monthly report\nRevenue,100\nExpenses,50";
for(const format of ["docx","xlsx","pptx","pdf","csv","md","txt"]){
 const blob=artifacts.create(answer,format);
 assert.ok(blob instanceof Blob&&blob.size>0,format);
 if(format==="pdf")assert.equal((await blob.text()).slice(0,4),"%PDF");
 if(["docx","xlsx","pptx"].includes(format))assert.equal(new DataView(await blob.arrayBuffer()).getUint32(0,true),0x04034b50);
}
for(const text of ["السلام عليكم","こんにちは","∑ x²","é"]){
 assert.throws(()=>artifacts.create(text,"pdf"),/Unicode/);
 const docx=await artifacts.create(text,"docx").text();
 assert.ok(docx.includes(text),"Word must preserve Unicode text");
}
assert.throws(()=>artifacts.create("a".repeat(50001),"pdf"),/50.000/);
assert.ok(!(await artifacts.create("text\u0000more","docx").text()).includes("text\u0000more"));
const client=readFileSync("public/ai-studio.js","utf8");
const start=client.indexOf('const exportButton=action("Simpan file"');
assert.ok(start>=0);
const part=client.slice(start,start+2600);
assert.ok(part.includes("create?.(content,kind)"),"Export the selected message, not lastAnswer");
assert.ok(part.includes('["docx","Word (.docx)"]'));
assert.ok(part.includes('["pptx","PowerPoint (.pptx)"]'));
assert.ok(part.includes('link.click()'));
assert.ok(!part.includes("lastAnswer"));
console.log("PASS per-message document exports, real file bytes and explicit Unicode PDF limitation");
