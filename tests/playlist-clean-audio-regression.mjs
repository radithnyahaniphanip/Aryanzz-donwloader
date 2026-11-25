import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {playlistApi,playlistLink} from "../src/playlist-workspace.js";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const html=read("public/index.html"),downloader=read("public/downloader.js");
const ui=read("public/playlist-workspace.js"),sw=read("public/sw.js");
const id="PL1234567890abcdef";
const url="https://www.youtube.com/playlist?list="+id;
const spotify="https://open.spotify.com/playlist/0kZcO1oI3DGvr3YZtvA0Sv";
assert.equal(playlistLink(url).id,id);
assert.equal(playlistLink("http://www.youtube.com/playlist?list="+id),null,"No downgrade to HTTP");
assert.equal(playlistLink("https://example.com/playlist?list="+id),null,"No arbitrary-host provider impersonation");
assert.equal(playlistLink(spotify)?.platform,"spotify");
assert.equal(playlistLink("https://open.spotify.com/track/0kZcO1oI3DGvr3YZtvA0Sv"),null);
assert.ok(!html.includes('data-panel="apifyCatalog"'));
assert.ok(!html.includes('data-panel="scraprHub"'));
assert.ok(html.includes('id="downloadPlaylistMode"')&&html.includes('id="playlistModePanel"'));
assert.ok(html.includes("playlist-workspace.js"));
assert.ok(sw.includes("playlist-workspace.js"));
assert.ok(!downloader.includes('Buka di Spotify ↗'));
assert.ok(!downloader.includes('frame.src=embedUrl.href'));
assert.ok(downloader.includes('make("section","ary-audio-v2")'));
const spotifyStart=downloader.indexOf('if(selectedPlatform==="spotify"&&info?.embedUrl){');
const spotifyEnd=downloader.indexOf("const isTikTokResolvedPhotoPost=",spotifyStart);
const spotifyUi=spotifyStart>=0&&spotifyEnd>spotifyStart?downloader.slice(spotifyStart,spotifyEnd):"";
assert.ok(spotifyUi.includes('candidate.origin==="https://open.spotify.com"')&&
  spotifyUi.includes('candidate.pathname.startsWith("/embed/")')&&
  spotifyUi.includes('frame.src=spotifyEmbed.href')&&
  spotifyUi.includes("ary-audio-v2-player")&&
  spotifyUi.includes("Cari sumber MP3 publik di ARYANZZ")&&
  !spotifyUi.includes("downloadSmart(")&&!spotifyUi.includes("info.externalUrl"),
 "Spotify playback uses the validated official embed; protected MP3 bytes are never fabricated");
assert.ok(downloader.includes('n<=(premiumResolutions?4320:1080)'));
assert.ok(downloader.includes('const premiumResolutions=window.ARYANZZMembership?.canDownloadPremiumQuality?.()===true'));
assert.ok(!downloader.includes('[2160,"2160p · 4K"]')&&!downloader.includes('[4320,"4320p · 8K"]'),
 "Resolution variants must come from source metadata, not an invented fixed 4K/8K catalog");
assert.ok(ui.includes('window.ARYANZZMediaIntent={url:dest,mode:requested}')&&ui.includes('const requested=kind==="audio"?"audio":"video"'),"Per-item audio/video inspection uses URL-bound intent");
assert.ok(ui.includes('Periksa MP3 / Audio'),"Playlist audio must use downloader real format validation");
assert.ok(ui.includes("Periksa MP4")&&ui.includes("Lihat video"));
assert.ok(ui.includes("aryanzz:platform-change"));
const original=globalThis.fetch;
try{
 let calls=0;
 globalThis.fetch=async raw=>{
  const u=new URL(raw);calls++;
  if(u.pathname.startsWith("/playlists/"))return Response.json({
   name:"Playlist publik contoh",relatedStreams:[
    {url:"/watch?v=dQw4w9WgXcQ",title:"Video terverifikasi",duration:150},
    {url:"/watch?v=incorrect",title:"Tautan salah"}],nextpage:""
  });
  if(u.pathname==="/search")return Response.json({items:[{type:"playlist",
   url:"/playlist?list="+id,name:"Playlist contoh"}]});
  if(u.pathname.startsWith("/api/v1/playlists/"))return new Response("no",{status:500});
  return Response.json([]);
 };
 const res=await playlistApi(new Request("https://example.test/api/playlist/resolve?url="+encodeURIComponent(url)),{});
 const data=await res.json();assert.equal(res.status,200);assert.equal(data.ok,true);
 assert.equal(data.items.length,1,"Only actual YouTube video IDs appear");
 assert.equal(data.items[0].canInspectMp4,true);
 assert.equal(data.items[0].canInspectAudio,true);
 assert.equal(data.items[0].downloadReady,false,"metadata never means real download file");
 const search=await playlistApi(new Request("https://example.test/api/playlist/search?query=playlist%20contoh"),{});
 const payload=await search.json();assert.equal(search.status,200);assert.equal(payload.items[0].url,url);
 assert.ok(calls>0);
 const spot=await playlistApi(new Request("https://example.test/api/playlist/resolve?url="+encodeURIComponent(spotify)),{});
 const spotData=await spot.json();
 assert.equal(spot.status,200);assert.equal(spotData.platform,"spotify");
 assert.equal(spotData.items.length,0,"Spotify metadata is not a freely accessible list without credentials");
 assert.equal(spotData.canDownload,false);
 const spotifySearch=await playlistApi(new Request("https://example.test/api/playlist/search?platform=spotify&query=party"),{});
 assert.equal(spotifySearch.status,503,"No Spotify title enumeration without authorized app credentials");
 const invalid=await playlistApi(new Request("https://example.test/api/playlist/resolve?url="+encodeURIComponent("https://evil.test/playlist?list="+id)),{});
 assert.equal(invalid.status,400);
}finally{globalThis.fetch=original}
console.log("ARYANZZ playlist link/title source, Spotify clean UI, safe per-track MP4/audio and 2K cap passed.");
