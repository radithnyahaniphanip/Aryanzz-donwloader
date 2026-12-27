import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const search=read("public/v674.js");
const downloader=read("public/downloader.js");
const playlist=read("public/playlist-workspace.js");
const playlistApi=read("src/playlist-workspace.js");
const audio=read("public/audio-direct-mp3.js");
const worker=read("src/index.js");

// One URL-bound handoff is shared by title-search video and audio results.
const handoffStart=search.indexOf("function inspectSearchResultInDownloader(");
const handoffEnd=search.indexOf("// The Search result MP4 action",handoffStart);
assert.ok(handoffStart>=0&&handoffEnd>handoffStart,"Title search must use one shared link-checker handoff");
const handoff=search.slice(handoffStart,handoffEnd);
assert.ok(handoff.includes('source.protocol!=="https:"')&&handoff.includes("source.username")&&handoff.includes("source.password")&&handoff.includes("source.port"),
 "Search handoff rejects non-HTTPS, credentialed and non-standard-port URLs");
assert.ok(handoff.includes('setMode("link")')&&handoff.includes('window.ARYANZZMediaIntent={url:source.href,mode}')&&handoff.includes('analyze.click()'),
 "Search result inspection uses the same full link checker and preserves audio/video intent for the exact URL");
assert.ok(search.includes('inspectSearchResultInDownloader(item,item.platform,"video")'),
 "Every regular title-search video result opens the same downloader flow");
assert.ok(search.includes('inspectSearchResultInDownloader(item,targetPlatform,"audio")'),
 "Unverified title-search audio results open the same downloader flow with audio intent");


// Link pasted into Cari Judul must preserve the chosen MP3/MP4 intent.
// Run the actual branch and helper together, including event/reset order.
const pasteStart=search.indexOf("if(/^https?:",search.indexOf("const go=async()=>"));
const pasteEnd=search.indexOf("curatedSintelAudioCleanup",pasteStart);
assert.ok(pasteStart>=0&&pasteEnd>pasteStart);
const pasteBranch=search.slice(pasteStart,pasteEnd);
const ownedMedia="https://example.org/my-original.mp4";
for(const [kind,url,expected] of [
 ["audio",ownedMedia,"audio"],["video",ownedMedia,"video"],["image",ownedMedia,null],
 ["audio","https://hello:private@example.org/my-original.mp4",false],
 ["video","https://example.org:8443/my-original.mp4",false],
 ["video","http://example.org/my-original.mp4",false]
]){
 const events=[],input={value:"",dispatchEvent:event=>events.push([event.type,input.value])};
 const window={ARYANZZMediaIntent:{url:ownedMedia,mode:"audio"},ARYANZZ_REQUESTED_MEDIA_MODE:"audio"};
 const analyze={click(){events.push(["analyze",window.ARYANZZMediaIntent?.url,window.ARYANZZMediaIntent?.mode])}};
 const help={};
 runInNewContext(handoff+"\n(function(){"+pasteBranch+"\nevents.push(['search']);})()",{
   q:url,searchType:{value:kind},help,events,URL,Event,window,SEARCH_PLATFORM_ALIASES:{},platforms:{},
   setMode:mode=>events.push(["mode",mode]),setPlatform:()=>assert.fail("Do not silently override the platform picker"),
   $:id=>({url:input,analyze})[id]
 });
 if(expected===false){
  assert.deepEqual(events,[]);assert.match(help.textContent,/HTTPS/);
 }else{
  assert.deepEqual(events,[["mode","link"],["input",ownedMedia],["analyze",expected?ownedMedia:undefined,expected??undefined]]);
  assert.equal(window.ARYANZZ_REQUESTED_MEDIA_MODE,expected??undefined);
 }
}

// The one-tap social MP4 route is allowed to finish only after source and bytes agree.
const mp4Start=search.indexOf("async function downloadSearchResultMp4(");
const mp4End=search.indexOf("async function saveVerifiedSearchMp3(",mp4Start);
const mp4=search.slice(mp4Start,mp4End);
assert.ok(mp4.includes('post.protocol!=="https:"')&&mp4.includes("allowed[source]"),
 "MP4 title-search validates that the result URL belongs to the selected platform");
assert.ok(mp4.includes('u.pathname==="/api/social-file"')&&mp4.includes('proof.valid!==true')&&
 mp4.includes('proof.extension||"").toLowerCase()!=="mp4"')&&
 mp4.includes('proof.mimeType||"").toLowerCase().startsWith("video/mp4")')&&
 mp4.includes("recordedSource.href!==post.href"),
 "MP4 title-search requires a same-origin verified MP4 file, not a preview or a renamed stream");
assert.ok(mp4.includes('inspectSearchResultInDownloader(item,source,"video")')&&
 mp4.includes('retry.textContent="Periksa tautan lengkap"')&&mp4.includes('retry.addEventListener("click"'),
 "If direct MP4 is unavailable, title search offers explicit same-source full inspection rather than automatically repeating requests");

// MP3 results require exact-source evidence and a real MP3 signature from the server.
const mp3Start=search.indexOf("async function saveVerifiedSearchMp3(");
const mp3End=search.indexOf("function render(",mp3Start);
const mp3=search.slice(mp3Start,mp3End);
assert.ok(mp3.includes("recordedUrl.protocol!==\"https:\"")&&
 mp3.includes("recordedUrl.href!==original.href")&&
 mp3.includes('file.searchParams.get("mode")!=="audio"')&&
 mp3.includes('file.searchParams.get("ext")!=="mp3"'),
 "Title-search MP3 download is bound to the exact original URL and MP3 format");
assert.ok(mp3.includes('check.valid!==true')&&mp3.includes('check.extension||"").toLowerCase()!=="mp3"')&&
 mp3.includes('check.mimeType||"").toLowerCase().startsWith("audio/mpeg")'),
 "A title-search MP3 cannot be saved until server probe confirms the actual MP3 bytes");
assert.ok(mp3.includes("downloadSmart")&&
 audio.includes("publicAudioUrl")&&audio.includes("audio/mpeg")&&!audio.includes("/api/scrapr/"),
 "Only same-source public MP3 files are offered; YouTube or Spotify metadata is never converted into a fake MP3");
assert.ok(audio.includes("sameAudioPlatform")&&audio.includes("Respect the source identity")&&audio.includes("Spotify share URL must never silently turn"),
 "MP3 search never substitutes a similarly titled track from another platform");

// Playlist rows use the same full checker for each YouTube item, not a separate downloader.
assert.ok(playlist.includes('video.addEventListener("click",()=>handoff(item,"video"))')&&
 playlist.includes('audio.addEventListener("click",()=>openAudio(item))'),
 "Playlist MP4 and MP3 buttons both use the same per-item link-checker handoff");
assert.ok(playlist.includes('window.ARYANZZMediaIntent={url:dest,mode:requested}')&&
 playlist.includes('window.aryanzzAutoSelectPlatform("youtube")'),
 "Playlist handoff selects the correct source and binds requested mode to the exact video");
assert.ok(playlist.includes('linkTab?.click()')&&playlist.includes('tab.setAttribute("aria-selected","false")')&&
 playlist.includes('button?.addEventListener("click",()=>activate(false),true)')&&
 !playlist.includes('b.classList.toggle("active",b===linkTab)'),
 "Playlist exit clears only its own tab before the selected native destination restores its navigation");

// Reproduce the real script order: v674's destination listener is already
// installed when the playlist script registers its capture-phase teardown.
function tabNode(){
 const callbacks=[],attributes={};
 return {attributes,enabled:new Set(),addEventListener(type,fn,capture){callbacks.push({fn,capture:!!capture});},
  setAttribute(name,value){attributes[name]=value;},
  dispatchClick(detail){for(const phase of [true,false])for(const callback of callbacks)if(callback.capture===phase)callback.fn({detail});},
  classList:{toggle(){},remove(){}}};
}
for(const detail of [1,0]){
 const linkTab=tabNode(),titleTab=tabNode(),tab=tabNode(),panel={},query={value:"queue"},heading={textContent:""};
 const body={dataset:{}},mediaCard={dataset:{}},linkPanel={},titlePanel={};
 const stale={hidden:false,children:[],querySelectorAll:()=>[],replaceChildren(){this.children=[];},style:{setProperty(){},removeProperty(){}}};
 const nodes={linkModePanel:linkPanel,titleModePanel:titlePanel,downloadResult:stale,aryWorkspaceHeadline:heading};
 const update=(dest)=>{
  for(const current of [linkTab,titleTab])current.setAttribute("aria-selected",String(current===dest));
  titlePanel.hidden=dest!==titleTab;linkPanel.hidden=dest!==linkTab;
  heading.textContent=dest===titleTab?"Cari media dari judul":"Tempel tautan, mulai berkarya";
  mediaCard.dataset.mode=dest===titleTab?"title":"link";
 };
 titleTab.addEventListener("click",()=>update(titleTab));
 linkTab.addEventListener("click",()=>update(linkTab));
 const playlistControls=playlist.slice(playlist.indexOf("function activate("),playlist.indexOf("// One platform-change"));
 runInNewContext("let modeOn=false;\n"+playlistControls,{
  linkTab,titleTab,tab,panel,query,document:{body,querySelector:()=>mediaCard,dispatchEvent(event){assert.equal(event.type,"aryanzz:playlist-mode");}},window:{},Event,
  $:id=>nodes[id],reset(){},setStatus(){}
 });
 tab.dispatchClick(detail);
 assert.equal(tab.attributes["aria-selected"],"true");
 titleTab.dispatchClick(detail);
 assert.deepEqual([titleTab.attributes["aria-selected"],linkTab.attributes["aria-selected"],tab.attributes["aria-selected"]],["true","false","false"]);
 assert.equal(panel.hidden,true);assert.equal(titlePanel.hidden,false);assert.equal(linkPanel.hidden,true);
 assert.equal(heading.textContent,"Cari media dari judul");
 tab.dispatchClick(detail);
 linkTab.dispatchClick(detail);
 assert.equal(heading.textContent,"Tempel tautan, mulai berkarya");
 assert.equal(linkTab.attributes["aria-selected"],"true");
 assert.equal(panel.hidden,true);
}
assert.ok(playlistApi.includes("canInspectMp4:true,canInspectAudio:true")&&
 playlistApi.includes("canInspectAudio:false,canInspectMp4:false")&&
 playlistApi.includes("canDownload:false"),
 "YouTube playlist items can be inspected; Spotify catalogue metadata is never represented as downloadable MP3");

// Pasted links and title/playlist routes converge on the same intent-aware checker.
assert.ok(downloader.includes("const pendingIntent=window.ARYANZZMediaIntent")&&
 downloader.includes("const playlistMediaMode=pendingIntent?.url===url.href")&&
 downloader.includes("const requestedMediaMode=playlistMediaMode"),
 "Link checker consumes only the intent matching the exact submitted URL");
assert.ok(downloader.includes('mode.value=\u0022audio\u0022')||downloader.includes('mode.value="audio"'),
 "Link checker supports the requested audio mode");
assert.ok(worker.includes('url.pathname==="/api/social-file"')&&
 worker.includes("detectSocialMediaSignature(prefix,mode)")&&
 worker.includes("x-aryanzz-media-validation"),
 "Worker validates media signatures and does not trust a filename extension alone");

console.log("ARYANZZ downloader routing regression passed: pasted links, title search, playlist MP4/MP3, source identity and real-file verification.");
