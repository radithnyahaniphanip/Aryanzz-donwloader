import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const worker=read("src/index.js"),wrangler=read("wrangler.toml"),html=read("public/index.html");
const downloader=read("public/downloader.js"),audio=read("public/audio-direct-mp3.js"),providers=read("public/provider-mechanisms.js");
for(const [name,source] of Object.entries({worker,wrangler,html,downloader,audio,providers})){
 assert.doesNotMatch(source,/scrapr|SCRAPR|scrapr-node-production/i,name+" must not reference Scrapr or its Railway host");
}
assert.doesNotMatch(worker,/handleScraprApi|resolveScraprMediaFallback|\/api\/scrapr\//);
assert.doesNotMatch(wrangler,/scrapr-node-production|SCRAPR_BRIDGE_URL/);
assert.doesNotMatch(html,/scrapr-hub|scraprHub|Scrapr Hub/i);
assert.doesNotMatch(downloader,/\/api\/scrapr\//);
assert.doesNotMatch(audio,/\/api\/scrapr\//);
assert.match(audio,/file has verified genuine MPEG audio bytes|verifiedBandcampMp3Fallback|verifiedBandcampMp3Fallback/);
assert.match(audio,/proof\.mimeType==="audio\/mpeg"/);
assert.match(downloader,/downloadSelfHostedFile/);
assert.match(downloader,/target\.searchParams\.set\("mode",mode==="audio"\?"audio":"video"\)/);
assert.doesNotMatch(downloader,/\/api\/scrapr\/|Railway/);
for(const path of ["src/scrapr-integration.js","public/scrapr-hub.js","public/scrapr-hub.css","integrations/scrapr-bridge/server.cjs","integrations/scrapr-bridge/youtube-audio.cjs","integrations/scrapr-bridge/youtube-mp4.cjs"]){
 assert.equal(existsSync(new URL("../"+path,import.meta.url)),false,path+" must be deleted");
}
console.log("ARYANZZ native media architecture: Scrapr removed, no external bridge routes, only verified native MP3/MP4 files accepted.");
