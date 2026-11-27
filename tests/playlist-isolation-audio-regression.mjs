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
assert.ok(down.includes('const download=make("button","tag ary-audio-v2-find","⬇ Download MP3"') &&
  down.includes('⬇ Download MP3') &&
  down.includes('window.ARYANZZAudioMP3.downloadSmart(') &&
  !down.includes('action.disabled=true;action.title="File MP3 tidak disediakan oleh sumber ini."'),
 "Spotify MP3 action checks the source without substituting other platforms");
assert.ok(style.includes('.ary-spotify-inline-frame')&&style.includes('#downloadResult[hidden]'));
assert.ok(html.includes('id="downloadPlaylistMode"')&&html.includes('id="downloadResult"'));
console.log("Playlist tab isolation, link redirect, honest audio inspection and on-demand Spotify playback passed");
