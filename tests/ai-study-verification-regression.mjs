import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {schoolSubject,educationalGuidance,domainTaskGuidance,requiresCarefulReview,contextualTaskText,verifyDisplayedSPLDV,learningLevel,learningDepthGuidance} from "../src/ai-study-verification.js";
import {selectChatProvider,runFederatedChat,cleanedMessages} from "../src/aryanzz-provider-router.js";
import {aryanzzSelfKnowledge} from "../src/ai-self-knowledge.js";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const slash=String.fromCharCode(92);
assert.equal(schoolSubject("buatin soal mtk aljabar"),"matematika");
assert.equal(schoolSubject("Jelaskan PAI tentang akhlak"),"pai");
assert.equal(schoolSubject("Terangkan Hukum Newton, fisika kelas 10"),"ipa");
assert.equal(schoolSubject("Majas dalam bahasa Indonesia"),"bahasa");
assert.equal(schoolSubject("Sistem ekonomi dan IPS"),"ips");
assert.equal(schoolSubject("Hai, apa kabar?"),null);
assert.match(educationalGuidance("Jelaskan rumus matematika dan contohnya"),/substitusi/);
assert.match(educationalGuidance("Sebut dalil PAI tentang shalat"),/jangan mengarang kutipan/);
assert.match(educationalGuidance("Jelaskan IPA hukum Newton"),/satuan SI/);
assert.match(educationalGuidance("Jelaskan makna fungsi dan manfaat ARYANZZ"),/pengertian\/makna/);
const valid="Sistem Persamaan Linear Dua Variabel\n"+
 slash+"begin{cases}\n2x + 3y = 13 "+slash+slash+"\n5x - y = 7\n"+slash+"end{cases}\n"+
 "Jadi (x, y) = (2, 3).";
const correct=verifyDisplayedSPLDV(valid);
assert.equal(correct.checked,true,"Both linear equations and final answer should be parsed");
assert.equal(correct.correct,true,"Independent substitution must accept x=2,y=3");
const incorrect=verifyDisplayedSPLDV(valid.replace("(2, 3)","(2, 2)"));
assert.equal(incorrect.checked,true);
assert.equal(incorrect.correct,false,"Wrong algebra must not be sent as correct");
assert.equal(verifyDisplayedSPLDV("Persamaan x² + y² = 2, jawaban (1,1)").checked,false);
assert.equal(verifyDisplayedSPLDV("Materi IPA membahas gaya dan energi.").checked,false);
const env={AI:{run:()=>({response:"ok"})},ARYANZZ_EXTERNAL_AI_ENABLED:"true",
 GEMINI_API_KEY:"mock",OPENAI_API_KEY:"mock",GROQ_API_KEY:"mock"};
const authorized=["aryanzz","gemini","openai","groq"];
assert.equal(selectChatProvider(env,"auto","buat soal aljabar matematika",{allowed:authorized}),"openai");
assert.equal(selectChatProvider(env,"auto","penjelasan fisika Newton",{allowed:authorized}),"gemini");
assert.equal(selectChatProvider(env,"auto","jelaskan model ARYANZZ fungsi dan manfaatnya",{allowed:authorized}),"gemini");
assert.equal(selectChatProvider(env,"auto","apa kabar?",{allowed:authorized}),"aryanzz");
assert.equal(selectChatProvider(env,"auto","buat soal aljabar",{allowed:["aryanzz","gemini"]}),"gemini",
 "Free accounts do not use OpenAI without entitlement");
const short=aryanzzSelfKnowledge("Jelaskan fungsi dan manfaat model ARYANZZ");
assert.ok(short.length<1900);
assert.match(short,/Jika pengguna bertanya tentang kemampuan, jelaskan fitur publik/i);
assert.match(short,/Identitas publik yang boleh disebut hanyalah Shiro ARYANZZ/i);
assert.ok(!short.includes("Mesin utama konfigurasi"));
const full=aryanzzSelfKnowledge("Daftar semua model ARYANZZ");
assert.ok(full.length>short.length);
assert.ok(!full.includes("@cf/"),"Never inject private engine ID into product explanation");
const ctx={window:{}};
runInNewContext(read("public/ai-rich-text.js"),ctx);
const rich=ctx.window.ARYANZZRichText;
assert.equal(rich.mathText(slash+"frac{8}{2}"),"8⁄2");
assert.equal(rich.mathText(slash+"frac{"+slash+"frac{1}{2}}{3}"),"(1⁄2)⁄(3)");
const cases=rich.mathText(slash+"begin{cases}\n2x+3y=13 "+slash+slash+"\n5x-y=7\n"+slash+"end{cases}");
assert.match(cases,/⎧/);assert.match(cases,/⎩/);
assert.ok(cases.includes("2x+3y=13")&&cases.includes("5x-y=7"));
assert.ok(!cases.includes(slash+"begin")&&!cases.includes(slash+slash),
 "Cases and alignment markers must not be shown as raw LaTeX");
const aligned=rich.mathText(slash+"begin{aligned}2x=15-7 "+slash+slash+" 2x=8 "+slash+slash+" x=4"+slash+"end{aligned}");
assert.ok(aligned.includes("2x=15-7\n")&&aligned.includes("x=4"));
assert.ok(!aligned.includes(slash+slash)&&!aligned.includes(slash+"begin"));
const mathSource=read("public/ai-rich-text.js");
assert.ok(mathSource.includes("ary-ai-rich-divider"),"Markdown separators should be drawn as an HR rule");
const studio=read("src/ai-studio.js");
assert.ok(studio.includes("verifyDisplayedSPLDV(result.text)"),"SPLDV output must be checked before publishing");
assert.ok(studio.includes("educationalGuidance(text)"),"Learning subjects must use domain-aware instruction");
console.log("PASS study routing, concepts, PAI evidence rules, verified SPLDV, safe math cases/alignment and model descriptions");

assert.match(domainTaskGuidance("Analisis interaksi obat dan biaya bisnis farmasi"),/KESEHATAN/);
assert.match(domainTaskGuidance("Analisis interaksi obat dan biaya bisnis farmasi"),/KEUANGAN/);
assert.match(domainTaskGuidance("Tulis penelitian hukum kontrak"),/HUKUM/);
assert.match(domainTaskGuidance("Tulis penelitian hukum kontrak"),/RISET/);
assert.match(domainTaskGuidance("Buat naskah cerita"),/KREATIF/);
assert.equal(requiresCarefulReview("Apa kabar?"),false);
assert.equal(requiresCarefulReview("Periksa dosis obat"),true);
assert.equal(requiresCarefulReview("Audit keamanan server"),true);
console.log("PASS multi-domain guidance and high-stakes review routing");

const longRules="Instruksi awal. "+"a".repeat(6500)+" Panduan bidang terbaru wajib dipertahankan.";
const manyTurns=Array.from({length:30},(_,i)=>({role:i%2===0?"user":"assistant",content:"Pesan "+i}));
manyTurns.push({role:"user",content:"Tugas terbaru"});
const clean=cleanedMessages(manyTurns,longRules);
assert.equal(clean.length,18);
assert.equal(clean[0].role,"system");
assert.equal(clean[0].content,longRules);
assert.equal(clean.at(-1).content,"Tugas terbaru");
assert.equal(cleanedMessages([{role:"system",content:"untrusted old rule"},{role:"user",content:"Actual request"}],"Trusted rules")[0].content,"Trusted rules");
console.log("PASS system and current task retention in long external-model conversations");

const previousCode=[{role:"assistant",content:"Kode sebelumnya"},{role:"user",content:"Lanjutkan lagi"},{role:"user",content:"Buat game JavaScript dengan sistem skor"}];
assert.match(contextualTaskText("lanjutkan progress diatas",previousCode),/game JavaScript/);
assert.match(contextualTaskText("buat lebih bagus",previousCode),/game JavaScript/);
assert.equal(contextualTaskText("Jelaskan kesehatan mata",previousCode),"Jelaskan kesehatan mata");
assert.equal(contextualTaskText("Buat gambar gunung",previousCode),"Buat gambar gunung");
assert.equal(contextualTaskText("Lanjutkan",[]),"Lanjutkan");
console.log("PASS current task inheritance and explicit topic change isolation");

// Follow-up phrasing should inherit the active task even when users write naturally.
const websiteHistory=[
 {role:"assistant",content:"Website HTML/CSS/JS sebelumnya sudah dibuat."},
 {role:"user",content:"Buat website toko buku dengan katalog dan keranjang."}
];
assert.match(contextualTaskText("ubah bagian tadi agar lebih rapi",websiteHistory),/Buat website toko buku/);
assert.match(contextualTaskText("bisa tambahkan animasi ke website itu?",websiteHistory),/Buat website toko buku/);
assert.match(contextualTaskText("kenapa hasilnya beda?",websiteHistory),/Buat website toko buku/);
assert.match(contextualTaskText("lanjutkan progress yg sblmnya",websiteHistory),/Buat website toko buku/);
assert.match(contextualTaskText("rapihin dulu",websiteHistory),/Buat website toko buku/);
assert.match(contextualTaskText("yang gambar pertama",websiteHistory),/Buat website toko buku/);
assert.equal(contextualTaskText("Sekarang jelaskan kesehatan mata",websiteHistory),"Sekarang jelaskan kesehatan mata",
 "An explicit topic change must not inherit the previous website task.");
assert.equal(contextualTaskText("Apa itu AI?",websiteHistory),"Apa itu AI?",
 "A standalone definition question must remain a new topic.");
assert.equal(contextualTaskText("buat gambar gunung",websiteHistory),"buat gambar gunung");
assert.equal(contextualTaskText("lanjutkan",[]),"lanjutkan");
assert.equal(contextualTaskText("ubah bagian tadi",[
 {role:"user",content:"iya"},
 {role:"user",content:"lanjutkan"}
]),"ubah bagian tadi","Acknowledgements and unresolved follow-ups must not become false task anchors.");
console.log("PASS natural-language conversational follow-ups, referential edits and explicit topic changes");


for(const [q,level] of [["Matematika kelas 4 SD","primary"],["IPA SMP kelas 8","lower-secondary"],["Fisika kelas 12 SMA","upper-secondary"],["Teknik mesin SMK","vocational"],["Jurusan D3 teknik elektro","vocational"],["S1 teknik informatika","undergraduate"],["Tesis S2 farmasi","graduate"],["Disertasi S3","doctoral"],["SOP operator industri","professional"]]){assert.equal(learningLevel(q),level);assert.ok(learningDepthGuidance(q).length>100);}
assert.equal(learningLevel("Vitamin D3"),"adaptive");
console.log("PASS adaptive learning depth across academic and vocational levels");


import {scanTajwidText,tajwidContext} from "../src/ai-tajwid-text.js";
for(const [question,subject] of [
 ["Jelaskan tajdwid nun sukun","tajwid"],["Agama Kristen tentang Alkitab","kristen"],
 ["Agama Katolik tentang sakramen","katolik"],["Agama Hindu tentang Veda","hindu"],
 ["Agama Buddha tentang Tripitaka","buddha"],["Agama Khonghucu tentang Sishu","khonghucu"],
 ["Perbandingan agama","agama"],["Teknik sipil semester 2","teknik"],
 ["Manajemen pemasaran","bisnis"],["Farmakokinetika S2","kesehatan"],
 ["Metodologi penelitian disertasi S3","riset"],["Agronomi dan pertanian","agro"],
 ["Asesmen pembelajaran","pendidikan"],["Bahasa Jepang kelas 10","bahasa"]
]){assert.equal(schoolSubject(question),subject,question);assert.ok(educationalGuidance(question).length>100,question);}
for(const [sample,rule] of [
 ["مِنْ هَادٍ","Izhar halqi"],["مِنْ بَعْدِ","Iqlab"],["مِنْ شَرِّ","Ikhfa haqiqi"],
 ["مِنْ يَقُولُ","Idgham bighunnah"],["مِنْ رَبِّ","Idgham bilaghunnah"],
 ["هُمْ بِهِ","Ikhfa syafawi"],["هُمْ مَعَ","Idgham mimi"],["هُمْ فِيهَا","Izhar syafawi"],
 ["إِنَّ","Ghunnah musyaddadah"]
]){assert.ok(scanTajwidText(sample).findings.some(x=>x.rule===rule),rule);}
assert.equal(scanTajwidText("من بعد").findings.length,0);
assert.equal(scanTajwidText("مِنْ، بَعْدِ").findings.length,0);
assert.match(tajwidContext("Cek tajwid مِنْ بَعْدِ"),/Iqlab/);
assert.match(tajwidContext("Cek tajwid مِنْ بَعْدِ"),/bukan penilaian bacaan lengkap/);
console.log("PASS expanded school and university subjects, religious routing and explicit Arabic tajwid patterns");


for(const [q,s] of [["Perbandingan agama Islam dan Kristen","agama"],["Astronomi dasar","ipa"],["Hukum internasional","hukum"],["Hubungan internasional","ips"],["Machine learning","informatika"],["Ilmu tafsir","pai"]]) {
 assert.equal(schoolSubject(q),s,q);
 assert.ok(educationalGuidance(q).length>100,q);
}
for(const q of ["Farmakokinetika S2","Teknik sipil","Hukum internasional","Desain penelitian"])assert.equal(requiresCarefulReview(q),true,q);
console.log("PASS additional science, law, international studies, computer science and comparative religion review routing");
