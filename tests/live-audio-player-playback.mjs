import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const audio=read("public/audio-direct-mp3.js");
const downloader=read("public/downloader.js");
assert.ok(audio.includes("publicAudioUrl")&&audio.includes("mountInlinePlayer")&&!audio.includes("officialEmbedUrl"),
 "Audio playback must use a verified public MP3 source without an official embed");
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
const playerWindow={},origin="https://aryanzz.example";
runInNewContext(audio,{window:playerWindow,URL,location:{origin},document:{createElement:tag=>new PlayerNode(tag)}});
const mount=playerWindow.ARYANZZAudioMP3.mountInlinePlayer;
const platforms=[
 "https://www.youtube.com/watch?v=F0d8JJUNkqo","https://open.spotify.com/track/1234567890123456789012",
 "https://www.tiktok.com/@test/video/1234567890123456789","https://www.instagram.com/reel/Example/",
 "https://www.facebook.com/watch/?v=123456789","https://soundcloud.com/test/song",
 "https://www.dailymotion.com/video/x1234","https://x.com/test/status/123456"
];
for(const url of platforms){
 const host=new PlayerNode("div");
 assert.equal(mount(host,url,{title:"Metadata only"}),false);
 assert.equal(mount(host,url,{verified:true,previewUrl:"https://foreign.invalid/api/social-file"}),false);
 assert.equal(mount(host,url,{verified:true,previewUrl:"/api/unknown"}),false);
 assert.equal(host.children.length,0);
}
const native=new PlayerNode("div");
assert.equal(mount(native,platforms[5],{verified:true,previewUrl:"/api/social-file?probe=1&fixture=good"}),true);
const player=native.children[0].children[0].children.find(n=>n.tag==="audio");
assert.ok(player);
const url=new URL(player.src);
assert.equal(url.origin,origin);
assert.equal(url.searchParams.get("preview"),"1");
assert.equal(url.searchParams.has("probe"),false);
console.log("PASS: eight platforms only play through a verified same-origin audio file; no metadata-only embeds.");
