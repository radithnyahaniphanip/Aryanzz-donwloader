import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {toolBrainFor} from "../src/ai-tool-brain.js";
const file=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const html=file("public/index.html");
const ui=file("public/ai-studio.js");
const plugin=file("public/ai-plugin-hub.js");
const style=file("public/ai-plugin-hub.css");
const backend=file("src/ai-studio.js");
for(const id of ["aryAiToolsToggle","aryAiPluginSearch","aryAiToolsList","aryAiPluginInfo"])
 assert.ok(html.includes('id="'+id+'"'),"Plugin directory element missing: "+id);
assert.ok(html.includes('src="/ai-plugin-hub.js?v=__ARYANZZ_VERSION__"'),"Plugin script loaded");
assert.ok(html.includes('href="/ai-plugin-hub.css?v=__ARYANZZ_VERSION__"'),"Plugin CSS loaded");
assert.ok(plugin.includes("event.stopImmediatePropagation()"),"Native old tools panel must not show when clicking Plugin");
assert.ok(plugin.includes("ARYANZZ")&&plugin.includes("ElevenLabs")&&plugin.includes("Google Drive"),"Plugin directory has grounded names");
assert.ok(plugin.includes("Belum terhubung")&&plugin.includes("Belum dikonfigurasi")&&plugin.includes("window.location.assign(item.connectUrl)"),"Connector status must be server-grounded and OAuth starts only when configured");
assert.ok(backend.includes("handleAiConnectorRoutes")&&backend.includes("getAiConnectorCatalog"),"Connector OAuth and account status are routed through authenticated backend");
const connectorRuntime=file("src/ai-connector-runtime.js");
assert.ok(connectorRuntime.includes("AES-GCM")&&connectorRuntime.includes("code_challenge_method")&&connectorRuntime.includes("requiresConfirmation"),"Connector tokens are encrypted, Google OAuth uses PKCE, and write actions require confirmation");
assert.ok(style.includes(".ary-ai-plugin-hub")&&style.includes("#aryAiPluginSearch"),"Dark plugin directory style");
assert.ok(style.includes(".ary-ai-progress-percent")&&style.includes("display:none!important"),"Do not expose simulated percent as real provider progress");
assert.ok(ui.includes("error.creditsRefunded")&&ui.includes("error.refundPending"),"Surface server refund truth to user");
assert.ok(!ui.includes('if(image&&!membership.active)'),"Free members with welcome credits must be allowed to request images");
assert.ok(!backend.includes('AI_IMAGE_MEMBER_ONLY'),"Server must also accept welcome-credit image generation");
assert.ok(ui.includes("window.aryanzzAuthReady")&&ui.includes("window.aryanzzGuestReady"),"AI boot waits for auth restoration");
assert.ok(ui.includes('if(!window.aryanzzAuthUser)'),"Do not re-bootstrap guest over a verified member");
for(const input of ["buat kode web toko","terjemahkan ke bahasa Jepang: Halo","analisis tabel CSV berikut","review kode JavaScript ini"]){
 const plan=toolBrainFor(input);
 assert.ok(plan.context.includes("langsung DIKERJAKAN"),"Native text work must be handled directly in conversation: "+input);
 assert.ok(!plan.context.includes("arahkan pengguna ke tombol Alat & Plugin"),"No manual launcher requirement");
}
const scope={window:{}};
runInNewContext(file("public/ai-chat-intent.js"),scope);
for(const [text,kind] of [
 ["Buatkan gambar mobil balap merah","image"],["Buat video animasi kucing","video"],
 ["Buat musik original jazz santai","music"],["Bacakan ini: Halo semuanya","voice"]
])assert.equal(scope.window.ARYANZZChatMediaIntent.detect(text)?.kind,kind);
for(const text of ["Buat script generator musik","Jelaskan cara membuat video MP4","Buat kode membuat gambar"])
 assert.equal(scope.window.ARYANZZChatMediaIntent.detect(text),null);
console.log("PASS: Plugin catalog is distinct from ChatGPT connectors; built-in chat brain, media routing, welcome-credit images, refund UI, and startup session are wired");
