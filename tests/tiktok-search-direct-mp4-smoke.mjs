import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const ui=read("public/v674.js"),server=read("src/index.js");
assert.ok(ui.includes("async function downloadSearchResultMp4(item,platform,button,status)"));
assert.ok(ui.includes("oneClickSources.has(sourceKey)"));
assert.ok(ui.includes('direct.textContent="⬇ Unduh MP4"'));
assert.ok(ui.includes('status.setAttribute')===false||ui.includes('feedback.setAttribute("aria-live","polite")'));
assert.ok(ui.includes('method:"POST",headers:{"content-type":"application/json"'));
assert.ok(ui.includes('url:post.href,expectedPlatform:source,format:"mp4",fast'));
assert.ok(ui.includes('u.origin===location.origin&&u.pathname==="/api/social-file"'));
assert.ok(ui.includes('probe.searchParams.set("probe","1")'));
assert.ok(ui.includes("proof.valid!==true"),"An unverified URL must not be offered as successful MP4");
assert.ok(ui.includes("mp4SearchControllers.add(ctl)")&&ui.includes("for(const controller of mp4SearchControllers)controller.abort()"));
assert.ok(ui.includes('sourceKey)&&item.url'),"Only a real URL can activate MP4 action");
assert.ok(server.includes('if(url.pathname==="/api/platform/info"&&request.method==="POST")'));
assert.ok(ui.includes('download.className="tag ary-search-mp4-save"')&&ui.includes('status.replaceChildren(download)'),
 "Keep a same-origin save link visible if Chrome suppresses a delayed automatic download.");
assert.ok(server.includes("async function verifiedScraprMp4Fallback"));
assert.ok(server.includes('requestedMp4?hasCompleteMp4:hasAnyMedia'),
 "A video-only or non-MP4 primary result must trigger a complete-MP4 recovery attempt.");
assert.ok(server.includes('proof.mimeType==="video/mp4"&&proof.extension==="mp4"'),
 "Scrapr MP4 fallback must be byte-verified before being returned.");

assert.ok(server.includes('url.pathname==="/api/social-file"'));
console.log("ARYANZZ TikTok/social title-search one-click MP4 uses verified native file proxy and cancels stale jobs.");
