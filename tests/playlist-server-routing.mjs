import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import {PLATFORM_CATALOG,platformForHost} from "../src/platform-catalog.js";

const source=readFileSync(new URL("../public/downloader.js",import.meta.url),"utf8");
function section(start,end){
  const from=source.indexOf(start);
  const to=source.indexOf(end,from);
  assert.ok(from>=0&&to>from);
  return source.slice(from,to);
}
const transfers=[];
const context=vm.createContext({
  URL,location:{origin:"https://example.org"},window:{ARYANZZ_PLATFORM_CATALOG:PLATFORM_CATALOG},
  safeUrl:value=>new URL(value),activeDownloadController:null,remember(){},
  handoffDownloadToChrome(_,href,name){transfers.push({url:new URL(href),name})}
});
vm.runInContext([
  section("function platformCatalogEntries(","function platformIdForUrl("),
  section("function safeFilename(","function responseFilename("),
  section("async function downloadSelfHostedFile(","async function downloadServerMp4(")
].join("\n"),context);
for(const entry of PLATFORM_CATALOG){
  for(const domain of entry.domains){
    const expected=entry.aliasOf||entry.id;
    assert.equal(platformForHost(domain)?.id,expected,domain);
    assert.equal(context.platformEntryForUrl("https://"+domain)?.id,expected,domain);
  }
}
const raw="https://www.youtube.com/watch?v=lg-sDsbJp7E";
const info={providerReady:true,formats:[{mode:"video",height:1080,ext:"mp4",downloadUrl:"https://example.org/api/download"},{mode:"audio",ext:"mp3",downloadUrl:"https://example.org/api/download"}],backend:"self-hosted-yt-dlp-ffmpeg",title:"A".repeat(160)};
for(const mode of ["video","audio"]){
  await context.downloadSelfHostedFile(raw,mode,1080,null,{},null,info,320);
  const {url,name}=transfers.at(-1);
  assert.equal(url.origin+url.pathname,"https://example.org/api/download");
  assert.equal(url.searchParams.get("url"),raw);
  assert.equal(url.searchParams.get("mode"),mode);
  assert.equal(url.searchParams.get(mode==="audio"?"bitrate":"quality"),mode==="audio"?"320":"1080");
  assert.ok(name.endsWith(mode==="audio"?".mp3":"-1080p.mp4"));
}
assert.equal(transfers.length,2);
