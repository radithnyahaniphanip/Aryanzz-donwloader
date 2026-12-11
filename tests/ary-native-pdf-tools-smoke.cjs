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
  const imageFile = value => new Blob([Buffer.from(value, "base64")], { type: "image/jpeg" });
  const firstJpg = imageFile("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAUDBAQEAwUEBAQFBQUGBwwIBwcHBw8LCwkMEQ8SEhEPERETFhwXExQaFRERGCEYGh0dHx8fExciJCIeJBweHx7/2wBDAQUFBQcGBw4ICA4eFBEUHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh7/wAARCAAKABADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDyyiiivzo/ss//2Q==");
  const secondJpg = imageFile("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAUDBAQEAwUEBAQFBQUGBwwIBwcHBw8LCwkMEQ8SEhEPERETFhwXExQaFRERGCEYGh0dHx8fExciJCIeJBweHx7/2wBDAQUFBQcGBw4ICA4eFBEUHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh7/wAARCAAPAAkDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD5hooor+yz50//2Q==");
  const imagePdfs = await go("jpg-ke-pdf", [secondJpg, firstJpg]);
  const [imageDoc] = await unpack(imagePdfs);
  assert.equal(imageDoc.getPageCount(), 2);
  for (const page of imageDoc.getPages()) assert.deepEqual([page.getWidth(), page.getHeight()], lib.PageSizes.A4);
  const imageSizes = imageDoc.getPages().map(page => {
    const objects = page.node.Resources().lookup(lib.PDFName.of("XObject"), lib.PDFDict);
    const stream = objects.lookup(objects.keys()[0], lib.PDFRawStream);
    return [stream.dict.lookup(lib.PDFName.of("Width"), lib.PDFNumber).asNumber(),
      stream.dict.lookup(lib.PDFName.of("Height"), lib.PDFNumber).asNumber()];
  });
  assert.deepEqual(imageSizes, [[9, 15], [16, 10]], "Input image order preserved");
  const added = await go("gabung-pdf", [two, new Blob([imagePdfs[0].bytes])]);
  const numbered = await go("nomor-halaman", [new Blob([added[0].bytes])], { pages: "3,1", start: "7" });
  const [numberedDoc] = await unpack(numbered);
  const textByPage = doc => doc.getPages().map(page => {
    const streams = page.node.Contents();
    if (!(streams instanceof lib.PDFArray)) return [];
    return streams.asArray().flatMap(key => {
      const stream = doc.context.lookup(key);
      if (!(stream instanceof lib.PDFRawStream)) return [];
      const body = Buffer.from(lib.decodePDFRawStream(stream).decode()).toString("latin1");
      return [...body.matchAll(/<([0-9A-F]+)> Tj/g)].map(match => Buffer.from(match[1], "hex").toString());
    });
  });
  assert.deepEqual(textByPage(numberedDoc).map(page => page.filter(x => /^[0-9]+$/.test(x))), [["7"], [], ["8"]]);
  await assert.rejects(go("jpg-ke-pdf", [one]), /gambar JPEG/);
  await assert.rejects(go("nomor-halaman", [one], { start: "1.5" }), /bilangan bulat/);
  const [marked] = await unpack(await go("tanda-air", [one], { mark: "DRAF 2026", pages: "1,3" }));
  assert.deepEqual(textByPage(marked), [["DRAF 2026"], [], ["DRAF 2026"]]);
  for (const i of [0, 2]) {
    const state = marked.getPage(i).node.Resources().lookup(lib.PDFName.of("ExtGState"), lib.PDFDict);
    const alpha = state.lookup(state.keys()[0], lib.PDFDict).lookup(lib.PDFName.of("ca"), lib.PDFNumber);
    assert.equal(alpha.asNumber(), .35);
  }
  await assert.rejects(go("tanda-air", [one], { mark: "🎵" }), /huruf Latin/);
  const [cropped] = await unpack(await go("potong-pdf", [one], { left: "12.7", top: "6.35", pages: "1,2" }));
  assert.deepEqual(cropped.getPages().map(p => p.getCropBox()), [
    { x: 18, y: 36, width: 83, height: 364 },
    { x: 36, y: 0, width: 166, height: 382 },
    { x: 0, y: 0, width: 303, height: 400 }
  ]);
  assert.deepEqual(cropped.getPages().map(p => p.getWidth()), [101, 202, 303], "MediaBox preserved");
  await assert.rejects(go("potong-pdf", [one], { left: "1000" }), /terlalu besar/);
  await assert.rejects(go("potong-pdf", [one], { left: "-1" }), /0 sampai 1000/);
  await assert.rejects(go("potong-pdf"), /minimal satu/);
  const formRows = ["Nama lengkap", "[] Saya setuju", ...Array.from({ length: 9 }, (_, i) => "Kolom " + (i + 3))].join("\n");
  const generated = await go("formulir-pdf", [], { formTitle: "Formulir sintetis", formFields: formRows });
  const [formDoc] = await unpack(generated);
  assert.equal(generated[0].name, "aryanzz-formulir.pdf");
  assert.equal(formDoc.getPageCount(), 2);
  assert.deepEqual(formDoc.getPages().map(p => [p.getWidth(), p.getHeight()]), [lib.PageSizes.A4, lib.PageSizes.A4]);
  assert.deepEqual(formDoc.getPages().map(p => p.node.Annots().size()), [10, 1]);
  const acro = formDoc.getForm();
  assert.equal(acro.getFields().length, 11);
  assert.equal(acro.getTextField("field_1").getMaxLength(), 150);
  assert.equal(acro.getTextField("field_1").acroField.dict.lookup(lib.PDFName.of("TU"), lib.PDFHexString).decodeText(), "Nama lengkap");
  acro.getTextField("field_1").setText("Penguji Sintetis");
  acro.getCheckBox("field_2").check();
  const filled = (await unpack([{ bytes: await formDoc.save() }]))[0].getForm();
  assert.equal(filled.getTextField("field_1").getText(), "Penguji Sintetis");
  assert.equal(filled.getCheckBox("field_2").isChecked(), true);
  await assert.rejects(go("formulir-pdf", [], { formFields: "[] " }), /60 karakter/);
  await assert.rejects(go("formulir-pdf", [], { formFields: "🎵" }), /huruf Latin/);
  await assert.rejects(go("formulir-pdf", [], { formFields: "Label\n".repeat(21) }), /1 sampai 20/);
  await assert.rejects(go("formulir-pdf", [one], { formFields: "Nama" }), /tidak memerlukan/);
  const signed = await go("tanda-tangan", [one, secondJpg], {
    signaturePage: "1", signaturePosition: "right", signatureWidth: "45"
  });
  assert.equal(signed[0].name, "aryanzz-tanda-tangan-visual.pdf");
  const [signedDoc] = await unpack(signed);
  const imagesOn = page => {
    const resources = page.node.Resources();
    return resources?.lookupMaybe(lib.PDFName.of("XObject"), lib.PDFDict)?.keys().length || 0;
  };
  assert.deepEqual(signedDoc.getPages().map(imagesOn), [1, 0, 0], "Stamp only goes on selected page");
  assert.equal(signedDoc.getPage(0).getRotation().angle, 90);
  const placement = signedDoc.getPage(0).node.Contents().asArray().map(key => {
    const stream = signedDoc.context.lookup(key);
    return Buffer.from(lib.decodePDFRawStream(stream).decode()).toString("latin1");
  }).join("\n");
  const translate = placement.match(/1 0 0 1 ([\d.]+) ([\d.]+) cm/);
  assert.ok(translate, placement);
  assert.ok(Math.abs(Number(translate[1]) - 90.9) < .001, placement);
  assert.ok(Math.abs(Number(translate[2]) - 369.7) < .001, placement);
  assert.match(placement, /0\.0+\d+ 1 -1 /);
  const pngFixture = new Blob([Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j88sAAAAASUVORK5CYII=", "base64")]);
  const [pngSigned] = await unpack(await go("tanda-tangan", [one, pngFixture], { signaturePage: "2" }));
  assert.deepEqual(pngSigned.getPages().map(imagesOn), [0, 1, 0]);
  assert.equal(pngSigned.catalog.has(lib.PDFName.of("AcroForm")), false, "No fake certificate or signature field");
  await assert.rejects(go("tanda-tangan", [one, firstJpg], { signaturePage: "4" }), /1 sampai 3/);
  await assert.rejects(go("tanda-tangan", [one, one]), /PNG atau JPEG/);
  const oversizedPng = new Uint8Array(await pngFixture.arrayBuffer());
  new DataView(oversizedPng.buffer).setUint32(16, 90000);
  await assert.rejects(go("tanda-tangan", [one, new Blob([oversizedPng])]), /Dimensi gambar/);
  const implementation = fs.readFileSync(path.join(__dirname, "../public/ary-native-pdf-tools.js"), "utf8");
  assert.doesNotMatch(implementation, /fetch\(|XMLHttpRequest|https:\/\/|ignoreEncryption\s*:/);
  // Browser entry-point fixture: create without a file picker, submit, inspect the downloaded Blob, then close.
  const blobs = new Map();
  const node = tag => ({ tag, children: [], events: {}, attributes: {}, dataset: {}, value: "", isConnected: true,
    append(...items) { this.children.push(...items); },
    replaceChildren(...items) { this.children = items; },
    addEventListener(event, fn) { this.events[event] = fn; },
    dispatchEvent(event) { this.events[event.type]?.(event); return true; },
    setAttribute(key, value) { this.attributes[key] = value; },
    prepend(item) { this.children.unshift(item); },
    after(item) { this.afterNode = item; },
    focus() {},
    querySelector(selector) { return flat(this).find(x => selector === "input[type=file]" ? x.type === "file" : selector === ".ary-catalog-ready input" ? x.type === "checkbox" : x.tag === selector); },
    remove() { this.isConnected = false; }
  });
  const flat = el => [el, ...el.children.filter(x => typeof x === "object").flatMap(flat)];
  const root = node("main"), heading = node("header"), grid = node("div");
  root.append(heading, grid);
  root.querySelector = selector => selector === "#toolGrid" ? grid : selector === ".v674-tools-head" ? heading : null;
  const context = require("node:vm").createContext({
    PDFLib: lib, Blob, Uint8Array, Event, document: { createElement: node, createDocumentFragment: () => node("fragment"),
      getElementById: id => id === "allTools" ? root : null,
      head: { append() { assert.fail("Unexpected network dependency"); } } },
    URL: {
      createObjectURL(blob) { const id = "blob:fixture-" + blobs.size; blobs.set(id, blob); return id; },
      revokeObjectURL(id) { blobs.delete(id); }
    }
  });
  require("node:vm").runInContext(implementation, context);
  context.window = context;
  // Mirror the real page: all native readiness modules are registered before
  // the catalogue computes its ready-only count.
  for (const relative of ["../public/ary-native-pass-photo.js", "../public/ary-native-route-motion.js"]) {
    require("node:vm").runInContext(fs.readFileSync(path.join(__dirname, relative), "utf8"), context);
  }
  const catalogModule = fs.readFileSync(path.join(__dirname, "../public/workspace-tools.js"), "utf8")
    .split("/* Independently implemented Aryanzz tools.")[1].split("/* Original vector covers")[0]
    .replace(/^[\s\S]*?\*\//, "");
  require("node:vm").runInContext(catalogModule, context);
  const host = grid.afterNode;
  const switcher = heading.afterNode;
  const catalogButton = flat(switcher).find(x => x.textContent === "Katalog");
  const workspaceButton = flat(switcher).find(x => x.textContent === "Ruang kerja");
  assert.equal(root.dataset.aryaDirectory, "catalog");
  assert.equal(root.dataset.aryaDirectoryEffects, "closed");
  assert.equal(host.hidden, false, "The native catalog is open without the old gateway click");
  assert.equal(catalogButton.attributes["aria-pressed"], "true");
  workspaceButton.events.click();
  assert.equal(root.dataset.aryaDirectory, "workspace");
  assert.equal(host.hidden, false, "Ruang Kerja must keep the shared full directory visible");
  const readyToggle = flat(host).find(x => x.type === "checkbox");
  assert.equal(readyToggle.checked, false, "Ruang Kerja must include pending entries as well as ready tools");
  const workspaceCards = flat(host).filter(x => x.className === "ary-catalog-card");
  assert.equal(workspaceCards.length, 109, "Ruang Kerja must contain all 102 source entries plus 7 extras");
  assert.equal(workspaceCards.filter(x => x.dataset.catalogReady === "true").length, 55, "Only implemented actions are marked ready");
  assert.ok(workspaceCards.some(x => x.dataset.catalogSlug === "rubrik" && x.dataset.catalogReady === "true"), "The local rubric is ready");
  assert.ok(workspaceCards.some(x => !x.dataset.catalogReady && flat(x).some(child => child.textContent === "Belum tersedia")));
  catalogButton.events.click();
  assert.equal(host.hidden, false);
  assert.equal(readyToggle.checked, true, "Katalog mode returns to the ready-only view");
  const search = flat(host).find(x => x.type === "search");
  search.value = "formulir PDF";
  search.events.input();
  const action = flat(host).find(x => x.attributes["aria-label"] === "Proses PDF di Aryanzz: Buat formulir PDF");
  assert.ok(action, "Fillable form is available in ready-only catalog");
  action.events.click();
  assert.ok(!flat(host).some(x => x.type === "file"));
  flat(host).find(x => x.tag === "textarea").value = "Nama lengkap\n[] Saya setuju";
  await flat(host).find(x => x.tag === "form").events.submit({ preventDefault() {} });
  const download = flat(host).find(x => x.download === "aryanzz-formulir.pdf");
  assert.ok(download, "Submit creates local download");
  const downloaded = await lib.PDFDocument.load(await blobs.get(download.href).arrayBuffer());
  assert.equal(downloaded.getForm().getFields().length, 2);
  flat(host).find(x => x.textContent === "Tutup alat").events.click();
  assert.equal(blobs.size, 0);
  search.value = "tanda tangani PDF";
  search.events.input();
  const signAction = flat(host).find(x => x.attributes["aria-label"] === "Proses PDF di Aryanzz: Tanda tangani PDF");
  assert.ok(signAction, "Visual signature is available in ready-only catalog");
  signAction.events.click();
  const [pdfInput, imageInput] = flat(host).filter(x => x.type === "file");
  pdfInput.files = [one]; pdfInput.events.change();
  imageInput.files = [pngFixture]; imageInput.events.change();
  flat(host).find(x => x.tag === "label" && x.textContent === "Nomor halaman").children[0].value = "3";
  await flat(host).find(x => x.tag === "form").events.submit({ preventDefault() {} });
  const signatureDownload = flat(host).find(x => x.download === "aryanzz-tanda-tangan-visual.pdf");
  assert.ok(signatureDownload, flat(host).filter(x => x.attributes.role === "status").map(x => x.textContent).join(" | "));
  const signatureResult = await lib.PDFDocument.load(await blobs.get(signatureDownload.href).arrayBuffer());
  assert.deepEqual(signatureResult.getPages().map(imagesOn), [0, 0, 1]);
  flat(host).find(x => x.textContent === "Tutup alat").events.click();
  assert.equal(blobs.size, 0);
  console.log("PASS: twelve offline PDF operations, JPG A4 order, page numbering, watermark, crop and fillable AcroForm, visual PNG/JPEG signatures, limits and locked PDF rejection.");
})().catch(error => { console.error(error); process.exitCode = 1; });
