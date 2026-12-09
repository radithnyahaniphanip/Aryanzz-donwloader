(function () {
"use strict";
const byId = id => document.getElementById(id);
const entry = byId("aryAiPlusAnimation");
const composer = byId("aryAiPrompt");
if (!entry || !composer || !window.HTMLDialogElement) return;

const plus = byId("aryAiComposerPlus");
const menu = byId("aryAiComposerPlusMenu");
const dialog = document.createElement("dialog");
dialog.id = "shiroMotion";
dialog.setAttribute("aria-labelledby", "shiroMotionTitle");
dialog.innerHTML = '<header><h2 id="shiroMotionTitle">Studio Animasi Shiro</h2><button type="button" data-close aria-label="Tutup Studio Animasi">✕</button></header>'
  + '<p>Pratinjau gerak berbasis pola, langsung di perangkat. Ini bukan video buatan AI.</p>'
  + '<label for="shiroMotionPrompt">Ide animasi</label><textarea id="shiroMotionPrompt" maxlength="1200" rows="3" placeholder="Contoh: kubus ungu berputar ke kiri selama 6 detik"></textarea>'
  + '<div class="shiro-motion-row"><label for="shiroMotionMode">Ruang gerak <select id="shiroMotionMode"><option value="2d">2D · bidang datar</option><option value="3d">3D · kedalaman</option><option value="4d">4D · bentuk berubah seiring waktu</option></select></label><button type="button" data-build>Buat pratinjau</button></div>'
  + '<canvas width="480" height="270" role="img" aria-label="Pratinjau pola gerak animasi" hidden></canvas>'
  + '<div class="shiro-motion-row" data-controls hidden><button type="button" data-play>Putar</button><label for="shiroMotionTime">Garis waktu <input id="shiroMotionTime" type="range" min="0" max="6" step=".01" value="0"></label><output for="shiroMotionTime"></output></div>'
  + '<label for="shiroMotionVideo">Video referensi opsional · lokal, tidak diunggah</label><input id="shiroMotionVideo" type="file" accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"><video hidden controls playsinline preload="metadata"></video>'
  + '<p data-status role="status" aria-live="polite"></p><button type="button" data-storyboard>Isi chat untuk minta storyboard</button>'
  + '<div class="shiro-motion-row" data-export hidden><button type="button" data-record>Buat file WebM</button><button type="button" data-cancel-record hidden>Batalkan pembuatan WebM</button><a data-download hidden download="Animasi-Shiro.webm">Unduh WebM</a></div><p data-export-status role="status" aria-live="polite" hidden></p>'
  + '<details><summary>Rencana animasi dari chat</summary><p>Siapkan pertanyaan, lalu kirim sendiri lewat provider yang dipilih di chat. Tempel jawaban JSON untuk membuat pratinjau. Video referensi tidak dikirim.</p><button type="button" data-ask-plan>Isi chat untuk minta rencana JSON</button><p>Jika jawaban lengkap dan valid, pakai tombol di balasan. Jika tidak muncul, salin rencana di bawah.</p><label for="shiroMotionScene">Rencana JSON dari chat</label><textarea id="shiroMotionScene" maxlength="2048" rows="4" spellcheck="false" placeholder="Tempel jawaban JSON, bukan kode program"></textarea><button type="button" data-apply-plan>Terapkan rencana JSON</button><p data-plan-status role="status" aria-live="polite"></p></details>';
(byId("aiStudio") || document.body).append(dialog);

const el = selector => dialog.querySelector(selector);
const idea = byId("shiroMotionPrompt"), mode = byId("shiroMotionMode"), timeline = byId("shiroMotionTime");
const file = byId("shiroMotionVideo"), video = el("video"), status = el("[data-status]"), canvas = el("canvas");
const controls = el("[data-controls]"), play = el("[data-play]"), time = el("output");
const ctx = canvas.getContext("2d");
const exportControls = el("[data-export]"), recordButton = el("[data-record]");
const cancelRecord = el("[data-cancel-record]"), download = el("[data-download]");
const exportStatus = el("[data-export-status]");
const sceneText = byId("shiroMotionScene"), planStatus = el("[data-plan-status]");
let stagedPlan = "";
const planClaims = new WeakSet();
let recording = null, resultUrl = null;
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
let scene = null, position = 0, epoch = null, raf = 0, playing = false, source = null, returnToChat = false;
const colors = [
  [/\b(?:pink|merah muda)\b/i, "#ff95d0"],
  [/\b(?:ungu|purple|violet)\b/i, "#aa83ff"], [/\b(?:biru|blue)\b/i, "#6ba4ff"],
  [/\b(?:merah|red)\b/i, "#f67881"], [/\b(?:hijau|green)\b/i, "#60dfaa"],
  [/\b(?:kuning|yellow|emas|gold)\b/i, "#fbd275"],
  [/\b(?:oranye|jingga|orange)\b/i, "#ffaa70"]
];
function plan(text, kind) {
  const seconds = text.match(/\b(\d{1,3})(?:[.,]\d+)?\s*(?:detik|seconds?|secs?)\b/i);
  const duration = seconds ? Math.max(2, Math.min(20, Number(seconds[1]))) : 6;
  const color = colors.find(([rule]) => rule.test(text))?.[1] || "#60d9f6";
  const shape = /\b(?:bintang|star)\b/i.test(text) ? "star"
    : /\b(?:kotak|persegi|kubus|cube|square)\b/i.test(text) ? "square" : "circle";
  return { mode: kind, duration, color, shape, direction: /\b(?:kiri|left)\b/i.test(text) ? -1 : 1,
    motion: /\b(?:lompat|pantul|bounce|jump)\b/i.test(text) ? "bounce"
      : /\b(?:geser|meluncur|slide)\b/i.test(text) ? "slide" : "turn" };
}
function polygon(ctx, points) {
  ctx.beginPath();
  points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath();
}
function flat(ctx, phase, p) {
  ctx.rotate(p.motion === "turn" ? phase : 0);
  ctx.fillStyle = p.color;
  if (p.shape === "circle") {
    ctx.beginPath(); ctx.arc(0, 0, 52, 0, Math.PI * 2);
  } else {
    const length = p.shape === "star" ? 10 : 4;
    polygon(ctx, Array.from({ length }, (_, i) => {
      const angle = i * Math.PI * 2 / length - (length === 4 ? Math.PI / 4 : Math.PI / 2);
      const radius = length === 4 ? 65 : i % 2 ? 26 : 60;
      return [Math.cos(angle) * radius, Math.sin(angle) * radius];
    }));
  }
  ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(40, 0); ctx.stroke();
}
const faces = [
  [0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4],
  [2, 3, 7, 6], [0, 3, 7, 4], [1, 2, 6, 5]
];
function depth(ctx, phase, p) {
  const timeMorph = p.mode === "4d" ? 0.68 + 0.47 * (0.5 + 0.5 * Math.sin(phase)) : 1;
  const a = phase + 0.45, b = 0.4 + Math.sin(phase) * 0.21;
  const raw = [[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]];
  const pts = raw.map(([x, y, z]) => {
    x *= 49 * timeMorph; y *= 49 / timeMorph; z *= 49;
    const xx = Math.cos(a) * x + Math.sin(a) * z;
    const zz = -Math.sin(a) * x + Math.cos(a) * z;
    const yy = Math.cos(b) * y - Math.sin(b) * zz;
    const z2 = Math.sin(b) * y + Math.cos(b) * zz;
    const perspective = 290 / (290 - z2);
    return [xx * perspective, yy * perspective, z2];
  });
  faces.map((corners, i) => ({ corners, i, z: corners.reduce((sum, n) => sum + pts[n][2], 0) }))
    .sort((l, r) => l.z - r.z)
    .forEach(({ corners, i }) => {
      polygon(ctx, corners.map(n => pts[n]));
      ctx.fillStyle = p.color; ctx.globalAlpha = 0.48 + i * 0.08; ctx.fill();
      ctx.globalAlpha = 1; ctx.stroke();
    });
}
function drawScene(ctx, scene, position) {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  const phase = position / scene.duration * Math.PI * 2 * scene.direction;
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, "#172b49"); bg.addColorStop(1, "#0a1020");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  ctx.save();
  const slide = scene.motion === "slide" ? Math.sin(phase) * 100 : 0;
  const bounce = scene.motion === "bounce" ? Math.abs(Math.sin(phase)) * -74 + 20 : 0;
  ctx.translate(w / 2 + slide, h / 2 + bounce);
  ctx.strokeStyle = "#f2fbff"; ctx.lineWidth = 2;
  if (scene.mode === "2d") flat(ctx, phase, scene); else depth(ctx, phase, scene);
  ctx.restore();
}
function draw() {
  if (!ctx || !scene) return;
  drawScene(ctx, scene, position);
  timeline.value = String(position);
  time.value = position.toFixed(1) + " / " + scene.duration + " dtk";
}
function setPlaying(on) {
  playing = on && Boolean(scene);
  epoch = null;
  if (raf) cancelAnimationFrame(raf);
  raf = playing ? requestAnimationFrame(frame) : 0;
  play.textContent = playing ? "Jeda" : "Putar";
}
function frame(now) {
  if (!playing || !dialog.open || document.hidden) { setPlaying(false); return; }
  if (epoch === null) epoch = now - position * 1000;
  position = ((now - epoch) / 1000) % scene.duration;
  draw();
  raf = requestAnimationFrame(frame);
}
function clearVideo() {
  if (source) {
    const old = source; source = null;
    video.pause(); video.removeAttribute("src"); video.load(); URL.revokeObjectURL(old);
  }
  video.hidden = true;
}
el("[data-close]").addEventListener("click", () => dialog.close());
dialog.addEventListener("close", () => {
  setPlaying(false); clearVideo(); file.value = "";
  endRecording(true); clearExport();
  (returnToChat ? composer : (plus || composer)).focus({ preventScroll: true });
  returnToChat = false;
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) return;
  setPlaying(false);
  if (recording) {
    endRecording(true);
    exportStatus.textContent = "Pembuatan WebM dibatalkan saat halaman tidak terlihat.";
  }
});
function detectMode() {
  const match = idea.value.match(/\b([234])\s*d\b/i);
  if (match) mode.value = match[1] + "d";
}
idea.addEventListener("input", detectMode);
entry.addEventListener("click", () => {
  if (plus && menu && !menu.hidden) plus.click();
  if (!idea.value && composer.value.trim()) {
    idea.value = composer.value.trim().slice(0, 1200);
    detectMode();
  }
  status.textContent = "";
  if (!dialog.open) dialog.showModal();
  idea.focus();
});
el("[data-build]").addEventListener("click", () => {
  if (!idea.value.trim()) { status.textContent = "Tulis ide terlebih dahulu."; idea.focus(); return; }
  if (!ctx) { status.textContent = "Pratinjau tidak didukung browser ini."; return; }
  activateScene(plan(idea.value, mode.value));
  status.textContent = scene.mode === "2d"
    ? "Pola lokal 2D siap. Prompt bisa menetapkan warna, bentuk, gerakan, dan durasi."
    : "Pola lokal " + scene.mode.toUpperCase() + " siap. Pratinjau ruang memakai bentuk kubus.";
});
function activateScene(value) {
  endRecording(true); clearExport();
  scene = value;
  canvas.hidden = controls.hidden = exportControls.hidden = false;
  exportStatus.hidden = false;
  position = 0; timeline.max = String(scene.duration); draw();
  setPlaying(!reduced.matches);
}
function decodeScene(input) {
  const text = input.trim();
  if (!text || text.length > 2048) return null;
  const fence = text.match(/^```(?:json)?[^\S\r\n]*\r?\n([\s\S]*?)\r?\n```$/i);
  let result;
  try { result = JSON.parse(fence ? fence[1] : text); } catch { return null; }
  if (!result || typeof result !== "object" || Array.isArray(result)) return null;
  const allowed = ["mode", "shape", "color", "motion", "direction", "duration"];
  if (Object.keys(result).length !== allowed.length || !allowed.every(key => Object.prototype.hasOwnProperty.call(result, key))) return null;
  if (!["2d", "3d", "4d"].includes(result.mode)) return null;
  if (result.mode === "2d" ? !["circle", "square", "star"].includes(result.shape) : result.shape !== "square") return null;
  if (typeof result.color !== "string" || !/^#[a-f0-9]{6}$/i.test(result.color)) return null;
  if (!["turn", "slide", "bounce"].includes(result.motion) || !["left", "right"].includes(result.direction)) return null;
  if (!Number.isInteger(result.duration) || result.duration < 2 || result.duration > 20) return null;
  return { mode:result.mode, shape:result.shape, color:result.color, motion:result.motion,
    direction:result.direction === "left" ? -1 : 1, duration:result.duration };
}
el("[data-apply-plan]").addEventListener("click", () => {
  const proposal = decodeScene(sceneText.value);
  if (!proposal) {
    planStatus.textContent = "Rencana ditolak. Tempel satu objek JSON dengan mode, shape, color, motion, direction, dan durasi 2–20 detik.";
    return;
  }
  if (!ctx) { planStatus.textContent = "Pratinjau tidak didukung browser ini."; return; }
  mode.value = proposal.mode;
  activateScene(proposal);
  status.textContent = "Pratinjau lokal " + proposal.mode.toUpperCase() + " memakai rencana JSON yang lolos pemeriksaan.";
  planStatus.textContent = "Rencana JSON diterapkan. Tidak ada kode yang dijalankan.";
});
function clearExport() {
  if (resultUrl) { URL.revokeObjectURL(resultUrl); resultUrl = null; }
  download.hidden = true; download.removeAttribute("href");
  exportStatus.textContent = "";
}
function endRecording(cancelled) {
  const current = recording;
  if (!current) return;
  recording = null; current.cancelled = cancelled;
  cancelAnimationFrame(current.frame);
  if (current.recorder.state !== "inactive") current.recorder.stop();
  current.stream.getTracks().forEach(track => track.stop());
  recordButton.disabled = false; cancelRecord.hidden = true;
}
cancelRecord.addEventListener("click", () => {
  if (!recording) return;
  endRecording(true); exportStatus.textContent = "Pembuatan WebM dibatalkan.";
});
recordButton.addEventListener("click", () => {
  if (!scene || recording) return;
  clearExport();
  const mime = typeof MediaRecorder === "function" && typeof MediaRecorder.isTypeSupported === "function" && ["video/webm;codecs=vp8", "video/webm;codecs=vp9", "video/webm"]
    .find(type => MediaRecorder.isTypeSupported(type));
  if (!mime || typeof canvas.captureStream !== "function") {
    exportStatus.textContent = "Browser ini belum mendukung ekspor WebM. Pratinjau tetap bisa diputar.";
    return;
  }
  const buffer = document.createElement("canvas");
  buffer.width = canvas.width; buffer.height = canvas.height;
  const target = buffer.getContext("2d");
  const snapshot = { ...scene };
  let stream = null;
  try {
    drawScene(target, snapshot, 0);
    stream = buffer.captureStream(24);
    const recorder = new MediaRecorder(stream, { mimeType:mime, videoBitsPerSecond:1200000 });
    const run = { recorder, stream, frame:0, cancelled:false, parts:[], bytes:0 };
    recording = run;
    recordButton.disabled = true; cancelRecord.hidden = false;
    exportStatus.textContent = "Membuat WebM dari pola gerak saja, tanpa suara atau video referensi…";
    recorder.addEventListener("dataavailable", e => {
      if (!e.data.size || run.cancelled) return;
      run.bytes += e.data.size;
      if (run.bytes > 12 * 1024 * 1024) {
        if (recording === run) endRecording(true); else run.cancelled = true;
        exportStatus.textContent = "File terlalu besar. Coba durasi lebih pendek.";
        return;
      }
      run.parts.push(e.data);
    });
    recorder.addEventListener("error", () => {
      if (recording === run) endRecording(true); else run.cancelled = true;
      exportStatus.textContent = "Gagal membuat WebM di browser ini.";
    });
    recorder.addEventListener("stop", () => {
      if (run.cancelled || !dialog.open || recording !== run) return;
      recording = null;
      stream.getTracks().forEach(track => track.stop());
      recordButton.disabled = false; cancelRecord.hidden = true;
      if (!run.bytes) { exportStatus.textContent = "Browser tidak membuat data WebM."; return; }
      resultUrl = URL.createObjectURL(new Blob(run.parts, { type:"video/webm" }));
      download.href = resultUrl; download.hidden = false;
      exportStatus.textContent = "WebM siap diunduh. File dibuat di perangkat tanpa suara.";
    });
    const start = performance.now();
    recorder.start(250);
    const render = now => {
      if (recording !== run || run.cancelled) return;
      const elapsed = Math.max(0, (now - start) / 1000);
      drawScene(target, snapshot, Math.min(snapshot.duration, elapsed));
      if (elapsed >= snapshot.duration) {
        recorder.stop(); // Keep tracks alive until onstop flushes encoded data.
      } else run.frame = requestAnimationFrame(render);
    };
    run.frame = requestAnimationFrame(render);
  } catch {
    if (recording) endRecording(true);
    else stream?.getTracks().forEach(track => track.stop());
    exportStatus.textContent = "Gagal menyiapkan ekspor WebM. Pratinjau tetap tersedia.";
  }
});
timeline.addEventListener("input", () => {
  if (!scene) return;
  const next = Number(timeline.value);
  if (!Number.isFinite(next)) return;
  setPlaying(false); position = next; draw();
});
play.addEventListener("click", () => setPlaying(!playing));
file.addEventListener("change", () => {
  clearVideo();
  const selected = file.files[0];
  if (!selected) return;
  const types = ["video/mp4", "video/webm", "video/quicktime", "application/octet-stream", ""];
  if (!types.includes(selected.type) || !/\.(mp4|webm|mov)$/i.test(selected.name) || !selected.size || selected.size > 200 * 1024 * 1024) {
    status.textContent = "Pilih MP4, WebM, atau MOV; maksimal 200 MB. Tidak ada file yang dikirim.";
    file.value = ""; return;
  }
  source = URL.createObjectURL(selected);
  video.src = source; video.hidden = false;
  status.textContent = "Video dibuka di perangkat saja. Isinya belum dianalisis oleh AI.";
});
video.addEventListener("error", () => {
  if (!source) return;
  clearVideo(); file.value = "";
  status.textContent = "Codec video tidak bisa diputar di browser ini. Coba MP4 atau WebM lain.";
});
el("[data-storyboard]").addEventListener("click", () => {
  const prompt = idea.value.trim();
  if (!prompt) { status.textContent = "Tulis ide dan jelaskan bagian video yang ingin ditiru, jika ada."; idea.focus(); return; }
  const format = mode.value === "4d" ? "3D dengan perubahan bentuk sepanjang waktu (mode 4D)" : mode.value.toUpperCase();
  const duration = source && Number.isFinite(video.duration) ? " Durasi video referensi lokal " + Math.round(video.duration) + " detik; tidak ada gambar atau audio referensi yang terlampir." : "";
  const request = "Buat storyboard animasi " + format + " dari ide berikut. Rinci adegan, waktu, gerakan kamera, cahaya, dan transisi. Jangan klaim membuat video jadi." + duration + "\n\nIde: " + prompt;
  prefillChat(request, prompt, status);
});
function prefillChat(request, ideaText, notice, textOnly = false) {
  const existing = composer.value.trim();
  if (textOnly && existing && existing !== ideaText) {
    notice.textContent = "Masih ada draf chat lain. Kirim atau kosongkan draf itu sebelum mengisi rencana JSON.";
    return;
  }
  if (textOnly && (window.ARYANZZComposerAttachment?.current?.()
    || window.ARYANZZFileWorkspace?.current?.() || window.ARYANZZLocalMedia?.current?.())) {
    notice.textContent = "Lepaskan lampiran dari chat sebelum meminta rencana JSON teks saja.";
    return;
  }
  const combined = existing && existing !== ideaText ? existing + "\n\n" + request : request;
  const capacity = composer.maxLength > 0 ? composer.maxLength : 4500;
  if (combined.length > capacity) {
    notice.textContent = "Pesan chat sudah terlalu panjang. Ringkas draf sebelum menambahkan permintaan."; return;
  }
  composer.value = combined;
  composer.dispatchEvent(new Event("input", { bubbles: true }));
  returnToChat = true; dialog.close();
  return true;
}
el("[data-ask-plan]").addEventListener("click", () => {
  const prompt = idea.value.trim();
  if (!prompt) { planStatus.textContent = "Tulis ide animasi terlebih dahulu."; idea.focus(); return; }
  const request = "Jawab langsung di chat dengan satu objek JSON valid untuk rencana gerak Shiro. Jangan buat file, dan jangan gunakan Markdown, komentar, kode, atau kata tambahan. "
    + "Gunakan tepat enam kunci: mode (2d, 3d, 4d; pilih " + mode.value + "), shape (circle, square, star untuk 2d; square wajib untuk 3d dan 4d), "
    + "color (warna RGB #RRGGBB), motion (turn, slide, bounce), direction (left, right), duration (bilangan bulat 2–20 detik). "
    + "Mode 4d berarti bentuk 3D berubah sepanjang waktu. Hasil hanya rencana, bukan video. Tidak ada video referensi yang dikirim.\n\nIde: " + prompt;
  if (prefillChat(request, prompt, planStatus, true)) stagedPlan = composer.value.trim();
});
composer.addEventListener("input", () => {
  if (stagedPlan && composer.value.trim() !== stagedPlan) stagedPlan = "";
});
window.ARYANZZShiroMotionBridge = Object.freeze({
  matches: text => Boolean(stagedPlan) && text === stagedPlan,
  resetDraft: () => { stagedPlan = ""; },
  claim(text) {
    if (!stagedPlan || text !== stagedPlan) return null;
    stagedPlan = "";
    const token = {};
    planClaims.add(token);
    return token;
  },
  offer(token, answer, card, isCurrent) {
    if (!token || !planClaims.has(token)) return;
    planClaims.delete(token);
    const proposal = typeof answer === "string" ? decodeScene(answer) : null;
    const actions = card?.querySelector(".ary-ai-message-actions");
    if (!proposal || !actions || !ctx || !isCurrent()) return;
    const apply = document.createElement("button");
    apply.type = "button";
    apply.textContent = "Pakai rencana di Animasi";
    apply.addEventListener("click", () => {
      if (!isCurrent()) return;
      mode.value = proposal.mode;
      activateScene(proposal);
      status.textContent = "Pratinjau lokal " + proposal.mode.toUpperCase() + " memakai rencana dari balasan ini.";
      if (!dialog.open) dialog.showModal();
      // The previous visit may have left the input panel scrolled to the bottom.
      dialog.scrollTop = 0;
      el("[data-close]").focus({ preventScroll:true });
    });
    actions.append(apply);
  }
});
})();
