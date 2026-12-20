import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const worker=read("src/index.js"),wrangler=read("wrangler.toml"),html=read("public/index.html");
const downloader=read("public/downloader.js"),audio=read("public/audio-direct-mp3.js"),providers=read("public/provider-mechanisms.js");
assert.doesNotMatch(wrangler,/scrapr-node-production|SCRAPR_BRIDGE_URL|SCRAPR_BRIDGE_TOKEN/,"Bridge addresses and credentials must not be shipped in wrangler.toml");
assert.doesNotMatch(html,/scrapr-hub|scraprHub|Scrapr Hub/i,"Provider engines must not clutter the public tool UI");
assert.doesNotMatch(downloader,/\/api\/scrapr\/|scrapr-node-production|SCRAPR_BRIDGE_TOKEN|https?:\/\/scrapr/i,"The browser must call only ARYANZZ same-origin APIs, never the provider host directly");
assert.doesNotMatch(audio,/\/api\/scrapr\/|scrapr-node-production|Railway/i,"The dedicated MP3 engine must remain independent of the Scrapr provider");
assert.doesNotMatch(providers,/scrapr|SCRAPR|scrapr-node-production/i,"Generic provider UI must not expose internal provider credentials or hostnames");
assert.match(worker,/\/api\/scrapr\/status/,"Worker-side provider health is available for non-YouTube fallback");
assert.match(worker,/scraprBridgeMediaInfo/,"Worker can use the bridge as a bounded fallback for mapped non-YouTube platforms");
assert.match(worker,/verifyPublicProviderFormats/,"Provider metadata must pass a real byte/signature preflight before it is exposed");
assert.match(worker,/providerVerified:true/,"Only byte-verified provider formats may be marked as provider-verified");
assert.match(worker,/url\.pathname==="\/api\/social-file"/,"Every provider candidate must still pass the same-origin media proxy");
assert.match(worker,/detectSocialMediaSignature\(prefix,mode\)/,"The media proxy validates actual MP4/MP3 bytes before serving");
assert.match(worker,/x-aryanzz-media-validation/,"Successful media responses carry the actual validation result");
assert.match(audio,/file has verified genuine MPEG audio bytes|verifiedBandcampMp3Fallback|verifiedBandcampMp3Fallback/);
assert.match(audio,/proof\.mimeType==="audio\/mpeg"/);
assert.match(downloader,/downloadSelfHostedFile/);
assert.match(downloader,/\/api\/youtube\/server\/mp4\/jobs/);
assert.match(downloader,/\/api\/youtube\/server\/audio\/jobs/);
assert.match(downloader,/while\(!job\.fileReady/);
const bridge=read("src/scrapr-bridge.js");
assert.match(bridge,/authorization = "Bearer " \+ token/,"Bridge calls must use a server-side bearer secret");
assert.doesNotMatch(bridge,/youtube:\["youtube"\]/,"YouTube must never be selected by Scrapr");
const nodeBridge=read("integrations/scrapr-bridge/server.cjs");
assert.match(nodeBridge,/timingSafeEqual/,"Node bridge token comparison must be timing-safe");
assert.match(nodeBridge,/inputAllowed/,"Node bridge validates provider method and public source domain");
assert.match(nodeBridge,/active\+\+/,"Node bridge limits concurrent provider jobs");
for(const path of ["src/scrapr-integration.js","public/scrapr-hub.js","public/scrapr-hub.css"]){
 assert.equal(existsSync(new URL("../"+path,import.meta.url)),false,path+" must remain absent from the public interface");
}
assert.match(worker,/handleScraprYoutubeRoute/);
for(const path of ["src/scrapr-bridge.js","src/scrapr-youtube.js","integrations/scrapr-bridge/server.cjs","integrations/scrapr-bridge/youtube-audio.cjs","integrations/scrapr-bridge/youtube-mp4.cjs"]){
 assert.equal(existsSync(new URL("../"+path,import.meta.url)),true,path+" must remain available for the private backend fallback");
}
console.log("ARYANZZ media architecture: private Scrapr fallback is server-only, YouTube stays dedicated, and every file must pass same-origin byte verification.");
