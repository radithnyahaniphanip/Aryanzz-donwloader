import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const persona=read("src/ai-persona-security.js");
const studio=read("src/ai-studio.js");
const gateway=read("src/aryanzz-api-keys.js");
const html=read("public/index.html");
const front=read("public/ai-studio.js");
const css=read("public/ai-studio.css");
const navigation=read("public/workspace-navigation.js");
const avatarStudio=read("public/studio-avatar-language.js");

assert.ok(persona.includes('export const SHIRO_PERSONA_PROMPT='),"Shiro needs one shared server-side identity prompt.");
assert.ok(persona.includes("identitas asisten AI utama")&&persona.includes("Shiro ARYANZZ"),"Shiro must be the single assistant identity.");
assert.ok(persona.includes("Jangan menyebut angka seperti 700%"),"The assistant must not invent a measured 700% capability claim.");
assert.ok(persona.includes("Avatar/foto profil hanyalah representasi visual"),"The assistant must not claim its avatar is a real human.");
assert.ok(persona.includes("singkatan chat dan bahasa gaul anak muda")&&persona.includes("udh/udah")&&persona.includes("gk/gak/ga")&&persona.includes("klo/kalo")&&persona.includes("gpp/gapapa")&&persona.includes("mksd/mksdnya"),"Shiro must understand common Indonesian chat shorthand.");
assert.ok(studio.includes("wantsCasual=text=>")&&studio.includes("kmu|aku|udh|udah")&&studio.includes("klo|kalo")&&studio.includes("trs|trus")&&studio.includes("bkn|gpp")&&studio.includes("Tangkap maksud dari konteks"),"Shiro must adapt to informal Indonesian and shorthand without overdoing slang.");
assert.ok(studio.includes("DOLA_STYLE_PROMPT")&&studio.includes("const sharedSystem=DOLA_STYLE_PROMPT"),"First-party chat must use the shared Shiro persona.");
assert.ok(gateway.includes("identitas percakapan Shiro ARYANZZ"),"The public API gateway must use the same Shiro identity.");
assert.ok(navigation.includes('get("open")==="shiro"')&&navigation.includes('showPanel("aiStudio")'),"The website must support a Shiro deep link from the Tube app.");
assert.ok(html.includes('id="aryAiTitle">Shiro ARYANZZ')&&html.includes('id="aryAiHeaderAvatar"'),"The AI workspace must display Shiro identity and avatar.");
assert.ok(!html.includes('data-panel="aiStudio" aria-label="Buka Shiro ARYANZZ"')
 && html.includes('data-panel="aiStudio" data-category="creative"')
 && html.includes("<b>Shiro ARYANZZ</b>"),"Shiro must remain in Tools but not as a homepage shortcut.");
assert.ok(html.includes('id="aryAiAvatarFile"')&&html.includes('id="aryAiAvatarReset"'),"Users must be able to replace and reset Shiro's avatar.");
assert.ok(html.includes("Shiro ARYANZZ · Membership diperlukan")&&html.includes('option value="shiro" selected')&&!html.includes("ARYANZZ 2.2")&&!html.includes("Dasar (Gratis)"),"Initial AI Studio must show one Shiro identity and no retired free model.");
assert.ok(html.includes("Ringan · 80%")&&html.includes("Maksimal · 400%"),"Initial Shiro reasoning levels must match the seven paid levels.");
assert.ok(html.includes("intensitas kerja relatif")&&html.includes("bukan peningkatan akurasi atau jaminan hasil"),"Reasoning percentages must not be presented as guaranteed accuracy improvements.");
assert.ok(html.includes('id="aryAvatarApplyShiro"')&&front.includes('aryanzz:shiro-avatar-selected'),"The local Avatar Studio must be able to create and apply Shiro's avatar.");
assert.ok(html.includes("Foto dikirim untuk pemeriksaan keamanan otomatis, lalu disimpan pada perangkat ini"),"Avatar images must be screened before local storage with clear disclosure.");
assert.ok(front.includes('aryanzz-shiro-avatar-v1')&&front.includes("createImageBitmap(file)"),"Shiro avatar upload must be resized before local storage.");
assert.ok(html.includes('id="aryAvatarAiCreate"')&&html.includes('id="aryAvatarAiStyle"')&&html.includes('id="aryAvatarAiPrompt"'),"Avatar Studio must expose a dedicated AI portrait workflow.");
assert.ok(avatarStudio.includes('modeField.value="image"')&&avatarStudio.includes('promptField.dispatchEvent(new Event("input"')&&avatarStudio.includes('aryanzzShowPanel?.("aiStudio")'),"Avatar Studio must prepare an image-generation prompt in the existing Shiro composer without bypassing its send and credit flow.");
assert.ok(front.includes("function appendShiroAvatarApplyButton")&&front.includes("Jadikan foto profil Shiro")&&front.includes("encodeShiroAvatar(file)")&&front.includes("autoApplyShiroAvatar")&&front.includes('post("profile/avatar-check"'),"A requested Shiro avatar must be resized, safety-checked and auto-applied only after an explicit user command.");
assert.ok(css.includes(".ary-ai-avatar-apply")&&css.includes(".ary-avatar-ai-create"),"AI avatar controls and result action need dedicated responsive styling.");
assert.ok(front.includes('name.textContent=role==="user"?"Kamu":"✦ Shiro ARYANZZ"'),"Assistant messages must carry Shiro's visible identity.");
assert.ok(css.includes(".ary-ai-mark.has-custom-avatar")&&css.includes(".ary-ai-avatar-settings"),"Avatar preview and controls must have dedicated responsive styling.");
console.log("PASS Shiro persona, unified chat identity, local avatar upload/reset, and honest capability claims.");
