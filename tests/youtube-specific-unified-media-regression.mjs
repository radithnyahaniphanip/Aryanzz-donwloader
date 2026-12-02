import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
const {metadataAccessIssue}=require("../integrations/scrapr-bridge/youtube-mp4.cjs");
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const blocked=metadataAccessIssue("ERROR [youtube] jzLN5gpR-Ac: Sign in to confirm you're not a bot");
assert.equal(blocked.status,503,"Datacenter security check != private YouTube video");
assert.equal(blocked.code,"YOUTUBE_SERVER_VERIFICATION_REQUIRED");
assert.match(blocked.error,/server Railway/i);
assert.equal(blocked.retryable,true);
const privateVideo=metadataAccessIssue("This video is private");
assert.equal(privateVideo.status,422);
assert.equal(privateVideo.code,"YOUTUBE_SOURCE_RESTRICTED");
assert.equal(privateVideo.retryable,false);
const temporary=metadataAccessIssue("HTTP 502 unavailable upstream");
assert.equal(temporary.status,502);
assert.equal(temporary.code,"YOUTUBE_METADATA_UNAVAILABLE");
const ui=read("public/downloader.js");
assert.ok(ui.includes("YOUTUBE_SERVER_VERIFICATION_REQUIRED"));
assert.ok(ui.includes("if(!hasAnyFormat&&!imageGallery)")&&
 ui.includes("Tautan YouTube dikenali, tetapi sumber belum menyediakan file MP4 yang dapat diverifikasi.")&&
 ui.includes("Pilihan unduhan hanya muncul jika sumber menyediakan format yang benar-benar dapat diakses."),
 "No blank quality dropdown when provider returns zero files; show the honest empty state and official playback.");
assert.ok(!ui.includes('?"YouTube membatasi video ini; resolusi HD tidak bisa dipastikan dari sumber publik."'),
 "Do not blame the user's video for server-side bot checks");
const html=read("public/index.html");
for(const id of ["aryAiModeTrigger","aryAiModeMenu","aryAiMode","aryAiModeLabel"])
 assert.ok(html.includes('id="'+id+'"'),"Unified AI chooser must include "+id);
const css=read("public/ai-studio.css"),client=read("public/ai-studio.js");
assert.ok(css.includes(".ary-ai-mode-native")&&css.includes(".ary-ai-mode-menu[hidden]"));
assert.ok(client.includes("syncModeChooser()")&&client.includes('button.dataset.aiMode'));
assert.ok(client.includes("isVoiceIdea(text)")&&client.includes('prompt:voiceScript?undefined:text'),
 "User can request voice-over by describing the topic, without prewriting a full narration");
const server=read("src/ai-studio.js");
assert.ok(server.includes("const needsScript=!text&&!!brief"));
assert.ok(server.includes("const cost=needsScript?24"));
assert.ok(server.includes("scriptGenerated:needsScript"));
assert.ok(server.includes('await verifyGeneratedMediaReady(audio.href,"audio")'),
 "Voice MP3 must be verified before marking finished and billing credits");
console.log("PASS YouTube server-bot vs private video, honest empty qualities, Android compact AI actions and one-command voice MP3");
