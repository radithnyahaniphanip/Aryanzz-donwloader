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
assert.equal(classify({info:{isLive:true},photos:2}).id,"photo-live");
assert.equal(classify({info:{isLive:true}}).id,"live");
assert.equal(classify({info:{isLive:true,liveEmbedUrl:"https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ"}}).id,"video-live");
assert.equal(classify({info:{isLive:true,liveEmbedUrl:"https://www.youtube-nocookie.com.example.net/embed/aqz-KE-bpKQ"}}).id,"live");
assert.equal(classify({info:{isUpcoming:true,liveEmbedUrl:"https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ"}}).id,"upcoming-live");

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
// Direct files become verified only after a successful byte-signature probe.
const directVideo={mode:"video",url:"https://cdn.example.org/direct.mp4",ext:"mp4"};
assert.equal(classify({info:{directMedia:true,formats:[directVideo]}}).id,"unknown",
 "A direct URL extension alone must not be treated as proof of video");
assert.equal(classify({info:{directMedia:true,formats:[{...directVideo,verified:true}]}}).id,"video",
 "The byte-verified direct MP4 must be labeled video instead of remaining unidentified");
assert.equal(classify({info:{directMedia:true,formats:[{mode:"audio",url:"https://cdn.example.org/direct.mp3",ext:"mp3",verified:true}]}}).id,"audio",
 "The byte-verified direct MP3 must be labeled audio");
for(const [url,hint] of [
 ["https://www.tiktok.com/@public/photo/712345678901","photo-mode"],
 ["https://www.tiktok.com/@public/video/712345678901","video"],
 ["https://www.tiktok.com/@public/live","live-route"],
 ["https://www.youtube.com/post/UgkxExample","post"],
 ["https://www.youtube.com/live/aqz-KE-bpKQ","video"],
 ["https://www.instagram.com/reel/ABCDEFG/","video"],
 ["https://tiktok.com.example.com/@public/video/712345678901",""],
 ["https://vm.tiktok.com/shortId/",""],
 ["https://www.instagram.com/p/ABCDEFG/",""]
]){
 assert.equal(kinds.routeHint(url),hint);
 const preview=classify({route:hint});
 assert.equal(preview.known,false);
 assert.equal(preview.video,false);
 assert.equal(preview.photos,0);
 assert.equal(!!preview.hintLabel,!!hint);
}
assert.equal(classify({route:"video",photos:4}).id,"photo-slide","Actual gallery evidence overrides route hints");
// A soundtrack candidate does not turn a TikTok video or Photo Mode post into an audio-only post.
const soundtrack={info:{formats:[{mode:"audio",downloadUrl:"https://cdn.example.org/sound.mp3"}]}};
const unresolvedVideo=classify({...soundtrack,route:"video"});
assert.equal(unresolvedVideo.id,"video-source");
assert.equal(unresolvedVideo.video,false);
assert.equal(unresolvedVideo.audio,true);
assert.equal(classify({...soundtrack,route:"photo-mode"}).id,"photo-source");
assert.equal(classify({...soundtrack,route:"video",photos:2}).id,"photo-slide");
assert.equal(classify(soundtrack).id,"audio");

assert.equal(classify({route:"live-route",info:{isLive:true},photos:2}).id,"photo-live");
const html=read("public/index.html");
const css=read("public/downloader.css");
const downloader=read("public/downloader.js");
assert.ok(html.includes('id="linkMediaKinds"')&&html.includes('id="linkMediaKindTitle"')&&html.includes('id="linkMediaKindHelp"'));
assert.ok(!html.includes("data-link-media-mode="),"All media-kind selection buttons must be removed");
assert.ok(!html.includes("JENIS MEDIA TAUTAN"),"Manual media-kind heading is removed");
assert.ok(css.includes("#linkMediaKinds[data-state=\"success\"]"));
assert.ok(!css.includes(".ary-link-kinds-options{display:grid"),"Old multi-column button layout must be gone");
assert.ok(downloader.includes("mediaKinds?.start(url.href)"),"Link examination should show a loading status");
assert.ok(downloader.includes("mediaKinds.report(evidence)"),"Result type should come from verified provider evidence");
const directInfo=downloader.slice(downloader.indexOf("async function directMediaInfo"),downloader.indexOf("  function status(el"));
assert.match(directInfo,/await probeDirectMediaUrl\(url,descriptor,parentSignal\)[\s\S]*formats:\[\{[^}]*\bverified:true/,
 "Mark direct formats verified only after the MIME and file-signature probe succeeds");
assert.ok(downloader.includes("isTikTokPhotoPost||isTikTokShortLink"),
 "TikTok photo and short-share routes must attempt image extraction automatically");
assert.ok(downloader.includes("const shouldTryImageExtraction=isDirectImage||(!isDirectMediaUrl&&(")&&downloader.includes("isTikTokPhotoPost||isTikTokShortLink||isYouTubePhotoPost||isPhotoRoute||isThreadsPlatform")&&downloader.includes('isImageCapable&&selectedPlatform!=="soundcloud"'),
 "Every image-capable platform and known photo/share route must automatically check for images and galleries");
assert.ok(downloader.includes("const imageNeedsWait=shouldTryImageExtraction"),
 "The image branch must run even when the provider also returns a video");
assert.ok(downloader.includes("imageResult=imageNeedsWait?await imageExtractionPromise:")&&downloader.includes("!shouldTryImageExtraction&&providerSignalsPhotos?await requestImageExtraction():null;"),
 "Mixed-media links must await the bounded gallery result started in parallel with video metadata");
assert.ok(downloader.includes('const isTikTokShortLink=isTikTokPlatform&&/^(?:vt|vm)\\.tiktok\\.com$/i.test(host)')&&downloader.includes("isTikTokPhotoPost||isTikTokShortLink"),"TikTok short links must trigger image extraction before canonical URL resolution");
assert.ok(!downloader.includes("linkKind.photo"),"Manual photo mode must not control the extraction results");
const helpers=downloader.slice(downloader.indexOf("  function isDirectImageLink"),downloader.indexOf("  function directMediaSignatureMatches"));
let openedImage,decoded=true,closed=false,previewResponse;
const jpeg=new Uint8Array([255,216,255,224,0,1,2,3]);
const validPreview=()=>new Response(jpeg,{headers:{"content-type":"image/jpeg","content-length":String(jpeg.length)}});
previewResponse=validPreview;
const origin="https://site.example";
const {isDirectImageLink,verifyDirectGalleryImage}=vm.runInNewContext(helpers+";({isDirectImageLink,verifyDirectGalleryImage})",{
 location:{origin},safeUrl:raw=>{try{return new URL(raw)}catch{return null}},
 downloadTimeoutSignal:ms=>{assert.equal(ms,18000);return AbortSignal.timeout(ms)},
 fetch:async(url,options)=>{openedImage=url;assert.equal(options.redirect,"error");assert.equal(options.credentials,"same-origin");return previewResponse()},
 createImageBitmap:async()=>{if(!decoded)throw Error("Unusable image");return {width:332,height:332,close(){closed=true}}},

});
const known=(url,platform="")=>isDirectImageLink(new URL(url),platform,"Direct Media URL");
assert.ok(known("https://img.example/Photo.JPG?size=original"));
assert.ok(known("https://img.example/a.bmp"));
assert.equal(known("https://img.example/photo.svg"),false);
assert.equal(known("https://img.example/page?q=photo.jpg"),false);
assert.equal(known("https://img.example/photo.jpg","instagram"),false);
assert.equal(known("http://img.example/photo.jpg"),false);
const picture={previewUrl:origin+"/api/image/file?preview=1",downloadUrl:origin+"/api/image/file"};
assert.equal((await verifyDirectGalleryImage({...picture,previewUrl:"https://other.example/api/image/file"})).reason,"metadata");
assert.equal(openedImage,undefined,"Never load an unexpected proxy origin");
assert.equal((await verifyDirectGalleryImage(picture)).ok,true);
assert.equal(closed,true,"Release decoded image resources");
assert.equal(openedImage,picture.previewUrl);
decoded=false;
assert.equal((await verifyDirectGalleryImage(picture)).reason,"decode","An undecodable response must not appear in the gallery");
previewResponse=()=>Response.json({error:"File gambar tidak tersedia (HTTP 403)."},{status:502});
assert.equal((await verifyDirectGalleryImage(picture)).reason,"denied","Report a confirmed upstream refusal, not a fake malformed link");
previewResponse=()=>Response.json({error:"File gambar tidak tersedia (HTTP 429)."},{status:502});
assert.equal((await verifyDirectGalleryImage(picture)).reason,"busy");
previewResponse=()=>new Response("HTML login challenge",{headers:{"content-type":"text/html"}});
assert.equal((await verifyDirectGalleryImage(picture)).reason,"format");
previewResponse=()=>new Response(jpeg,{headers:{"content-type":"image/jpeg","content-length":"26214401"}});
assert.equal((await verifyDirectGalleryImage(picture)).reason,"too-large");
assert.match(downloader,/if\(isDirectImage\)\{[\s\S]{0,200}await verifyDirectGalleryImage\(item\)[\s\S]{0,550}if\(!verified\.ok\)[\s\S]{0,350}return;/,
 "Reject invalid files before rendering direct photo results");
const frameHoldSource=downloader.slice(downloader.indexOf("  async function holdSlideshowFrame"),downloader.indexOf("  async function createPhotoSlideshow"));
let repeat,finish,cleared=false,repeatedFrames=0;
const holdFrame=vm.runInNewContext(frameHoldSource+";holdSlideshowFrame",{
 setInterval:(fn,ms)=>{assert.equal(ms,100);repeat=fn;return 1},
 setTimeout:(fn,ms)=>{assert.equal(ms,1500);finish=fn;return 2},
 clearInterval:id=>{assert.equal(id,1);cleared=true},clearTimeout:id=>assert.equal(id,2)
});
const held=holdFrame(()=>repeatedFrames++);
assert.equal(repeatedFrames,1);
repeat();repeat();repeat();
finish();
await held;
assert.ok(cleared);
assert.equal(repeatedFrames,4,"Still slides must emit refresh frames, not just an initial frame");
assert.match(downloader,/await holdSlideshowFrame\(\(\)=>\{[\s\S]{0,350}track\?\.requestFrame\?\.\(\);/);
assert.match(downloader,/await saveBrowserBlob\(videoBlob,filename[\s\S]{0,350}save.href=readyUrl;save.download=filename;[\s\S]{0,100}container.append\(save\);/,
 "Keep a visible manual export after the automatic browser download attempt.");
console.log("Automatic video/photo/live/slides detector and compact paste-link UI PASS");

if(process.env.ARYANZZ_PHOTO_PLAYWRIGHT){
 const {chromium}=await import(process.env.ARYANZZ_PHOTO_PLAYWRIGHT);
 const {existsSync,statSync}=await import("node:fs");
 const {fileURLToPath}=await import("node:url");
 const path=await import("node:path");
 const root="https://fixture.aryanzz.test";
 const publicRoot=fileURLToPath(new URL("../public/",import.meta.url));
 const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4b8wAAANnATNXmcmTAAAAAElFTkSuQmCC","base64");
 const browser=await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try{
  const ctx=await browser.newContext({viewport:{width:393,height:852},isMobile:true,hasTouch:true,serviceWorkers:"block"});
  const page=await ctx.newPage();
  await ctx.route("**/*",async route=>{
   const url=new URL(route.request().url());
   if(url.origin!==root)return route.abort();
   if(url.pathname==="/api/image/extract"){
    const source=new URL(url.searchParams.get("url"));
    const kind=source.pathname.replace(/^\//,"").split(".")[0];
    const file=root+"/api/image/file?kind="+encodeURIComponent(kind);
    return route.fulfill({json:{ok:true,title:"Fixture",platform:"Direct image",images:[{
     previewUrl:file+"&preview=1",downloadUrl:file,filename:"fixture.png",title:"Fixture",platform:"Direct image",sourceUrl:""
    }]}});
   }
   if(url.pathname==="/api/image/file"){
    const kind=url.searchParams.get("kind");
    if(kind==="blocked")return route.fulfill({status:502,json:{error:"File gambar tidak tersedia (HTTP 403)."}});
    return route.fulfill({contentType:"image/png",body:kind==="allowed"?png:Buffer.from("not an actual PNG")});
   }
   const file=path.resolve(publicRoot,"."+(url.pathname==="/" ? "/index.html" : url.pathname));
   if(file.startsWith(publicRoot)&&existsSync(file)&&statSync(file).isFile())return route.fulfill({path:file});
   return route.fulfill({status:200,json:{ok:true,results:[]}});
  });
  await page.goto(root,{waitUntil:"domcontentloaded"});
  await page.evaluate(async()=>{await window.aryanzzAuthReady;});
  if(await page.locator("#aryAuthClose").isVisible())await page.locator("#aryAuthClose").tap();
  const analyze=kind=>page.locator("#url").fill("https://media.example.net/"+kind+".png").then(()=>page.locator("#analyze").tap());
  const editor=page.getByRole("button",{name:/Edit di Photo Studio/});
  const slideshow=page.getByRole("button",{name:/Buat video slideshow/});
  await analyze("blocked");
  await page.getByText("Server asal menolak akses gambar dari website ini. Tidak ada file yang disimpan.",{exact:true}).waitFor();
  assert.equal(await editor.count(),0);assert.equal(await slideshow.count(),0);
  await analyze("corrupt");
  await page.getByText("File tidak dapat dibuka sebagai gambar. Tidak ada file yang disimpan.",{exact:true}).waitFor();
  assert.equal(await editor.count(),0);assert.equal(await slideshow.count(),0);
  await analyze("allowed");
  await editor.waitFor();await slideshow.waitFor();
  const shown=page.locator(".aryanzz-inline-image-card img");
  await shown.waitFor();
  await page.waitForFunction(()=>document.querySelector(".aryanzz-inline-image-card img")?.naturalWidth===1);
  assert.equal(page.url(),root+"/","No external navigation");
  console.log("PASS Android-sized Chromium reports refusal and decode distinctly; verified PNG unlocks photo actions only.");
 }finally{await browser.close();}
}

// Use the real downloader functions with bounded, first-party fixture responses.
const transferCode=downloader.slice(downloader.indexOf("  async function readSocialMp3Input"),
 downloader.indexOf("  async function checkLink"));
let fixtureFetch,encoded=[],handed=[];
const fixture=vm.runInNewContext(transferCode+";downloadFile",{
 URL,Response,Blob,Uint8Array,DOMException,AbortSignal,Date,Number,
 location:{origin},navigator:{deviceMemory:2},activeDownloadController:null,
 safeUrl:raw=>new URL(raw),downloadTimeoutSignal:ms=>AbortSignal.timeout(ms),
 fetch:(url,opts)=>fixtureFetch(new URL(url),opts),
 providerAudioForVideo:()=>null,canStageExactMp4:()=>false,
 safeFilename:s=>s,handoffDownloadToChrome:(_container,href,filename)=>handed.push([href,filename]),
 remember:()=>{},updateDownloadProgress:()=>{},
 convertYoutubeAudioStreamToMp3:async(bytes,ext,_info,_bar,_text,_meta,rate)=>{
  encoded.push({bytes:[...bytes],ext,rate});return "fixture.mp3";
 }
});
const videoCandidates=["valid","slow"].map(id=>({mode:"video",ext:"mp4",height:1080,
 downloadUrl:origin+"/api/social-file?id="+id}));
let slowStarted=false;
fixtureFetch=async u=>{
 if(u.searchParams.get("id")==="slow"){slowStarted=true;return new Promise(()=>{});}
 return Response.json({valid:true,extension:"mp4",bytes:50});
};
let fastTimer;
try{
 await Promise.race([fixture("https://source.example/video","video",1080,{},{},{title:"fixture",formats:videoCandidates},"mp3",{}),
  new Promise((_,reject)=>{fastTimer=setTimeout(()=>reject(new Error("Valid MP4 blocked by an unrelated slow probe")),500);})]);
}finally{clearTimeout(fastTimer);}
assert.ok(slowStarted);
assert.equal(handed.length,1);
assert.match(handed[0][0],/id=valid/);
await assert.rejects(fixture("https://source.example/video","video",2160,{},{},{formats:videoCandidates},"mp3",{}),/2160p/);
const audioCandidates=["broken","valid"].map((id,i)=>({mode:"audio",ext:i?"m4a":"mp3",downloadUrl:origin+"/api/social-file?id="+id}));
fixtureFetch=async u=>u.searchParams.has("probe")
 ?Response.json({valid:true,extension:u.searchParams.get("id")==="broken"?"mp3":"m4a",bytes:3})
 :u.searchParams.get("id")==="broken"?new Response("Gone",{status:410}):new Response(new Uint8Array([2,4,6]),{headers:{"Content-Type":"audio/mp4"}});
for(const rate of [128,192,256,320])
 await fixture("https://source.example/video","audio",0,{},{},{title:"fixture",formats:audioCandidates},"mp3",{},rate);
assert.equal(encoded.length,4);
for(const [i,rate] of [128,192,256,320].entries()){
 assert.equal(encoded[i].rate,rate);
 assert.equal(encoded[i].ext,"m4a");
 assert.equal(encoded[i].bytes.join(","),"2,4,6");
}
console.log("Exact social MP4 doesn't wait for unrelated slow probes; MP3 recovers from expired source at selected bitrate");
