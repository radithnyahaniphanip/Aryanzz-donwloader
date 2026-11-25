import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {AI_PROFILES,AI_EFFORTS,priceForAI,profileOf,publicAiCatalog,isUnmeteredChatProfile} from "../src/ai-models.js";
import {handleTranslationApi} from "../src/i18n-translate.js";
import "../public/ai-auto-artifacts.js";
const read=name=>readFileSync(new URL("../"+name,import.meta.url),"utf8");
const freeIds=["ary22"];
const freeCatalog=publicAiCatalog({tier:"free",period:null,active:false});
for(const id of freeIds){
 const profile=profileOf(id);
 assert.ok(profile?.freeChat);
 assert.equal(isUnmeteredChatProfile(id),true);
 assert.equal(freeCatalog.models.find(x=>x.id===id)?.unlocked,true);
 for(const effort of AI_EFFORTS){
  assert.equal(priceForAI(profile,effort,"chat"),0,"Every public chat depth is included in the same unified model.");
  assert.ok(priceForAI(profile,effort,"image")>=5,"Media generation must still debit credits");
 }
}
assert.equal(AI_PROFILES.length,13);
assert.equal(profileOf("rollz17"),null);
assert.equal(profileOf("early20"),null);
assert.equal(priceForAI(profileOf("topux"),AI_EFFORTS[0],"chat"),1,
 "The former credit-priced Topux must remain credit-priced");
const server=read("src/ai-studio.js");
assert.ok(server.includes("const unmeteredChat=isUnmeteredChatProfile(selection.profile)"));
assert.ok(server.includes('const requestedProvider="aryanzz";let allowed=["aryanzz"],provider="aryanzz";'),"Unified public chat cannot use paid external APIs or silently switch providers");
assert.ok(!server.includes("reserveFreeMessage(db,user.id)"),"Basic does not use rolling quota");
assert.ok(server.includes('chooseModel(body,membership,{chatAccess:true})'));
assert.ok(server.includes("unmetered:freeMode&&unmeteredChat"),"Only actually free responses may claim zero-credit use");
const client=read("public/ai-studio.js");
assert.ok(client.includes("data.unmetered")&&client.includes("basicFree"));
assert.ok(client.includes("ARYANZZLanguageStudio.applyCommand"));
const html=read("public/index.html");
assert.ok(html.includes('id="aiStudio"')&&!html.includes('id="aiBrain"')&&!html.includes('data-panel="aiBrain"'),"AI Brain is unified into ARYANZZ AI");
assert.ok(!html.includes('id="languageStudio"'));
assert.ok(!html.includes('data-panel="languageStudio"'));
const lang=read("public/studio-avatar-language.js");
assert.ok(lang.includes("matchCommand:commandLanguage"));
assert.ok(lang.includes("whenReady:()=>languageCatalogReady"));
const catalogResponse=await handleTranslationApi(new Request("https://example.test/api/i18n/languages"),{});
const languages=(await catalogResponse.json()).languages;
assert.ok(languages.length>=120,"Existing catalog must cover 120+ languages");
const artifacts=globalThis.ARYANZZAutoArtifacts;
assert.ok(artifacts);
for(const [command,kind] of [
 ["Buat narasi dalam PDF","pdf"],
 ["Buat narasi dalam DOCX","docx"],
 ["Buat tabel dalam XLSX","xlsx"],
 ["Buat cerita ke file TXT","txt"],
 ["Buat narasi ke format Markdown","md"],
 ["Buat hasil CSV","csv"]
])assert.equal(artifacts.intent(command),kind,command);
for(const [command,format] of [
 ["Buat halaman website HTML","html"],
 ["Buat file JSON","json"],
 ["Buat gambar ke file SVG","svg"],
 ["Buat file CSS","css"],
 ["Buat kode JavaScript","js"],
 ["Buat file Python","py"]
])assert.equal(artifacts.intent(command),format,command);
assert.deepEqual(JSON.parse(await artifacts.create('{"ok":true}',"json").text()),{ok:true});
assert.throws(()=>artifacts.create("not a JSON","json"),/JSON valid/);
assert.ok((await artifacts.create("<svg xmlns='http://www.w3.org/2000/svg'></svg>","svg").text()).includes("<svg"));
assert.ok((await artifacts.create("```html\\n<html><body>Hi</body></html>\\n```","html").text()).includes("<html>"));
const posterJS=read("public/ai-formula-poster.js");
const formulaContext={window:{}};
const vm=await import("node:vm");
vm.runInNewContext(posterJS,formulaContext);
assert.equal(formulaContext.window.ARYANZZFormulaPoster.intent("Buat gambar rumus matematika lengkap beserta jawabannya"),true);
assert.equal(formulaContext.window.ARYANZZFormulaPoster.intent("Buat video kucing lucu"),false);
assert.ok(client.includes("ARYANZZFormulaPoster?.render")&&client.includes("codeArtifactFrom(lastAnswer)"));
const content="Judul Narasi\\n\\nPada pagi itu, hujan mulai reda.";
for(const kind of ["pdf","docx","xlsx","txt","md","csv"]){
 const blob=artifacts.create(content,kind);
 assert.ok(blob.size>20,kind+" must contain actual nonempty bytes");
 const bytes=new Uint8Array(await blob.arrayBuffer());
 const header=String.fromCharCode(...bytes.slice(0,4));
 if(kind==="pdf")assert.equal(header,"%PDF");
 if(["docx","xlsx"].includes(kind))assert.equal(header.slice(0,2),"PK");
}
console.log("PASS one free ARYANZZ 2.2 profile with paid advanced chat, media pricing, 120+ languages, AI Brain and real document formats");

for(const [q,format] of [["Aku mau buatin file PDF tentang fisika","pdf"],["Tolong buatkan file Excel anggaran","xlsx"],["Buatkan file Word laporan","docx"],["Buatkan gambar ke file SVG","svg"],["Buat video tentang file PDF",null],["Tolong jelaskan cara membuat PDF",null]])assert.equal(artifacts.intent(q),format,q);
assert.ok(client.includes('||file||outputFormat?"chat"'),"Explicit document format takes priority over generic image mode");
console.log("PASS conversational file intent and media isolation");

assert.equal(formulaContext.window.ARYANZZFormulaPoster.intent("Buatin gambar MTK tentang integral"),true);
assert.equal(formulaContext.window.ARYANZZFormulaPoster.intent("Bagaimana cara membuat gambar rumus matematika?"),false);

for(const q of ["Buat presentasi tentang energi","Tolong buat PPTX tentang energi","Buatkan PowerPoint tentang energi"])assert.equal(artifacts.intent(q),"pptx",q);
assert.equal(artifacts.intent("Bagaimana cara membuat presentasi PPTX?"),null);
assert.equal(artifacts.intent("Buat video tentang presentasi PPTX"),null);
const presentation=artifacts.create("## Energi & perubahan\n- Energi kinetik\n- Energi potensial\n## Kesimpulan\n- Energi dapat berubah bentuk.","pptx");
assert.equal(presentation.type,"application/vnd.openxmlformats-officedocument.presentationml.presentation");
const zipBytes=new Uint8Array(await presentation.arrayBuffer()),view=new DataView(zipBytes.buffer);
const parts=new Map();let off=0;
while(off+30<=zipBytes.length&&view.getUint32(off,true)===0x04034b50){
 const n=view.getUint16(off+26,true),extra=view.getUint16(off+28,true),size=view.getUint32(off+18,true);
 const name=new TextDecoder().decode(zipBytes.slice(off+30,off+30+n)),start=off+30+n+extra;
 parts.set(name,new TextDecoder().decode(zipBytes.slice(start,start+size)));off=start+size;
}
assert.ok(parts.has("ppt/slideMasters/slideMaster1.xml"));
assert.ok(parts.has("ppt/slideLayouts/slideLayout1.xml"));
assert.ok(parts.has("ppt/theme/theme1.xml"));
assert.match(parts.get("ppt/slides/slide1.xml"),/Energi &amp; perubahan/);
assert.match(parts.get("ppt/slides/slide2.xml"),/Energi dapat berubah bentuk/);
assert.equal([...parts.keys()].filter(x=>/^ppt\/slides\/slide\d+\.xml$/.test(x)).length,2);
assert.ok(![...parts.values()].some(x=>/TargetMode="External"/.test(x)));
assert.ok(client.includes('powerpoint:"pptx"'));
console.log("PASS editable PPTX package, slide structure, escaped text and intent routing");
