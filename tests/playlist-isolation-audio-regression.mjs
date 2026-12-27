import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const playlist=read("public/playlist-workspace.js");
const down=read("public/downloader.js");
const style=read("public/playlist-workspace.css");
const html=read("public/index.html");
assert.ok(playlist.includes("window.ARYANZZPlaylistMode=true"));
assert.ok(playlist.includes('mediaCard.dataset.mode="playlist"'));
assert.ok(playlist.includes("stale.replaceChildren();stale.hidden=true"),"Clear previously rendered MP4 result before playlist");
assert.ok(!playlist.includes('document.dispatchEvent(new Event("aryanzz:platform-change"));'),"Do not reset playlist on activation");
assert.ok(playlist.includes("panel.hidden=true;"),"Playlist must be initially hidden, even on cached reload");
assert.ok(playlist.includes("event.stopImmediatePropagation()"),"Intercept a playlist URL before single-video checker");
assert.ok(playlist.includes("window.ARYANZZPlaylist.open(value)"));
assert.ok(playlist.includes("window.ARYANZZMediaIntent={url:dest,mode:requested}"));
assert.ok(playlist.includes("window.aryanzzAutoSelectPlatform"),"Use platform API even when YouTube tile paginated away");
assert.ok(down.includes("const playlistMediaMode=pendingIntent?.url===url.href")&&down.includes("const requestedMediaMode=playlistMediaMode;"),"Bind playlist audio mode only to the clicked video, independently from automatic source-type detection");
assert.ok(down.includes('requestedMediaMode==="audio"'),"Audio mode must have its own empty state");
assert.ok(down.includes('"Audio belum tersedia dari penyedia"'),"Never show MP4-only error for audio");
assert.ok(down.includes('mountInlinePlayer?.(playHost,info.externalUrl||url.href'),"Spotify playback opens the official in-page player");
assert.ok(read("public/audio-direct-mp3.js").includes('"https://open.spotify.com/embed/"')&&read("public/audio-direct-mp3.js").includes("akses penuh dan durasi mengikuti akun"),"Spotify playback uses its official embed and clearly preserves account/region limits");
assert.ok(!down.includes('const frame=make("iframe","ary-audio-v2-frame")'),"Do not construct an unverified Spotify iframe in the downloader");
const spotifyStart=down.indexOf('if(selectedPlatform==="spotify"&&info?.embedUrl){');
const spotifyEnd=down.indexOf("const isTikTokResolvedPhotoPost",spotifyStart);
const spotifyCard=down.slice(spotifyStart,spotifyEnd);
assert.ok(spotifyStart>=0&&spotifyEnd>spotifyStart&&
  spotifyCard.includes("mountInlinePlayer")&&
  spotifyCard.includes("Spotify diputar melalui pemutar resminya")&&
  !spotifyCard.includes("downloadSmart")&&
  !spotifyCard.includes('"⬇ Download MP3"'),
 "Spotify playlist links retain official playback but never expose an unsupported MP3 action");
assert.ok(style.includes('.ary-spotify-inline-frame')&&style.includes('#downloadResult[hidden]'));
assert.ok(html.includes('id="downloadPlaylistMode"')&&html.includes('id="downloadResult"'));
console.log("Playlist tab isolation, link redirect, honest audio inspection and on-demand Spotify playback passed");

// Exercise the DOM controller with mocked public metadata, not just source anchors.
const {runInNewContext}=await import("node:vm");
class Elem{
 constructor(tag=""){this.tagName=tag;this.children=[];this.listeners={};this.hidden=false;this.disabled=false;this.dataset={};
  this.style={setProperty(){},removeProperty(){}};this.classList={toggle(){},remove(){}};}
 addEventListener(name,fn){(this.listeners[name]??=[]).push(fn);}
 fire(name){for(const fn of this.listeners[name]||[])fn({preventDefault(){},stopImmediatePropagation(){}});}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=[...nodes];}
 querySelectorAll(){return [];}
 setAttribute(key,value){this[key]=value;}
}
const byId=new Map();
const document={getElementById(id){if(!byId.has(id))byId.set(id,new Elem());return byId.get(id);},
 createElement(tag){return new Elem(tag);},querySelector(){return null;},body:new Elem(),
 addEventListener(){},dispatchEvent(event){assert.equal(event.type,"aryanzz:playlist-mode");}};
const youtube="https://www.youtube.com/playlist?list=PL6B3937A5D230E335";
const spotify="https://open.spotify.com/playlist/37i9dQZF1DWWQRwui0ExPn";
let chosen="tiktok",page2=0;
const switches=[],requests=[];
const window={aryanzzSelectedPlatform:()=>chosen,aryanzzAutoSelectPlatform(next){switches.push(next);chosen=next;}};
const row=(id,title)=>({url:"https://www.youtube.com/watch?v="+id,id,title,platform:"youtube"});
const fetch=async path=>{
 const req=new URL(path,"https://aryanzz.example");requests.push(req);
 if(req.pathname==="/api/playlist/search")return Response.json({ok:true,items:[
  {url:youtube,title:"Blender fixture"},{url:"https://other.example/playlist?list=PL6B3937A5D230E335",title:"Unsafe fixture"}
 ]});
 const url=req.searchParams.get("url"),page=Number(req.searchParams.get("page"));
 if(url===spotify)return Response.json({ok:true,url,platform:"spotify",items:[],page:1});
 assert.equal(url,youtube);
 if(page===1)return Response.json({ok:true,url,platform:"youtube",items:[row("M3NV71_M8F4","Item awal")],title:"Blender fixture",page:1,hasMore:true,nextToken:"next_fixture"});
 assert.equal(page,2);assert.equal(req.searchParams.get("pageToken"),"next_fixture");
 if(++page2===1)return Response.json({ok:false,error:"fixture upstream unavailable"},{status:503});
 return Response.json({ok:true,url,platform:"youtube",items:[row("M3NV71_M8F4","Item duplikat"),row("YE7VzlLtp-4","Item lanjutan")],page:2,hasMore:false});
};
runInNewContext(playlist,{document,window,fetch,AbortSignal,AbortController,URL,URLSearchParams,Event,setTimeout,clearTimeout});
const el=id=>document.getElementById(id);
const settle=()=>new Promise(resolve=>setImmediate(resolve));
const count=()=>el("playlistItems").children.filter(node=>node.tagName==="article").length;
// A valid pasted Spotify URL overrides the previously selected TikTok.
el("downloadPlaylistMode").fire("click");
el("playlistQuery").value=spotify;el("playlistSearchForm").fire("submit");
await settle();
assert.equal(switches.at(-1),"spotify");
assert.equal(requests.at(-1).searchParams.get("url"),spotify);
// An unrelated global filter can still search YouTube; opening a valid result selects YouTube.
chosen="tiktok";
el("playlistQuery").value="Blender Open Movies";el("playlistSearchForm").fire("submit");
await settle();
assert.equal(requests.at(-1).searchParams.get("platform"),"youtube");
assert.equal(el("playlistSearchResults").children.length,1);
el("playlistSearchResults").children[0].children[1].fire("click");
await settle();
assert.deepEqual(switches,["spotify","youtube"]);
assert.equal(count(),1);
const saved=el("playlistItems").children.slice();
const next=el("playlistNext");
next.fire("click");assert.equal(next.disabled,true);
next.fire("click"); // rapid second click never starts another page request
await settle();
assert.equal(page2,1);
assert.deepEqual(el("playlistItems").children,saved);
assert.equal(next.hidden,false);assert.equal(next.disabled,false);
assert.match(el("playlistStatus").textContent,/1 item sebelumnya tetap tampil/);
next.fire("click");await settle();
assert.equal(page2,2);assert.equal(count(),2);
assert.equal(next.hidden,true);
assert.match(el("playlistStatus").textContent,/2 item playlist ditampilkan · 1 item baru/);
console.log("Playlist recognizes the pasted URL, validates provider results, and preserves/retries pagination without duplicates");
