import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { webcrypto } from "node:crypto";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const source = read("public/workspace-tools.js");
const css = read("public/workspace-tools.css");
const html = read("public/index.html");
const catalog = source.split("const sections=[")[1].split("const imgTypes=")[0];
const groups = [...catalog.matchAll(/^ \["([^"]+)",\[/gm)].map(([, group]) => group);
assert.deepEqual(groups, ["Gambar", "Video", "PDF", "Sekolah", "Guru", "Serbaguna", "Motion", "Ebook", "Khusus"]);
const slugs = [...catalog.matchAll(/\["([a-z0-9-]+)","[^"]+"\]/g)].map(([, slug]) => slug);
assert.equal(slugs.length, 102);
assert.equal(new Set(slugs).size, 102);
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
const local = runInNewContext(calculatorSource + "\nlocalTools", {crypto:webcrypto});
assert.equal(Object.keys(local).length, 10);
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
const assigned = local["pengacak-kelompok"].run(["Ali\nFani\nRani", "2"]);
assert.ok(["Ali", "Fani", "Rani"].every(name => assigned.includes(name)));
console.log("PASS Avesa directory: 102 unique entries, nine sections, no external links and ten working local tools");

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
