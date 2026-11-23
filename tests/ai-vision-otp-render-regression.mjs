import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {groundedVisionSynthesisPrompt} from "../src/ai-studio.js";
import {schoolSubject,educationalGuidance,verifyDisplayedSPLDV} from "../src/ai-study-verification.js";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const question="Jelaskan fungsi, kegunaan, manfaat, cara penggunaan dan perbedaan model serta penalaran ARYANZZ";
const guidance=groundedVisionSynthesisPrompt(question,[
 "Foto pertama berisi nama model ARYANZZ 2.4 Topux dan model premium Mingguan/Bulanan/Tahunan.",
 "Foto kedua berisi opsi tingkat penalaran Rendah sampai Astra Max."
]);
assert.ok(guidance.includes(question));
assert.ok(guidance.includes("FOTO 1")&&guidance.includes("FOTO 2"));
assert.ok(guidance.includes("fungsi")&&guidance.includes("manfaat")&&guidance.includes("perbedaannya"));
assert.ok(guidance.includes("bukan sekadar mengulang"),"Photos must result in useful analysis");
assert.equal(schoolSubject("Jelaskan konsep aljabar dan SPLDV"),"matematika");
assert.equal(schoolSubject("Apa fungsi gaya dan hukum Newton IPA"),"ipa");
assert.equal(schoolSubject("Jelaskan pengertian zakat dan dalil PAI"),"pai");
assert.ok(educationalGuidance("Jelaskan fungsi dan manfaat konsep energi IPA").includes("satuan SI"));
const slash=String.fromCharCode(92);
const sample="Soal SPLDV:\n"+slash+"begin{cases}\n2x + 3y = 13 "+
 slash+slash+"\n5x - y = 7\n"+slash+"end{cases}\nJawaban (x, y) = (2, 3)";
const valid=verifyDisplayedSPLDV(sample);
assert.equal(valid.checked,true);
assert.equal(valid.correct,true,"Substitution must verify both original equations");
assert.equal(verifyDisplayedSPLDV(sample.replace("(2, 3)","(3, 2)")).correct,false);
function makeNode(tag){
 return {tag,children:[],textContent:"",className:"",classList:{add(){}},
  append(...items){this.children.push(...items);}};
}
const document={
 createElement:makeNode,
 createDocumentFragment:()=>makeNode("fragment"),
 createTextNode:text=>({tag:"text",textContent:String(text),children:[]})
};
const ctx={window:{},document};
runInNewContext(read("public/ai-rich-text.js"),ctx);
const root=makeNode("article");
ctx.window.ARYANZZRichText.render(root,
 "Diberikan sistem persamaan:\n\n"+slash+"begin{cases}\n2x + 3y = 13 "+
 slash+slash+"\n5x - y = 7\n"+slash+"end{cases}\n\n"+
 "Langkah:\n"+slash+"[2x+3(5x-7)=13 "+
 slash+slash+" 17x=34 "+slash+slash+" x=2"+slash+"]");
function collect(node){
 return [String(node.textContent||""),...(node.children||[]).map(collect)].join("\n");
}
const visible=collect(root);
assert.ok(visible.includes("⎧ 2x + 3y = 13")&&visible.includes("⎩ 5x - y = 7"));
assert.ok(visible.includes("17x=34"));
assert.ok(!visible.includes(slash+"begin{cases}")&&!visible.includes(slash+"end{cases}"));
assert.ok(!visible.includes(slash+slash),"Visible math must not contain raw double backslashes");
assert.ok(!visible.includes("$$"));
const auth=read("src/auth.js"),ui=read("public/auth-gate.js");
assert.ok(auth.includes('code:"EMAIL_SANDBOX_ONLY"'));
assert.ok(auth.includes("sandboxRecipientAllowed(email,env)"));
assert.ok(ui.includes("config.publicEmailRegistrationReady===true"),"Only public-ready sender should enable OTP signup");
assert.ok(read("src/ai-studio.js").includes("groundedVisionSynthesisPrompt(prompt,captions)"));
console.log("PASS: education validation, combined photo explanation, math cases rendering and sandbox OTP guard");
