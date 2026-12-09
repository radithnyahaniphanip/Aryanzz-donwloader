import assert from "node:assert/strict";
import {runInNewContext} from "node:vm";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const search=read("public/v674.js");
const downloader=read("public/downloader.js");
const playlist=read("public/playlist-workspace.js");
const playlistApi=read("src/playlist-workspace.js");
const audio=read("public/audio-direct-mp3.js");
const worker=read("src/index.js");

// Search only inspects the selected exact-source candidate. Quality is chosen in the checker.
const start=search.indexOf("function searchResultPlaybackOnly(");
const end=search.indexOf("function render(",start);
assert.ok(start>=0&&end>start);
const searchHandoff=search.slice(start,end);
const state={analyzeClicks:0,mode:null,platform:null,events:0};
const input={dispatchEvent(){state.events++}};
const analyze={disabled:false,click(){state.analyzeClicks++}};
const context={
 URL,Event,window:{},SEARCH_PLATFORM_ALIASES:{},platforms:{vimeo:{},youtube:{},internetarchive:{}},
 $:id=>({url:input,analyze,downloadResult:{scrollIntoView(){}}})[id],
 setPlatform:value=>{state.platform=value},setMode:value=>{state.mode=value}
};
const handoff=runInNewContext(searchHandoff+"\ninspectSearchResultInDownloader",context);
const source="https://vimeo.com/12345678";
assert.equal(handoff({url:source},"vimeo","video"),true);
assert.equal(state.analyzeClicks,1);assert.equal(state.mode,"link");
assert.equal(state.platform,"vimeo");assert.equal(input.value,source);
assert.deepEqual(JSON.parse(JSON.stringify(context.window.ARYANZZMediaIntent)),{url:source,mode:"video",entry:"title-search"});
assert.equal(handoff({url:source},"vimeo","audio"),true);
assert.equal(context.window.ARYANZZMediaIntent.mode,"audio");
assert.equal(state.analyzeClicks,2);
for(const item of [
 {url:"https://vimeo.com/12345678",embedOnly:true},
 {url:"https://vimeo.com/12345678",playbackOnly:true},
 {url:"https://bob:secret@vimeo.com/12345678"},
 {url:"http://vimeo.com/12345678"},
 {url:"https://vimeo.com:323/12345678"}
])assert.equal(handoff(item,"vimeo","video"),false);
assert.equal(handoff({url:"https://www.youtube.com/watch?v=F0d8JJUNkqo",verified:true,downloadable:true},"youtube","audio"),false,
 "A verified embed or format is not evidence of download authorization");
assert.equal(handoff({url:"https://open.spotify.com/track/example",downloadAuthorized:true},"spotify","audio"),false);
analyze.disabled=true;
assert.equal(handoff({url:source},"vimeo","audio"),false);
assert.equal(state.analyzeClicks,2,"No extra resolution or download starts while already checking");
analyze.disabled=false;
assert.equal(handoff({url:"https://archive.org/details/librivox_fixture",downloadAuthorized:true,
 downloadRights:"verified-open-original"},"internetarchive","audio"),true);
assert.equal(context.window.ARYANZZMediaIntent.openTitleOriginal,true);
assert.equal(handoff({url:"https://archive.org/details/unverified_fixture",
 downloadRights:"verified-open-original"},"internetarchive","audio"),false);
assert.equal(context.window.ARYANZZMediaIntent.url,"https://archive.org/details/librivox_fixture");
assert.equal(state.analyzeClicks,3,"Unverified source cannot open the checker");
assert.match(search,/Pilih kualitas MP3/);
assert.match(search,/Periksa format video/);
assert.doesNotMatch(search,/Pilih resolusi MP4/);
assert.ok(!search.includes("function downloadSearchResultMp4")&&!search.includes("function saveVerifiedSearchMp3"),
 "Title search must not choose highest or hardcode 192 on the user's behalf");
assert.match(downloader,/checking=make\("progress",""\)/);
assert.match(downloader,/progress\.removeAttribute\("aria-valuenow"\)/);
assert.match(downloader,/progress\.hidden=true/);
assert.match(downloader,/File diserahkan ke Chrome/);
const encodingStart=downloader.indexOf("  async function convertYoutubeAudioStreamToMp3(");
const encodingLoad=downloader.indexOf("await loadBrowserFfmpeg",encodingStart);
const phaseSetup=downloader.slice(encodingStart,encodingLoad);
assert.match(phaseSetup,/track\.classList\.add\("is-indeterminate"\)/);
assert.match(phaseSetup,/track\.removeAttribute\("aria-valuenow"\)/);
assert.match(phaseSetup,/File MP3 belum siap/);
assert.match(downloader,/publicInfo,audioFormat,progressMeta,audioBitrate/);
assert.ok(audio.includes("publicAudioUrl")&&audio.includes("audio/mpeg")&&!audio.includes("/api/scrapr/"));

// When only preparation time is known, the progressbar must not invent a percentage.
// When bytes are known, the value must describe the current transfer phase (not weighted preparation).
const transferSource=downloader.slice(downloader.indexOf("function updateDownloadProgress("),downloader.indexOf("function duration(",downloader.indexOf("function updateDownloadProgress(")));
const updateTransfer=runInNewContext(transferSource+"\nupdateDownloadProgress",{
 sampleDownloadRate:()=>({rate:100}),formatDownloadSize:n=>n+" B",formatDownloadRate:n=>n+" B/s",formatDownloadEta:n=>n+" s"
});
const attrs=new Map(),classes=new Set();
const track={dataset:{titleSearch:"true"},classList:{add:n=>classes.add(n),remove:n=>classes.delete(n)},setAttribute:(k,v)=>attrs.set(k,v),removeAttribute:k=>attrs.delete(k)};
const bar={parentElement:track,style:{}},status={},detail={};
updateTransfer(bar,status,detail,{received:25,total:100,base:30,span:50});
assert.equal(attrs.get("aria-valuenow"),"25");
assert.match(detail.textContent,/Tahap transfer 25%/);
updateTransfer(bar,status,detail,{received:10,total:0});
assert.ok(!attrs.has("aria-valuenow")&&classes.has("is-indeterminate"));
assert.doesNotMatch(status.textContent,/%/);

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
  linkTab,titleTab,tab,panel,query,document:{body,querySelector:()=>mediaCard},window:{},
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
assert.ok(downloader.includes("const pendingIntent=options.titleIntent?.url===url.href?options.titleIntent:window.ARYANZZMediaIntent")&&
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
