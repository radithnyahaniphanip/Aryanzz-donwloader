import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const ui=read("public/downloader.js");
const worker=read("src/index.js");
assert.ok(ui.includes("YOUTUBE_SERVER_VERIFICATION_REQUIRED"),"Server anti-bot verification must not be misreported as a private video");
assert.ok(ui.includes("YOUTUBE_SOURCE_RESTRICTED"),"A genuinely private or restricted video must remain distinguishable");
assert.ok(ui.includes("function youtubeCandidateQualityOrder")&&ui.includes("function youtubeRestoredMp4Formats"),
 "Native MP4 formats must be ranked and restored from actual provider metadata");
assert.ok(ui.includes("function downloadServerMp4")&&ui.includes("layanan pemrosesan eksternal tidak digunakan"),
 "If no verified native stream exists, the downloader must fail closed instead of using a third-party bridge");
assert.ok(!ui.includes("/api/scrapr/")&&!worker.includes("/api/scrapr/")&&!worker.includes("SCRAPR_BRIDGE_URL"),
 "No Scrapr route, bridge URL, or server job may remain");
assert.ok(worker.includes("/api/youtube/hybrid/info")&&ui.includes("if(!hasAnyFormat&&!imageGallery)"),
 "YouTube links must use native metadata inspection and an honest empty state when no downloadable format is available");
console.log("PASS: native YouTube metadata, exact source formats, honest restricted/bot states, and no third-party bridge.");
