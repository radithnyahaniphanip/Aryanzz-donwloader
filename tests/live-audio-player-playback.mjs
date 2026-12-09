import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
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

class PlayerNode {
 constructor(tag){this.tag=tag;this.children=[];this.style={};this.attrs={};this.events={};this.hidden=false;}
 append(...nodes){this.children.push(...nodes)}
 replaceChildren(...nodes){this.children=[...nodes]}
 querySelectorAll(){return []}
 addEventListener(name,fn){this.events[name]=fn}
 setAttribute(name,value){this.attrs[name]=value}
 focus(){this.focused=true}
 click(){this.events.click?.()}
}
const playerWindow={};
runInNewContext(audio,{window:playerWindow,URL,document:{createElement:tag=>new PlayerNode(tag)}});
const mount=playerWindow.ARYANZZAudioMP3.mountInlinePlayer;
const host=new PlayerNode("div");
assert.equal(mount(host,"https://www.youtube.com/watch?v=F0d8JJUNkqo",{title:"Tabola Bale"}),true);
const [open,stage,retry,close,note]=host.children[0].children;
assert.equal(retry.hidden,true);assert.equal(stage.children.length,0);
open.click();
const firstFrame=stage.children[0],frameUrl=new URL(firstFrame.src);
assert.equal(frameUrl.origin,"https://www.youtube-nocookie.com");
assert.equal(frameUrl.pathname,"/embed/F0d8JJUNkqo");
assert.equal(frameUrl.searchParams.get("controls"),"1");
assert.equal(frameUrl.searchParams.has("autoplay"),false);
assert.equal(firstFrame.allow.includes("autoplay"),false);
assert.equal(firstFrame.referrerPolicy,"strict-origin-when-cross-origin");
assert.equal(note.attrs.role,"status");assert.equal(retry.hidden,false);
assert.match(note.textContent,/Jika waktu putar tetap di 0:00/);
retry.click();
assert.notEqual(stage.children[0],firstFrame);
assert.equal(stage.children[0].src,firstFrame.src);
assert.equal(stage.children.length,1);
assert.match(note.textContent,/Meminta pemutar dimuat ulang/);
close.click();assert.equal(retry.hidden,true);assert.equal(stage.children.length,0);
retry.click();assert.equal(stage.children.length,0);
open.click();assert.equal(stage.children[0].src,firstFrame.src);
const spotify=new PlayerNode("div");
assert.equal(mount(spotify,"https://open.spotify.com/track/1234567890123456789012"),true);
const [spotifyOpen,spotifyStage,spotifyClose]=spotify.children[0].children;
spotifyOpen.click();assert.equal(spotifyClose.textContent,"Tutup pemutar");
assert.equal(new URL(spotifyStage.children[0].src).hostname,"open.spotify.com");
console.log("PASS: official YouTube exact-result retry, native controls, no autoplay or redirect, close/reopen, and Spotify isolation.");
