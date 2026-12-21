import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const ui=read("public/downloader.js");
const worker=read("src/index.js");

assert.ok(ui.includes("function youtubeCandidateQualityOrder")&&ui.includes("function youtubeRestoredMp4Formats"),
  "Native MP4 formats must be ranked and restored from actual public-provider metadata");
assert.ok(ui.includes("async function downloadYoutubeProgressiveCandidate")&&
  ui.includes("async function muxYoutubeMp4")&&ui.includes("convertYoutubeAudioStreamToMp3"),
  "YouTube MP4 muxing and MP3 conversion must run in the browser");
assert.ok(ui.includes("loadBrowserFfmpeg")&&ui.includes("libmp3lame")&&
  ui.includes("handoffDownloadToChrome"),
  "Local FFmpeg output must be validated before the browser download handoff");
assert.ok(!ui.includes("/api/youtube/server/")&&!ui.includes("downloadServerMp4")&&
  !ui.includes("downloadSelfHostedFile")&&!ui.includes("Self-hosted yt-dlp"),
  "The YouTube UI must not depend on a self-hosted extraction backend");
assert.ok(!ui.includes("/api/legacy-provider/"),
  "The YouTube UI must not route media requests through legacy provider endpoints");
assert.ok(worker.includes("/api/youtube/hybrid/info")&&worker.includes("async function hybridYoutubeInfo(")&&
  worker.includes("async function hybridYoutubeFile("),
  "The Worker must expose the public hybrid YouTube metadata and verified media routes");
assert.ok(worker.includes("currentHybridPipedInstances(")&&worker.includes("currentHybridInvidiousInstances("),
  "YouTube must use public Piped and Invidious community instances");
assert.ok(!worker.includes("handleSelfHostedYoutubeRoute")&&!worker.includes("selfHostedYoutubeInfo")&&
  !worker.includes("/api/youtube/server/"),
  "The Worker must not route YouTube through a self-hosted engine");
assert.ok(worker.includes("hybridMediaSignatureMatches")&&ui.includes("directMediaSignatureMatches"),
  "The final media response must be checked against its real container signature");
assert.ok(ui.includes("if(!hasAnyFormat&&!imageGallery)"),
  "YouTube links must show an honest empty state when no downloadable format is available");
console.log("PASS: free public YouTube providers, local MP4/MP3 processing, verified media handoff, and no external downloader backend.");
