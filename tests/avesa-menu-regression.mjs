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
assert.equal(Object.keys(local).length, 8);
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
const assigned = local["pengacak-kelompok"].run(["Ali\nFani\nRani", "2"]);
assert.ok(["Ali", "Fani", "Rani"].every(name => assigned.includes(name)));
console.log("PASS Avesa directory: 102 unique entries, nine sections, no external links and eight working local tools");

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
