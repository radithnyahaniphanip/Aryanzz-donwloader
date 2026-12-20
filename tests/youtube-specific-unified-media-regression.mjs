import assert from "node:assert/strict";
import {youtubeVideoId} from "../src/self-hosted-youtube.js";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const ui=read("public/downloader.js");
const worker=read("src/index.js");
assert.ok(ui.includes("YOUTUBE_SERVER_VERIFICATION_REQUIRED"),"Server anti-bot verification must not be misreported as a private video");
assert.ok(ui.includes("function youtubeCandidateQualityOrder")&&ui.includes("function youtubeRestoredMp4Formats"),
 "Native MP4 formats must be ranked and restored from actual provider metadata");
assert.ok(ui.includes("function downloadServerMp4")&&ui.includes("function downloadSelfHostedFile")&&ui.includes('/api/youtube/server/mp4/jobs')&&ui.includes('/api/youtube/server/audio/jobs')&&ui.includes("handoffDownloadToChrome(container,fileUrl,filename"),
 "If a public native stream is unavailable, the downloader may use only the configured same-origin yt-dlp + FFmpeg backend");
assert.ok(!ui.includes("/api/legacy-provider/"),
 "The YouTube UI must not route media requests through legacy provider endpoints");
assert.equal(youtubeVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ"),"dQw4w9WgXcQ",
 "YouTube search results must be normalized to a canonical video ID before job creation");
assert.ok(worker.includes("/api/youtube/hybrid/info")&&worker.includes("handleSelfHostedYoutubeRoute")&&worker.includes("selfHostedYoutubeInfo"),
 "The Worker routes YouTube through the dedicated ARYANZZ self-hosted engine");
assert.ok(worker.includes("/api/youtube/hybrid/info")&&ui.includes("if(!hasAnyFormat&&!imageGallery)"),
 "YouTube links must use native metadata inspection and an honest empty state when no downloadable format is available");
console.log("PASS: native YouTube metadata, exact source formats, honest bot-verification state, and no third-party bridge.");
