import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = p => readFileSync(new URL("../"+p, import.meta.url), "utf8");
const html=read("public/index.html");
const auth=read("public/auth-gate.js");
const ui=read("public/studio-avatar-language.js");
const css=read("public/studio-avatar-language.css");
const server=read("src/auth.js");
new Function(auth);
new Function(ui);
for(const id of ["profileRandomId","profileCopyId","profileIdDescription","profileAccountEmail","profileAccountNote",
"aryAuthCaptcha","aryAuthCaptchaRecovery","aryAuthCaptchaRetry","avatarStudio","aryAvatarCanvas",
"aryAvatarDownload","aryAvatarApply","aryAvatarRandom","languageStudio","aryLanguageSelect","aryLanguageApply","aryLanguageStatus"]){
  assert.ok(html.includes('id="'+id+'"'),"Missing "+id);
}
for(const path of ["studio-avatar-language.js","studio-avatar-language.css"]){
  assert.ok(html.includes("/"+path+"?v=__ARYANZZ_VERSION__"),"Not cache-busted "+path);
}
assert.ok(html.includes('data-panel="avatarStudio" data-category="creative"'));
assert.ok(html.includes('data-panel="languageStudio" data-category="utility"'));
assert.ok(auth.includes("function captchaRecovery("));
assert.ok(auth.includes("error-callback"));
assert.ok(auth.includes('loadCaptcha(true)'),"User must have an explicit Turnstile reload");
assert.ok(auth.includes("window.turnstile.remove(widgetId)"),"Stale Turnstile widgets must be removed before manual rerender");
assert.ok(server.includes("siteverify"),"Server-side Cloudflare verification must not be bypassed");
assert.ok(server.includes("result.success === true"),"Verification must require provider success");
assert.ok(server.includes("result.hostname"),"Verification must check hostname");
assert.ok(ui.includes('const key="aryanzz.profile.design.v25"'),"Avatar must save using existing profile storage schema");
assert.ok(ui.includes('aryanzz:profile-assets-updated'),"Profile should repaint with generated avatar");
assert.ok(ui.includes("toDataURL(\"image/png\")"),"PNG generation must be a real local file");
assert.ok(ui.includes("crypto.getRandomValues"),"Random generator should use cryptographic seed");
const match=ui.match(/const codes="([^"]+)"\.split\(" "\)/);
assert.ok(match,"Language options must exist");
const codes=[...new Set(match[1].trim().split(/\s+/))];
assert.equal(codes.length>=120,true,"At least 120 unique language choices should be listed");
for(const x of ["id","en","ar","ja","zh","ko","fr","de","es","ru","hi","vi","th"]){
  assert.ok(codes.slice(0,120).includes(x),x+" missing from visible 120 languages");
}
assert.ok(ui.includes("Konten lain masih memakai bahasa aslinya"),"No false claims of full-site translations");
assert.ok(ui.includes("Terjemahan antarmuka belum tersedia"),"Untranslated languages must be clearly marked");
assert.ok(css.includes("@media(max-width:680px)"),"Avatar editor needs a mobile layout");
console.log("ARYANZZ Turnstile recovery, canonical profile ID, local avatar and 120-language selector smoke test passed.");
