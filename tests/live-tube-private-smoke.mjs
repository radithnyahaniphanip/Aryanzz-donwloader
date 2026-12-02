import assert from "node:assert/strict";

const base = String(process.env.WORKER_URL || "https://aryanzz-donwloader.aryanz.workers.dev").replace(/\/$/, "");
async function request(path, method = "GET") {
  return fetch(new URL(path, base), { method, redirect: "manual", cache: "no-store" });
}

const home = await request("/");
assert.equal(home.status, 200, "The production homepage must remain available");
const homeHtml = await home.text();
assert.doesNotMatch(homeHtml, /href="\/youtube-app\.html"|ARYANZZ Tube/i, "The public homepage must not expose the legacy app route or Tube branding");
assert.match(homeHtml, /id="aryanzzMusicShortcut"/, "The public homepage must show the ARYANZZ Music maintenance shortcut");
assert.match(homeHtml, /id="aryanzzMusicDialog"/, "The public homepage must include the Music maintenance dialog");
assert.match(homeHtml, /Lagi dalam tahap perbaikan dan penyempurnaan\./, "The homepage dialog must show the requested maintenance message");

const landing = await request("/youtube-app.html");
assert.equal(landing.status, 200, "The private Music landing page remains available by direct URL");
assert.match(landing.headers.get("content-type") || "", /text\/html/i);
assert.match(landing.headers.get("x-robots-tag") || "", /noindex/i);
const html = await landing.text();
assert.match(html, /<title>ARYANZZ Music/i);
assert.match(html, /<h1>ARYANZZ Music<\\/h1>/);
assert.match(html, /Lagi dalam tahap perbaikan dan penyempurnaan\\./);
assert.doesNotMatch(html, /downloadApk|\\/api\\/tube\\/apk|github\\.com\\/.*releases\\/download/i, "The maintenance landing page must not expose a browser APK download");

for (const path of ["/youtube-app", "/youtube-app/"]) {
  const response = await request(path);
  assert.equal(response.status, 302, path + " must redirect to the maintenance notice");
  assert.equal(new URL(response.headers.get("location"), base).pathname, "/youtube-app.html");
  const target = await request(new URL(response.headers.get("location"), base).pathname);
  assert.equal(target.status, 200, "Legacy app URL alias must resolve in exactly one redirect, not a loop");
  assert.match(target.headers.get("x-robots-tag") || "", /noindex/i);
}

const noticeHead = await request("/youtube-app.html", "HEAD");
assert.equal(noticeHead.status, 200);
assert.match(noticeHead.headers.get("x-robots-tag") || "", /noindex/i);
const publicMode=process.env.MUSIC_EXPECT_PUBLIC==="true"||process.env.TUBE_EXPECT_PUBLIC==="true";
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let body=null;
for(let attempt=0;attempt<(publicMode?49:1);attempt++){
 const update=await request("/api/tube/update");
 assert.equal(update.status,200);
 body=await update.json();
 // The older Tube release may still be the latest GitHub release while the
 // main-branch Music Android workflow is finishing. Wait for the Music tag.
 if(!publicMode||(body.available===true&&body.product==="music"))break;
 if(attempt===48)break;
 await sleep(10000);
}
if(!publicMode){
 assert.equal(body.available,false);assert.equal(body.reason,"private_development");
 const apk=await request("/api/tube/apk");assert.equal(apk.status,404);assert.equal((await apk.json()).reason,"private_development");
 assert.equal((await request("/api/tube/apk","HEAD")).status,404);
}else{
 assert.equal(body?.available,true,"A verified ARYANZZ Music release must be published before production verification completes");
 assert.equal(body.product,"music");
 assert.ok(Number.isSafeInteger(body.versionCode)&&body.versionCode>=200000);
 assert.match(body.sha256,/^[a-f0-9]{64}$/);
 const link=new URL(body.downloadUrl);
 assert.equal(link.origin,new URL(base).origin);assert.equal(link.pathname,"/api/tube/apk");assert.equal(link.searchParams.get("version"),String(body.versionCode));
 const apk=await request(link.pathname+link.search,"HEAD");
 if(apk.status!==200){
  const detail=await apk.clone().text().catch(()=> "");
  console.log("[MUSIC_APK_PROXY_HEAD_FAILURE]",JSON.stringify({status:apk.status,detail:detail.slice(0,240)}));
 }
 assert.equal(apk.status,200);
 assert.match(apk.headers.get("content-type")||"",/android.package-archive/);
 assert.match(apk.headers.get("content-disposition")||"",/aryanzz-music\.apk/i);
}
console.log("ARYANZZ Music landing and verified distribution PASS",publicMode?"production":"preview");
