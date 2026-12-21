import assert from "node:assert/strict";
import {existsSync,readFileSync} from "node:fs";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const worker=read("src/index.js");
const downloader=read("public/downloader.js");
const workflow=read(".github/workflows/deploy-cloudflare.yml");
const packageJson=read("package.json");

assert.equal(existsSync(new URL("../render.yaml",import.meta.url)),false,"The public downloader must not ship a Render deployment blueprint.");
assert.equal(existsSync(new URL("../Dockerfile",import.meta.url)),false,"The public downloader must not require a containerized extraction service.");

for(const token of [
  "selfHostedYoutubeInfo",
  "handleSelfHostedYoutubeRoute",
  "proxyPlatformDownload",
  "/api/youtube/server/",
  "Self-hosted yt-dlp",
  "serverMp4Heights",
  "serverMp3Available",
  "function mediaEngineOrigin(",
  "function platformBackendConfigured(",
  "async function platformBackendRequest("
]){
  assert.equal(worker.includes(token),false,"Worker must not depend on external downloader token: "+token);
  assert.equal(downloader.includes(token),false,"Browser downloader must not depend on external downloader token: "+token);
}

assert.match(worker,/async function hybridYoutubeInfo\(/);
assert.match(worker,/currentHybridPipedInstances\(/);
assert.match(worker,/currentHybridInvidiousInstances\(/);
assert.match(worker,/async function hybridYoutubeFile\(/);
assert.match(worker,/async function freePublicMediaInfo\(/);
assert.match(worker,/const FREE_MEDIA_API=/);
assert.match(worker,/tikwmFallbackMediaInfo\(/);
assert.match(downloader,/browserHybridYoutubeInfo\(/);
assert.match(downloader,/currentPipedInstances/);
assert.match(downloader,/currentInvidiousInstances/);
assert.match(downloader,/convertYoutubeAudioStreamToMp3\(/);
assert.match(downloader,/loadBrowserFfmpeg\(/);
assert.match(downloader,/libmp3lame/);
assert.match(downloader,/downloadYoutubeProgressiveCandidate\(/);
assert.match(downloader,/youtubeMuxedAudioSourceAvailable/);
assert.match(worker,/providerName:"Public API"/);
assert.match(worker,/providerName:"Hybrid"/);
assert.doesNotMatch(worker,/paidYoutubeProvider:true/);
assert.doesNotMatch(workflow,/render\.com|railway\.app/i);
assert.doesNotMatch(packageJson,/self-hosted-youtube-proxy-smoke/);
assert.doesNotMatch(packageJson,/self-hosted-downloader-server-smoke/);

console.log("ARYANZZ free media architecture: public social providers, YouTube InnerTube/Piped/Invidious, local MP3 conversion, and no external downloader service.");

// Isolated CI trigger for the current V2 public-provider branch; no runtime behavior changes.
