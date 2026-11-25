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
const spotifyStart=down.indexOf('if(selectedPlatform==="spotify"&&info?.embedUrl){');
const spotifyEnd=down.indexOf("const isTikTokResolvedPhotoPost=",spotifyStart);
const spotifyUi=spotifyStart>=0&&spotifyEnd>spotifyStart?down.slice(spotifyStart,spotifyEnd):"";
assert.ok(spotifyUi.includes('candidate.origin==="https://open.spotify.com"')&&
  spotifyUi.includes('candidate.pathname.startsWith("/embed/")')&&
  spotifyUi.includes('frame.src=spotifyEmbed.href')&&
  spotifyUi.includes("ary-audio-v2-player"),
 "Spotify playback stays inside a validated official embed");
assert.ok(spotifyUi.includes('window.aryanzzFindAudioByTitle(query,"all")')&&
  spotifyUi.includes("Cari sumber MP3 publik di ARYANZZ")&&
  !spotifyUi.includes("info.externalUrl")&&!spotifyUi.includes("downloadSmart("),
 "Spotify metadata searches for public MP3 sources without redirecting or faking protected audio");
assert.ok(style.includes('.ary-spotify-inline-frame')&&style.includes('#downloadResult[hidden]'));
assert.ok(html.includes('id="downloadPlaylistMode"')&&html.includes('id="downloadResult"'));
console.log("Playlist tab isolation, validated Spotify embed, honest MP3 limits and public-source search passed");
