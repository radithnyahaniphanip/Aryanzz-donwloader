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
assert.ok(!html.includes('data-panel="legacyProviderHub"'));
assert.ok(html.includes('id="downloadPlaylistMode"')&&html.includes('id="playlistModePanel"'));
assert.ok(html.includes("playlist-workspace.js"));
assert.ok(sw.includes("playlist-workspace.js"));
assert.ok(!downloader.includes('Buka di Spotify ↗'));
assert.ok(!downloader.includes('frame.src=embedUrl.href'));
assert.ok(downloader.includes('make("section","ary-audio-v2")'));
const spotifyStart=downloader.indexOf('if(selectedPlatform==="spotify"&&info?.embedUrl){');
const spotifyEnd=downloader.indexOf("const isTikTokResolvedPhotoPost",spotifyStart);
const spotifyCard=downloader.slice(spotifyStart,spotifyEnd);
assert.ok(spotifyStart>=0&&spotifyEnd>spotifyStart&&
  spotifyCard.includes("mountInlinePlayer")&&
  spotifyCard.includes("Spotify tidak menyediakan file MP3 unduhan")&&
  !spotifyCard.includes("downloadSmart"),
  "Spotify share links use the official in-page player and never invent a downloadable MP3");
assert.ok(downloader.includes('n<=(premiumResolutions?4320:1080)'));
assert.ok(downloader.includes('const premiumResolutions=window.ARYANZZMembership?.canDownloadPremiumQuality?.()===true'));
assert.ok(!downloader.includes('[2160,"2160p · 4K"]')&&!downloader.includes('[4320,"4320p · 8K"]'),
 "Resolution variants must come from source metadata, not an invented fixed 4K/8K catalog");
assert.ok(ui.includes('window.ARYANZZMediaIntent={url:dest,mode:requested}')&&ui.includes('const requested=kind==="audio"?"audio":"video"'),"Per-item audio/video inspection uses URL-bound intent");
const sourceFn=downloader.slice(downloader.indexOf("  function directMediaSourceAvailable"),downloader.indexOf("  async function convertYoutubeAudioStreamToMp3"));
const sourceAvailable=new Function("safeUrl","location",sourceFn+"; return directMediaSourceAvailable;")(
 raw=>{try{return new URL(raw)}catch{return null}},
 {origin:"https://worker.example"}
);
assert.equal(sourceAvailable({}, {ext:"mp3",url:"https://bandcamp.com/track/example"}),false,"A recognized catalogue URL is not a downloadable audio file");
assert.equal(sourceAvailable({}, {ext:"mp3",downloadUrl:"https://provider.example/file.mp3"}),false,"A provider page must not bypass the byte-probe route");
assert.equal(sourceAvailable({}, {ext:"m4a",downloadUrl:"https://worker.example/api/social-file"}),true,"A same-origin candidate proceeds to the existing media byte validation");
assert.equal(sourceAvailable({directMedia:true},{ext:"mp3",url:"https://example.test/audio.mp3",verified:false}),false,"Direct source still needs prior confirmation");
assert.equal(sourceAvailable({directMedia:true},{ext:"mp3",url:"https://example.test/audio.mp3",verified:true}),true,"Verified direct media keeps original-file download support");
assert.ok(downloader.includes('directMediaSourceAvailable(info,item)')&&
 downloader.includes('mode.value==="audio"&&!hasAudioSource')&&
 !downloader.includes('window.ARYANZZAudioMP3.download(url.href,start,mp3Status')&&
 read("public/v674.js").includes('inspectSearchResultInDownloader(item,targetPlatform,"audio")'),
 "Playlist audio preserves source identity and only enables the explicit bitrate card for usable audio candidates");
assert.ok(downloader.includes('audioBitrate.hidden=mode.value!=="audio"||!hasAudioSource')&&
 downloader.includes('save.dataset.aryMp3ManualSave="true"')&&
 downloader.includes('save.href=readyUrl;save.download=filename;'),
 "Verified encoding shows bitrate only when applicable and retains a fallback Chrome save link");
assert.ok(downloader.includes('if(canSaveOriginalAudio)audioChoices.push(["source-audio","Audio asli · tanpa konversi"])')&&
 downloader.includes('const audioEncoderFailed=!cancelled')&&
 downloader.includes('Pilih Audio asli untuk mengunduh format sumber tanpa mengubah bitrate.'),
 "Expose only an explicit original save on supported source candidates; never claim it has the selected encoded bitrate");
assert.ok(downloader.includes("async function muxYoutubeMp4")&&
 downloader.includes("async function convertYoutubeAudioStreamToMp3")&&
 !downloader.includes("function downloadServerMp4")&&!downloader.includes("function downloadSelfHostedFile")&&
 !downloader.includes("/api/youtube/server/")&&!downloader.includes("/api/"+("scr"+"apr")+"/")&&
 ui.includes("Use the existing single-file verification engine instead of a second MP4/MP3 downloader.")&&
 ui.includes("window.ARYANZZMediaIntent={url:dest,mode:requested}")&&ui.includes("analyze.click()"),
 "Playlist video and audio selections enter the verified public-provider downloader and use local processing without external extraction jobs");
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
 assert.equal(spotifySearch.status,503,"No Spotify playlist enumeration without authorized app credentials");
 const noSpotifyCredentials=await playlistApi(new Request("https://example.test/api/music/search?query=Tabola%20Bale"),{});
 assert.equal(noSpotifyCredentials.status,503,"Spotify track title search requires official app credentials");
 const previousSpotifyFetch=globalThis.fetch;
 let spotifyTokenRequested=false,spotifyCatalogRequested=false;
 globalThis.fetch=async(raw,options={})=>{
  const address=String(raw);
  if(address==="https://accounts.spotify.com/api/token"){
   spotifyTokenRequested=true;
   assert.equal(options.method,"POST");
   assert.match(String(options.headers?.authorization||""),/^Basic /);
   return Response.json({access_token:"test-spotify-token",token_type:"Bearer",expires_in:3600});
  }
  if(address.startsWith("https://api.spotify.com/v1/search?")){
   spotifyCatalogRequested=true;
   assert.equal(options.headers?.authorization,"Bearer test-spotify-token");
   const parsed=new URL(address);
   assert.equal(parsed.searchParams.get("type"),"track");
   assert.equal(parsed.searchParams.get("q"),"Tabola Bale");
   return Response.json({tracks:{items:[{
    id:"4uLU6hMCjMI75M1A2tKUQC",name:"Tabola Bale",
    artists:[{name:"Silet Open Up"}],
    album:{images:[{url:"https://i.scdn.co/image/test-cover"}]},
    duration_ms:211000,
    external_urls:{spotify:"https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"}
   }] }});
  }
  throw new Error("Unexpected Spotify request: "+address);
 };
 try{
  const trackSearch=await playlistApi(new Request("https://example.test/api/music/search?query=Tabola%20Bale"),{
   SPOTIFY_CLIENT_ID:"test-client-id",SPOTIFY_CLIENT_SECRET:"test-client-secret"
  });
  const trackData=await trackSearch.json();
  assert.equal(trackSearch.status,200);
  assert.equal(trackData.platform,"spotify");
  assert.equal(trackData.results.length,1);
  assert.equal(trackData.results[0].title,"Tabola Bale");
  assert.equal(trackData.results[0].artist,"Silet Open Up");
  assert.equal(trackData.results[0].url,"https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC");
  assert.equal(trackData.results[0].embedUrl,"https://open.spotify.com/embed/track/4uLU6hMCjMI75M1A2tKUQC");
  assert.equal(trackData.results[0].canDownload,false,"Spotify catalogue metadata must never be represented as an MP3 file");
  assert.equal(trackData.canDownload,false);
  assert.equal(spotifyTokenRequested,true);
  assert.equal(spotifyCatalogRequested,true);
 }finally{globalThis.fetch=previousSpotifyFetch}
 const worker=read("src/index.js");
 assert.ok(worker.includes('url.pathname==="/api/music/search"'),"Worker must route Spotify track search to the official catalogue handler");
 const invalid=await playlistApi(new Request("https://example.test/api/playlist/resolve?url="+encodeURIComponent("https://evil.test/playlist?list="+id)),{});
 assert.equal(invalid.status,400);
}finally{globalThis.fetch=original}
console.log("ARYANZZ playlist link/title source, Spotify clean UI, safe per-track MP4/audio and 2K cap passed.");
