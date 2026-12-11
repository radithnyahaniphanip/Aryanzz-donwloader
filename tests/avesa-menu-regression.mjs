import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { webcrypto } from "node:crypto";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const source = read("public/workspace-tools.js");
const css = read("public/workspace-tools.css");
const html = read("public/index.html");
const catalog = source.split("const sections=[")[1].split("const extraTools=")[0];
const groups = [...catalog.matchAll(/^ \["([^"]+)",\[/gm)].map(([, group]) => group);
assert.deepEqual(groups, ["Gambar", "Video", "PDF", "Sekolah", "Guru", "Serbaguna", "Motion", "Ebook", "Khusus"]);
const slugs = [...catalog.matchAll(/\["([a-z0-9-]+)","[^"]+"\]/g)].map(([, slug]) => slug);
assert.equal(slugs.length, 102);
assert.equal(new Set(slugs).size, 102);
const extras = source.split("const extraTools=[")[1].split("];")[0];
const extraSlugs = [...extras.matchAll(/\["([a-z0-9-]+)","[^"]+"\]/g)].map(([, slug]) => slug);
assert.deepEqual(extraSlugs, ["hitung-karakter","format-json","base64-teks","url-encoder","generator-slug","csv-ke-json","generator-password"]);
const sharedEntries = [...slugs, ...extraSlugs];
assert.equal(sharedEntries.length, 109, "All original and additional shared entries remain present");
assert.equal(new Set(sharedEntries).size, 109, "Seven project extras are unique and do not count toward the original 102");

assert.ok(["kompres-gambar", "video-ke-mp3", "gabung-pdf", "nomor-halaman", "rekap-nilai", "cv", "dieline"].every(x => slugs.includes(x)));
for (const [, panel] of source.matchAll(/native[\s\S]*?\[data-panel="([^"]+)"\]/g)) {
  assert.ok(html.includes('data-panel="' + panel + '"'), "Local tool routing remains backed by an existing panel");
}
assert.doesNotMatch(source, /avesastudio\.dev/i);
assert.match(source, /readyOnly\.checked=true/);
assert.match(source, /Belum tersedia/);
assert.match(source, /original\.click\(\)/);
assert.doesNotMatch(source.split("/* Independently implemented Aryanzz tools")[1], /createElement\(["']iframe|\bfetch\s*\(|innerHTML\s*=/);
assert.match(css, /max-width:540px/);
const intField = "function intField(" + source.split("function intField(")[1].split("function canvasFor(")[0];
const calculatorSource = intField + "const rupiahValue=" + source.split("const rupiahValue=")[1].split("const toolbox=")[0];
const local = runInNewContext(calculatorSource + "\nlocalTools", {crypto:webcrypto,TextEncoder,TextDecoder,btoa,atob});
assert.equal(Object.keys(local).length, 20);
const subtitle=local["srt-vtt"];
const srt="1\r\n00:00:01,250 --> 00:00:03,500\r\nHalo dunia\r\nBaris kedua\r\n\r\n2\r\n01:02:03,004 --> 01:02:04,500\r\nSelesai\r\n";
const vtt="WEBVTT\n\n00:00:01.250 --> 00:00:03.500\nHalo dunia\nBaris kedua\n\n01:02:03.004 --> 01:02:04.500\nSelesai\n";
assert.equal(subtitle.run([srt,"SRT ke VTT"]),vtt);
assert.equal(subtitle.run([vtt,"VTT ke SRT"]),srt.replace(/\r\n/g,"\n"));
assert.equal(subtitle.run(["\uFEFFWEBVTT\n\ncue-a\n00:01.000 --> 00:02.000\nHalo","VTT ke SRT"]),"1\n00:00:01,000 --> 00:00:02,000\nHalo\n");
assert.throws(()=>subtitle.run(["WEBVTT\n\nNOTE test\n\n00:01.000 --> 00:02.000\nHalo","VTT ke SRT"]),/Metadata/);
assert.throws(()=>subtitle.run(["WEBVTT\n\n00:01.000 --> 00:02.000 line:20%\nHalo","VTT ke SRT"]),/posisi/);
assert.throws(()=>subtitle.run(["1\n00:00:02,000 --> 00:00:01,000\nHalo","SRT ke VTT"]),/Waktu akhir/);
assert.throws(()=>subtitle.run(["1\n00:60:00,000 --> 00:60:01,000\nHalo","SRT ke VTT"]),/Format waktu/);
assert.throws(()=>subtitle.run(["1\n00:00:01,000 --> 00:00:02,000\n<i>Halo</i>","SRT ke VTT"]),/markup/);
assert.throws(()=>subtitle.run(["","SRT ke VTT"]),/Masukkan subtitle/);
console.log("PASS local subtitle conversion: bidirectional timings, multiline content and invalid-format rejection");
assert.equal(local["format-json"].run(['{"z":1,"a":[true]}',"Rapikan"]),'{\n  "z": 1,\n  "a": [\n    true\n  ]\n}');
assert.equal(local["format-json"].run(['{"z":1,"a":[true]}',"Minifikasi"]),'{"z":1,"a":[true]}');
assert.equal(local["format-json"].run(['{"ok":true}',"Validasi"]),"JSON valid.");
assert.throws(()=>local["format-json"].run(["{bad}","Rapikan"]),/JSON tidak valid/);
const encodedText=local["base64-teks"].run(["Halo 🌍","Teks ke Base64"]);
assert.equal(encodedText,Buffer.from("Halo 🌍","utf8").toString("base64"));
assert.equal(local["base64-teks"].run([encodedText,"Base64 ke teks"]),"Halo 🌍");
assert.throws(()=>local["base64-teks"].run(["%%%","Base64 ke teks"]),/Base64 tidak valid/);
assert.equal(local["url-encoder"].run(["Halo dunia & musik","Encode"]),"Halo%20dunia%20%26%20musik");
assert.equal(local["url-encoder"].run(["Halo%20dunia%20%26%20musik","Decode"]),"Halo dunia & musik");
assert.throws(()=>local["url-encoder"].run(["bad%2","Decode"]),/URL-encoded tidak valid/);
assert.equal(local["hitung-karakter"].run(["Halo dunia\n🎵"]),"Karakter Unicode: 12 · Kata: 2 · Baris: 2 · UTF-8: 15 byte");
assert.equal(local["generator-slug"].run(["  Halo, Dunia!  "]),"halo-dunia");
assert.equal(local["generator-slug"].run(["Kelas 12 / IPA"]),"kelas-12-ipa");
assert.throws(()=>local["generator-slug"].run(["---"]),/huruf atau angka/);
const csvResult=JSON.parse(local["csv-ke-json"].run(['Nama,Catatan,Nilai\n"Ari","Suka, musik",90\n"Bela","Dia bilang ""hai""",85']));
assert.deepEqual(csvResult,[{Nama:"Ari",Catatan:"Suka, musik",Nilai:"90"},{Nama:"Bela",Catatan:'Dia bilang "hai"',Nilai:"85"}]);
assert.throws(()=>local["csv-ke-json"].run(["Nama,Nama\nAri,Bela"]),/tidak boleh berulang/);
assert.throws(()=>local["csv-ke-json"].run(["Nama,Nilai\nAri"]),/seharusnya 2/);
const generatedPassword=local["generator-password"].run(["20","Huruf, angka & simbol"]);
assert.equal(generatedPassword.length,20);
assert.match(generatedPassword,/[a-z]/);assert.match(generatedPassword,/[A-Z]/);assert.match(generatedPassword,/[2-9]/);
assert.ok(generatedPassword.split("").some(character=>"!@#$%^&*()-_=+[]{}:,.?".includes(character)));
assert.throws(()=>local["generator-password"].run(["7","Huruf & angka"]),/8 dan 64/);
assert.equal(local["terbilang"].run(["-2011"]), "minus dua ribu sebelas");
assert.equal(local["terbilang"].run(["2000001000001"]), "dua triliun satu juta satu");
assert.match(local["kalkulator-diskon"].run(["100000", "20"]), /Bayar: Rp\s*80\.000/);
assert.match(local["kalkulator-ppn"].run(["110000", "10", "Sudah termasuk PPN"]), /Dasar: Rp\s*100\.000/);
assert.match(local["kalkulator-margin"].run(["80000", "100000"]), /Margin: 20%/);
assert.throws(() => local["kalkulator-diskon"].run(["10", "101"]), /0% dan 100%/);
assert.equal(local["konverter-satuan"].run(["32", "°F", "°C"]), "32 °F = 0 °C");
assert.equal(local["konverter-satuan"].run(["1", "KiB", "B"]), "1 KiB = 1.024 B");
assert.throws(() => local["konverter-satuan"].run(["1", "kg", "m"]), /jenis yang sama/);
assert.equal(local["bandingkan-teks"].run(["sama\nlama", "sama\nbaru"]), "  sama\n− lama\n+ baru");
assert.equal(local["rekap-kehadiran"].run(["Ali;8;1;0;1"]), "Ali: 8/10 hadir (80%)");
assert.equal(local["rekap-nilai"].run(["S01;80,5;89,5\nS02;60;-\nS03;-","75"]), "Rata-rata kelas: 72,5 · Tuntas: 1/2\nS01: 85 (tuntas)\nS02: 60 (belum tuntas) · 1 nilai kosong\nS03: belum dinilai · 1 nilai kosong");
assert.equal(local["rekap-nilai"].run(["S01;0","0"]), "Rata-rata kelas: 0 · Tuntas: 1/1\nS01: 0 (tuntas)");
assert.match(local["rekap-nilai"].run(["S01;-","75"]), /^Belum ada nilai/);
assert.match(local["rekap-nilai"].run(["S01;0,1;0,2","0,15"]), /0,15 \(tuntas\)/);
assert.throws(()=>local["rekap-nilai"].run(["S01;81\ns01;90","75"]), /Baris 2/);
for(const invalid of ["NaN","101","-2","1e2",""])assert.throws(()=>local["rekap-nilai"].run(["S01;"+invalid,"75"]), /Baris 1/);
assert.throws(()=>local["rekap-nilai"].run(["S01;81","-1"]), /ketuntasan/);
const analysis=local["analisis-soal"].run(["A B E","A - E\r\nABE\rBBD"]);
assert.match(analysis, /^3 peserta · 3 soal/);
assert.match(analysis, /1\. Kunci A · Benar 2\/3 \(66,67%\) · A: 2 · B: 1/);
assert.match(analysis, /2\. Kunci B · Benar 2\/3 \(66,67%\).*Kosong: 1/);
assert.match(analysis, /3\. Kunci E · Benar 2\/3 \(66,67%\).*D: 1 · E: 2/);
assert.throws(()=>local["analisis-soal"].run(["ABC","A-\nABC"]), /Baris jawaban 1/);
assert.throws(()=>local["analisis-soal"].run(["AF","AA"]), /kunci jawaban/);
assert.throws(()=>local["analisis-soal"].run(["A".repeat(61),"A"]), /1–60/);
assert.equal(local["kalkulator-cicilan"].run(["1200000","0","12"]).replace(/\s/g,""), "Perkiraanperbulan:Rp100.000Totalbunga:Rp0Totalpembayaran:Rp1.200.000");
assert.match(local["kalkulator-cicilan"].run(["1000000","12","12"]), /Perkiraan per bulan: Rp\s*88\.848,79/);
assert.match(local["kalkulator-cicilan"].run(["1000000","12","1"]), /Total pembayaran: Rp\s*1\.010\.000/);
assert.match(local["kalkulator-cicilan"].run(["3000000","0.000001","3"]), /Perkiraan per bulan: Rp\s*1\.000\.000/);
assert.throws(()=>local["kalkulator-cicilan"].run(["1000","10","1.5"]), /bulan bulat/);
assert.throws(()=>local["kalkulator-cicilan"].run(["1000","110","6"]), /bunga tahunan/i);
assert.throws(()=>local["kalkulator-cicilan"].run(["0","8","12"]), /lebih dari nol/);
assert.match(local["kalkulator-kreator"].run(["Pendapatan kreator (RPM)","1250","4000"]), /pendapatan kreator: Rp\s*5\.000/);
assert.match(local["kalkulator-kreator"].run(["Biaya iklan (CPM)","2000","5000"]), /biaya iklan: Rp\s*10\.000 \(bukan pendapatan kreator\)/);
assert.match(local["kalkulator-kreator"].run(["Pendapatan kreator (RPM)","0","4000"]), /Rp\s*0$/);
assert.throws(()=>local["kalkulator-kreator"].run(["Biaya iklan (CPM)","17.5","1000"]), /jumlah bulat/);
assert.throws(()=>local["kalkulator-kreator"].run(["lain","1000","1000"]), /Pilih RPM atau CPM/);
const assigned = local["pengacak-kelompok"].run(["Ali\nFani\nRani", "2"]);
assert.ok(["Ali", "Fani", "Rani"].every(name => assigned.includes(name)));
console.log("PASS directory: 102 baseline entries plus seven distinct local extras, nine categories, no external links");

assert.match(source, /Original vector covers for the Menu Alat/);
assert.match(source, /createElementNS\(ns,"svg"\)/);
assert.match(source, /svg\.setAttribute\("viewBox","0 0 200 112"\)/);
assert.match(css, /\.v674-tool-grid\.ary-cover-grid\{[\s\S]*?repeat\(2,minmax\(0,1fr\)\)/);
assert.match(css, /\.tool\.ary-cover-tile:focus-visible/);
console.log("PASS cover gallery: original inline SVG, mobile grid and visible keyboard focus");

assert.match(source, /createImageBitmap\(file\)/);
assert.match(source, /canvas\.toBlob/);
assert.match(source, /URL\.createObjectURL\(result\.blob\)/);
assert.match(source, /blob\.size<=target/);
console.log("PASS local image tool contracts: direct browser file decoding, bounded size and local downloads");

class FixtureElement {
  constructor(tag){this.tag=tag;this.children=[];this.attrs={};this.dataset={};this.events={};this.value="";this.textContent="";}
  append(...items){this.children.push(...items);}
  prepend(...items){this.children.unshift(...items);}
  replaceChildren(...items){this.children=items;}
  setAttribute(key,value){this.attrs[key]=value;}
  addEventListener(key,fn){this.events[key]=fn;}
  focus(){this.focused=true;}
  click(){this.fire("click");}
  fire(key){this.events[key]?.({preventDefault(){}});}
  find(predicate){return predicate(this)?this:this.children.map(node=>node.find(predicate)).find(Boolean);}
  querySelector(selector){return this.find(n=>n.tag===selector);}
}
const root=new FixtureElement("main"), grid=new FixtureElement("grid");
root.append(grid);
root.querySelector=selector=>selector==="#toolGrid"?grid:null;
grid.after=node=>root.append(node);
grid.querySelector=()=>null;
const fixtureDocument={
 getElementById:id=>id==="allTools"?root:null,
 createElement:tag=>new FixtureElement(tag),
 createDocumentFragment:()=>new FixtureElement("fragment"),
};
const catalogScript=source.split("/* Independently implemented Aryanzz tools")[1].split("/* Original vector covers")[0];
runInNewContext(catalogScript.slice(catalogScript.indexOf("*/")+2),{document:fixtureDocument,window:{},crypto:webcrypto,Error});
grid.children[0].click();
const fixtureSearch=root.find(n=>n.attrs["aria-label"]==="Cari di katalog alat");
const totals=root.find(n=>n.className==="ary-directory-status").children[0];
assert.match(totals.textContent, /^\d+ dari 102 alat siap · 7 tambahan$/);
fixtureSearch.value="Rapikan dan validasi JSON";
fixtureSearch.fire("input");
const extraCard=root.find(n=>n.dataset.catalogExtra==="true");
assert.ok(extraCard, "The additional local tool is searchable in the default ready-only view");
assert.equal(extraCard.dataset.catalogGroup,"Serbaguna");
assert.ok(extraCard.find(n=>n.attrs["aria-label"]==="Gunakan di Aryanzz: Rapikan dan validasi JSON"));
assert.match(totals.textContent, /^1 hasil · \d+ dari 102 alat siap · 7 tambahan$/);

function openTeacherTool(title){
 fixtureSearch.value=title;
 fixtureSearch.fire("input");
 const button=root.find(n=>n.attrs["aria-label"]==="Gunakan di Aryanzz: "+title);
 assert.ok(button);
 button.click();
 const panel=root.find(n=>n.className==="ary-catalog-work");
 assert.equal(panel.hidden,false);
 return panel;
}
let teacherPanel=openTeacherTool("Rekap nilai siswa");
teacherPanel.find(n=>n.tag==="textarea").value="S01;78;82\nS02;-";
teacherPanel.find(n=>n.type==="number").value="80";
teacherPanel.find(n=>n.tag==="form").fire("submit");
assert.match(teacherPanel.find(n=>n.attrs.role==="status").textContent,/S01: 80 \(tuntas\)/);
assert.match(teacherPanel.find(n=>n.attrs.role==="status").textContent,/S02: belum dinilai/);
teacherPanel.find(n=>n.textContent==="Tutup alat").click();
assert.equal(teacherPanel.hidden,true);
teacherPanel=openTeacherTool("Analisis butir soal");
teacherPanel.find(n=>n.attrs["aria-label"]?.startsWith("Kunci jawaban")).value="A E";
const answers=teacherPanel.find(n=>n.attrs["aria-label"]?.startsWith("Satu peserta"));
answers.value="AE\nA-";
teacherPanel.find(n=>n.tag==="form").fire("submit");
assert.match(teacherPanel.find(n=>n.attrs.role==="status").textContent,/Kunci E · Benar 1\/2 \(50%\).*Kosong: 1/);
answers.value="AZ";
teacherPanel.find(n=>n.tag==="form").fire("submit");
assert.match(teacherPanel.find(n=>n.attrs.role==="status").textContent,/Baris jawaban 1/);
console.log("PASS school tool entry flows: search, open, calculate, validation and close without network");

function submitCalc(title,selector,values,mode){
  const panel=openTeacherTool(title);
  const form=panel.find(n=>n.tag==="form");
  const fields=form.children.flatMap(label=>label.children.filter(n=>n.type==="number"));
  assert.equal(fields.length,values.length);
  fields.forEach((field,index)=>{field.value=values[index];});
  if(mode)form.find(n=>n.attrs["aria-label"]===selector).value=mode;
  form.fire("submit");
  return panel.find(n=>n.attrs.role==="status").textContent;
}
assert.match(submitCalc("Hitung cicilan dan KPR",null,["1200000","0","12"]), /Rp\s*100\.000/);
assert.match(submitCalc("Hitung cicilan dan KPR",null,["1200000","0","13.5"]), /bulan bulat/);
assert.match(submitCalc("Perkiraan RPM dan CPM YouTube","Jenis perkiraan",["2500","4000"],"Pendapatan kreator (RPM)"), /pendapatan kreator: Rp\s*10\.000/);
assert.match(submitCalc("Perkiraan RPM dan CPM YouTube","Jenis perkiraan",["1200","5000"],"Biaya iklan (CPM)"), /biaya iklan: Rp\s*6\.000/);
console.log("PASS calculator entry flows: fixed installment estimates and separate RPM/CPM calculations");

let scoreBoard=openTeacherTool("Papan skor kuis kelas");
const scoreRoles=()=>scoreBoard.find(n=>n.attrs.role==="status");
const scoreFor=id=>scoreBoard.find(n=>n.attrs["aria-label"]?.startsWith("Skor tim "+id+", "));
const scoreButton=(label)=>scoreBoard.find(n=>n.textContent===label);
const adjust=(verb,id)=>scoreBoard.find(n=>n.tag==="button"&&n.attrs["aria-label"]?.startsWith(verb)&&n.attrs["aria-label"]?.includes("untuk tim "+id+", "));
assert.equal(scoreFor(1).textContent,"0");
assert.equal(scoreFor(2).textContent,"0");
const nameInput=scoreBoard.find(n=>n.attrs["aria-label"]==="Nama tim 1");
nameInput.value="Merah";nameInput.fire("input");
assert.match(adjust("Tambah",1).attrs["aria-label"],/Merah/);
assert.equal(adjust("Kurangi",1).disabled,true);
adjust("Kurangi",1).click();
assert.equal(scoreFor(1).textContent,"0");
const increment=scoreBoard.find(n=>n.attrs["aria-label"]==="Poin per ketukan");
increment.value="5";increment.fire("change");
adjust("Tambah",1).click();
assert.equal(scoreFor(1).textContent,"5");
assert.match(scoreRoles().textContent,/Merah: 5 poin/);
adjust("Tambah",2).click();
adjust("Kurangi",1).click();
assert.equal(scoreFor(1).textContent,"0");
assert.equal(scoreFor(2).textContent,"5");
scoreButton("Urungkan skor").click();
assert.equal(scoreFor(1).textContent,"5");
scoreButton("Nolkan skor").click();
assert.equal(scoreFor(1).textContent,"0");
assert.equal(scoreFor(2).textContent,"0");
scoreButton("Urungkan skor").click();
assert.equal(scoreFor(1).textContent,"5");
assert.equal(scoreFor(2).textContent,"5");
for(let i=0;i<8;i++)scoreButton("Tambah tim").click();
assert.ok(scoreFor(8));
assert.equal(scoreFor(9),undefined);
assert.equal(scoreButton("Tambah tim").disabled,true);
scoreButton("Tutup alat").click();
assert.equal(scoreBoard.hidden,true);
scoreBoard=openTeacherTool("Papan skor kuis kelas");
assert.equal(scoreFor(1).textContent,"0");
assert.equal(scoreBoard.find(n=>n.attrs["aria-label"]==="Nama tim 1").value,"Tim 1");
assert.equal(scoreFor(3),undefined);
console.log("PASS scoreboard catalog workflow: independent named teams, steps, floor, undo, reset, eight-team limit and fresh state after closing");
