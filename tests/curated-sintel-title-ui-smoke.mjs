import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";

const ui=readFileSync(new URL("../public/v674.js",import.meta.url),"utf8");
const start=ui.indexOf("const CURATED_SINTEL_NAMES"),end=ui.indexOf("const go=async",start);
assert.ok(start>=0&&end>start);
const sandbox={URL,AbortSignal,AbortController,location:{origin:"https://aryanzz.test"}};
const [matches,normalize]=runInNewContext(ui.slice(start,end)+"\n[exactSintelVideo,normalizeSintelManifest]",sandbox);
assert.equal(matches("Sintel — Official Trailer (Blender Foundation)","video","all"),true);
assert.equal(matches("Trailer resmi Sintel","video","all"),true);
for(const [q,type,platform] of [["Sintel","video","all"],["Sintel full movie","video","all"],["Sintel trailer","audio","all"],["Sintel trailer","video","youtube"]])
 assert.equal(matches(q,type,platform),false);
const uid="sintel-official-trailer";
const payload={ok:true,results:[{id:uid,mediaMode:"video",creator:"Blender Foundation",license:"CC BY 3.0",
 licenseUrl:"https://creativecommons.org/licenses/by/3.0/",attributionUrl:"https://durian.blender.org/sharing/",
 sourceUrl:"https://durian.blender.org/download/",originalOnly:true,downloadAuthorized:true,formats:
 [[480,854,4372373],[720,1280,7608204],[1080,1920,14621544]].map(([height,width,bytes])=>({
  height,width,bytes,ext:"mp4",mimeType:"video/mp4",sha256:"0".repeat(64),downloadUrl:"/api/open-video/file?id="+uid+"&height="+height
 }))}]};
assert.deepEqual(Array.from(normalize(payload).keys()),[480,720,1080]);
for(const patch of [{height:360},{mimeType:"video/webm"},{bytes:1},{sha256:"bad"},
 {downloadUrl:"https://wrong.test/api/open-video/file?id=sintel-official-trailer&height=480"},
 {downloadUrl:"/api/open-video/file?id=wrong&height=480"}]){
 const bad=structuredClone(payload);
 Object.assign(bad.results[0].formats[0],patch);
 assert.equal(normalize(bad),null);
}
assert.ok(ui.includes('response.headers.get("x-aryanzz-media-verification")!=="sha256-original"'));
assert.ok(ui.includes('if(digest!==f.sha256)'));
assert.ok(ui.includes('Math.min(99,Math.floor(offset/f.bytes*100))'));
assert.ok(ui.includes('URL.revokeObjectURL(blobUrl)'));
assert.ok(ui.includes('MP4 asli "+f.height+"p diserahkan ke Chrome.'));
console.log("PASS: curated title/video/selected-scope gating, exactly three pinned variants, source/bytes/hash fence, bounded progress and native handoff contract.");
