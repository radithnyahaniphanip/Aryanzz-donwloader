import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const js=read("public/audio-direct-mp3.js");
const mode=read("public/network-mode.js");
const downloader=read("public/downloader.js");
const requests=[],downloads=[],buttons=[];
const state={onLine:true};
let ctx;
function el(tag){
 const item={tag,style:{},children:[],handlers:{},disabled:false,textContent:"",classList:{add(){},remove(){}},
  setAttribute(){},append(...elements){this.children.push(...elements)},
  replaceChildren(...elements){this.children=elements;this.textContent=""},
  addEventListener(type,fn){this.handlers[type]=fn},
  click(){if(this.tag==="a")downloads.push(this.href);else return this.handlers.click?.()},
  remove(){},getAttribute(){return null}};
 if(tag==="button")buttons.push(item);
 return item;
}
const fakeFetch=async(url,opt={})=>{
 requests.push({url,body:opt.body?JSON.parse(opt.body):null});
 const response=(status,data)=>({ok:status>=200&&status<300,status,json:async()=>data});
 if(url==="/api/scrapr/youtube/audio/jobs")
   return response(202,{ok:true,id:"00000000-0000-0000-0000-000000000001"});
 if(url==="/api/scrapr/youtube/audio/jobs/00000000-0000-0000-0000-000000000001")
   return response(200,{ok:true,status:"ready",fileReady:true,title:"Creative Commons Audio",bytes:2000});
 throw Error("Unexpected network call: "+url);
};
const context=vm.createContext({
 window:{ARYANZZ_NETWORK_MODE:"offline"},
 navigator:state,fetch:fakeFetch,URL,AbortSignal,
 document:{createElement:el,createTextNode:text=>({text})},
 console,setTimeout:fn=>{queueMicrotask(fn);return 1}
});
context.window.ARYANZZOfflineMedia={
 async setMode(mode){context.window.ARYANZZ_NETWORK_MODE=mode;}
};
vm.runInContext(js,context,{filename:"audio-direct-mp3.js"});
const api=context.window.ARYANZZAudioMP3;
const status=el("div"),download=el("button");
download.textContent="⬇ Download MP3";
const youtube="https://www.youtube.com/watch?v=YE7VzlLtp-4";
assert.equal(await api.downloadSmart({url:youtube,platform:"youtube"},download,status,192),false);
assert.equal(requests.length,0,"Offline mode must never silently reach MP3 backend");
assert.match(status.textContent,/Offline aktif/);
const activate=buttons.find(item=>item.textContent==="Aktifkan Online");
assert.ok(activate,"One-click recovery should offer an actual Online button");
await activate.click();
for(let i=0;i<50&&downloads.length<1;i++)await new Promise(resolve=>setTimeout(resolve,5));
assert.equal(context.window.ARYANZZ_NETWORK_MODE,"online");
assert.equal(requests.filter(item=>item.url==="/api/scrapr/youtube/audio/jobs").length,1,
 "After explicit online activation, exactly one MP3 job is created");
assert.equal(downloads.length,1,"Ready MP3 is passed to browser as a file URL");
assert.equal(downloads[0],"/api/scrapr/youtube/audio/jobs/00000000-0000-0000-0000-000000000001/file");
const before=requests.length;
const blocked=await api.downloadSmart({url:"https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",
  title:"DJ TABOLA BALE",platform:"spotify"},download,status,192);
assert.equal(blocked,false);
assert.equal(requests.length,before,"Metadata-only Spotify links must not be disguised as YouTube MP3");
assert.match(status.textContent,/MP3 belum tersedia dari spotify/i);
context.window.ARYANZZ_NETWORK_MODE="offline";state.onLine=false;
const noSignal=el("div");
assert.equal(await api.downloadSmart({url:youtube,platform:"youtube"},download,noSignal),false);
assert.match(noSignal.textContent,/Koneksi internet tidak tersedia/);
assert.equal(buttons.filter(item=>item.textContent==="Aktifkan Online").length,1,
  "No Online retry action without a physical network");
assert.ok(mode.includes('verified:false,downloadable:false,searchOnly:true,offline:true,cached:true'),
 "Metadata in local search must not claim verified MP3 bytes");
assert.ok(downloader.includes("const cachedAudioInfo=info?._aryanzzCached===true"),
 "Cached source results are clearly metadata-only");
assert.ok(downloader.includes("Spotify diputar melalui pemutar resminya di halaman ini.")&&downloader.includes("Spotify tidak menyediakan file MP3 unduhan"),
 "Spotify card must explain official in-page playback and the lack of a downloadable MP3");
assert.ok(!downloader.includes('const download=make("button","tag ary-audio-v2-find","⬇ Download MP3"'),
 "Spotify results must not render a misleading MP3 download button");
console.log("ARYANZZ Offline/Online MP3 recovery, cached metadata truth and source isolation PASS");
