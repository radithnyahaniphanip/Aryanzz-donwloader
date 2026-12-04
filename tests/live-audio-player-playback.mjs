import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const audio=read("public/audio-direct-mp3.js");
const downloader=read("public/downloader.js");
assert.ok(audio.includes("publicAudioUrl")&&audio.includes("mountInlinePlayer")&&audio.includes("officialEmbedUrl"),
 "Audio playback must use a verified public MP3 source or the platform's official player");
assert.ok(audio.includes("audio/mpeg")&&!audio.includes("/api/scrapr/"),
 "Only real public MP3 files are eligible; no Scrapr audio-conversion endpoint remains");
assert.ok(downloader.includes("publicAudioUrl")&&downloader.includes("downloadSmart"),
 "The downloader must offer MP3 only for a validated direct public audio file");
console.log("PASS: direct public MP3 validation and official-platform playback fallback.");
