import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const originalFetch=globalThis.fetch;
const source=await readFile(new URL("../public/next-playlist.js",import.meta.url),"utf8");
const {findPlaylists,listPlaylist}=await import("data:text/javascript;base64,"+Buffer.from(source).toString("base64"));
const playlist="https://www.youtube.com/playlist?list=PLabcdefghijk";
const watch="https://www.youtube.com/watch?v=abcdefghijk";
const spotifyId="1234567890abcdefghijkl";
let calls=[],step=0;
const json=(x,status=200)=>Response.json(x,{status});
try{
  globalThis.fetch=async(path,options)=>{
    assert.ok(path.startsWith("/api/playlist/")||path==="/api/media/playlist-search");
    assert.equal(options.redirect,"error");
    assert.equal(options.credentials,"same-origin");
    calls.push(path);
    if(step===0){
      if(path.startsWith("/api/playlist/search"))return json({ok:false,error:"Offline"},503);
      return json({ok:true,results:[{title:"Hasil",url:playlist+"&tracking=1"},{title:"Duplikat",url:playlist},
        {title:"Link palsu",url:"https://www.youtube.com.evil.test/playlist?list=PLabcdefghijk"}]});
    }
    if(step===1){
      assert.match(path,/page=2&pageToken=Next_12$/);
      assert.equal(new URL("https://fixture.test"+path).searchParams.get("url"),playlist);
      return json({ok:true,platform:"youtube",items:[{title:"Video",url:watch+"&extra=1"},
        {title:"Salah platform",url:"https://open.spotify.com/track/"+spotifyId},
        {title:"Link palsu",url:"https://www.youtube.com.evil.test/watch?v=abcdefghijk"}],
        hasMore:true,nextToken:"Next_13"});
    }
    if(step===2)return json({ok:true,platform:"spotify",items:[],error:"API Spotify tidak dikonfigurasi."});
    if(step===3)return json({ok:false,error:"Terlalu banyak permintaan"},429);
    throw new Error("Unexpected request");
  };
  assert.deepEqual([...(await findPlaylists("Blender",undefined,"youtube"))],[{title:"Hasil",url:playlist,platform:"youtube"}]);
  step=1;
  assert.deepEqual(await listPlaylist("https://m.youtube.com/playlist?list=PLabcdefghijk&tracking=1",null,"Next_12"),
    {items:[{title:"Video",url:watch}],nextPageToken:"Next_13"});
  await assert.rejects(listPlaylist("https://www.youtube.com.evil.test/playlist?list=PLabcdefghijk"),/valid/);
  await assert.rejects(listPlaylist(playlist,null,"%/"),/halaman/i);
  step=2;
  await assert.rejects(listPlaylist("https://open.spotify.com/playlist/"+spotifyId),/API Spotify/);
  step=3;const before=calls.length;
  await assert.rejects(findPlaylists("Blender",undefined,"youtube"),/Terlalu banyak/);
  assert.equal(calls.length,before+1,"Rate limit must not trigger another request");
  console.log("PASS Next playlist: title fallback, URL guards, trusted tracks, page tokens, Spotify unavailable, rate limit.");
}finally{globalThis.fetch=originalFetch;}
