const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const m = { exports: {} };
const read = name => fs.readFileSync(path.join(__dirname, "../public", name), "utf8");
new Function("module", "exports", read("vendor/ary-native-pdf/pdf-lib-1.17.1.min.js"))(m, m.exports);
const lib = m.exports;
require("../public/ary-native-pass-photo.js");
const engine = globalThis.ARYNativePassPhoto;
(async () => {
  assert.equal(engine.supports("pas-foto"), true);
  assert.equal(engine.supports("foto-produk"), false);
  assert.deepEqual(engine.crop(900, 300, 3, 4, 100, 50), [675, 0, 225, 300]);
  assert.deepEqual(engine.crop(300, 900, 4, 6, 50, 100), [0, 450, 300, 450]);
  const jpeg = Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAUDBAQEAwUEBAQFBQUGBwwIBwcHBw8LCwkMEQ8SEhEPERETFhwXExQaFRERGCEYGh0dHx8fExciJCIeJBweHx7/2wBDAQUFBQcGBw4ICA4eFBEUHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh7/wAARCAAKABADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDyyiiivzo/ss//2Q==", "base64");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j88sAAAAASUVORK5CYII=", "base64");
  const output = async (type, bytes) => Buffer.from(await engine.density(type, bytes).arrayBuffer());
  const jpg = await output("image/jpeg", jpeg);
  assert.deepEqual(engine.inspect(jpg), ["image/jpeg", 16, 10]);
  assert.equal(jpg.readUInt8(13), 1);
  assert.equal(jpg.readUInt16BE(14), 300); assert.equal(jpg.readUInt16BE(16), 300);
  const ph = await output("image/png", png);
  const ph2 = await output("image/png", ph);
  assert.deepEqual(ph, ph2);
  assert.deepEqual(engine.inspect(ph), ["image/png", 1, 1]);
  assert.equal(ph.toString("ascii", 37, 41), "pHYs");
  assert.equal(ph.readUInt32BE(41), 11811); assert.equal(ph.readUInt32BE(45), 11811);
  assert.throws(() => engine.inspect(Buffer.from("fake PNG")), /JPEG atau PNG/);
  for (const [cm, copies] of [[[2, 3], 56], [[3, 4], 30], [[4, 6], 16]]) {
    const pdf = await engine.sheet(new Blob([jpg]), cm, lib);
    const doc = await lib.PDFDocument.load(await pdf.arrayBuffer());
    assert.equal(doc.getPageCount(), 1);
    const page = doc.getPage(0);
    assert.deepEqual([page.getWidth(), page.getHeight()], lib.PageSizes.A4);
    const content = page.node.Contents().asArray().map(ref =>
      Buffer.from(lib.decodePDFRawStream(doc.context.lookup(ref)).decode()).toString("latin1")).join("\n");
    assert.equal([...content.matchAll(/ Do/g)].length, copies);
    const size = content.split("\n").map(line => line.match(/^([\d.]+) 0 0 ([\d.]+) 0 0 cm$/)).filter(Boolean)
      .find(([, w, h]) => +w > 10 && +h > 10);
    assert.ok(size);
    assert.ok(Math.abs(+size[1] - cm[0] * 72 / 2.54) < .0001 && Math.abs(+size[2] - cm[1] * 72 / 2.54) < .0001);
  }
  assert.doesNotMatch(read("ary-native-pass-photo.js"), /fetch\(|XMLHttpRequest|https:\/\//);
  console.log("PASS: local Pas Foto crop math, 300 dpi metadata and exact physical PDF dimensions for all three sizes.");
})().catch(error => { console.error(error); process.exitCode = 1; });
