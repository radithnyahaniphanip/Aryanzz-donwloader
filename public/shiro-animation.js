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
  + '<label data-duration-row hidden for="shiroMotionDuration">Durasi klip <select id="shiroMotionDuration" aria-describedby="shiroDurationHint"><option value="">Dari ide</option><option value="15">15 detik</option><option value="30">30 detik</option><option value="60">60 detik</option></select><small id="shiroDurationHint">Maks. 60 detik per file. Buat beberapa klip untuk video lebih panjang.</small></label>'
  + '<div class="shiro-motion-row" data-controls hidden><button type="button" data-play>Putar</button><label for="shiroMotionTime">Garis waktu <input id="shiroMotionTime" type="range" min="0" max="6" step=".01" value="0"></label><output for="shiroMotionTime"></output></div>'
  + '<p>Studio ini memakai prompt teks. Video referensi tidak dipilih, diproses, atau dikirim.</p>'
  + '<p data-status role="status" aria-live="polite"></p><button type="button" data-storyboard>Isi chat untuk minta storyboard</button>'
  + '<div class="shiro-motion-row" data-export hidden><button type="button" data-record>Buat file WebM</button><button type="button" data-record-mp4 hidden>Buat file MP4</button><button type="button" data-cancel-record hidden>Batalkan pembuatan WebM</button><a data-download hidden download="Animasi-Shiro.webm">Unduh WebM</a></div><p data-export-status role="status" aria-live="polite" hidden></p>'
  + '<details><summary>Rencana animasi dari chat</summary><p>Siapkan pertanyaan, lalu kirim sendiri lewat provider yang dipilih di chat. Tempel jawaban JSON untuk membuat pratinjau. Video referensi tidak dikirim.</p><button type="button" data-ask-plan>Isi chat untuk minta rencana JSON</button><p>Jika jawaban lengkap dan valid, pakai tombol di balasan. Jika tidak muncul, salin rencana di bawah.</p><label for="shiroMotionScene">Rencana JSON dari chat</label><textarea id="shiroMotionScene" maxlength="2048" rows="4" spellcheck="false" placeholder="Tempel jawaban JSON, bukan kode program"></textarea><button type="button" data-apply-plan>Terapkan rencana JSON</button><p data-plan-status role="status" aria-live="polite"></p></details>';
(byId("aiStudio") || document.body).append(dialog);

const el = selector => dialog.querySelector(selector);
const idea = byId("shiroMotionPrompt"), mode = byId("shiroMotionMode"), timeline = byId("shiroMotionTime");
const durationSelect = byId("shiroMotionDuration"), durationRow = el("[data-duration-row]");
const status = el("[data-status]"), canvas = el("canvas");
const controls = el("[data-controls]"), play = el("[data-play]"), time = el("output");
const ctx = canvas.getContext("2d");
const exportControls = el("[data-export]"), recordButton = el("[data-record]");
const mp4Button = el("[data-record-mp4]");
const cancelRecord = el("[data-cancel-record]"), download = el("[data-download]");
const exportStatus = el("[data-export-status]");
const sceneText = byId("shiroMotionScene"), planStatus = el("[data-plan-status]");
let stagedPlan = "";
const planClaims = new WeakSet();
let recording = null, resultUrl = null;
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
const MAX_LOCAL_SECONDS = 60;
let originalScene = null;
let scene = null, position = 0, epoch = null, raf = 0, playing = false, returnToChat = false;
const colors = [
  [/\b(?:pink|merah muda)\b/i, "#ff95d0"],
  [/\b(?:ungu|purple|violet)\b/i, "#aa83ff"], [/\b(?:biru|blue)\b/i, "#6ba4ff"],
  [/\b(?:merah|red)\b/i, "#f67881"], [/\b(?:hijau|green)\b/i, "#60dfaa"],
  [/\b(?:kuning|yellow|emas|gold)\b/i, "#fbd275"],
  [/\b(?:oranye|jingga|orange)\b/i, "#ffaa70"]
];
function plan(text, kind) {
  const seconds = text.match(/\b(\d{1,3})(?:[.,]\d+)?\s*(?:detik|seconds?|secs?)\b/i);
  const duration = seconds ? Math.max(2, Math.min(MAX_LOCAL_SECONDS, Number(seconds[1]))) : 6;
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
// Original procedural scene. Depth comes from projecting corridor geometry and actors.
function horrorHall(ctx, position) {
  const {width:w,height:h}=ctx.canvas;
  const t=position, shift=Math.sin(t*1.15)*9, horizon=h*.49;
  const project=(x,y,z)=>[w*.5+(x+shift*.025)*175/z,horizon+(y+.025*Math.sin(t*3.5))*175/z];
  const poly=(points,fill,stroke)=>{
    ctx.beginPath();
    points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
    ctx.closePath();
    if(fill){ctx.fillStyle=fill;ctx.fill();}
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=.7;ctx.stroke();}
  };
  const p=(x,y,z)=>project(x,y,z);
  ctx.fillStyle="#100b17";ctx.fillRect(0,0,w,h);
  const near=.57, far=22;
  poly([p(-1.75,1.2,near),p(-1.75,1.2,far),p(1.75,1.2,far),p(1.75,1.2,near)],"#241a28");
  poly([p(-1.75,-1.2,near),p(-1.75,-1.2,far),p(1.75,-1.2,far),p(1.75,-1.2,near)],"#171521");
  for(const side of [-1,1]){
    const x=1.75*side;
    poly([p(x,-1.2,near),p(x,-1.2,far),p(x,1.2,far),p(x,1.2,near)],side===-1?"#302336":"#251b30");
  }
  // Moving perspective lines and doorways sell the camera's forward movement.
  const advance=(t*.72)%1.8;
  for(let i=11;i>=0;i--){
    const z=.85+i*1.8-advance;
    if(z<near)continue;
    poly([p(-1.74,1.19,z),p(1.74,1.19,z),p(1.74,1.19,z+.045),p(-1.74,1.19,z+.045)],"#594457");
    for(const side of [-1,1]){
      const x=side*1.74;
      poly([p(x,1.18,z),p(x,-1.15,z),p(x,-1.15,z+.32),p(x,1.18,z+.32)],"#56384d","#674c62");
    }
    // World-space seams, boards and damaged plaster slide with the camera.
    // Skip distant subpixel detail so long mobile recordings keep a small paint budget.
    if(i<6) {
      for(const side of [-1,1]) {
        const x=side*1.738, zg=z+.38;
        const tone=i%2?"#382737":"#412e41";
        poly([p(x,-.74,zg),p(x,-.70,zg+.24),p(x,-.39,zg+.95),p(x,-.33,zg+.43)],tone);
        for(const row of [-.37,.12,.58]) {
          poly([p(x,row,zg),p(x,row,zg+1.25),p(x,row+.017,zg+1.25),p(x,row+.017,zg)],"#221a2b");
        }
      }
      for(const x of [-.88,0,.88]) {
        poly([p(x,1.184,z+.07),p(x,1.184,z+1.55),p(x+.023,1.184,z+1.55),p(x+.023,1.184,z+.07)],"#3e3143");
      }
    }
    const [lx,ly]=p(0,-1.06,z), beam=175/z;
    const glow=ctx.createRadialGradient(lx,ly,0,lx,ly,beam*.8);
    glow.addColorStop(0,"rgba(225,49,67,"+(.16+Math.sin(t*2.1+i)*.035)+")");
    glow.addColorStop(1,"rgba(225,49,67,0)");
    ctx.fillStyle=glow;ctx.fillRect(lx-beam,ly-beam,beam*2,beam*2);
    poly([p(-.38,-1.16,z),p(.38,-1.16,z),p(.38,-1.16,z+.24),p(-.38,-1.16,z+.24)],"#d96165");
  }
  // Simple projected 3D prop geometry: a crate against the moving wall.
  for(let i=4;i>=0;i--){
  const crateZ=.57+i*3-((t*.72)%3);
  if(crateZ<near)continue;
  const c=(x,y,z)=>p(x,y,z+crateZ);
  poly([c(1.06,.75,0),c(1.54,.75,0),c(1.54,.75,.43),c(1.06,.75,.43)],"#674951","#8e6269");
  poly([c(1.06,.75,0),c(1.06,.75,.43),c(1.06,1.19,.43),c(1.06,1.19,0)],"#442e40");
  poly([c(1.06,.75,0),c(1.54,.75,0),c(1.54,1.19,0),c(1.06,1.19,0)],"#533846","#795364");
  poly([c(1.08,.8,-.002),c(1.51,1.13,-.002),c(1.51,1.17,-.002),c(1.08,.84,-.002)],"#78535a");
  }
  // A moving silhouette with alternating stride, independent of the camera.
  const z=4.6+.55*Math.cos(t*.41), x=.68*Math.sin(t*.92), gait=Math.sin(t*5.1), y=.03*Math.cos(t*10.2);
  const limb=(a,b,width)=>{
    const from=p(...a),to=p(...b);
    ctx.strokeStyle="#0d0911";ctx.lineWidth=width*175/z;ctx.lineCap="round";
    ctx.beginPath();ctx.moveTo(...from);ctx.lineTo(...to);ctx.stroke();
  };
  const [sx,sy]=p(x,1.14,z);
  ctx.fillStyle="rgba(6,3,9,.62)";ctx.beginPath();ctx.ellipse(sx,sy,24,7,0,0,Math.PI*2);ctx.fill();
  for(const side of [-1,1]){
    limb([x+side*.14,.49+y,z],[x+side*(.16+.04*gait),1.15,z+side*gait*.45],.13);
    limb([x+side*.22,-.35+y,z],[x+side*.32,.41+y,z-side*gait*.24],.11);
  }
  poly([p(x-.25,-.39+y,z),p(x+.25,-.39+y,z),p(x+.17,.53+y,z),p(x-.17,.53+y,z)],"#100a14");
  const [hx,hy]=p(x,-.63+y,z);
  ctx.fillStyle="#100a14";ctx.beginPath();ctx.ellipse(hx,hy,26/z,34/z,0,0,Math.PI*2);ctx.fill();
  const shade=ctx.createRadialGradient(w*.5,h*.44,h*.21,w*.5,h*.44,w*.55);
  shade.addColorStop(0,"rgba(2,0,7,0)");shade.addColorStop(1,"rgba(2,0,7,.84)");
  ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
}
function drawScene(ctx, scene, position) {
  if (scene.preset === "horror-hall") {
    ctx.save(); horrorHall(ctx,position); ctx.restore(); return;
  }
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
el("[data-close]").addEventListener("click", () => dialog.close());
dialog.addEventListener("close", () => {
  setPlaying(false);
  endRecording(true); clearExport();
  (returnToChat ? composer : (plus || composer)).focus({ preventScroll: true });
  returnToChat = false;
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) return;
  setPlaying(false);
  if (recording) {
    endRecording(true);
    exportStatus.textContent = "Ekspor dibatalkan saat halaman tidak terlihat.";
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
  const special=horrorIntent(idea.value);
  if(special&&mode.value==="3d"){
    if(!special.supported){status.textContent="Preset horor menerima 2–60 detik, tanpa suara. Ubah draf atau pilih bentuk lain.";return;}
    activateScene(special);
    status.textContent="Lorong horor 3D siap. Kamera maju dan bayangan berjalan. Pratinjau lokal, tanpa suara.";
    return;
  }
  activateScene(plan(idea.value, mode.value));
  status.textContent = scene.mode === "2d"
    ? "Pola lokal 2D siap. Prompt bisa menetapkan warna, bentuk, gerakan, dan durasi."
    : "Pola lokal " + scene.mode.toUpperCase() + " siap. Pratinjau ruang memakai bentuk kubus.";
});
durationSelect.addEventListener("change", () => {
  if (!originalScene) return;
  const requested = Number(durationSelect.value);
  if (durationSelect.value && ![15,30,60].includes(requested)) return;
  activateScene({ ...originalScene, duration:requested || originalScene.duration }, true);
});
function activateScene(value, keepDuration = false) {
  if (!keepDuration) {
    originalScene = value;
    durationSelect.value = "";
    durationSelect.options[0].textContent = "Dari ide (" + value.duration + " detik)";
  }
  durationRow.hidden = false;
  endRecording(true); clearExport();
  scene = value;
  canvas.hidden = controls.hidden = exportControls.hidden = false;
  exportStatus.hidden = false;
  mp4Button.hidden = !recordMime("MP4");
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
  recordButton.disabled = mp4Button.disabled = durationSelect.disabled = false; cancelRecord.hidden = true;
}
cancelRecord.addEventListener("click", () => {
  if (!recording) return;
  const format = recording.format;
  endRecording(true); exportStatus.textContent = "Pembuatan " + format + " dibatalkan.";
});
function recordMime(format) {
  if (typeof MediaRecorder !== "function" || typeof MediaRecorder.isTypeSupported !== "function" || typeof canvas.captureStream !== "function") return "";
  const candidates = format === "MP4"
    ? ["video/mp4;codecs=avc1.42001f", "video/mp4;codecs=avc1"]
    : ["video/webm;codecs=vp8", "video/webm;codecs=vp9", "video/webm"];
  return candidates.find(type => MediaRecorder.isTypeSupported(type)) || "";
}
async function verifyContainer(blob, format) {
  if (format === "WebM") {
    const bytes = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
    return bytes.length === 4 && bytes[0] === 26 && bytes[1] === 69 && bytes[2] === 223 && bytes[3] === 163;
  }
  const view = new DataView(await blob.arrayBuffer()), seen = new Set();
  for (let pos = 0; pos + 8 <= view.byteLength;) {
    let size = view.getUint32(pos), header = 8;
    const name = String.fromCharCode(...[4,5,6,7].map(i => view.getUint8(pos + i)));
    if (pos === 0 && name !== "ftyp") return false;
    if (size === 1) {
      if (pos + 16 > view.byteLength || view.getUint32(pos + 8) !== 0) return false;
      size = view.getUint32(pos + 12); header = 16;
    } else if (size === 0) size = view.byteLength - pos;
    if (size < header || size > view.byteLength - pos) return false;
    if (size > header) seen.add(name);
    pos += size;
    if (pos === view.byteLength) return ["ftyp","moov","mdat"].every(type => seen.has(type));
  }
  return false;
}
recordButton.addEventListener("click", () => startRecording("WebM"));
mp4Button.addEventListener("click", () => startRecording("MP4"));
function startRecording(format) {
  if (!scene || recording) return;
  clearExport();
  const mime = recordMime(format);
  if (!mime) {
    exportStatus.textContent = "Browser ini belum mendukung ekspor " + format + ". " + (format === "MP4" && recordMime("WebM") ? "Pilih WebM." : "Pratinjau tetap bisa diputar.");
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
    const recorder = new MediaRecorder(stream, { mimeType:mime, videoBitsPerSecond:snapshot.duration > 20 ? 850000 : 1200000 });
    const run = { recorder, stream, frame:0, cancelled:false, parts:[], bytes:0, format };
    recording = run;
    recordButton.disabled = mp4Button.disabled = durationSelect.disabled = true; cancelRecord.hidden = false;
    cancelRecord.textContent = "Batalkan pembuatan " + format;
    exportStatus.textContent = "Membuat " + format + " · 0 / " + snapshot.duration + " dtk. Jangan tutup tab.";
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
      exportStatus.textContent = "Gagal membuat " + format + " di browser ini." + (format === "MP4" && recordMime("WebM") ? " Pilih WebM." : "");
    });
    recorder.addEventListener("stop", async () => {
      if (run.cancelled || !dialog.open || recording !== run) return;
      stream.getTracks().forEach(track => track.stop());
      const extension = format.toLowerCase();
      const actual = (recorder.mimeType || "").split(";")[0].trim().toLowerCase();
      const blob = new Blob(run.parts, { type: "video/" + extension });
      const verified = actual === blob.type && await verifyContainer(blob, format).catch(() => false);
      if (run.cancelled || !dialog.open || recording !== run) return;
      recording = null;
      recordButton.disabled = mp4Button.disabled = durationSelect.disabled = false; cancelRecord.hidden = true;
      if (!verified) {
        exportStatus.textContent = "Browser tidak membuat " + format + " yang valid." + (format === "MP4" && recordMime("WebM") ? " Pilih WebM." : "");
        return;
      }
      resultUrl = URL.createObjectURL(blob);
      download.download = "Animasi-Shiro." + extension;
      download.textContent = "Unduh " + format;
      download.href = resultUrl; download.hidden = false;
      exportStatus.textContent = format + " siap diunduh. File dibuat di perangkat tanpa suara.";
    });
    const start = performance.now();
    recorder.start(250);
    let displayedSeconds = 0;
    const render = now => {
      if (recording !== run || run.cancelled) return;
      const elapsed = Math.max(0, (now - start) / 1000);
      drawScene(target, snapshot, Math.min(snapshot.duration, elapsed));
      const seconds = Math.min(snapshot.duration, Math.floor(elapsed));
      if (seconds !== displayedSeconds && (seconds % 5 === 0 || seconds === snapshot.duration)) {
        displayedSeconds = seconds;
        exportStatus.textContent = "Membuat " + format + " · " + seconds + " / " + snapshot.duration + " dtk. Jangan tutup tab.";
      }
      if (elapsed >= snapshot.duration) {
        recorder.stop(); // Keep tracks alive until onstop flushes encoded data.
      } else run.frame = requestAnimationFrame(render);
    };
    run.frame = requestAnimationFrame(render);
  } catch {
    if (recording) endRecording(true);
    else stream?.getTracks().forEach(track => track.stop());
    exportStatus.textContent = "Gagal menyiapkan ekspor " + format + ". " + (format === "MP4" && recordMime("WebM") ? "Pilih WebM." : "Pratinjau tetap tersedia.");
  }
}
timeline.addEventListener("input", () => {
  if (!scene) return;
  const next = Number(timeline.value);
  if (!Number.isFinite(next)) return;
  setPlaying(false); position = next; draw();
});
play.addEventListener("click", () => setPlaying(!playing));
el("[data-storyboard]").addEventListener("click", () => {
  const prompt = idea.value.trim();
  if (!prompt) { status.textContent = "Tulis ide animasi terlebih dahulu."; idea.focus(); return; }
  const format = mode.value === "4d" ? "3D dengan perubahan bentuk sepanjang waktu (mode 4D)" : mode.value.toUpperCase();
  const request = "Buat storyboard animasi " + format + " dari ide berikut. Rinci adegan, waktu, gerakan kamera, cahaya, dan transisi. Jangan klaim membuat video jadi.\n\nIde: " + prompt;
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
  const request = "Jawab langsung di chat dengan satu objek JSON valid untuk rencana gerak Shiro. Jangan buat file, dan jangan gunakan Markdown, komentar, atau teks tambahan. "
    + "Gunakan tepat enam kunci: mode (2d, 3d, 4d; pilih " + mode.value + "), shape (circle, square, star untuk 2d; square wajib untuk 3d dan 4d), "
    + "color (warna RGB #RRGGBB), motion (turn, slide, bounce), direction (left, right), duration (bilangan bulat 2–20 detik). "
    + "Mode 4d berarti bentuk 3D berubah sepanjang waktu. Hasil hanya rencana, bukan video. Tidak ada video referensi yang dikirim.\n\nIde: " + prompt;
  if (prefillChat(request, prompt, planStatus, true)) stagedPlan = composer.value.trim();
});
composer.addEventListener("input", () => {
  if (stagedPlan && composer.value.trim() !== stagedPlan) stagedPlan = "";
});
function horrorIntent(text) {
  const m=text.trim().match(/^(?:(?:tolong|coba|shiro)[ ,:]+)*(?:buat(?:kan)?|bikin(?:kan)?|render|hasilkan)\s+(?:(?:video|klip)\s+)?animasi\s+(?:(?:horror|horor)\s+3\s*d\b|3\s*d\s+(?:horror|horor)\b)([\s\S]*)$/i);
  if(!m)return null;
  const details=m[1].trim();
  const tail=details.match(/^(?:(?:(?:selama|durasi)\s+)?(\d+)\s+detik\s*)?(?:(?:tanpa suara|mp4|webm|dong|ya)\s*)?[.!?]?$/i);
  const duration=tail?.[1]?Number(tail[1]):6;
  const durationInvalid=Boolean(tail)&&(duration<2||duration>MAX_LOCAL_SECONDS);
  return {kind:"3d",supported:Boolean(tail)&&!durationInvalid,durationInvalid,preset:"horror-hall",duration};
}
function localPromptIntent(text) {
  if (typeof text !== "string") return null;
  if (text.length <= 1200) {
    const horror = horrorIntent(text);
    if (horror) return horror;
  }
  const request = text.trim().match(/^(?:(?:tolong|coba|please|bisa(?:kah)?|shiro)[ ,:]+)*(?:buat(?:kan)?|bikin(?:kan)?|render|hasilkan|create|make)\s+(?:(?:saya|aku|me)\s+)?(?:(?:file|klip|video)\s+)?(?:animasi|animation)\s+([234])\s*d\b/i);
  if (!request) return null;
  const kind = request[1] + "d";
  const details = text.trim().slice(request[0].length).trim().toLowerCase();
  if (text.length > 1200) return { kind, supported: false };
  const seconds = [...details.matchAll(/\b(\d+)\s*(?:detik|seconds?|secs?)\b/g)];
  if (seconds.length > 1 || seconds.some(m => Number(m[1]) < 2 || Number(m[1]) > MAX_LOCAL_SECONDS))
    return { kind, supported: false, durationInvalid:true };
  const remaining = details
    .replace(/\b(?:tanpa suara|tanpa audio|no audio|without audio|merah muda)\b/g, "")
    .replace(/\b16\s*:\s*9\b/g, "")
    .replace(/\b\d+\s*(?:detik|seconds?|secs?)\b/g, "");
  // Unrecognized subjects, portrait, sound, scene instructions, etc. must
  // not silently turn into a default shape or fall through to paid video.
  const tokens = remaining.replace(/[.,!?;:]+/g, " ").trim().split(/\s+/).filter(Boolean);
  const safe = /^(?:dong|ya|please|sederhana|simple|lokal|local|selama|durasi|for|dengan|with|bentuk|shape|warna|color|colour|gerak|ke|to|the|a|mp4|webm|silent|senyap|landscape|horizontal|bulat|lingkaran|circle|bintang|star|kotak|persegi|kubus|cube|square|pink|ungu|purple|violet|biru|blue|merah|red|hijau|green|kuning|yellow|emas|gold|oranye|jingga|orange|berputar|putar|rotate|turn|lompat|pantul|bounce|jump|geser|meluncur|slide|kiri|left|kanan|right)$/;
  const supported = !/\d[.,]\d/.test(details) && !tokens.some(t => !safe.test(t)) &&
    (kind === "2d" || !tokens.some(t => /^(?:bulat|lingkaran|circle|bintang|star)$/.test(t)));
  return { kind, supported };
}
function localPromptMode(text) {
  const intent = localPromptIntent(text);
  return intent?.supported ? intent.kind : "";
}
window.ARYANZZShiroMotionBridge = Object.freeze({
  localPromptMode,
  localPromptIntent,
  openLocalPrompt(text) {
    const intent = localPromptIntent(text);
    if (!intent?.supported || !ctx) return false;
    const {kind}=intent;
    if (plus && menu && !menu.hidden) plus.click();
    idea.value = text;
    mode.value = kind;
    activateScene(intent.preset ? intent : plan(text, kind));
    status.textContent = intent.preset ? "Lorong horor 3D siap. Kamera maju dan bayangan berjalan. Pratinjau lokal, tanpa suara." : "Pola lokal " + kind.toUpperCase() + " siap. Bentuk, warna, gerak dan durasi mengikuti pola yang didukung; bukan video generatif.";
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    el("[data-close]").focus({ preventScroll: true });
    return true;
  },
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
