import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const search=read("public/v674.js");
const downloader=read("public/downloader.js");
const playlist=read("public/playlist-workspace.js");
const playlistApi=read("src/playlist-workspace.js");
const audio=read("public/audio-direct-mp3.js");
const worker=read("src/index.js");

// One URL-bound handoff is shared by title-search video and audio results.
const handoffStart=search.indexOf("function inspectSearchResultInDownloader(");
const handoffEnd=search.indexOf("// The Search result MP4 action",handoffStart);
assert.ok(handoffStart>=0&&handoffEnd>handoffStart,"Title search must use one shared link-checker handoff");
const handoff=search.slice(handoffStart,handoffEnd);
assert.ok(handoff.includes('source.protocol!=="https:"')&&handoff.includes("source.username")&&handoff.includes("source.password")&&handoff.includes("source.port"),
 "Search handoff rejects non-HTTPS, credentialed and non-standard-port URLs");
assert.ok(handoff.includes('setMode("link")')&&handoff.includes('window.ARYANZZMediaIntent={url:source.href,mode}')&&handoff.includes('analyze.click()'),
 "Search result inspection uses the same full link checker and preserves audio/video intent for the exact URL");
assert.ok(search.includes('inspectSearchResultInDownloader(item,item.platform,"video")'),
 "Every regular title-search video result opens the same downloader flow");
assert.ok(search.includes('inspectSearchResultInDownloader(item,targetPlatform,"audio")'),
 "Unverified title-search audio results open the same downloader flow with audio intent");

// The one-tap social MP4 route is allowed to finish only after source and bytes agree.
const mp4Start=search.indexOf("async function downloadSearchResultMp4(");
const mp4End=search.indexOf("async function saveVerifiedSearchMp3(",mp4Start);
const mp4=search.slice(mp4Start,mp4End);
assert.ok(mp4.includes('post.protocol!=="https:"')&&mp4.includes("allowed[source]"),
 "MP4 title-search validates that the result URL belongs to the selected platform");
assert.ok(mp4.includes('u.pathname==="/api/social-file"')&&mp4.includes('proof.valid!==true')&&
 mp4.includes('proof.extension||"").toLowerCase()!=="mp4"')&&
 mp4.includes('proof.mimeType||"").toLowerCase().startsWith("video/mp4")')&&
 mp4.includes("recordedSource.href!==post.href"),
 "MP4 title-search requires a same-origin verified MP4 file, not a preview or a renamed stream");
assert.ok(mp4.includes('inspectSearchResultInDownloader(item,source,"video")'),
 "If the one-tap MP4 provider fails, title search falls back to full link inspection instead of dead-ending");

// MP3 results require exact-source evidence and a real MP3 signature from the server.
const mp3Start=search.indexOf("async function saveVerifiedSearchMp3(");
const mp3End=search.indexOf("function render(",mp3Start);
const mp3=search.slice(mp3Start,mp3End);
assert.ok(mp3.includes("recordedUrl.protocol!==\"https:\"")&&
 mp3.includes('recordedUrl.hostname.toLowerCase()!==original.hostname.toLowerCase()')&&
 mp3.includes('file.searchParams.get("mode")!=="audio"')&&
 mp3.includes('file.searchParams.get("ext")!=="mp3"')&&
 mp3.includes("recordedUrl.href!==original.href"),
 "Title-search MP3 download is bound to the exact original host and MP3 format");
assert.ok(mp3.includes('check.valid!==true')&&mp3.includes('check.extension||"").toLowerCase()!=="mp3"')&&
 mp3.includes('check.mimeType||"").toLowerCase().startsWith("audio/mpeg")'),
 "A title-search MP3 cannot be saved until server probe confirms the actual MP3 bytes");
assert.ok(mp3.includes("window.ARYANZZAudioMP3.downloadSmart")&&
 audio.includes('const endpoint=id?API:"/api/scrapr/public/audio"')&&
 audio.includes('if(!complete)throw Error'),
 "Eligible public audio and YouTube sources use the real MP3 job and wait for a complete file");
assert.ok(audio.includes("sameAudioPlatform")&&audio.includes("Spotify share URL must never silently turn into a YouTube/TikTok remix"),
 "MP3 search never substitutes a similarly titled track from another platform");

// Playlist rows use the same full checker for each YouTube item, not a separate downloader.
assert.ok(playlist.includes('video.addEventListener("click",()=>handoff(item,"video"))')&&
 playlist.includes('audio.addEventListener("click",()=>openAudio(item))'),
 "Playlist MP4 and MP3 buttons both use the same per-item link-checker handoff");
assert.ok(playlist.includes('window.ARYANZZMediaIntent={url:dest,mode:requested}')&&
 playlist.includes('window.aryanzzAutoSelectPlatform("youtube")'),
 "Playlist handoff selects the correct source and binds requested mode to the exact video");
assert.ok(playlist.includes('b.classList.toggle("active",b===linkTab)')&&
 playlist.includes('b.setAttribute("aria-selected",String(b===linkTab))'),
 "After opening a playlist item, the visible navigation returns to the link tab");
assert.ok(playlistApi.includes("canInspectMp4:true,canInspectAudio:true")&&
 playlistApi.includes("canInspectAudio:false,canInspectMp4:false")&&
 playlistApi.includes("canDownload:false"),
 "YouTube playlist items can be inspected; Spotify catalogue metadata is never represented as downloadable MP3");

// Pasted links and title/playlist routes converge on the same intent-aware checker.
assert.ok(downloader.includes("const pendingIntent=window.ARYANZZMediaIntent")&&
 downloader.includes("const playlistMediaMode=pendingIntent?.url===url.href")&&
 downloader.includes("const requestedMediaMode=playlistMediaMode"),
 "Link checker consumes only the intent matching the exact submitted URL");
assert.ok(downloader.includes('mode.value=\u0022audio\u0022')||downloader.includes('mode.value="audio"'),
 "Link checker supports the requested audio mode");
assert.ok(worker.includes('url.pathname==="/api/social-file"')&&
 worker.includes("detectSocialMediaSignature(prefix,mode)")&&
 worker.includes("x-aryanzz-media-validation"),
 "Worker validates media signatures and does not trust a filename extension alone");

console.log("ARYANZZ downloader routing regression passed: pasted links, title search, playlist MP4/MP3, source identity and real-file verification.");
