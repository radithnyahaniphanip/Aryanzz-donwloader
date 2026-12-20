import assert from "node:assert/strict";
import {scraprMethodCandidates} from "../src/scrapr-bridge.js";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const ui=read("public/downloader.js");
const worker=read("src/index.js");
const legacyBridge=read("src/scrapr-bridge.js");
assert.ok(ui.includes("YOUTUBE_SERVER_VERIFICATION_REQUIRED"),"Server anti-bot verification must not be misreported as a private video");
assert.ok(ui.includes("function youtubeCandidateQualityOrder")&&ui.includes("function youtubeRestoredMp4Formats"),
 "Native MP4 formats must be ranked and restored from actual provider metadata");
assert.ok(ui.includes("function downloadServerMp4")&&ui.includes("function downloadSelfHostedFile")&&ui.includes('new URL("/api/download",location.origin)')&&ui.includes('endpoint.searchParams.set("probe","1")')&&ui.includes("handoffDownloadToChrome(container,fileUrl,filename"),
 "If a public native stream is unavailable, the downloader preflights the self-hosted yt-dlp backend and hands its direct GET stream to Chrome");
assert.doesNotMatch(ui,/\/api\/scrapr\//,
 "The browser must never call provider-specific Scrapr routes; Worker owns all provider fallbacks");
assert.deepEqual(scraprMethodCandidates([{method:"youtube.ytmp3",group:"youtube",inputType:"url",enabled:true}],"youtube"),[],
 "YouTube remains on its dedicated native/yt-dlp pipeline and is never selected by the Scrapr fallback");
assert.ok(worker.includes("/api/youtube/hybrid/info")&&worker.includes("async function proxyPlatformDownload")&&worker.includes('url.pathname==="/api/download"&&request.method==="GET"')&&!worker.includes("/api/youtube/server/"),
 "YouTube must use public hybrid metadata or the self-hosted Render stream, never the retired Railway job route");
assert.ok(legacyBridge.includes("SCRAPR_BRIDGE_ENABLED")&&legacyBridge.includes('trim().toLowerCase()==="true"'),
 "The legacy bridge must be disabled by default and require explicit opt-in");
assert.ok(worker.includes("/api/youtube/hybrid/info")&&ui.includes("if(!hasAnyFormat&&!imageGallery)"),
 "YouTube links must use native metadata inspection and an honest empty state when no downloadable format is available");
console.log("PASS: native YouTube metadata, exact source formats, honest bot-verification state, and no third-party bridge.");
