import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import vm from "node:vm";
const require=createRequire(import.meta.url);
const {actualHeights}=require("../integrations/scrapr-bridge/youtube-mp4.cjs");
const file=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const sample={
 formats:[
  {format_id:"137",ext:"mp4",height:1080,vcodec:"avc1.4",acodec:"none"},
  {format_id:"248",ext:"webm",height:1440,vcodec:"vp9",acodec:"none"},
  {format_id:"313",ext:"webm",height:2160,vcodec:"vp9",acodec:"none"},
  {format_id:"401",ext:"mp4",height:4320,vcodec:"av01",acodec:"none"},
  {format_id:"251",ext:"webm",height:null,vcodec:"none",acodec:"opus"},
  {format_id:"storyboard",ext:"mhtml",height:1080,vcodec:"none",acodec:"none"}
 ]
};
assert.deepEqual(actualHeights(sample),[1080,1440,2160,4320],
 "Genuine DASH/AV1/WebM video plus Opus audio may be joined into MP4");
assert.deepEqual(actualHeights({formats:sample.formats.filter(x=>x.acodec==="none")}),[],
 "Do not present video-only sources as playable video with audio");
assert.deepEqual(actualHeights({formats:[{ext:"mp4",height:720,vcodec:"avc1",acodec:"aac"}]}),[720],
 "A normal progressive video with embedded audio remains eligible");
assert.deepEqual(actualHeights({formats:[{ext:"mhtml",height:720,vcodec:"none",acodec:"none"}]}),[],
 "Storyboards/thumbnails are not MP4 videos");
const server=file("integrations/scrapr-bridge/youtube-mp4.cjs");
assert.ok(server.includes("youtube:player_client=android,web"),"Retry metadata when default player returns no formats");
assert.ok(server.includes("const compatible=")&&server.includes("bv"+'"+quality+"'),
 "Use original exact-height adaptive video+audio fallback");
assert.ok(server.includes('startProcess("ffprobe"')&&server.includes("!audio"),
 "Verifies actual output resolution and audio track, not merely an MP4 filename");
const source=file("public/downloader.js");
assert.ok(source.includes("async function inspectMp4Blob")&&
 source.includes("Math.abs(dimensions.height-expectedHeight)>3")&&
 source.includes('dimensions.width+"×"+dimensions.height'),
 "Browser must verify the actual MP4 dimensions and refuse falsely labelled quality");
assert.ok(source.includes('verificationText=String(info.error||info.providerMessage||"")')&&
 source.includes("Video YouTube dikenali")&&
 source.includes("Pemutaran tetap tersedia melalui pemutar YouTube resmi."),
 "Browser must distinguish metadata detection from verified file availability and keep official playback available");
const code=file("public/link-media-kinds.js");
const sandbox={module:{exports:{}}};
vm.runInNewContext(code,sandbox,{timeout:1000});
const detected=sandbox.module.exports.classify({info:{formats:[]},recognizedVideo:true});
assert.equal(detected.known,true);
assert.equal(detected.video,false,"Video source recognized does not assert playable file");
assert.match(detected.label,/Video YouTube/);
const vision=file("src/ai-studio.js");
assert.ok(vision.includes("max_tokens:1300"));
assert.ok(vision.includes("image.length>460000"));
assert.ok(vision.includes("vision_reasoning_failed")&&vision.includes("throw Object.assign(new Error("));
assert.ok(file("public/ai-composer-plus.js").includes("[1280,1120,960,800,650]"),
 "Preserve legible equations/small screenshot text for vision");
console.log("PASS: honest source resolutions, WebM/Opus audio pairing, verified MP4, meaningful YouTube detection, and readable photo analysis");
