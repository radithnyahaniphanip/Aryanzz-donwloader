/* Offline Aryanzz PDF page editor. See vendor/ary-native-pdf/README.md. */
(function (g) {
  "use strict";
  const modes = Object.freeze({
    "jpg-ke-pdf": ["JPG ke PDF", "Pilih hingga 12 gambar JPEG. Geser urutan dengan tombol Naik/Turun; setiap gambar mendapat satu halaman A4."],
    "tanda-tangan": ["Tanda tangan visual PDF", "Tempel gambar tanda tangan milikmu pada satu halaman. Ini hanya cap gambar, bukan tanda tangan digital bersertifikat dan tidak memverifikasi identitas."],
    "formulir-pdf": ["Buat formulir PDF", "Tulis satu label per baris. Awali dengan [] untuk kotak centang, misalnya [] Saya setuju. Hasilnya PDF A4 yang dapat diisi di pembaca PDF."],
    "tanda-air": ["Tanda air PDF", "Tambahkan teks transparan di tengah. Kosongkan rentang untuk menandai semua halaman."],
    "potong-pdf": ["Potong tepi PDF", "Pangkas tepi dengan jarak dalam mm. Isi 0 untuk tepi yang tidak dipotong. Pemotongan tidak menghapus isi tersembunyi."],
    "nomor-halaman": ["Nomori halaman PDF", "Tulis nomor awal. Kosongkan rentang untuk menomori seluruh halaman, di tengah bawah."],
    "gabung-pdf": ["Gabung PDF", "Pilih dua atau lebih PDF, lalu atur urutan berkas."],
    "pisah-pdf": ["Pisah PDF", "Kosongkan rentang untuk memisahkan setiap halaman. Gunakan titik koma untuk beberapa keluaran."],
    "ekstrak-halaman": ["Ekstrak halaman", "Misalnya 1,3-5. Urutan yang ditulis menjadi urutan PDF baru."],
    "susun-halaman": ["Susun ulang halaman", "Tulis seluruh nomor halaman dalam urutan baru, misalnya 3,1,2."],
    "putar-pdf": ["Putar halaman PDF", "Kosongkan rentang untuk memutar semua halaman."],
    "hapus-halaman": ["Hapus halaman PDF", "Pilih nomor halaman yang hendak dibuang, misalnya 1,3-5."]
  });
  const MiB = 1024 * 1024;
  const LIMIT = Object.freeze({ fileBytes: 30 * MiB, totalBytes: 45 * MiB, files: 12, pages: 300, outputs: 50, outputBytes: 100 * MiB });
  let loading;
  function supports(slug) { return Object.prototype.hasOwnProperty.call(modes, slug); }
  function pdfLib() {
    if (g.PDFLib && g.PDFLib.PDFDocument) return Promise.resolve(g.PDFLib);
    if (loading) return loading;
    loading = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "/vendor/ary-native-pdf/pdf-lib-1.17.1.min.js";
      script.onload = () => g.PDFLib?.PDFDocument ? resolve(g.PDFLib) : reject(new Error("Mesin PDF tidak ditemukan."));
      script.onerror = () => { script.remove(); reject(new Error("Mesin PDF belum termuat. Segarkan halaman dan coba lagi.")); };
      document.head.append(script);
    }).catch(error => { loading = undefined; throw error; });
    return loading;
  }
  function all(n) { return Array.from({ length: n }, (_, i) => i); }
  function pageIndices(spec, count) {
    const selected = [];
    const seen = new Set();
    for (const raw of String(spec).trim().split(",")) {
      const match = /^(\d{1,4})(?:\s*-\s*(\d{1,4}))?$/.exec(raw.trim());
      if (!match) throw new Error("Gunakan nomor dan rentang halaman, misalnya 1,3-5.");
      const begin = Number(match[1]), end = Number(match[2] || match[1]);
      if (begin < 1 || begin > count || end < 1 || end > count) throw new Error("Nomor halaman harus antara 1 dan " + count + ".");
      const step = begin <= end ? 1 : -1;
      for (let i = begin; ; i += step) {
        if (seen.has(i)) throw new Error("Nomor halaman tidak boleh berulang dalam satu PDF.");
        seen.add(i);
        selected.push(i - 1);
        if (i === end) break;
      }
    }
    return selected;
  }
  async function process(slug, files, options = {}, provided) {
    if (!supports(slug)) throw new Error("Alat PDF tidak tersedia.");
    if (slug === "formulir-pdf") {
      if (!Array.isArray(files) || files.length) throw new Error("Formulir baru tidak memerlukan berkas.");
      const title = String(options.formTitle ?? "").trim() || "Formulir";
      const input = String(options.formFields ?? "");
      if (input.length > 1300) throw new Error("Gunakan maksimal 20 label formulir.");
      const rows = input.split(/\r?\n/).map(row => row.trim()).filter(Boolean).map(row => {
        const checkbox = row.startsWith("[]");
        return { checkbox, label: checkbox ? row.slice(2).trim() : row };
      });
      if (rows.length < 1 || rows.length > 20) throw new Error("Masukkan 1 sampai 20 label formulir.");
      if ([title, ...rows.map(row => row.label)].some(label => !label || label.length > 60 || /[\x00-\x1f\x7f]/.test(label)))
        throw new Error("Judul dan setiap label harus 1 sampai 60 karakter.");
      const lib = provided || await pdfLib();
      const doc = await lib.PDFDocument.create(), form = doc.getForm();
      const font = await doc.embedFont(lib.StandardFonts.Helvetica);
      const bold = await doc.embedFont(lib.StandardFonts.HelveticaBold);
      try { bold.widthOfTextAtSize(title, 20); rows.forEach(({ label }) => font.widthOfTextAtSize(label, 11)); }
      catch (_) { throw new Error("Gunakan huruf Latin, angka, dan tanda baca umum."); }
      for (let offset = 0; offset < rows.length; offset += 10) {
        const page = doc.addPage(lib.PageSizes.A4);
        const margin = 44, available = page.getWidth() - 2 * margin, top = page.getHeight() - 58;
        page.drawText(title, { x: margin, y: top, font: bold,
          size: Math.min(20, available / bold.widthOfTextAtSize(title, 1)), color: lib.rgb(.1, .14, .23) });
        rows.slice(offset, offset + 10).forEach(({ label, checkbox }, index) => {
          const name = "field_" + (offset + index + 1);
          const y = top - 63 - 62 * index;
          const labelX = margin + (checkbox ? 25 : 0);
          page.drawText(label, { x: labelX, y, font, size: Math.min(11,
            (available - labelX + margin) / font.widthOfTextAtSize(label, 1)) });
          const borderColor = lib.rgb(.35, .43, .54);
          if (checkbox) form.createCheckBox(name).addToPage(page, { x: margin, y: y - 4,
            width: 16, height: 16, borderColor, borderWidth: 1, backgroundColor: lib.rgb(1, 1, 1) });
          else {
            const field = form.createTextField(name);
            field.setMaxLength(150);
            field.addToPage(page, { x: margin, y: y - 28, width: available,
              height: 22, font, borderColor, borderWidth: 1, backgroundColor: lib.rgb(1, 1, 1) });
            field.setFontSize(11);
          }
          // Unlike the visible label, the internal name stays unique and PDF-safe.
          // TU supplies the label to supporting PDF assistive technology.
          form.getField(name).acroField.dict.set(lib.PDFName.of("TU"), lib.PDFHexString.fromText(label));
        });
      }
      form.updateFieldAppearances(font);
      return [{ bytes: await doc.save(), name: "aryanzz-formulir.pdf", pageCount: doc.getPageCount() }];
    }
    const merge = slug === "gabung-pdf", jpeg = slug === "jpg-ke-pdf", signature = slug === "tanda-tangan";
    const minFiles = merge || signature ? 2 : 1, maxFiles = merge || jpeg ? LIMIT.files : signature ? 2 : 1;
    if (!Array.isArray(files) || files.length < minFiles || files.length > maxFiles)
      throw new Error(signature ? "Pilih satu PDF dan satu gambar tanda tangan." : jpeg ? "Pilih 1 sampai 12 gambar JPEG." : merge ? "Pilih 2 sampai 12 berkas PDF." : "Pilih satu berkas PDF.");
    let size = 0;
    for (const file of files) {
      if (!file || typeof file.arrayBuffer !== "function" || !Number.isSafeInteger(file.size) || file.size < 1 || file.size > LIMIT.fileBytes)
        throw new Error("Gunakan berkas yang tidak kosong, maksimal 30 MB per berkas.");
      size += file.size;
    }
    if (size > LIMIT.totalBytes) throw new Error("Total berkas maksimal 45 MB.");
    const lib = provided || await pdfLib();
    if (jpeg) {
      const target = await lib.PDFDocument.create();
      for (const file of files) {
        const data = new Uint8Array(await file.arrayBuffer());
        if (data.length < 4 || data[0] !== 255 || data[1] !== 216 || data[2] !== 255)
          throw new Error("Setiap berkas harus berupa gambar JPEG yang asli.");
        let image;
        try { image = await target.embedJpg(data); }
        catch (_) { throw new Error("Salah satu gambar JPEG rusak atau tidak dapat dibaca."); }
        if (image.width < 1 || image.height < 1 || image.width * image.height > 40000000)
          throw new Error("Gambar tidak valid atau melebihi batas 40 megapiksel.");
        const [width, height] = lib.PageSizes.A4;
        const margin = 24;
        const fitted = image.scaleToFit(width - 2 * margin, height - 2 * margin);
        target.addPage([width, height]).drawImage(image, {
          x: (width - fitted.width) / 2, y: (height - fitted.height) / 2, ...fitted
        });
      }
      const bytes = await target.save();
      if (bytes.length > LIMIT.outputBytes) throw new Error("Ukuran keluaran melebihi 100 MB.");
      return [{ bytes, name: "aryanzz-jpg-ke-pdf.pdf", pageCount: files.length }];
    }
    const docs = [];
    let totalPages = 0;
    for (const file of signature ? files.slice(0, 1) : files) {
      let doc;
      try {
        // pdf-lib rejects encrypted PDFs by default; never use ignoreEncryption.
        doc = await lib.PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false });
      } catch (error) {
        if (error?.name === "EncryptedPDFError" || /encrypt/i.test(String(error?.message)))
          throw new Error("PDF terkunci tidak diproses. Gunakan salinan yang sudah dibuka secara sah.");
        throw new Error("Berkas bukan PDF yang dapat dibaca atau berkas rusak.");
      }
      const count = doc.getPageCount();
      totalPages += count;
      if (!count || totalPages > LIMIT.pages) throw new Error("Gunakan PDF yang memiliki halaman, maksimal 300 halaman total.");
      docs.push(doc);
    }
    const source = docs[0], count = source.getPageCount(), spec = String(options.pages || "").trim();
    const outputs = [];
    let outputBytes = 0;
    async function save(doc, name) {
      const bytes = await doc.save();
      outputBytes += bytes.length;
      if (outputBytes > LIMIT.outputBytes) throw new Error("Ukuran keluaran melebihi 100 MB. Pilih rentang atau berkas lebih kecil.");
      outputs.push({ bytes, name, pageCount: doc.getPageCount() });
    }
    async function copy(doc, from, indexes) {
      for (const p of await doc.copyPages(from, indexes)) doc.addPage(p);
    }
    if (signature) {
      const pageNumber = String(options.signaturePage ?? "1").trim();
      if (!/^\d{1,3}$/.test(pageNumber) || +pageNumber < 1 || +pageNumber > count)
        throw new Error("Pilih nomor halaman dari 1 sampai " + count + ".");
      const position = options.signaturePosition ?? "right";
      if (!["left", "center", "right"].includes(position)) throw new Error("Pilih posisi tanda tangan.");
      const requestedMm = Number(options.signatureWidth ?? 45);
      if (!Number.isFinite(requestedMm) || requestedMm < 15 || requestedMm > 120)
        throw new Error("Lebar tanda tangan harus antara 15 dan 120 mm.");
      const imageFile = files[1];
      if (imageFile.size > 5 * MiB) throw new Error("Gambar tanda tangan maksimal 5 MB.");
      const bytes = new Uint8Array(await imageFile.arrayBuffer());
      const pngMagic = [137, 80, 78, 71, 13, 10, 26, 10];
      const png = bytes.length >= 33 && pngMagic.every((value, i) => bytes[i] === value);
      const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
      if (!png && !jpeg) throw new Error("Gunakan gambar PNG atau JPEG yang asli.");
      const acceptable = (w, h) => w >= 1 && h >= 1 && w <= 4096 && h <= 4096 && w * h <= 5000000;
      if (png) {
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        if (view.getUint32(8) !== 13 || view.getUint32(12) !== 0x49484452 ||
            !acceptable(view.getUint32(16), view.getUint32(20)))
          throw new Error("Dimensi gambar tidak didukung. Maksimal 5 megapiksel.");
      }
      let stamp;
      try { stamp = png ? await source.embedPng(bytes) : await source.embedJpg(bytes); }
      catch (_) { throw new Error("Gambar tanda tangan tidak dapat dibaca."); }
      if (!acceptable(stamp.width, stamp.height)) throw new Error("Dimensi gambar tidak didukung. Maksimal 5 megapiksel.");
      const page = source.getPage(Number(pageNumber) - 1), box = page.getCropBox();
      const rotation = (page.getRotation().angle % 360 + 360) % 360;
      const vertical = rotation === 90 || rotation === 270;
      const width = vertical ? box.height : box.width, height = vertical ? box.width : box.height;
      if (![0, 90, 180, 270].includes(rotation) || width < 36 || height < 36)
        throw new Error("Ukuran atau rotasi halaman tidak mendukung tanda tangan.");
      const margin = Math.min(28, width / 10, height / 10);
      const requested = Math.min(requestedMm * 72 / 25.4, width - 2 * margin);
      const fitted = stamp.scaleToFit(requested, Math.min(height / 3, height - 2 * margin));
      const x = position === "left" ? margin : position === "center" ? (width - fitted.width) / 2 : width - margin - fitted.width;
      const y = margin;
      const [px, py] = rotation === 90 ? [box.width - y, x] :
        rotation === 180 ? [box.width - x, box.height - y] :
        rotation === 270 ? [y, box.height - x] : [x, y];
      page.drawImage(stamp, { x: box.x + px, y: box.y + py, ...fitted, rotate: lib.degrees(rotation) });
      await save(source, "aryanzz-tanda-tangan-visual.pdf");
    } else if (merge) {
      const target = await lib.PDFDocument.create();
      for (const doc of docs) await copy(target, doc, all(doc.getPageCount()));
      await save(target, "aryanzz-gabung.pdf");
    } else if (slug === "pisah-pdf") {
      const chunks = spec ? spec.split(";").map(raw => pageIndices(raw, count)) : all(count).map(i => [i]);
      if (chunks.length > LIMIT.outputs) throw new Error("Maksimal 50 PDF keluaran. Gunakan beberapa rentang.");
      if (chunks.reduce((sum, group) => sum + group.length, 0) > LIMIT.pages) throw new Error("Maksimal 300 halaman keluaran.");
      for (const [i, indexes] of chunks.entries()) {
        const target = await lib.PDFDocument.create();
        await copy(target, source, indexes);
        await save(target, "aryanzz-bagian-" + (i + 1) + ".pdf");
      }
    } else if (slug === "tanda-air" || slug === "potong-pdf") {
      const selected = spec ? pageIndices(spec, count) : all(count);
      if (slug === "tanda-air") {
        const mark = String(options.mark ?? "").trim();
        if (!mark || mark.length > 80 || /[\r\n\x00-\x1f]/.test(mark))
          throw new Error("Masukkan teks tanda air satu baris, maksimal 80 karakter.");
        const font = await source.embedFont(lib.StandardFonts.HelveticaBold);
        let unitWidth;
        try { unitWidth = font.widthOfTextAtSize(mark, 1); }
        catch (_) { throw new Error("Tanda air mendukung huruf Latin, angka, dan tanda baca umum."); }
        for (const i of selected) {
          const page = source.getPage(i), box = page.getCropBox();
          const rotation = (page.getRotation().angle % 360 + 360) % 360;
          const vertical = rotation === 90 || rotation === 270;
          const width = vertical ? box.height : box.width, height = vertical ? box.width : box.height;
          if (![0, 90, 180, 270].includes(rotation) || width < 20 || height < 20)
            throw new Error("Ukuran atau rotasi salah satu halaman tidak mendukung tanda air.");
          const size = Math.min(48, width * .78 / unitWidth, height * .2);
          const x = (width - unitWidth * size) / 2, y = (height - size * .7) / 2;
          const [px, py] = rotation === 90 ? [box.width - y, x] :
            rotation === 180 ? [box.width - x, box.height - y] :
            rotation === 270 ? [y, box.height - x] : [x, y];
          page.drawText(mark, { x: box.x + px, y: box.y + py, font, size,
            rotate: lib.degrees(rotation), color: lib.rgb(.46, .46, .46), opacity: .35 });
        }
      } else {
        const viewMargins = ["left", "right", "top", "bottom"].map(key => {
          const value = Number(String(options[key] ?? "").trim());
          if (!Number.isFinite(value) || value < 0 || value > 1000)
            throw new Error("Gunakan jarak potong dari 0 sampai 1000 mm per tepi.");
          return value * 72 / 25.4;
        });
        if (!viewMargins.some(Boolean)) throw new Error("Isi jarak potong pada minimal satu tepi.");
        const [left, right, top, bottom] = viewMargins;
        for (const i of selected) {
          const page = source.getPage(i), box = page.getCropBox();
          const rotation = (page.getRotation().angle % 360 + 360) % 360;
          if (![0, 90, 180, 270].includes(rotation)) throw new Error("Rotasi salah satu halaman tidak didukung.");
          const [l, r, t, b] = rotation === 90 ? [top, bottom, right, left] :
            rotation === 180 ? [right, left, bottom, top] :
            rotation === 270 ? [bottom, top, left, right] : viewMargins;
          const width = box.width - l - r, height = box.height - t - b;
          if (width < 10 || height < 10)
            throw new Error("Jarak potong terlalu besar untuk salah satu halaman terpilih.");
          page.setCropBox(box.x + l, box.y + b, width, height);
        }
      }
      await save(source, "aryanzz-" + slug + ".pdf");
    } else if (slug === "nomor-halaman") {
      const first = Number(String(options.start ?? "").trim() || "1");
      const selected = (spec ? pageIndices(spec, count) : all(count)).sort((a, b) => a - b);
      if (!Number.isSafeInteger(first) || first < 1 || first + selected.length - 1 > 999999)
        throw new Error("Nomor halaman harus berupa bilangan bulat dari 1 sampai 999999.");
      const font = await source.embedFont(lib.StandardFonts.Helvetica);
      selected.forEach((i, index) => {
        const page = source.getPage(i);
        const box = page.getCropBox();
        const rotation = (page.getRotation().angle % 360 + 360) % 360;
        const vertical = rotation === 90 || rotation === 270;
        const width = vertical ? box.height : box.width;
        const height = vertical ? box.width : box.height;
        if (![0, 90, 180, 270].includes(rotation) || width < 20 || height < 16)
          throw new Error("Ukuran atau rotasi salah satu halaman tidak mendukung penomoran.");
        const label = String(first + index);
        const size = Math.min(10, width / 12, height / 7);
        const x = (width - font.widthOfTextAtSize(label, size)) / 2;
        const y = Math.min(18, height / 5);
        const [pageX, pageY] = rotation === 90 ? [box.width - y, x] :
          rotation === 180 ? [box.width - x, box.height - y] :
          rotation === 270 ? [y, box.height - x] : [x, y];
        page.drawText(label, { x: box.x + pageX, y: box.y + pageY, size, font,
          rotate: lib.degrees(rotation), color: lib.rgb(0, 0, 0) });
      });
      await save(source, "aryanzz-nomor-halaman.pdf");
    } else if (slug === "putar-pdf") {
      const angle = Number(options.angle);
      if (![90, 180, 270].includes(angle)) throw new Error("Pilih putaran 90°, 180°, atau 270°.");
      for (const i of spec ? pageIndices(spec, count) : all(count)) {
        const page = source.getPage(i);
        page.setRotation(lib.degrees((page.getRotation().angle + angle) % 360));
      }
      await save(source, "aryanzz-putar.pdf");
    } else {
      const selected = pageIndices(spec, count);
      if (slug === "susun-halaman" && selected.length !== count) throw new Error("Susunan harus memuat seluruh " + count + " halaman tepat satu kali.");
      const removed = new Set(selected);
      const indexes = slug === "hapus-halaman" ? all(count).filter(i => !removed.has(i)) : selected;
      if (!indexes.length) throw new Error("PDF hasil harus memiliki setidaknya satu halaman.");
      const target = await lib.PDFDocument.create();
      await copy(target, source, indexes);
      await save(target, "aryanzz-" + slug + ".pdf");
    }
    return outputs;
  }
  function mount(container, slug) {
    if (!supports(slug)) throw new Error("Alat PDF tidak tersedia.");
    const [title, hint] = modes[slug];
    const formCreator = slug === "formulir-pdf", signature = slug === "tanda-tangan";
    const merge = slug === "gabung-pdf", jpeg = slug === "jpg-ke-pdf", multi = merge || jpeg;
    const node = (tag, value) => {
      const el = document.createElement(tag);
      if (value) el.textContent = value;
      return el;
    };
    const button = label => { const b = node("button", label); b.type = "button"; b.className = "tag"; return b; };
    const wrap = node("div");
    wrap.className = "ary-native-pdf";
    const form = node("form");
    form.append(node("h4", title), node("p", hint), node("p", "Berkas diproses di perangkat ini, tanpa akun dan tanpa unggah. PDF terkunci tidak diproses."));
    const fileLabel = node("label", jpeg ? "Gambar JPEG" : "Berkas PDF");
    const files = node("input");
    files.type = "file"; files.accept = jpeg ? "image/jpeg,.jpg,.jpeg" : "application/pdf,.pdf"; files.className = "field";
    files.multiple = multi; files.required = true;
    fileLabel.append(files);
    const order = node("ol");
    if (multi) order.setAttribute("aria-label", "Urutan berkas keluaran");
    let selectedFiles = [];
    let busy = false;
    const status = node("p");
    status.setAttribute("role", "status");
    const links = node("ul");
    const urls = [];
    function clear() { while (urls.length) URL.revokeObjectURL(urls.pop()); links.replaceChildren(); }
    function showOrder() {
      order.replaceChildren();
      if (!multi) return;
      selectedFiles.forEach((file, i) => {
        const row = node("li", file.name);
        for (const [shift, label] of [[-1, "Naik"], [1, "Turun"]]) {
          const move = button(label);
          move.disabled = busy || i + shift < 0 || i + shift >= selectedFiles.length;
          move.setAttribute("aria-label", label + ": " + file.name);
          move.addEventListener("click", () => {
            [selectedFiles[i], selectedFiles[i + shift]] = [selectedFiles[i + shift], selectedFiles[i]];
            clear(); showOrder();
          });
          row.append(" ", move);
        }
        order.append(row);
      });
    }
    files.addEventListener("change", () => { selectedFiles = Array.from(files.files); clear(); showOrder(); });
    if (!formCreator) form.append(fileLabel);
    if (multi) form.append(order);
    const pages = node("input");
    if (!multi && !formCreator && !signature) {
      const rangeLabel = node("label", "Nomor/rentang halaman");
      pages.className = "field";
      pages.placeholder = slug === "pisah-pdf" ? "1-3;4-6" : "1,3-5";
      pages.required = !["pisah-pdf", "putar-pdf", "nomor-halaman", "tanda-air", "potong-pdf"].includes(slug);
      pages.maxLength = 2400; pages.autocomplete = "off";
      rangeLabel.append(pages); form.append(rangeLabel);
    }
    const angle = node("select");
    if (slug === "putar-pdf") {
      const angleLabel = node("label", "Sudut searah jarum jam");
      angle.className = "field";
      for (const degrees of [90, 180, 270]) {
        const opt = node("option", degrees + "°"); opt.value = String(degrees); angle.append(opt);
      }
      angleLabel.append(angle); form.append(angleLabel);
    }
    const start = node("input");
    if (slug === "nomor-halaman") {
      const label = node("label", "Nomor awal");
      start.className = "field"; start.type = "number"; start.min = "1";
      start.max = "999999"; start.step = "1"; start.value = "1";
      label.append(start); form.append(label);
    }
    const extra = [];
    function field(key, title, config, tag = "input") {
      const label = node("label", title), input = node(tag);
      input.className = "field";
      Object.assign(input, config);
      label.append(input); form.append(label);
      extra.push([key, input]);
    }
    if (formCreator) {
      field("formTitle", "Judul formulir", { maxLength: 60, placeholder: "Formulir pendaftaran" });
      field("formFields", "Label kolom (satu per baris)", { required: true, maxLength: 1300,
        rows: 6, placeholder: "Nama lengkap\nEmail\n[] Saya setuju" }, "textarea");
    }
    const stampFile = node("input");
    if (signature) {
      const label = node("label", "Gambar tanda tangan (PNG atau JPEG)");
      stampFile.type = "file"; stampFile.className = "field";
      stampFile.accept = "image/png,image/jpeg,.png,.jpeg,.jpg"; stampFile.required = true;
      stampFile.addEventListener("change", clear);
      label.append(stampFile); form.append(label);
      field("signaturePage", "Nomor halaman", { type: "number", min: "1", max: "300", step: "1", value: "1", required: true });
      field("signatureWidth", "Lebar maksimal (mm)", { type: "number", min: "15", max: "120", step: "any", value: "45", required: true });
      field("signaturePosition", "Posisi di bawah halaman", {}, "select");
      const select = extra[extra.length - 1][1];
      for (const [value, text] of [["right", "Kanan"], ["center", "Tengah"], ["left", "Kiri"]]) {
        const opt = node("option", text); opt.value = value; select.append(opt);
      }
      select.value = "right";
    }
    if (slug === "tanda-air")
      field("mark", "Teks tanda air", { required: true, maxLength: 80, autocomplete: "off" });
    if (slug === "potong-pdf")
      for (const [key, label] of [["left", "Kiri"], ["right", "Kanan"], ["top", "Atas"], ["bottom", "Bawah"]])
        field(key, label + " (mm)", { type: "number", min: "0", max: "1000", step: "any", value: "0" });
    const submit = button(formCreator ? "Buat formulir PDF" : "Proses PDF"); submit.type = "submit";
    form.append(submit, status, links);
    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (busy) return;
      clear(); busy = true; submit.disabled = files.disabled = pages.disabled = angle.disabled = start.disabled = true;
      stampFile.disabled = true;
      extra.forEach(([, input]) => { input.disabled = true; });
      showOrder(); status.textContent = "Memproses PDF di perangkat…";
      try {
        const inputs = signature ? [...selectedFiles, ...Array.from(stampFile.files)] : selectedFiles.slice();
        const results = await process(slug, inputs, { pages: pages.value, angle: angle.value, start: start.value,
          ...Object.fromEntries(extra.map(([key, input]) => [key, input.value])) });
        if (!wrap.isConnected) return;
        for (const item of results) {
          const url = URL.createObjectURL(new Blob([item.bytes], { type: "application/pdf" }));
          urls.push(url);
          const a = node("a", "Unduh " + item.name + " (" + item.pageCount + " halaman)");
          a.href = url; a.download = item.name;
          const li = node("li"); li.append(a); links.append(li);
        }
        status.textContent = "Selesai. " + results.length + " PDF siap diunduh.";
      } catch (error) { status.textContent = error?.message || "PDF gagal diproses."; }
      finally { busy = false; submit.disabled = files.disabled = pages.disabled = angle.disabled = start.disabled = stampFile.disabled = false; extra.forEach(([, input]) => { input.disabled = false; }); showOrder(); }
    });
    wrap.append(form);
    container.append(wrap);
    // Call when leaving the tool to revoke local download handles.
    return () => { clear(); wrap.remove(); };
  }
  async function createSchoolCover(details, logo, provided) {
    const read = (key, label, max, required = true) => {
      const raw = String(details?.[key] ?? "");
      if (raw.length > max * 2 || /[\x00-\x1f\x7f]/.test(raw)) throw new Error(label + " tidak valid.");
      const value = raw.trim().replace(/\s+/g, " ");
      if ((required && !value) || value.length > max) throw new Error(label + " harus diisi dengan maksimal " + max + " karakter.");
      return value;
    };
    const title = read("title", "Judul makalah", 160);
    const subject = read("subject", "Mata pelajaran", 75, false);
    const author = read("author", "Nama penyusun", 95);
    const group = read("group", "Kelas", 45, false);
    const school = read("school", "Nama sekolah", 115);
    const year = read("year", "Tahun ajaran", 24);
    if (logo && (!logo.size || logo.size > 2 * MiB)) throw new Error("Logo JPG/PNG maksimal 2 MB.");
    const lib = provided || await pdfLib();
    const doc = await lib.PDFDocument.create();
    const page = doc.addPage(lib.PageSizes.A4);
    const plain = await doc.embedFont(lib.StandardFonts.TimesRoman);
    const bold = await doc.embedFont(lib.StandardFonts.TimesRomanBold);
    const color = lib.rgb(.13, .16, .2), width = page.getWidth(), max = width - 118;
    const measure = (value, font, size) => {
      try { return font.widthOfTextAtSize(value, size); }
      catch { throw new Error("Gunakan huruf Latin, angka, dan tanda baca umum."); }
    };
    const center = (value, y, font, proposed, minimum = 10) => {
      if (!value) return;
      const size = Math.min(proposed, max / measure(value, font, 1));
      if (size < minimum) throw new Error("Teks terlalu panjang untuk sampul A4.");
      page.drawText(value, { x: (width - measure(value, font, size)) / 2, y, font, size, color });
    };
    const split = (text, size) => {
      const lines = [];
      let line = "";
      for (const word of text.split(" ")) {
        if (measure(word, bold, size) > max) return null;
        const next = line ? line + " " + word : word;
        if (measure(next, bold, size) <= max) line = next;
        else { lines.push(line); line = word; }
      }
      if (line) lines.push(line);
      return lines.length <= 3 ? lines : null;
    };
    let titleSize, lines;
    for (titleSize of [28, 24, 20, 16]) { lines = split(title, titleSize); if (lines) break; }
    if (!lines) throw new Error("Judul terlalu panjang untuk tiga baris.");
    page.drawRectangle({ x: 42, y: 42, width: width - 84, height: page.getHeight() - 84,
      borderColor: lib.rgb(.29, .33, .4), borderWidth: .7 });
    center("MAKALAH", 733, bold, 16);
    lines.forEach((line, i) => center(line, 684 - i * 34, bold, titleSize));
    center(subject, 557, plain, 15);
    if (logo) {
      const bytes = new Uint8Array(await logo.arrayBuffer());
      const png = bytes.length > 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => v === bytes[i]);
      const jpg = bytes.length > 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
      if (!png && !jpg) throw new Error("Logo harus berisi gambar JPG atau PNG yang valid.");
      if (png) {
        if (bytes.length < 24) throw new Error("Logo PNG rusak.");
        const size = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        const w = size.getUint32(16), h = size.getUint32(20);
        if (!w || !h || w * h > 4000000) throw new Error("Logo maksimal 4 megapiksel.");
      }
      let image;
      try { image = await (png ? doc.embedPng(bytes) : doc.embedJpg(bytes)); }
      catch { throw new Error("Logo tidak dapat dibaca."); }
      if (image.width * image.height > 4000000) throw new Error("Logo maksimal 4 megapiksel.");
      const ratio = 111 / Math.max(image.width, image.height);
      const w = image.width * ratio, h = image.height * ratio;
      page.drawImage(image, { x: (width - w) / 2, y: 455 - h / 2, width: w, height: h });
    }
    center("Disusun oleh", 316, plain, 14);
    center(author, 286, bold, 18);
    center(group, 258, plain, 14);
    center(school, 154, bold, 17);
    center(year, 124, plain, 14);
    doc.setTitle(title);
    return new Uint8Array(await doc.save());
  }

  // Offline output for personal documents. Inputs are drawn as ordinary selectable text.
  async function createCareerDocument(kind, values, provided) {
    if(!["cv","surat"].includes(kind))throw new Error("Jenis dokumen tidak dikenal.");
    const field=(key,max,required=false)=>{
      const raw=String(values?.[key]??"").replace(/\r\n?/g,"\n").replace(/\t/g," ").trim();
      if(required&&!raw)throw new Error("Lengkapi "+key.replace(/_/g," ")+".");
      if(raw.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(raw))
        throw new Error("Periksa batas panjang atau karakter pada "+key.replace(/_/g," ")+".");
      return raw;
    };
    const oneLine=(key,max,required=false)=>field(key,max,required).replace(/\s+/g," ");
    const name=oneLine("nama_lengkap",92,true),contact=oneLine("kontak",160);
    const lib=provided||await pdfLib(),doc=await lib.PDFDocument.create();
    const plain=await doc.embedFont(lib.StandardFonts.Helvetica);
    const bold=await doc.embedFont(lib.StandardFonts.HelveticaBold);
    const ink=lib.rgb(.10,.15,.23),dim=lib.rgb(.28,.37,.48),accent=lib.rgb(.11,.34,.47);
    const w=595.28,h=841.89,x=50,available=w-2*x;
    const pageFooter=[];
    let page,y;
    const startPage=()=>{
      if(pageFooter.length>=5)throw new Error("Dokumen terlalu panjang. Ringkas menjadi maksimal lima halaman.");
      page=doc.addPage([w,h]);pageFooter.push(page);y=h-59;
      page.drawRectangle({x,y:h-35,width:available,height:3.4,color:accent});
    };
    const measure=(t,font,size)=>{
      try{return font.widthOfTextAtSize(t,size);}
      catch{throw new Error("PDF ini mendukung huruf Latin dan tanda baca umum; periksa emoji atau karakter yang tidak didukung.");}
    };
    const wrap=(text,font,size)=>{
      const lines=[];
      for(const raw of text.split("\n")){
        const words=raw.trim().split(/\s+/).filter(Boolean);
        if(!words.length){lines.push("");continue;}
        let line="";
        for(const word of words){
          if(measure(word,font,size)>available){
            if(line){lines.push(line);line="";}
            for(const ch of word){
              if(line&&measure(line+ch,font,size)>available){lines.push(line);line="";}
              line+=ch;
            }
          }else if(!line||measure(line+" "+word,font,size)<=available){
            line=line?line+" "+word:word;
          }else{lines.push(line);line=word;}
        }
        if(line)lines.push(line);
      }
      return lines;
    };
    const ensure=distance=>{if(y-distance<54)startPage();};
    const block=(text,{font=plain,size=11,color=ink,gap=7}={})=>{
      if(!text)return;
      const step=size*1.43;
      for(const line of wrap(text,font,size)){
        ensure(step);
        if(line)page.drawText(line,{x,y,font,size,color});
        y-=line?step:step*.62;
      }
      y-=gap;
    };
    const section=(title,content)=>{
      if(!content)return;
      ensure(45);
      block(title,{font:bold,size:12,color:accent,gap:3});
      block(content,{gap:14});
    };
    startPage();
    if(kind==="cv"){
      block(name,{font:bold,size:25,gap:3});
      block(oneLine("judul_profesional",112),{font:bold,size:13,color:accent,gap:2});
      block(contact,{size:10,color:dim,gap:18});
      const parts=[["Profil",field("profil",950)],["Pengalaman",field("pengalaman",3100)],
        ["Pendidikan",field("pendidikan",1600)],["Keahlian",field("keahlian",1250)]];
      if(!parts.some(([,value])=>value))throw new Error("Isi minimal satu bagian: profil, pengalaman, pendidikan, atau keahlian.");
      for(const [label,value] of parts)section(label,value);
    }else{
      const date=oneLine("kota_dan_tanggal",100,true),company=oneLine("perusahaan",140,true),role=oneLine("posisi",120,true);
      const letter=field("isi_surat",4000);
      block(date,{size:11,color:dim,gap:15});
      block("Lamaran kerja: "+role,{font:bold,size:17,gap:12});
      block("Yth. Tim Rekrutmen\n"+company,{gap:13});
      block("Dengan hormat,",{gap:4});
      block(letter||"Saya bermaksud melamar posisi "+role+" di "+company+". Terima kasih atas waktu dan pertimbangan Anda.",{gap:17});
      ensure(59);
      block("Hormat saya,",{gap:16});
      block(name,{font:bold,gap:3});
      block(contact,{size:10,color:dim,gap:0});
    }
    pageFooter.forEach((p,index)=>{
      p.drawLine({start:{x,y:39},end:{x:w-x,y:39},thickness:.55,color:lib.rgb(.75,.81,.85)});
      p.drawText((index+1)+" / "+pageFooter.length,{x:w-x-29,y:25,font:plain,size:8,color:dim});
    });
    doc.setTitle(kind==="cv"?"Curriculum Vitae — "+name:"Surat Lamaran — "+name);
    return new Uint8Array(await doc.save());
  }
  const api = Object.freeze({ supports, mount, process, pageIndices, createSchoolCover, createCareerDocument });
  if (typeof module === "object" && module.exports) module.exports = api;
  else g.ARYNativePDF = api;
})(globalThis);
