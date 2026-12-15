import assert from "node:assert/strict";
import {findPlaylists,listPlaylist} from "../public/next-playlist.js";

const yt="https://www.youtube.com/playlist?list=PL6B3937A5D230E335";
const sp="https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M";
const row=(url,title="fixture")=>({url,title});
let calls=[];
let handler;
const native=globalThis.fetch;
globalThis.fetch=async(path,opts)=>{
  assert.equal(opts.credentials,"same-origin");
  assert.equal(opts.redirect,"error");
  opts.signal.throwIfAborted();
  const url=new URL(path,"https://fixture.example");
  calls.push([url.pathname,url.searchParams.get("platform"),opts.method]);
  return handler(url,opts);
};
try{
  handler=u=>Response.json({items:[row(yt),row(sp),row(yt+"#dup"),row("https://youtube.com.evil.example/playlist?list=PL6B3937A5D230E335")]});
  let x=await findPlaylists("Blender Open Movies",undefined,"youtube");
  assert.deepEqual([...x],[{...row(yt),platform:"youtube"}]);
  assert.deepEqual(x.warnings,[]);
  assert.deepEqual(calls,[["/api/playlist/search","youtube","GET"]]);

  calls=[];
  const arrived=new Set();
  let release;const both=new Promise(r=>release=r);
  handler=async u=>{
    const p=u.searchParams.get("platform");
    arrived.add(p);if(arrived.size===2)release();
    await both;
    return p==="youtube"?Response.json({items:[row(yt)]}):Response.json({ok:false,error:"Spotify belum dikonfigurasi."},{status:503});
  };
  x=await findPlaylists("Blender Open Movies",AbortSignal.timeout(1000),"all");
  assert.deepEqual([...x],[{...row(yt),platform:"youtube"}]);
  assert.match(x.warnings[0],/^Spotify: .*dikonfigurasi/);

  calls=[];
  handler=()=>Response.json({items:[row(yt),row(sp)]});
  x=await findPlaylists("Blender Open Movies",undefined,"spotify");
  assert.deepEqual([...x],[{...row(sp),platform:"spotify"}]);
  assert.equal(calls.length,1);
  assert.equal(calls[0][1],"spotify");

  handler=()=>Response.json({ok:false,error:"Spotify perlu akses API."},{status:503});
  await assert.rejects(findPlaylists("Blender Open Movies",undefined,"spotify"),/Spotify: .*akses API/);

  calls=[];
  handler=u=>u.pathname==="/api/media/playlist-search"?Response.json({results:[row(yt)]}):Response.json({items:[]});
  x=await findPlaylists("Blender Open Movies",undefined,"youtube");
  assert.equal(x.length,1);
  assert.deepEqual(calls.map(item=>item[0]),["/api/playlist/search","/api/media/playlist-search"]);

  handler=u=>u.pathname==="/api/media/playlist-search"?Response.json({ok:false},{status:503}):Response.json({items:[]});
  x=await findPlaylists("Blender Open Movies",undefined,"youtube");
  assert.equal(x.length,0);
  assert.equal(x.warnings.length,1);

  handler=()=>Response.json({ok:false,error:"Provider gagal."},{status:503});
  await assert.rejects(findPlaylists("Blender Open Movies"),/YouTube: .*Spotify: /);

  const stopped=new AbortController();
  stopped.abort(new DOMException("Cancelled","AbortError"));
  await assert.rejects(findPlaylists("Blender Open Movies",stopped.signal),{name:"AbortError"});
  await assert.rejects(findPlaylists("Blender Open Movies",undefined,"tiktok"),/YouTube dan Spotify/);

  handler=()=>Response.json({platform:"youtube",items:[row("https://www.youtube.com/watch?v=abcdefghijk"),row("https://open.spotify.com/track/37i9dQZF1DXcBWIGoYBM5M")],hasMore:true,nextToken:"NEXT"});
  assert.deepEqual(await listPlaylist(yt),{items:[row("https://www.youtube.com/watch?v=abcdefghijk")],nextPageToken:"NEXT"});
  console.log("PASS explicit platform, native source filters, parallel partial, true empty/glitch, Spotify failure, and pagination.");
}finally{globalThis.fetch=native;}
