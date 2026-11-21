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
assert.ok(ui.includes('fetch("/api/i18n/languages"'),"Language list must be fetched from a verified provider");
assert.ok(ui.includes("document.createTreeWalker"),"Website panels must be translated through DOM walker");
assert.ok(ui.includes("new MutationObserver"),"Dynamic interface text must be translated");
assert.ok(!ui.includes('const codes="id en'),"Do not ship a fake 120-item ISO-code catalog");
assert.ok(html.includes('id="aryLanguageSelect" class="field" size="1"'),"Mobile language picker should use a compact dropdown");
console.log("ARYANZZ Turnstile recovery, canonical profile ID, local avatar and verified-language selector smoke test passed.");
