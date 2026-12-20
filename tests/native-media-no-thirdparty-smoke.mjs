import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const oldProvider="scr"+"apr";
const oldHost="rail"+"way";
const legacyPath="/api/"+oldProvider+"/";
const files={
  worker:read("src/index.js"),
  wrangler:read("wrangler.toml"),
  render:read("render.yaml"),
  downloader:read("public/downloader.js"),
  audio:read("public/audio-direct-mp3.js"),
  providers:read("public/provider-mechanisms.js"),
  mediaEngine:read("server/index.js"),
  youtubeProxy:read("src/self-hosted-youtube.js"),
  youtubeMp4:read("server/youtube-mp4.cjs"),
  youtubeAudio:read("server/youtube-audio.cjs"),
  apkProxy:read("src/apk-builder-proxy.js"),
  apkServer:read("integrations/apk-builder/server.cjs"),
  workflow:read(".github/workflows/deploy-cloudflare.yml")
};

for(const [name,source] of Object.entries(files)){
  assert.equal(source.toLowerCase().includes(oldProvider),false,name+" must not contain the retired provider");
  const denyRule=String.raw`    if(/(?:^|\.)${oldHost}\.(?:app|internal)$/.test(host))return "";`;
  if(name==="youtubeProxy")assert.ok(source.includes(denyRule),"The old hosting vendor may only appear in the explicit origin deny rule");
  const activeSource=name==="youtubeProxy"?source.replace(denyRule,""):source;
  assert.equal(activeSource.toLowerCase().includes(oldHost),false,name+" must not reference the retired hosting vendor outside its deny rule");
}
for(const name of ["worker","downloader","audio","providers"]){
  assert.equal(files[name].includes(legacyPath),false,name+" must not call the retired API namespace");
}
for(const path of [
  "src/"+oldProvider+"-bridge.js",
  "src/"+oldProvider+"-youtube.js",
  "integrations/"+oldProvider+"-bridge/server.cjs",
  "integrations/"+oldProvider+"-bridge/package.json"
]){
  assert.equal(existsSync(new URL("../"+path,import.meta.url)),false,path+" must be removed");
}
assert.match(files.worker,/handleSelfHostedYoutubeRoute/);
assert.match(files.worker,/selfHostedYoutubeInfo/);
assert.match(files.worker,/PLATFORM_API_ORIGIN/);
assert.match(files.mediaEngine,/createYoutubeMp4Service/);
assert.match(files.mediaEngine,/createYoutubeAudioService/);
assert.match(files.mediaEngine,/ffprobe/);
assert.match(files.mediaEngine,/yt-dlp/);
assert.match(files.youtubeProxy,/authorization/);
assert.match(files.youtubeMp4,/fileReady/);
assert.match(files.youtubeAudio,/audio\/mpeg/);
assert.match(files.downloader,/\/api\/youtube\/server\/mp4\/jobs/);
assert.match(files.downloader,/\/api\/youtube\/server\/audio\/jobs/);
assert.match(files.render,/aryanzz-downloader-engine/);
assert.match(files.render,/aryanzz-apk-builder/);
assert.doesNotMatch(files.render,/plan:\s*free/);
assert.match(files.apkProxy,/ARYANZZ_APK_BUILD_URL/);
assert.match(files.apkProxy,/return \{origin:url\.origin,basePath\}/);
assert.match(files.apkProxy,/redirect:"manual"/);
assert.doesNotMatch(files.apkServer,/internal\/github-actions\/secret/);
assert.doesNotMatch(files.workflow,/github-actions\/secret/);

console.log("ARYANZZ media architecture: retired provider and hosting removed; self-hosted Render engines are wired.");
