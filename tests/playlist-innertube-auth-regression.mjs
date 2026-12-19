import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseYoutubePlaylistSearch,playlistApi} from "../src/playlist-workspace.js";
const read=x=>readFileSync(new URL("../"+x,import.meta.url),"utf8");
const auth=read("public/auth-gate.js");
const ui=read("public/playlist-workspace.js");
const playlistId="PL1234567890abcdefgh";
const newestId="PLabcdefgh987654321";
const spoof="http://127.0.0.1/admin";
const response={
 contents:{twoColumnSearchResultsRenderer:{primaryContents:{sectionListRenderer:{
  contents:[{itemSectionRenderer:{contents:[
   {playlistRenderer:{playlistId,title:{runs:[{text:"Belajar pemrograman 2026"}]}}},
   {lockupViewModel:{contentType:"PLAYLIST",contentId:newestId,
     metadata:{title:{content:"Playlist tutorial lengkap"}}}},
   {playlistRenderer:{playlistId,title:{simpleText:"duplikat"}}},
   {lockupViewModel:{contentType:"VIDEO",contentId:"abcdefghijk",metadata:{title:{content:"Not playlist"}}}},
   {playlistRenderer:{playlistId:spoof,title:{simpleText:"Unsafe link"}}}
  ]}}]}}}}
};
const parsed=parseYoutubePlaylistSearch(response);
assert.equal(parsed.length,2,"Playlist search should only return valid unique playlist objects");
assert.deepEqual(parsed.map(x=>x.url),[
 "https://www.youtube.com/playlist?list="+playlistId,
 "https://www.youtube.com/playlist?list="+newestId
]);
assert.equal(parsed[0].downloadReady,false,"Playlist metadata must not claim MP4 or MP3 file");
assert.deepEqual(parseYoutubePlaylistSearch({irrelevant:{videoRenderer:{videoId:"abcdefghijk"}}}),[]);
const orig=globalThis.fetch;
try{
 const calls=[];
 globalThis.fetch=async(url,opts)=>{
  calls.push({url:String(url),method:opts?.method,body:opts?.body});
  if(String(url).startsWith("https://www.youtube.com/youtubei/v1/search")){
   assert.equal(opts.method,"POST");
   assert.equal(JSON.parse(opts.body).query,"python tutorial");
   return Response.json(response);
  }
  throw Error("External HTML and community search unavailable");
 };
 const data=await playlistApi(new Request("https://aryanzz.example/api/playlist/search?query=python%20tutorial"),{});
 const result=await data.json();
 assert.equal(data.status,200,"Official YouTube playlist search must work when community instances fail");
 assert.equal(result.items.length,2);
 assert.equal(result.items[1].source,"YouTube official playlist results");
 assert.ok(calls.some(x=>x.url.includes("/youtubei/v1/search")));
}finally{globalThis.fetch=orig}
assert.ok(auth.includes('const authWasOpened=window.ARYANZZAccountOpen===true&&gate?.hidden===false'));
assert.ok(auth.includes('if(authWasOpened)showStep(selectedAuthStep);'));
assert.ok(auth.includes('else mode("login");'),"Offline login initialization should remain compatible");
assert.ok(ui.includes('Pencarian otomatis belum tersedia dari penyedia saat ini'));
assert.ok(!ui.includes('https://www.youtube.com/results?search_query=')&&ui.includes("Coba judul lain atau tempel tautan playlist publik")&&!ui.includes('element("iframe"'));
assert.ok(ui.includes('https://open.spotify.com/search/'));
assert.ok(ui.includes('searchLink.target="_blank";searchLink.rel="noopener noreferrer"'));
console.log("YouTube official playlist results, safe metadata, source fallback and Android auth race regression passed");
