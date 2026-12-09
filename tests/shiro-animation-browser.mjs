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
    const plus = document.querySelector("#aryAiComposerPlus");
    const menu = document.querySelector("#aryAiComposerPlusMenu");
    plus.addEventListener("click", () => { menu.hidden = !menu.hidden; });
    document.querySelector("#aryAiPrompt").addEventListener("input", () => { window.inputEvents = (window.inputEvents || 0) + 1; });
  });
  await p.addStyleTag({ content: await read("public/text-protection.css") });
  await p.addScriptTag({ content: await read("public/text-protection.js") });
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
  assert.deepEqual(requests, []);
  assert.deepEqual(errors, []);
  console.log("PASS Shiro mobile motion presets and time controls; reference stays local; storyboard only fills composer.");
} finally {
  await browser.close();
}
