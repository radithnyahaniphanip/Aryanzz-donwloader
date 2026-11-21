import assert from "node:assert/strict";
import {playlistApi,parseYoutubePlaylistAtom} from "../src/playlist-workspace.js";
const id="PLHr8RWI8zLyt2bUe6GhrZBWtll0ocEQwP";
const feed='<?xml version="1.0" encoding="UTF-8"?>'
+'<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns="http://www.w3.org/2005/Atom">'
+'<title>Belajar &amp; Berkarya</title>'
+'<entry><yt:videoId>dQw4w9WgXcQ</yt:videoId><title>Video A &amp; B</title><author><name>Channel A</name></author></entry>'
+'<entry><yt:videoId>9bZkp7q19f0</yt:videoId><title>Video B &#128512;</title><author><name>Channel B</name></author></entry>'
+'<entry><yt:videoId>dQw4w9WgXcQ</yt:videoId><title>Video duplikat</title></entry>'
+'<entry><yt:videoId>https://127.0.0.1/</yt:videoId><title>Tidak aman</title></entry>'
+'</feed>';
const parsed=parseYoutubePlaylistAtom(feed,id);
assert.equal(parsed.title,"Belajar & Berkarya");
assert.equal(parsed.source,"YouTube playlist Atom feed");
assert.equal(parsed.items.length,2);
assert.equal(parsed.limited,true);
assert.equal(parsed.hasMore,false,"RSS has no real pagination token");
assert.equal(parsed.items[0].url,"https://www.youtube.com/watch?v=dQw4w9WgXcQ");
assert.equal(parsed.items[0].title,"Video A & B");
assert.equal(parsed.items[1].title,"Video B 😀");
assert.equal(parsed.items[0].downloadReady,false,"Metadata is not an MP4/MP3 file");
assert.equal(parseYoutubePlaylistAtom('<feed><entry><yt:videoId>dQw4w9WgXcQ</yt:videoId></entry></feed>',id),null);
assert.equal(parseYoutubePlaylistAtom(feed,"invalid!!!"),null);
assert.equal(parseYoutubePlaylistAtom(feed.repeat(15000),id),null,"Reject huge XML responses");
const fake=globalThis.fetch;
try{
 let sourceCalled=false;
 globalThis.fetch=async url=>{
  const input=String(url);
  if(input.startsWith("https://www.youtube.com/feeds/videos.xml?playlist_id=")){
   sourceCalled=true;
   return new Response(feed,{headers:{"content-type":"application/atom+xml"}});
  }
  if(input.includes("/api/v1/playlists/")||input.includes("/playlists/"))
   throw new Error("Public Piped/Invidious rate-limited");
  if(input.startsWith("https://www.youtube.com/playlist?"))
   throw new Error("HTML metadata unavailable");
  throw new Error("Unexpected remote host: "+input);
 };
 const response=await playlistApi(new Request("https://aryanzz.example/api/playlist/resolve?url="+
  encodeURIComponent("https://www.youtube.com/playlist?list="+id)),{});
 const data=await response.json();
 assert.equal(response.status,200);
 assert.equal(data.ok,true);
 assert.equal(data.items.length,2);
 assert.equal(data.source,"YouTube playlist Atom feed");
 assert.equal(data.partial,false);
 assert.equal(data.limited,true);
 assert.equal(sourceCalled,true);
}finally{globalThis.fetch=fake}
console.log("YouTube public Atom playlist fallback: validated URLs, no fake downloads, bounded feed, real item metadata passed.");
