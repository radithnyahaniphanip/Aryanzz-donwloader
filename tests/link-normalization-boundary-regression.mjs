import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync(new URL("../public/downloader.js",import.meta.url),"utf8");
const start=source.indexOf("  function normalizeMediaInput(raw)");
const end=source.indexOf("  const DIRECT_MEDIA_TYPES",start);
assert.ok(start>=0&&end>start);
const safeUrl=raw=>{try{const u=new URL(raw);return ["https:","http:"].includes(u.protocol)&&!u.username&&!u.password?u:null;}catch{return null;}};
const platformEntryForUrl=u=>["youtube.com","youtu.be","tiktok.com","instagram.com","facebook.com"].some(d=>u.hostname===d||u.hostname.endsWith("."+d));
const normalize=new Function("safeUrl","platformEntryForUrl",source.slice(start,end)+";return normalizeMediaInput;")(safeUrl,platformEntryForUrl);
for(const [input,host] of [
 ["https://www.youtube.com/watch?v=123","www.youtube.com"],
 ["lihat https://vm.tiktok.com/abc/","vm.tiktok.com"],
 ["www.instagram.com/reel/abc/","www.instagram.com"],
 ["https://youtube.com.evil.example/watch?v=123","youtube.com.evil.example"],
 ["https://youtube.com@evil.example/watch",null],
 ["youtube.com@evil.example/watch",null],
 ["http://youtu.be/abc","youtu.be"]
])assert.equal(normalize(input)?.hostname??null,host,input);
assert.equal(normalize("https://www.youtube.com/watch?v=123&list=456").search,"?v=123&list=456");
assert.equal(normalize("http://youtu.be/abc").protocol,"https:");
console.log("PASS: link boundaries and original query parameters");
