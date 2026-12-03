import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const read=name=>readFileSync(new URL("../"+name,import.meta.url),"utf8");
const script=read("public/link-media-kinds.js");
const context={module:{exports:{}},URL};
vm.runInNewContext(script,context,{filename:"public/link-media-kinds.js"});
const kinds=context.module.exports;
const classify=evidence=>kinds.classify(evidence);
assert.equal(kinds.selected(),"auto","Link types must not require manual selection");
assert.equal(kinds.choose("video-live-photo").id,"auto","Legacy external calls must not force a wrong media kind");
assert.equal(classify({}).id,"unknown","Do not invent a video/photo when the post has no confirmed media");
assert.equal(classify({info:{contentKind:"mixed-video-photo",formats:[{mode:"video",ext:"mp4"}]}}).id,"unknown",
 "A metadata claim or format label without playable file is not enough");
const validVideo={mode:"video",downloadUrl:"https://cdn.example.org/video.mp4",ext:"mp4"};
const video={info:{formats:[validVideo]}};
assert.equal(classify(video).id,"video");
assert.equal(classify({info:{formats:[validVideo]},photos:1}).id,"video-photo");
assert.equal(classify({info:{formats:[validVideo]},photos:3}).id,"video-photo");
assert.equal(classify({info:{isLive:true,formats:[validVideo]},photos:2}).id,"video-live-photo");
assert.equal(classify({info:{isLive:true,formats:[validVideo]}}).id,"video-live");
assert.equal(classify({info:{isLive:true},photos:2}).id,"live-photo-gallery","An active broadcast with a photo gallery is not an Apple-style Live Photo.");
assert.equal(classify({info:{isPhotoLive:true,formats:[validVideo]},photos:1}).id,"photo-live","A still image paired with a verified motion clip is a Photo LIVE item.");
assert.equal(classify({info:{contentKind:"photo-live",mediaKinds:["photo-live"]},photos:1}).id,"photo-live","Backend Live Photo metadata must be recognized.");
assert.equal(classify({info:{isLive:true}}).id,"live");
assert.equal(classify({info:{isUpcoming:true}}).id,"upcoming-live");
assert.equal(classify({info:{isLiveArchive:true}}).id,"live-replay");
assert.equal(classify({photos:1}).id,"photo");
assert.equal(classify({photos:4}).id,"photo-slide");
assert.equal(classify({photos:4,photoMode:true}).id,"photo-mode",
 "TikTok Photo Mode must be distinct from a generic carousel");
assert.equal(classify({info:{isPhotoMode:true},photos:3}).id,"photo-mode",
 "Backend Photo Mode metadata must be reflected in the link detector");
assert.equal(classify({info:{contentKind:"photo-carousel"},photos:0}).id,"unknown",
 "Do not fabricate a gallery if image extraction did not find files");
assert.equal(classify({info:{contentKind:"video-carousel",videoCount:3,formats:[validVideo]}}).id,"video-slide");
assert.equal(classify({info:{contentKind:"video-carousel",formats:[validVideo]}}).id,"video",
 "A playlist/quality variant is not a video slide without distinct clips");
assert.equal(classify({info:{type:"audio",embedUrl:"https://open.spotify.com/embed/track/abc"}}).id,"audio",
 "Official playable embeds may identify audio without claiming a downloadable MP3");
assert.equal(classify({info:{type:"video",embedUrl:"https://www.tiktok.com/player/v1/123"}}).id,"video");
assert.equal(classify({info:{formats:[{mode:"audio",ext:"mp3"}]}}).id,"unknown",
 "MP3 label without a real source should not be claimed as an actual audio file");
assert.equal(classify({info:{formats:[{mode:"audio",downloadUrl:"https://cdn.example.org/a.mp3"}]}}).id,"audio");
const html=read("public/index.html");
const css=read("public/downloader.css");
const downloader=read("public/downloader.js");
assert.ok(html.includes('id="linkMediaKinds"')&&html.includes('id="linkMediaKindTitle"')&&html.includes('id="linkMediaKindHelp"'));
assert.ok(!html.includes("data-link-media-mode="),"All media-kind selection buttons must be removed");
assert.ok(!html.includes("JENIS MEDIA TAUTAN"),"Manual media-kind heading is removed");
assert.ok(css.includes("#linkMediaKinds[data-state=\"success\"]"));
assert.ok(!css.includes(".ary-link-kinds-options{display:grid"),"Old multi-column button layout must be gone");
assert.ok(downloader.includes("mediaKinds?.start(url.href)"),"Link examination should show a loading status");
assert.ok(downloader.includes("const activeLiveWithoutArchive=info?.isLive===true&&info?.isLiveArchive!==true")&&downloader.includes("liveDownloadBlocked:true"),"Active live streams must not be exposed as finished MP4 downloads; archived replays remain eligible.");
assert.ok(downloader.includes("info={...info,formats:[],providerReady:false,liveDownloadBlocked:true}"),"Active HLS/DASH video and audio tracks must be withheld from MP4/MP3 downloads until an archive is published.");
assert.ok(downloader.includes("if(!isYouTube&&(info.isLive||info.isUpcoming||archivePending))")&&downloader.includes("Tonton LIVE di sumber asli")&&downloader.includes("Periksa ulang arsip")&&downloader.includes("Periksa ulang status LIVE"),"Non-YouTube LIVE and replay states must show the original player link and must not fall through to fabricated quality options.");
assert.ok(downloader.includes('String(item?.ext||"").toLowerCase()'),"Live filtering must inspect real media types and preserve separately verified photo assets.");
assert.ok(downloader.includes("mediaKinds.report(evidence)"),"Result type should come from verified provider evidence");
assert.ok(downloader.includes("isTikTokPhotoPost||isTikTokShortLink"),
 "TikTok photo and short-share routes must attempt image extraction automatically");
assert.ok(downloader.includes("const shouldTryImageExtraction=!isDirectMediaUrl&&!isAudioOnlyCatalog&&(!isYouTube||isYouTubePhotoPost)"),
 "Every pasted non-audio platform link must automatically check for images and galleries");
assert.ok(downloader.includes("const imageNeedsWait=shouldTryImageExtraction"),
 "The image branch must run even when the provider also returns a video");
assert.ok(downloader.includes("imageResult=imageNeedsWait?await imageExtractionPromise:null"),
 "Mixed-media links must await the bounded gallery result started in parallel with video metadata");
assert.ok(downloader.includes('String(info?.canonicalUrl||"").toLowerCase().includes("/photo/")||String(imageData?.sourceUrl||"").toLowerCase().includes("/photo/")'),"TikTok Photo Mode must remain detectable after a short link resolves to its canonical photo URL");
assert.ok(!downloader.includes("linkKind.photo"),"Manual photo mode must not control the extraction results");
console.log("Automatic video/photo/live/slides detector and compact paste-link UI PASS");
