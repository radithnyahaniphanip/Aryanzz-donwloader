// Optional real Chromium smoke: PLAYWRIGHT_MODULE=/path/to/playwright CHROMIUM_PATH=/usr/bin/chromium node tests/ary-native-pass-photo-browser.cjs
const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
require("../public/ary-native-pass-photo.js");
const engine = globalThis.ARYNativePassPhoto;
const read = name => fs.readFileSync(path.join(__dirname, "../public", name), "utf8");
const m = { exports: {} };
const libSrc = read("vendor/ary-native-pdf/pdf-lib-1.17.1.min.js");
new Function("module", "exports", libSrc)(m, m.exports);
const lib = m.exports;
const root = "https://pass-photo.test";
const catalog = read("workspace-tools.js");
const jsx = catalog.slice(catalog.indexOf("/* Independently implemented Aryanzz tools."));
const local = new Map([
  ["/", '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><section id="allTools"><div id="toolGrid"></div></section><script src="/ary-native-pass-photo.js"></script><script src="/catalog.js"></script>'],
  ["/ary-native-pass-photo.js", read("ary-native-pass-photo.js")],
  ["/catalog.js", jsx],
  ["/vendor/ary-native-pdf/pdf-lib-1.17.1.min.js", libSrc]
]);
async function readDownload(download) {
  const stream = await download.createReadStream();
  const chunks = []; for await (const chunk of stream) chunks.push(chunk);
  return Buffer.concat(chunks);
}
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium", args: ["--no-sandbox"] });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, acceptDownloads: true });
    page.setDefaultTimeout(7000);
    const requests = [], errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.route("**/*", async route => {
      const req = route.request(), url = new URL(req.url());
      requests.push([req.method(), req.url(), req.postData()]);
      if (url.origin !== root || !local.has(url.pathname) || req.method() !== "GET") return route.abort();
      return route.fulfill({ contentType: url.pathname === "/" ? "text/html; charset=utf-8" : "application/javascript; charset=utf-8", body: local.get(url.pathname) });
    });
    await page.goto(root);
    await page.getByRole("button", { name: /Katalog 102 Alat/i }).click();
    await page.getByRole("searchbox", { name: "Cari di katalog alat" }).fill("Pas Foto");
    const card = page.locator('[data-catalog-slug="pas-foto"]');
    await card.getByRole("button", { name: /Buka alat: Pas foto siap cetak/i }).click();
    assert.equal(await card.getAttribute("data-catalog-ready"), "true");
    const subject = card.locator('[data-cover-part="subject"]');
    const detail = card.locator('[data-cover-part="detail"]');
    await subject.waitFor({ state: "attached" });
    assert.equal(await detail.locator("path").count(), 2, "Portrait crop marks remain visible as artwork.");
    assert.equal(await card.locator(".ary-tool-cover svg text,.ary-tool-cover .ary-cover-chip").count(), 0, "No labels inside the cover.");
    const makeFixture = mime => page.evaluate(type => {
      const canvas = document.createElement("canvas");
      canvas.width = 900; canvas.height = 300;
      const c = canvas.getContext("2d");
      for (const [x, fill] of [[0, "#ff0000"], [300, "#00ff00"], [600, "#0000ff"]]) {
        c.fillStyle = fill; c.fillRect(x, 0, 300, 300);
      }
      return canvas.toDataURL(type, .95).split(",")[1];
    }, mime);
    const file = page.locator('input[type="file"]');
    const [cho] = await Promise.all([page.waitForEvent("filechooser"), file.click()]);
    await cho.setFiles({ name: "synthetic.png", mimeType: "image/png", buffer: Buffer.from(await makeFixture("image/png"), "base64") });
    await page.locator("canvas").waitFor({ state: "visible" });
    const focus = page.locator('input[type="range"]').first();
    assert.equal(await focus.getAttribute("aria-label"), "Fokus kiri–kanan");
    const preset = page.getByLabel("Ukuran pas foto");
    const centerRgb = () => page.locator("canvas").evaluate(c =>
      Array.from(c.getContext("2d").getImageData(c.width / 2, c.height / 2, 1, 1).data.slice(0, 3)));
    assert.deepEqual(await centerRgb(), [0, 255, 0]);
    await focus.press("Home");
    assert.deepEqual(await centerRgb(), [255, 0, 0]);
    await focus.press("End");
    assert.deepEqual(await centerRgb(), [0, 0, 255]);
    async function download(type, label) {
      await page.getByRole("button", { name: "Buat " + label, exact: true }).click();
      const [dl] = await Promise.all([
        page.waitForEvent("download"),
        page.getByRole("link", { name: "Unduh " + type, exact: true }).click()
      ]);
      return readDownload(dl);
    }
    for (const [key, width, height] of [["2x3", 236, 354], ["3x4", 354, 472], ["4x6", 472, 709]]) {
      await preset.selectOption(key);
      for (const [format, type] of [["image/jpeg", "JPG"], ["image/png", "PNG"]]) {
        const bytes = await download(type, type);
        assert.deepEqual(engine.inspect(bytes), [format, width, height]);
        if (type === "JPG") {
          assert.equal(bytes.readUInt8(13), 1);
          assert.equal(bytes.readUInt16BE(14), 300); assert.equal(bytes.readUInt16BE(16), 300);
        } else {
          assert.equal(bytes.toString("ascii", 37, 41), "pHYs");
          assert.equal(bytes.readUInt32BE(41), 11811); assert.equal(bytes.readUInt32BE(45), 11811);
        }
        const actual = await page.evaluate(async ({ base64, format }) => {
          const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
          const image = await createImageBitmap(new Blob([bytes], { type: format }));
          const c = document.createElement("canvas"); c.width = image.width; c.height = image.height;
          const ctx = c.getContext("2d"); ctx.drawImage(image, 0, 0);
          const pixel = [...ctx.getImageData(c.width / 2, c.height / 2, 1, 1).data]; image.close();
          return [c.width, c.height, pixel];
        }, { base64: bytes.toString("base64"), format });
        assert.deepEqual(actual.slice(0, 2), [width, height]);
        assert.ok(actual[2][2] > 240 && actual[2][0] < 10 && actual[2][1] < 10, "Export matches preview crop");
      }
    }
    const pdf = await lib.PDFDocument.load(await download("PDF", "PDF A4"));
    assert.equal(pdf.getPageCount(), 1);
    const sheet = pdf.getPage(0);
    assert.deepEqual([sheet.getWidth(), sheet.getHeight()], lib.PageSizes.A4);
    const content = sheet.node.Contents().asArray().map(ref =>
      Buffer.from(lib.decodePDFRawStream(pdf.context.lookup(ref)).decode()).toString("latin1")).join("\n");
    assert.equal([...content.matchAll(/ Do/g)].length, 16);
    const size = content.split("\n").map(line => line.match(/^([\d.]+) 0 0 ([\d.]+) 0 0 cm$/)).filter(Boolean)
      .find(([, w, h]) => +w > 10 && +h > 10);
    assert.ok(size);
    assert.ok(Math.abs(+size[1] - 4 * 72 / 2.54) < .0001 && Math.abs(+size[2] - 6 * 72 / 2.54) < .0001);
    await file.setInputFiles({ name: "synthetic.jpg", mimeType: "image/jpeg", buffer: Buffer.from(await makeFixture("image/jpeg"), "base64") });
    await page.locator("canvas").waitFor({ state: "visible" });
    assert.ok((await centerRgb())[1] > 240);
    await file.setInputFiles({ name: "fake.png", mimeType: "image/png", buffer: Buffer.from("not a PNG") });
    await page.getByText(/Pilih berkas JPEG atau PNG yang dapat dibaca/).waitFor();
    assert.ok(await page.getByRole("button", { name: "Buat JPG" }).isDisabled());
    assert.deepEqual(errors, []);
    assert.ok(requests.every(([method, url, data]) => method === "GET" && !data && new URL(url).origin === root));
    console.log("PASS: mobile Chromium catalog, chooser, focus, all JPG/PNG presets and 300 dpi metadata, exact A4 sheet, JPEG/PNG input and no uploads.");
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
