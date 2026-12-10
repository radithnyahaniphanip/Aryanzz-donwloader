/* Offline Aryanzz passport photo maker. No file uploads. */
(function (g) {
  "use strict";
  const PRESETS = Object.freeze({ "2x3": [2, 3], "3x4": [3, 4], "4x6": [4, 6] });
  const DPI = 300, MAX_BYTES = 10 * 1024 * 1024, MAX_PIXELS = 16000000;
  const px = cm => Math.round(cm * DPI / 2.54);
  const pt = cm => cm * 72 / 2.54;
  let loadingPdf;
  function pdfLib() {
    if (g.PDFLib?.PDFDocument) return Promise.resolve(g.PDFLib);
    if (!loadingPdf) loadingPdf = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "/vendor/ary-native-pdf/pdf-lib-1.17.1.min.js";
      script.onload = () => g.PDFLib?.PDFDocument ? resolve(g.PDFLib) : reject(new Error("Mesin PDF belum siap."));
      script.onerror = () => { script.remove(); reject(new Error("Mesin PDF belum termuat. Coba lagi.")); };
      document.head.append(script);
    }).catch(error => { loadingPdf = undefined; throw error; });
    return loadingPdf;
  }
  function inspect(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (bytes.length > 33 && [137,80,78,71,13,10,26,10].every((b, i) => bytes[i] === b) &&
        view.getUint32(8) === 13 && view.getUint32(12) === 0x49484452)
      return ["image/png", view.getUint32(16), view.getUint32(20)];
    if (bytes[0] === 255 && bytes[1] === 216) {
      for (let i = 2; i + 4 < bytes.length;) {
        if (bytes[i++] !== 255) break;
        while (bytes[i] === 255) i++;
        const m = bytes[i++];
        if (m === 0xda || m === 0xd9 || i + 2 > bytes.length) break;
        const len = view.getUint16(i);
        if (len < 2 || i + len > bytes.length) break;
        if ([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(m) && len >= 8)
          return ["image/jpeg", view.getUint16(i + 5), view.getUint16(i + 3)];
        i += len;
      }
    }
    throw new Error("Pilih berkas JPEG atau PNG yang dapat dibaca.");
  }
  function crop(imageWidth, imageHeight, width, height, focusX, focusY) {
    const sw = Math.min(imageWidth, imageHeight * width / height);
    const sh = Math.min(imageHeight, imageWidth * height / width);
    return [(imageWidth - sw) * focusX / 100, (imageHeight - sh) * focusY / 100, sw, sh];
  }
  function crc32(bytes) {
    let c = 0xffffffff;
    for (const b of bytes) {
      c ^= b;
      for (let i = 0; i < 8; i++) c = c >>> 1 ^ (c & 1 ? 0xedb88320 : 0);
    }
    return (c ^ 0xffffffff) >>> 0;
  }
  function density(blobType, bytes) {
    if (blobType === "image/jpeg") {
      // Strip any browser-generated JFIF density and replace it with exact 300 dpi.
      const jfif = [255,224,0,16,74,70,73,70,0,1,1,1,1,44,1,44,0,0];
      const existing = bytes[2] === 255 && bytes[3] === 224 && bytes[4] === 0 &&
        [74,70,73,70,0].every((b, i) => bytes[6 + i] === b);
      return new Blob([bytes.slice(0, 2), Uint8Array.from(jfif), bytes.slice(existing ? 4 + bytes[5] : 2)], { type: blobType });
    }
    // Insert pHYs immediately after IHDR and omit any browser-generated pHYs.
    const part = new Uint8Array(21), view = new DataView(part.buffer);
    const perMetre = Math.round(DPI / .0254);
    view.setUint32(0, 9); view.setUint32(4, 0x70485973);
    view.setUint32(8, perMetre); view.setUint32(12, perMetre);
    part[16] = 1; view.setUint32(17, crc32(part.subarray(4, 17)));
    const source = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const chunks = [bytes.slice(0, 33), part];
    for (let i = 33; i + 12 <= bytes.length;) {
      const end = i + source.getUint32(i) + 12;
      if (end > bytes.length) throw new Error("Hasil PNG tidak dapat dibaca.");
      if (source.getUint32(i + 4) !== 0x70485973) chunks.push(bytes.slice(i, end));
      i = end;
    }
    return new Blob(chunks, { type: blobType });
  }
  async function sheet(jpeg, cm, provided) {
    const lib = provided || await pdfLib(), doc = await lib.PDFDocument.create();
    const page = doc.addPage(lib.PageSizes.A4), picture = await doc.embedJpg(await jpeg.arrayBuffer());
    const [w, h] = cm.map(pt), margin = pt(1), gap = pt(.5);
    const cols = Math.floor((page.getWidth() - 2 * margin + gap) / (w + gap));
    const rows = Math.floor((page.getHeight() - 2 * margin + gap) / (h + gap));
    const left = (page.getWidth() - cols * w - (cols - 1) * gap) / 2;
    const top = page.getHeight() - (page.getHeight() - rows * h - (rows - 1) * gap) / 2;
    for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++)
      page.drawImage(picture, { x: left + col * (w + gap), y: top - h - row * (h + gap), width: w, height: h });
    return new Blob([await doc.save()], { type: "application/pdf" });
  }
  function mount(container, slug) {
    if (slug !== "pas-foto") throw new Error("Alat tidak tersedia.");
    const el = (tag, text) => { const n = document.createElement(tag); if (text) n.textContent = text; return n; };
    const form = el("form"), title = el("h4", "Pas foto siap cetak");
    const note = el("p", "Pilih foto lokal JPEG/PNG. Geser fokus untuk memotong. Cetak PDF A4 dengan skala 100% tanpa “Sesuaikan halaman”. Tidak ada unggahan.");
    const photoLabel = el("label", "Foto JPEG atau PNG"), file = el("input");
    file.type = "file"; file.accept = "image/jpeg,image/png,.jpg,.jpeg,.png"; file.className = "field";
    photoLabel.append(file);
    const presetLabel = el("label", "Ukuran pas foto"), preset = el("select");
    preset.className = "field";
    for (const [key, [w, h]] of Object.entries(PRESETS)) {
      const o = el("option", w + " × " + h + " cm"); o.value = key; preset.append(o);
    }
    preset.value = "3x4"; presetLabel.append(preset);
    function slider(name) {
      const label = el("label", name), control = el("input");
      control.type = "range"; control.setAttribute("aria-label", name); control.className = "field"; control.min = "0"; control.max = "100"; control.value = "50";
      label.append(control); return [label, control];
    }
    const [xLabel, x] = slider("Fokus kiri–kanan"), [yLabel, y] = slider("Fokus atas–bawah");
    const preview = el("canvas");
    preview.hidden = true;
    preview.setAttribute("aria-label", "Pratinjau pas foto");
    Object.assign(preview.style, { display: "block", width: "auto", maxWidth: "100%", maxHeight: "250px", objectFit: "contain" });
    const actions = el("div"), status = el("p"), out = el("div");
    status.setAttribute("role", "status");
    function button(label) { const b = el("button", label); b.className = "tag"; b.type = "button"; return b; }
    const center = button("Tengahkan");
    const variants = [["image/jpeg", "JPG"], ["image/png", "PNG"], ["application/pdf", "PDF A4"]]
      .map(([mime, label]) => [mime, button("Buat " + label)]);
    let image, url, seq = 0, revision = 0, disposed = false, busy = false;
    function clearOutput() {
      if (url) URL.revokeObjectURL(url);
      url = undefined; out.replaceChildren();
    }
    function sync() {
      center.disabled = x.disabled = y.disabled = !image || busy;
      for (const [, b] of variants) b.disabled = !image || busy;
    }
    function draw() {
      revision++; clearOutput(); sync();
      if (!image) { preview.hidden = true; preview.style.display = "none"; return; }
      preview.hidden = false; preview.style.display = "block";
      const [w, h] = PRESETS[preset.value];
      preview.width = px(w); preview.height = px(h);
      const ctx = preview.getContext("2d");
      const source = crop(image.width, image.height, w, h, Number(x.value), Number(y.value));
      ctx.drawImage(image, ...source, 0, 0, preview.width, preview.height);
      status.textContent = w + " × " + h + " cm · " + preview.width + " × " + preview.height + " piksel pada 300 dpi";
    }
    file.addEventListener("change", async () => {
      const own = ++seq; image?.close(); image = undefined; draw();
      const selected = file.files[0];
      if (!selected) { status.textContent = ""; return; }
      status.textContent = "Membaca foto…";
      try {
        if (selected.size < 1 || selected.size > MAX_BYTES) throw new Error("Ukuran foto maksimal 10 MB.");
        const [mime, width, height] = inspect(new Uint8Array(await selected.arrayBuffer()));
        if (width < 1 || height < 1 || width * height > MAX_PIXELS)
          throw new Error("Foto harus berukuran paling besar 16 megapiksel.");
        const bitmap = await createImageBitmap(selected.slice(0, selected.size, mime), { imageOrientation: "from-image" });
        if (disposed || own !== seq) { bitmap.close(); return; }
        image = bitmap; x.value = y.value = "50"; draw();
      } catch (error) { if (!disposed && own === seq) status.textContent = error?.message || "Foto gagal dibaca."; }
    });
    preset.addEventListener("change", draw); x.addEventListener("input", draw); y.addEventListener("input", draw);
    center.addEventListener("click", () => { x.value = y.value = "50"; draw(); });
    for (const [mime, b] of variants) {
      b.addEventListener("click", async () => {
        if (busy || !image) return;
        const own = revision, cm = PRESETS[preset.value], size = preset.value;
        busy = true; clearOutput(); sync(); status.textContent = "Menyiapkan hasil…";
        try {
          const rasterType = mime === "application/pdf" ? "image/jpeg" : mime;
          const canvas = el("canvas"); canvas.width = preview.width; canvas.height = preview.height;
          const ctx = canvas.getContext("2d");
          if (rasterType === "image/jpeg") { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height); }
          ctx.drawImage(preview, 0, 0);
          const raw = await new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Gambar gagal diekspor.")), rasterType, .94));
          const raster = density(rasterType, new Uint8Array(await raw.arrayBuffer()));
          const result = mime === "application/pdf" ? await sheet(raster, cm) : raster;
          if (disposed || own !== revision) return;
          url = URL.createObjectURL(result);
          const extension = mime === "application/pdf" ? "pdf" : mime === "image/png" ? "png" : "jpg";
          const a = el("a", "Unduh " + extension.toUpperCase());
          a.className = "tag"; a.href = url; a.download = "aryanzz-pas-foto-" + size + "." + extension;
          out.append(a); status.textContent = mime === "application/pdf" ? "PDF siap · Cetak 100%, tanpa penyesuaian ukuran." : "Gambar siap · 300 dpi.";
        } catch (error) { if (!disposed && own === revision) status.textContent = error?.message || "Hasil gagal diproses."; }
        finally { busy = false; if (!disposed) sync(); }
      });
      actions.append(b);
    }
    actions.prepend(center);
    form.addEventListener("submit", event => event.preventDefault());
    form.append(title, note, photoLabel, presetLabel, xLabel, yLabel, preview, actions, status, out);
    container.append(form); draw();
    return () => { disposed = true; seq++; revision++; image?.close(); clearOutput(); form.remove(); };
  }
  const api = Object.freeze({ supports: slug => slug === "pas-foto", mount, crop, density, inspect, sheet });
  if (typeof module === "object" && module.exports) module.exports = api;
  else g.ARYNativePassPhoto = api;
})(globalThis);
