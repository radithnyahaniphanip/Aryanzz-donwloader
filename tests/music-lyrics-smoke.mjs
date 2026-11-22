import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {rankLyricCandidates,handleLyricSearch} from "../src/music-lyrics-search.js";
const html=readFileSync("public/index.html","utf8");
const ui=readFileSync("public/music-lyrics-finder.js","utf8");
const cache=readFileSync("public/sw.js","utf8");
assert.match(html,/id="musicLyricsInput"/);
assert.match(html,/id="musicLocalAnalyze"/);
assert.match(html,/id="musicLyricSearch"/);
assert.match(html,/src="\/music-lyrics-finder.js\?v=__ARYANZZ_VERSION__"/);
assert.doesNotMatch(html,/src="\/music-recognition.js/);
assert.doesNotMatch(html,/id="membershipReleaseNotes"/);
assert.match(cache,/music-lyrics-finder.js\?v=__ARYANZZ_VERSION__/);
assert.match(cache,/music-recognition.css\?v=__ARYANZZ_VERSION__/);
assert.match(ui,/Xenova\/whisper-tiny/);
assert.match(ui,/confirm\("AI vokal lokal/);
assert.match(ui,/\/api\/music\/lyrics-search/);
assert.doesNotMatch(ui,/\/api\/music\/recognize/);
assert.doesNotMatch(ui,/AUDD_API_TOKEN/);
new Function(ui);
const records=[
 {trackName:"Waktu Kita",artistName:"Senja",plainLyrics:"Kala malam tiba aku masih menunggu kamu kembali di sini bersama"},
 {trackName:"Lagu Salah",artistName:"Orang Lain",plainLyrics:"Hujan turun di jalan kota tiada yang tersisa"}
];
const matches=rankLyricCandidates("aku masih menunggu kamu kembali di sini",records);
assert.equal(matches[0].title,"Waktu Kita");
assert.ok(matches[0].score>=65);
assert.equal(matches[0].confidence,"Lirik cocok");
const fake=async(url,opts)=>{
 assert.equal(new URL(url).hostname,"lrclib.net");
 assert.ok(!JSON.stringify(opts).includes("audio/"));
 return new Response(JSON.stringify(records),{status:200,headers:{"content-type":"application/json"}});
};
const request=new Request("https://local.test/api/music/lyrics-search",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({text:"aku masih menunggu kamu kembali di sini"})});
const response=await handleLyricSearch(request,{fetcher:fake});
assert.equal(response.status,200);
const json=await response.json();
assert.ok(json.ok&&json.matches[0].title==="Waktu Kita");
const invalid=await handleLyricSearch(new Request("https://local.test/api/music/lyrics-search",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({text:"a"})}),{fetcher:fake});
assert.equal(invalid.status,400);
console.log("PASS Music Finder V3: free keyless lyrics lookup, no upload of file, local model opt-in, valid PWA assets.");