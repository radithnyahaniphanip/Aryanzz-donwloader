import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

const read = (name) => readFile(new URL("../" + name, import.meta.url), "utf8");
const html = await read("public/index.html");
const sw = await read("public/sw.js");
for (const ext of ["js", "css"]) assert.ok(sw.includes('"/shiro-animation.' + ext + '?v=__ARYANZZ_VERSION__"'));
const getTag = (pattern) => { const value = html.match(pattern)?.[0]; assert.ok(value); return value; };
const plus = getTag(/<button id="aryAiComposerPlus"[^>]*>[^<]*<\/button>/);
const entry = getTag(/<button id="aryAiPlusAnimation"[^>]*>.*?<\/button>/);
const composer = getTag(/<textarea id="aryAiPrompt"[^>]*><\/textarea>/);
assert.match(html, /<script src="\/shiro-animation\.js\?v=__ARYANZZ_VERSION__" defer><\/script>/);
assert.match(html, /href="\/shiro-animation\.css\?v=__ARYANZZ_VERSION__"/);

const browser = await chromium.launch();
try {
  const p = await browser.newPage({ viewport: { width: 393, height: 852 }, isMobile: true,
    deviceScaleFactor: 1, hasTouch: true, reducedMotion: "reduce" });
  const errors = [], requests = [];
  p.on("pageerror", error => errors.push(error.message));
  p.on("request", request => { if (/^https?:/.test(request.url())) requests.push(request.url()); });
  await p.setContent('<meta name="viewport" content="width=device-width, initial-scale=1"><section id="aiStudio">' + plus
    + '<div id="aryAiComposerPlusMenu" hidden>' + entry + "</div>" + composer + "</section>");
  await p.evaluate(() => {
    document.querySelector("#aryAiPrompt").addEventListener("input", () => { window.inputEvents = (window.inputEvents || 0) + 1; });
  });
  await p.addStyleTag({ content: await read("public/text-protection.css") });
  await p.addScriptTag({ content: await read("public/text-protection.js") });
  await p.addScriptTag({ content: await read("public/ai-composer-plus.js") });
  await p.addScriptTag({ content: await read("public/ai-auto-artifacts.js") });
  await p.addStyleTag({ content: await read("public/shiro-animation.css") });
  await p.addScriptTag({ content: await read("public/shiro-animation.js") });
  await p.locator("#aryAiComposerPlus").tap();
  await p.locator("#aryAiPlusAnimation").tap();
  const d = p.getByRole("dialog", { name: "Studio Animasi Shiro" });
  await d.waitFor();
  const bbox = await d.boundingBox();
  assert.ok(bbox.width < 393 && bbox.x >= 0 && bbox.width + bbox.x <= 393);
  assert.equal(await p.locator("#aryAiComposerPlusMenu").isVisible(), false);
  const idea = d.getByRole("textbox", { name: "Ide animasi" });
  const select = d.locator("select");
  const timeline = d.getByRole("slider");
  const body = d.locator("canvas");
  const draw = d.getByRole("button", { name: "Buat pratinjau" });
  await draw.tap();
  assert.match(await d.locator("[data-status]").textContent(), /Tulis ide/);
  await idea.fill("2D bintang ungu geser ke kiri selama 8 detik");
  assert.equal(await idea.evaluate(n => getComputedStyle(n).userSelect), "text");
  assert.equal(await idea.evaluate(n => n.dispatchEvent(new Event("copy", { bubbles:true, cancelable:true }))), true);
  assert.equal(await select.inputValue(), "2d");
  await draw.tap();
  assert.equal(await timeline.getAttribute("max"), "8");
  assert.equal(await d.getByRole("button", { name: "Putar" }).count(), 1);
  const snapshot = () => body.evaluate(c => c.toDataURL());
  const sample2d = await snapshot();
  await timeline.evaluate(n => { n.value = "2"; n.dispatchEvent(new Event("input", { bubbles: true })); });
  assert.notEqual(sample2d, await snapshot());

  await idea.fill("3D kubus biru berputar");
  assert.equal(await select.inputValue(), "3d");
  await draw.tap();
  const sample3d = await snapshot();
  assert.notEqual(sample2d, sample3d);
  await idea.fill("4D kubus merah berubah bentuk selama 6 detik");
  assert.equal(await select.inputValue(), "4d");
  await draw.tap();
  const sample4d = await snapshot();
  assert.notEqual(sample3d, sample4d);
  await timeline.evaluate(n => { n.value = "1.5"; n.dispatchEvent(new Event("input", { bubbles: true })); });
  assert.notEqual(sample4d, await snapshot());
  await d.getByRole("button", { name: "Putar" }).tap();
  await p.waitForFunction(() => Number(document.querySelector("#shiroMotionTime").value) > 1.55);
  await d.getByRole("button", { name: "Jeda" }).tap();

  const clipBytes = await p.evaluate(async () => {
    const c = document.createElement("canvas"); c.width = c.height = 48;
    const g = c.getContext("2d"), track = c.captureStream(24), rec = new MediaRecorder(track, { mimeType: "video/webm" });
    const parts = [];
    const data = new Promise(resolve => rec.addEventListener("stop", resolve, { once:true }));
    rec.addEventListener("dataavailable", e => parts.push(e.data));
    rec.start();
    const ticker = setInterval(() => { g.fillStyle = "#8ab2fc"; g.fillRect(0, 0, 48, 48); }, 30);
    await new Promise(resolve => setTimeout(resolve, 550));
    clearInterval(ticker); rec.stop(); await data;
    track.getTracks().forEach(t => t.stop());
    return [...new Uint8Array(await new Blob(parts).arrayBuffer())];
  });
  const video = d.locator("video");
  const ref = d.locator("input[type=file]");
  await ref.setInputFiles({ name:"bukan-video.svg", mimeType:"image/svg+xml", buffer:Buffer.from("<svg/>") });
  assert.equal(await video.isVisible(), false);
  assert.match(await d.locator("[data-status]").textContent(), /Tidak ada file yang dikirim/);
  await ref.setInputFiles({ name:"referensi.webm", mimeType:"video/webm", buffer:Buffer.from(clipBytes) });
  await p.waitForFunction(() => document.querySelector("#shiroMotion video").readyState >= 1);
  assert.match(await video.getAttribute("src"), /^blob:/);
  assert.match(await d.locator("[data-status]").textContent(), /belum dianalisis/);
  // Cancellation never offers a file, even with a valid selected local reference.
  const save = d.getByRole("button", { name:"Buat file WebM" });
  const cancel = d.getByRole("button", { name:"Batalkan pembuatan WebM" });
  const downloadLink = d.getByRole("link", { name:"Unduh WebM" });
  const exportNote = d.locator("[data-export-status]");
  await idea.fill("4D kubus merah berubah bentuk 2 detik");
  await draw.tap();
  await save.tap();
  await cancel.tap();
  assert.match(await exportNote.textContent(), /dibatalkan/);
  assert.equal(await downloadLink.count(), 0);

  await save.tap();
  await downloadLink.waitFor({ timeout:10000 });
  assert.match(await exportNote.textContent(), /WebM siap/);
  const downloadPromise = p.waitForEvent("download");
  await downloadLink.tap();
  const transfer = await downloadPromise;
  assert.equal(transfer.suggestedFilename(), "Animasi-Shiro.webm");
  assert.equal(await transfer.failure(), null);
  const exported = await readFile(await transfer.path());
  assert.ok(exported.length > 3000 && exported.length < 12 * 1024 * 1024);
  assert.equal(exported.subarray(0,4).toString("hex"), "1a45dfa3");
  const playback = await p.evaluate(async bytes => {
    const clip = document.createElement("video");
    const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type:"video/webm" }));
    clip.muted = true; clip.playsInline = true;
    const timeout = (promise, message) => {
      let timer;
      return Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), 7000); })]).finally(() => clearTimeout(timer));
    };
    const once = name => new Promise(resolve => clip.addEventListener(name, resolve, { once:true }));
    try {
      const loaded = once("loadeddata"); clip.src = url; await timeout(loaded, "WebM decode");
      const c = document.createElement("canvas"); c.width = clip.videoWidth; c.height = clip.videoHeight;
      const g = c.getContext("2d");
      const frame = () => { g.drawImage(clip,0,0); return c.toDataURL(); };
      const first = frame();
      const look = clip.captureStream ? clip.captureStream() : null;
      await clip.play();
      await timeout(new Promise(resolve => { clip.addEventListener("timeupdate", () => { if (clip.currentTime >= 0.55) resolve(); }); }), "WebM real playback");
      const last = frame();
      const audio = look?.getAudioTracks().length ?? null;
      look?.getTracks().forEach(track => track.stop());
      return { width:c.width, height:c.height, advancing:clip.currentTime >= 0.55, changing:first !== last, audio };
    } finally {
      clip.pause(); clip.removeAttribute("src"); clip.load(); URL.revokeObjectURL(url);
    }
  }, [...exported]);
  assert.deepEqual(playback, { width:480, height:270, advancing:true, changing:true, audio:0 });
  assert.equal(await video.isVisible(), true);
  assert.match(await video.getAttribute("src"), /^blob:/);

  // Unsupported MediaRecorder support yields a helpful message, keeps preview available, and offers no file.
  await p.evaluate(() => {
    window.originalRecorder = window.MediaRecorder;
    window.MediaRecorder = undefined;
  });
  await save.tap();
  assert.match(await exportNote.textContent(), /belum mendukung ekspor WebM/);
  assert.equal(await downloadLink.count(), 0);
  assert.equal(await body.isVisible(), true);
  await p.evaluate(() => { window.MediaRecorder = window.originalRecorder; });
  await d.getByRole("button", { name: "Isi chat untuk minta storyboard" }).tap();
  assert.equal(await d.isVisible(), false);
  const prompt = await p.locator("#aryAiPrompt").inputValue();
  assert.match(prompt, /Buat storyboard animasi 3D dengan perubahan bentuk sepanjang waktu/);
  assert.match(prompt, /4D kubus merah/);
  assert.ok(!prompt.includes("blob:") && !prompt.includes("referensi.webm"));
  await p.waitForFunction(() => !document.querySelector("#shiroMotion video").hasAttribute("src"));
  assert.equal(await p.locator("#shiroMotion video").getAttribute("src"), null);
  await p.waitForFunction(() => document.activeElement?.id === "aryAiPrompt");
  assert.equal(await p.evaluate(() => window.inputEvents), 1);

  // A real composer entry path asks for schema-constrained text, but never sends it.
  await p.locator("#aryAiComposerPlus").tap();
  await p.locator("#aryAiPlusAnimation").tap();
  await d.getByText("Rencana animasi dari chat", { exact:true }).tap();
  const askButton = d.getByRole("button", { name:"Isi chat untuk minta rencana JSON" });
  await askButton.tap();
  assert.match(await d.locator("[data-plan-status]").textContent(), /Masih ada draf chat lain/);
  assert.equal(await p.locator("#aryAiPrompt").inputValue(), prompt);
  await p.evaluate(() => {
    document.querySelector("#aryAiPrompt").value = "";
    window.ARYANZZLocalMedia = { current: () => ({ kind:"video" }) };
  });
  await askButton.tap();
  assert.match(await d.locator("[data-plan-status]").textContent(), /Lepaskan lampiran/);
  await p.evaluate(() => delete window.ARYANZZLocalMedia);
  await askButton.tap();
  assert.equal(await d.isVisible(), false);
  const ask = await p.locator("#aryAiPrompt").inputValue();
  assert.match(ask, /^Jawab langsung di chat dengan satu objek JSON valid/);
  assert.equal(await p.evaluate(text => window.ARYANZZAutoArtifacts.intent(text), ask), null);
  assert.match(ask, /tepat enam kunci/);
  assert.match(ask, /mode.*shape.*color.*motion.*direction.*duration/);
  assert.match(ask, /Tidak ada video referensi yang dikirim/);
  assert.ok(!ask.includes("referensi.webm") && !ask.includes("blob:"));
  assert.equal(await p.evaluate(() => window.inputEvents), 2);

  await p.locator("#aryAiComposerPlus").tap();
  await p.locator("#aryAiPlusAnimation").tap();
  const planInput = d.getByRole("textbox", { name:"Rencana JSON dari chat" });
  const apply = d.getByRole("button", { name:"Terapkan rencana JSON" });
  const report = d.locator("[data-plan-status]");
  const valid = { mode:"4d", shape:"square", color:"#fd887a", motion:"slide", direction:"left", duration:7 };
  await planInput.fill("```json\n" + JSON.stringify(valid) + "\n```");
  await apply.tap();
  assert.match(await report.textContent(), /Rencana JSON diterapkan/);
  assert.equal(await select.inputValue(), "4d");
  assert.equal(await timeline.getAttribute("max"), "7");
  const originalPlanFrame = await snapshot();
  for (const invalid of [
    JSON.stringify({ ...valid, script:"<script>window.injected=1</script>" }),
    JSON.stringify({ ...valid, color:"url(https://not-requested.invalid)" }),
    JSON.stringify({ ...valid, duration:99 }), JSON.stringify({ ...valid, duration:"7" }),
    JSON.stringify({ ...valid, shape:"star" }), JSON.stringify({ ...valid, mode:"5d" }),
    '{"mode":"4d","shape":"square","color":"#fd887a","motion":"slide","direction":"left","__proto__":{"duration":7}}',
    "Pengantar bebas " + JSON.stringify(valid)
  ]) {
    await planInput.fill(invalid);
    await apply.tap();
    assert.match(await report.textContent(), /Rencana ditolak/);
    assert.equal(await snapshot(), originalPlanFrame);
    assert.equal(await timeline.getAttribute("max"), "7");
  }
  assert.equal(await p.evaluate(() => window.injected), undefined);
  await planInput.fill(JSON.stringify({ ...valid, mode:"2d", shape:"star", color:"#89bcff", duration:4 }));
  await apply.tap();
  assert.match(await report.textContent(), /Tidak ada kode yang dijalankan/);
  assert.equal(await select.inputValue(), "2d");
  assert.equal(await timeline.getAttribute("max"), "4");
  assert.notEqual(await snapshot(), originalPlanFrame);
  assert.deepEqual(requests, []);
  assert.deepEqual(errors, []);
  console.log("PASS Shiro mobile: decoded silent WebM, local video isolation, exact six-field JSON handoff and invalid-plan rejection.");
} finally {
  await browser.close();
}
