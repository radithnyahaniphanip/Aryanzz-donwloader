const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
// Execute the pinned browser-compatible bundles as CommonJS in the test only.
function loadBundle(relative) {
  const module = { exports: {} };
  const source = fs.readFileSync(path.join(__dirname, relative), "utf8");
  new Function("module", "exports", source)(module, module.exports);
  return module.exports;
}
const engine = loadBundle("../public/ary-native-pdf-tools.js");
const lib = loadBundle("../public/vendor/ary-native-pdf/pdf-lib-1.17.1.min.js");

(async () => {
  const source = await lib.PDFDocument.create();
  [101, 202, 303].forEach(width => source.addPage([width, 400]));
  source.getPage(0).setRotation(lib.degrees(90));
  const other = await lib.PDFDocument.create();
  other.addPage([404, 400]);
  const one = new Blob([await source.save()], { type: "application/pdf" });
  const two = new Blob([await other.save()], { type: "application/pdf" });
  const unpack = async outputs => Promise.all(outputs.map(x => lib.PDFDocument.load(x.bytes)));
  const widths = docs => docs.map(d => d.getPages().map(p => p.getWidth()));
  const go = (op, files = [one], options = {}) => engine.process(op, files, options, lib);
  assert.deepEqual(widths(await unpack(await go("gabung-pdf", [two, one]))), [[404, 101, 202, 303]]);
  assert.deepEqual(widths(await unpack(await go("pisah-pdf", [one], { pages: "3-2;1" }))), [[303, 202], [101]]);
  assert.deepEqual(widths(await unpack(await go("pisah-pdf"))), [[101], [202], [303]]);
  assert.deepEqual(widths(await unpack(await go("ekstrak-halaman", [one], { pages: "3,1" }))), [[303, 101]]);
  assert.deepEqual(widths(await unpack(await go("susun-halaman", [one], { pages: "2,3,1" }))), [[202, 303, 101]]);
  assert.deepEqual(widths(await unpack(await go("hapus-halaman", [one], { pages: "2" }))), [[101, 303]]);
  const [rotated] = await unpack(await go("putar-pdf", [one], { pages: "1,3", angle: 90 }));
  assert.deepEqual(rotated.getPages().map(p => p.getRotation().angle), [180, 0, 90]);
  await assert.rejects(go("susun-halaman", [one], { pages: "2,3" }), /seluruh 3 halaman/);
  await assert.rejects(go("hapus-halaman", [one], { pages: "1-3" }), /setidaknya satu/);
  await assert.rejects(go("ekstrak-halaman", [one], { pages: "1,1" }), /berulang/);
  await assert.rejects(go("ekstrak-halaman", [one], { pages: "4" }), /antara 1 dan 3/);
  await assert.rejects(go("gabung-pdf"), /2 sampai 12/);
  const bad = { size: 1, arrayBuffer: async () => new Uint8Array([0]).buffer };
  await assert.rejects(go("putar-pdf", [bad], { angle: 90 }), /bukan PDF/);
  const fakeEncrypted = { PDFDocument: { load: async () => { const e = new Error("encrypted PDF"); e.name = "EncryptedPDFError"; throw e; } } };
  await assert.rejects(engine.process("putar-pdf", [one], { angle: 90 }, fakeEncrypted), /terkunci/);
  const implementation = fs.readFileSync(path.join(__dirname, "../public/ary-native-pdf-tools.js"), "utf8");
  assert.doesNotMatch(implementation, /fetch\(|XMLHttpRequest|https:\/\/|ignoreEncryption\s*:/);
  console.log("PASS: six offline PDF operations, reversed ranges, output content/order, limits and locked PDF rejection.");
})().catch(error => { console.error(error); process.exitCode = 1; });
