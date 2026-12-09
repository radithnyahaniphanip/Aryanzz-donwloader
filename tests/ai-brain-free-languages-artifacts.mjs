import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {AI_PROFILES,AI_EFFORTS,priceForAI,profileOf,publicAiCatalog,isUnmeteredChatProfile} from "../src/ai-models.js";
import {handleTranslationApi} from "../src/i18n-translate.js";
import "../public/ai-auto-artifacts.js";
const read=name=>readFileSync(new URL("../"+name,import.meta.url),"utf8");
const inactiveCatalog=publicAiCatalog({tier:"free",period:null,active:false});
const paidCatalog=publicAiCatalog({tier:"starter",period:"weekly",active:true});
assert.equal(profileOf("ary22"),null,"The former free AI profile is retired.");
assert.equal(isUnmeteredChatProfile("topux"),false,"No paid profile may be classified as unmetered.");
assert.equal(inactiveCatalog.models.length,1);
assert.equal(inactiveCatalog.models[0].id,"shiro");
assert.equal(inactiveCatalog.models[0].unlocked,true,"Shiro chat unlocks with Credits and no active membership.");
assert.equal(inactiveCatalog.models[0].creditOnly,true);
assert.equal(inactiveCatalog.access.requiresMembership,false);
assert.ok(inactiveCatalog.efforts.every(e=>e.unlocked===true));
assert.equal(paidCatalog.models[0].id,"shiro");
assert.equal(paidCatalog.models[0].name,"Shiro ARYANZZ");
assert.equal(paidCatalog.models[0].unlocked,true);
assert.deepEqual(paidCatalog.efforts.map(e=>e.id),["auto",...AI_EFFORTS.map(e=>e.id)]);
assert.deepEqual(AI_EFFORTS.map(e=>e.levelPercent),[80,100,150,200,250,300,400]);
assert.ok(paidCatalog.efforts.slice(1).every(e=>e.unlocked===true));
assert.equal(AI_PROFILES.length,12);
assert.equal(profileOf("rollz17"),null);
assert.equal(profileOf("early20"),null);
assert.equal(priceForAI(profileOf("topux"),AI_EFFORTS[0],"chat"),1,
 "The former credit-priced Topux must remain credit-priced");
const server=read("src/ai-studio.js");
const chatRoute=server.slice(server.indexOf('if(path==="/api/ai/chat"'),server.indexOf('if(path==="/api/ai/image"'));
assert.ok(chatRoute.includes("chatEntitlementFor(membership)")&&!chatRoute.includes("if(!membership.active&&!membership.testOnly)return reply(membershipRequired(),403)"),
 "Shiro chat uses paid Credits without requiring an active membership.");
assert.ok(server.includes("function chooseVideoModel(input,entitlement)")&&
 server.includes("if(!entitlement?.active&&!entitlement?.testOnly)return membershipRequired()"),
 "Separate media generation remains membership-gated.");
assert.ok(!server.includes("unmeteredChat")&&!server.includes("freeMode")&&!server.includes("reserveFreeMessage(db,user.id)"),
 "Retired free-chat paths must not be reachable from the AI endpoint.");
assert.ok(chatRoute.includes('chooseModel(body,chatEntitlement,{chatAccess:true,autoEffort:autoEffort.id})'));
const client=read("public/ai-studio.js");
assert.ok(!client.includes("data.unmetered")&&!client.includes("basicFree")&&!client.includes("Dasar gratis"));
assert.ok(client.includes("60%")||client.includes("levelPercent"),"The seven paid reasoning levels must be visible.");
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
console.log("PASS credit-only Shiro chat, membership-gated media, seven reasoning levels, 120+ languages, unified AI Brain and real document formats");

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
