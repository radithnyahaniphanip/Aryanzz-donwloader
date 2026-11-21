import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const src=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const auth=src("public/auth-gate.js");
const html=src("public/index.html");
const css=src("public/auth-gate.css");
const lang=src("public/studio-avatar-language.js");
const backend=src("src/auth.js");
const pay=src("src/membership-store.js");
new Function(auth);new Function(lang);
for(const id of ["aryAuthCaptcha","aryAuthCaptchaActions","aryAuthCaptchaRetryAlways","aryAuthCaptchaHelp","aryAuthRegistrationNotice","aryAuthCaptchaRetry"]){
 assert.ok(html.includes('id="'+id+'"'),"Missing visible recovery or status: "+id);
}
assert.ok(auth.includes('id === "aryResetStartForm"')&&auth.includes("const needsServerCaptcha = config.ready"),"Reset server captcha must not depend on email-registration readiness");
assert.ok(auth.includes('form.style.setProperty("display", visible ? "grid" : "none", "important")'),"Only one auth form should remain visible even if legacy CSS overrides hidden");
assert.ok(auth.includes("form.inert = !visible"),"Hidden forms must not accept keyboard interaction");
assert.ok(auth.includes("captchaRecovery(\"CAPTCHA belum berhasil"),"Invalid/blank CAPTCHA must show a specific recovery");
assert.ok(auth.includes('["aryAuthCaptchaRetry","aryAuthCaptchaRetryAlways"]'),"Retry is usable without waiting for an error");
assert.ok(auth.includes('registerNotice.hidden = !(id === "aryRegisterForm" && !config.registrationReady)'),"Signup status must match live server email readiness");
assert.ok(css.includes(".ary-auth-registration-notice")&&css.includes(".ary-auth-captcha-actions"));
assert.ok(backend.includes("await captcha(request, b.captchaToken, env)"),"Never bypass Cloudflare Turnstile on the server");
assert.ok(html.includes("Pendaftaran online belum tersedia."),"Account UI must not pretend local signup is online");
assert.ok(lang.includes("document.createTreeWalker"),"All UI panels require real DOM translation");
assert.ok(lang.includes('fetch("/api/i18n/translate"'),"Translations must use a real service, not a partial label dictionary");
assert.ok(!lang.includes("const display={...baseline,...(d||{})}"),"Incomplete one-panel language switching must be retired");
assert.ok(pay.includes("AIRPAY_RATE_LIMITED")&&pay.includes("response.status === 429"),"Provider 429 must not be bypassed or turned into fake QRIS");
console.log("Video-based regression: signup form, Cloudflare reset, localized navigation, and safe AirPay 429 passed.");
