import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const source = read("public/workspace-tools.js");
const css = read("public/workspace-tools.css");
const html = read("public/index.html");
const catalog = source.split("const sections=[")[1].split("const toolbox=")[0];
const groups = [...catalog.matchAll(/^ \["([^"]+)",\[/gm)].map(([, group]) => group);
assert.deepEqual(groups, ["Gambar", "Video", "PDF", "Sekolah", "Guru", "Serbaguna", "Motion", "Ebook", "Khusus"]);
const slugs = [...catalog.matchAll(/\["([a-z0-9-]+)","[^"]+"\]/g)].map(([, slug]) => slug);
assert.equal(slugs.length, 102);
assert.equal(new Set(slugs).size, 102);
assert.ok(["kompres-gambar", "video-ke-mp3", "gabung-pdf", "nomor-halaman", "rekap-nilai", "cv", "dieline"].every(x => slugs.includes(x)));
for (const [, panel] of source.matchAll(/native[\s\S]*?\[data-panel="([^"]+)"\]/g)) {
  assert.ok(html.includes('data-panel="' + panel + '"'), "Local tool routing remains backed by an existing panel");
}
assert.match(source, /https:\/\/avesastudio\.dev\/alat\//);
assert.match(source, /link\.rel="noopener noreferrer"/);
assert.match(source, /original\.click\(\)/);
assert.doesNotMatch(source.split("/* Independently rendered")[1], /createElement\(["']iframe|\bfetch\s*\(|innerHTML\s*=/);
assert.match(css, /max-width:540px/);
console.log("PASS Avesa directory: 102 unique entries, nine sections, fixed external origin and existing local routing");
