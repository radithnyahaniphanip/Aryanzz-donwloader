import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

const home=read("public/index.html");
const catalog=read("public/ai-tools-catalog.js");
const aiHub=read("public/ai-plugin-hub.js");
const updates=read("public/update-manager.js");
const notifications=read("public/notifications.js");
const audio=read("public/audio-direct-mp3.js");
const linkSearch=read("public/downloader.js");
const titleSearch=read("public/v674.js");
const musicFinder=read("public/music-finder-players.js");
const audioCss=read("public/audio-result-clean.css");

const tubeLanding=read("public/youtube-app.html");
assert.ok(!home.includes('href="/youtube-app.html"')
 && !home.includes("ARYANZZ Tube")
 && tubeLanding.includes("<title>ARYANZZ Music — Dalam Pengembangan</title>")
 && tubeLanding.includes("<h1>ARYANZZ Music</h1>")
 && !catalog.includes('id:"aryanzz-tube"')
 && !aiHub.includes('"/youtube-app.html"].includes(item.open)'),
 "The homepage must hide the unreleased app and its private landing page must use ARYANZZ Music branding");

const landingScript=tubeLanding.match(/<script>([\s\S]*?)<\/script>/)?.[1];
assert.ok(landingScript,"Music landing contains release status logic");
assert.ok(/<a\s+id="downloadApk"\s+hidden>/.test(tubeLanding),"APK download starts hidden");
const {runInNewContext}=await import("node:vm");
const origin="https://aryanz.workers.dev";
const valid={available:true,product:"music",versionCode:200201,versionName:"ARYANZZ Music 2.0.201",sha256:"a".repeat(64),downloadUrl:"/api/tube/apk?version=200201"};
async function checkLanding(data,ok,expectedVisible){
 const status={textContent:""},link={hidden:true,href:""};
 await runInNewContext(landingScript,{document:{getElementById:id=>id==="releaseStatus"?status:link},location:{origin},URL,AbortSignal,fetch:async(url,options)=>{
  assert.equal(url,"/api/tube/update");
  assert.equal(options.cache,"no-store");
  return {ok,json:async()=>data};
 }});
 assert.equal(link.hidden,!expectedVisible,"Only an available, correctly versioned official release may expose an APK link");
 if(expectedVisible)assert.equal(link.href,origin+valid.downloadUrl);
 else assert.equal(link.href,"");
}
await checkLanding(valid,true,true);
for(const data of [
 {...valid,available:false},
 {...valid,product:"tube"},
 {...valid,versionCode:199999},
 {...valid,sha256:"invalid"},
 {...valid,versionCode:982.5},
 {...valid,downloadUrl:"https://other.example/api/tube/apk?version=982"},
 {...valid,downloadUrl:"/api/tube/apk?version=981"},
 {...valid,downloadUrl:"/other?version=982"},
])await checkLanding(data,true,false);
await checkLanding(valid,false,false);

assert.ok(updates.includes("async function releaseDetailsForVersion(version)"),"Update availability includes a change summary");
assert.ok(updates.includes('window.addEventListener("aryanzz:update-install",event=>'),"Updates are installed only after the notification action");
assert.ok(!updates.includes("function showNotice(version)"),"Update flow no longer creates a blocking popup");
assert.ok(!updates.includes("announcePublishedRelease"),"Published release notes do not create a home-screen popup");
assert.ok(notifications.includes('n.action?.type==="update-install"'),"Notification cards display the install action");
assert.ok(notifications.includes("Pasang pembaruan"),"The notification center has an install button");
assert.ok(updates.includes('new CustomEvent("aryanzz:update-installed"')&&notifications.includes('window.addEventListener("aryanzz:update-installed"'),"Installed updates remove their stale notification action");

assert.ok(titleSearch.includes('window.ARYANZZAudioMP3?.mountInlinePlayer?.(playHost,item.url'),"Title search mounts the inline audio player");
assert.ok(titleSearch.includes('void window.ARYANZZAudioMP3?.downloadSmart?.({'),"Title search sends MP3 requests through the verified audio job");
assert.ok(!titleSearch.includes("Putar di YouTube"),"Title-search audio results do not send playback to YouTube");
assert.ok(linkSearch.includes("mountInlinePlayer"),"Pasted audio links use the same inline player");
assert.ok(linkSearch.includes('if(audioPreview||requestedMediaMode==="audio")'),"Pasted links expose in-page playback for audio mode or verified audio formats across supported platforms");
assert.ok(linkSearch.includes("platform:platformName(url)"),"The inline player keeps the original source platform identity");
assert.ok(!linkSearch.includes('ARYANZZAudioMP3?.addFallback?.(box,url.href'),"YouTube must not show an MP3 server-download button when no verified audio stream exists");
assert.ok(musicFinder.includes("▶ Putar di sini")&&musicFinder.includes("youtube-nocookie.com/embed/"),"Music Finder plays through the official in-page player");
assert.ok(audio.includes('button.textContent="▶ Putar di sini"'),"The inline audio action is labeled Putar di sini");
assert.ok(audio.includes('a.click();return a;'),"Verified MP3 files are handed to the browser download flow");
assert.ok(audio.includes("function officialEmbedUrl(raw)"),"The player resolves supported official platform embeds");
assert.ok(audio.includes('original.protocol!=="https:"'),"Unsafe source URLs are rejected");
assert.ok(audioCss.includes(".ary-inline-official-play"),"Inline audio controls have dedicated responsive styles");
assert.ok(audioCss.includes("#titleSearchResults:has(.v674-audio-inline-result){grid-template-columns:minmax(0,1fr)!important;align-items:stretch}"),"Audio search results use a full-width mobile-friendly layout");

console.log("ARYANZZ quiet updates, Music release gating, inline audio playback and MP3 download regression checks PASS");
