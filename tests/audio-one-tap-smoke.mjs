import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const script=read("public/audio-direct-mp3.js"),page=read("public/downloader.js");
const titleSearch=read("public/v674.js");
const musicFinder=read("public/music-finder-players.js");
const stylesheet=read("public/audio-result-clean.css");
const requests=[],downloads=[];
const bandcampSource="https://davsantmusic.bandcamp.com/track/time-for-it";
const bandcampFile="https://aryanzz-donwloader.aryanz.workers.dev/api/social-file?url="+encodeURIComponent("https://cdn.example.net/preview.mp3")+"&source="+encodeURIComponent(bandcampSource)+"&ext=mp3&mode=audio";
let bandcampMime="audio/mpeg",bandcampExt="mp3";
const goodId="YE7VzlLtp-4",altId="dQw4w9WgXcQ";
const events=[
 {title:"DJ TABOLA BALE - Official Audio",channel:"Verified artist",url:"https://www.youtube.com/watch?v="+goodId},
 {title:"DJ TABOLA BALE Slowed + Reverb",channel:"Uploader",url:"https://www.youtube.com/watch?v="+altId}
];
const reply=(data,status=200)=>({ok:status>=200&&status<300,status,json:async()=>data});
const fakeFetch=async(path,options={})=>{
 requests.push({path,body:options.body?JSON.parse(options.body):null});
 if(path==="/api/scrapr/public/audio/jobs")return reply({ok:true,id:"00000000-0000-0000-0000-000000000002"},202);
 if(path==="/api/scrapr/public/audio/jobs/00000000-0000-0000-0000-000000000002")
  return reply({ok:true,status:"failed",error:"Bandcamp extractor: client challenge"});
 if(path==="/api/platform/info")return reply({ok:true,platform:"bandcamp",title:"Time for It",
  formats:[{mode:"audio",verified:true,ext:bandcampExt,mimeType:bandcampMime,downloadUrl:bandcampFile}]});
 if(String(path).startsWith("https://aryanzz-donwloader.aryanz.workers.dev/api/social-file?"))
  return reply({ok:true,valid:true,mimeType:bandcampMime,extension:bandcampExt});
 if(path==="/api/search"||path==="/api/social/search"){
  const query=options.body?JSON.parse(options.body).query:"";
  if(query==="TWO COPIES SONG")return reply({ok:true,results:[
    {title:"TWO COPIES SONG",channel:"Uploader One",url:"https://youtube.com/watch?v="+goodId},
    {title:"TWO COPIES SONG",channel:"Uploader Two",url:"https://youtube.com/watch?v="+altId}
  ]});
  return reply({ok:true,results:events});
 }
 if(path==="/api/scrapr/youtube/audio/jobs")return reply({ok:true,id:"00000000-0000-0000-0000-000000000001"},202);
 if(path==="/api/scrapr/youtube/audio/jobs/00000000-0000-0000-0000-000000000001")
  return reply({ok:true,status:"ready",fileReady:true,progress:100,title:"DJ TABOLA BALE",bytes:123456});
 throw Error("Unexpected mock request "+path);
};
const context=vm.createContext({
 window:{},URL,AbortSignal,fetch:fakeFetch,console,location:{origin:"https://aryanzz-donwloader.aryanz.workers.dev"},
 setTimeout:callback=>{queueMicrotask(callback);return 1},
 document:{
  createElement(tag){
   const el={
    tag,style:{},textContent:"",href:"",download:"",children:[],handlers:{},
    append(...children){this.children.push(...children)},
    addEventListener(type,handler){this.handlers[type]=handler},
    setAttribute(name,value){(this.attributes||={})[name]=value;},
    classList:{add(){}},
    click(){if(this.tag==="a")downloads.push({href:this.href,download:this.download});else return this.handlers.click?.({stopPropagation(){}});}
   };
   return el;
  },
  createTextNode(text){return {text}}
 }
});
vm.runInContext(script,context,{filename:"audio-direct-mp3.js"});
const ctrl=context.window.ARYANZZAudioMP3;
assert.equal(typeof ctrl.downloadMatchingTrack,"function");
assert.equal(ctrl.usefulTrackTitle("DJ TABOLA BALE"),true);
assert.equal(ctrl.usefulTrackTitle("Track Spotify"),false);
const selected=ctrl.selectMatchingTrack(events,"DJ TABOLA BALE","");
assert.equal(selected.url,events[0].url,"Official audio with exact song name wins");
assert.equal(ctrl.selectMatchingTrack(events,"Different Song","").reason,"no_match");
const twoCopies=[
 {title:"DJ TABOLA BALE",url:"https://youtube.com/watch?v="+goodId,channel:"Uploader A"},
 {title:"DJ TABOLA BALE",url:"https://youtube.com/watch?v="+altId,channel:"Uploader B"}
];
assert.equal(ctrl.selectMatchingTrack(twoCopies,"DJ TABOLA BALE","").reason,"ambiguous",
 "Do not randomly download the wrong recording if identical titles have no artist metadata");
assert.equal(ctrl.selectMatchingTrack([
 {title:"Tabola Bale",url:events[0].url,channel:"Unknown"}
],"Tabola Bale","Original Artist").reason,"no_match","Artist mismatch must block MP3");
assert.equal(ctrl.selectMatchingTrack([
 {title:"Tabola Bale",url:events[0].url,channel:"Original Artist Official"}
],"Tabola Bale","Original Artist").url,events[0].url);
const status={
 textContent:"",inner:[],classList:{add(){}},
 replaceChildren(...els){this.inner=els;this.textContent="";},
 append(...els){this.inner.push(...els);}
};
const button={textContent:"⬇ Download MP3",disabled:false};
const rejected=await ctrl.downloadSmart({
 url:"https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC",title:"DJ TABOLA BALE",platform:"spotify"
},button,status,192);
assert.equal(rejected,false,"Spotify link must not become a YouTube MP3");
assert.equal(requests.length,0,"No other-provider search or extractor call for Spotify");
const spoofed=await ctrl.downloadSmart({
 url:"https://www.youtube.com/watch?v="+goodId,platform:"spotify",title:"DJ TABOLA BALE"
},button,status,192);
assert.equal(spoofed,false,"Spotify-labelled result must not download a YouTube stream");
assert.equal(requests.length,0,"Mismatched platform must be rejected before creating a job");
assert.equal(ctrl.sameAudioPlatform("https://soundcloud.com/artist/creative-commons-track","soundcloud"),true);
assert.equal(ctrl.sameAudioPlatform("https://soundcloud.com/artist/creative-commons-track","spotify"),false);
assert.equal(ctrl.canDownload("https://www.tiktok.com/@creator/video/7250000000000000000"),true,
 "Public TikTok video can use the bounded audio job (provider may still deny access)");
assert.equal(ctrl.sameAudioPlatform("https://www.tiktok.com/@creator/video/7250000000000000000","tiktok"),true);
assert.equal(ctrl.canDownload("https://www.instagram.com/reel/CABCDEFGH1/"),true,
 "Public Instagram reel is an eligible audio input, not guaranteed accessible");
assert.equal(ctrl.canDownload("https://evil.example/media.mp4"),false,
 "Do not accept arbitrary media URLs for server-side conversion");
const ok=await ctrl.downloadMatchingTrack({title:"DJ TABOLA BALE",artist:"",platform:"youtube"},button,status,192);
assert.equal(ok,true);
assert.ok(requests.some(r=>r.path==="/api/search"&&r.body.query==="DJ TABOLA BALE"));
const job=requests.find(r=>r.path==="/api/scrapr/youtube/audio/jobs");
assert.equal(job.body.videoId,goodId,"Selected candidate ID must reach the actual MP3 job backend");
assert.equal(job.body.bitrate,192);
const highRateOk=await ctrl.downloadMatchingTrack({title:"DJ TABOLA BALE",artist:"",platform:"youtube"},button,status,320);
assert.equal(highRateOk,true,"320 kbps MP3 must be accepted by the in-app audio job");
const highRateJob=requests.filter(r=>r.path==="/api/scrapr/youtube/audio/jobs").at(-1);
assert.equal(highRateJob.body.bitrate,320,"320 kbps must reach the MP3 backend without being silently downgraded");
assert.equal(downloads.length,2,"Ready MP3 files must trigger Chrome's audio download");
assert.ok(downloads[0].href.endsWith("/file")&&downloads[0].download.endsWith(".mp3"));
assert.equal(button.disabled,false);
const multi=ctrl.selectMatchingTrack(twoCopies,"DJ TABOLA BALE","");
assert.equal(multi.candidates.length,2,"Ambiguous source result should expose two song choices");
const statusAmbiguous={
 textContent:"",inner:[],classList:{add(){}},
 replaceChildren(...children){this.inner=children;this.textContent="";},
 append(...children){this.inner.push(...children);}
};
const ambiguousButton={textContent:"⬇ Download MP3",disabled:false};
const ambiguous=await ctrl.downloadMatchingTrack(
 {title:"TWO COPIES SONG",artist:"",platform:"youtube"},ambiguousButton,statusAmbiguous,192);
assert.equal(ambiguous,false,"Ambiguous uploads require a user choice");
const choiceList=statusAmbiguous.inner.find(x=>x?.className==="ary-audio-inline-choices");
assert.ok(choiceList,"Show matching audio choices within the existing result card");
const option=choiceList.children.find(child=>child.tag==="button");
assert.ok(option?.handlers.click,"Candidate choice should be an actionable MP3 download button");
option.click();
await new Promise(resolve=>setTimeout(resolve,25));
assert.equal(downloads.length,3,"Selecting a song in the same card must create an MP3 download");
assert.ok(requests.filter(req=>req.path==="/api/scrapr/youtube/audio/jobs").length>=2);
assert.ok(stylesheet.includes(".ary-audio-inline-choices .ary-audio-candidate"),"Audio choices must fit phone screens");
const spotifyStart=page.indexOf('if(selectedPlatform==="spotify"&&info?.embedUrl){');
const spotifyEnd=page.indexOf("const isTikTokResolvedPhotoPost",spotifyStart);
assert.ok(spotifyStart>=0&&spotifyEnd>spotifyStart,"Spotify keeps a dedicated in-page result card");
const spotifyUi=page.slice(spotifyStart,spotifyEnd);
assert.ok(spotifyUi.includes("mountInlinePlayer")&&spotifyUi.includes("Spotify diputar melalui pemutar resminya"),"Spotify uses its official in-page player and explains playback limits");
assert.ok(!spotifyUi.includes("downloadSmart")&&!spotifyUi.includes("Download MP3"),"Spotify results never offer a fake full-track MP3 download");
assert.ok(page.includes('audioEngine?.downloadSmart?.({'),"Authorized pure-audio sources retain their own platform MP3 action");
assert.ok(spotifyUi.includes('actions.append(playHost);'),"Spotify card keeps playback in the current page without a download action");
assert.ok(page.includes('const downloadButton=make("button","primary ary-audio-one-tap","⬇ Download MP3")'));
assert.ok(stylesheet.includes(".ary-audio-v2-status[hidden]"));
assert.ok(typeof ctrl.officialEmbedUrl==="function","Official in-page embed resolver is exposed");
assert.ok(ctrl.officialEmbedUrl("https://www.youtube.com/watch?v="+goodId)?.url.includes("/embed/"+goodId),"YouTube audio results use the official in-page player");
assert.ok(ctrl.officialEmbedUrl("https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC")?.url.includes("open.spotify.com/embed/track/"),"Spotify uses its official in-page player");
assert.equal(ctrl.officialEmbedUrl("https://evil.example/track/123"),null,"Unknown hosts never become embedded players");
assert.equal(ctrl.trustedPreviewUrl("https://evil.example/api/social-file"),null,"Audio previews are restricted to the same-origin media proxy");
const playerHost={children:[],append(...children){this.children.push(...children)}};
assert.equal(ctrl.mountInlinePlayer(playerHost,"https://www.youtube.com/watch?v="+goodId,{title:"Test song"}),true);
const inlineButton=playerHost.children[0].children[0];
assert.equal(inlineButton.textContent,"▶ Putar di sini","Audio results use the in-page play action");
inlineButton.click();
const inlineFrame=playerHost.children[0].children[1].children[0];
assert.ok(inlineFrame.src.includes("youtube-nocookie.com/embed/"+goodId),"Clicking Putar di sini opens the official player in-page");
assert.ok(inlineFrame.allow.includes("autoplay"),"The official player is allowed to start after a user click");
assert.equal(ctrl.mountInlinePlayer({children:[],append(){}}, "javascript:alert(1)"),false,"Unsafe player URLs are rejected");
assert.ok(titleSearch.includes("function handoffSearchResult")&&titleSearch.includes('handoffSearchResult(item,"audio")')&&
 titleSearch.includes('handoffSearchResult(item,searchType?.value==="audio"?"audio":"video")'),
 "Selecting a title-search result must preserve its audio/video intent in the in-app downloader");
assert.ok(page.includes("inspectServerMp4")&&page.includes("downloadServerMp4")&&
 page.includes("/api/scrapr/youtube/mp4/qualities?id="),
 "YouTube MP4 fallback must check real server formats and stream a validated job file to Chrome");
assert.ok(titleSearch.includes('window.ARYANZZAudioMP3?.mountInlinePlayer?.(playHost,item.url'),"Title-search audio results mount the in-page player");
assert.ok(titleSearch.includes('if(kind==="audio"){') && titleSearch.includes("Tidak ada pengalihan ke situs lain"),
 "Audio title-search empty states must stay inside ARYANZZ");
assert.ok(titleSearch.includes("action.disabled=!downloadAllowed&&!needsSourceCheck") && titleSearch.includes("Spotify menyediakan pemutar resmi di ARYANZZ") && titleSearch.includes("tidak menyediakan file MP3 penuh untuk diunduh") && titleSearch.includes("embed resmi"),
 "Spotify title-search results must use the official player and must not offer unsupported MP3 downloads");
assert.ok(!titleSearch.includes('fallback.textContent="▶ Buka sumber resmi"') && !script.includes('link.textContent=" Buka sumber resmi ↗"'),
 "Unsupported audio playback must not redirect outside ARYANZZ");
assert.ok(!musicFinder.includes('link.href="https://www.youtube.com/watch?v="+id') && !musicFinder.includes("Lihat di YouTube"),
 "Music Finder must keep playback and actions inside ARYANZZ");
assert.ok(musicFinder.includes('textButton("Periksa di ARYANZZ"'),
 "Music Finder must use the internal ARYANZZ inspection flow");
assert.ok(titleSearch.includes('"▶ Putar di sini"')||script.includes('"▶ Putar di sini"'),"Audio results use the Putar di sini action");
assert.ok(!titleSearch.includes("Putar di YouTube"),"Title-search audio results no longer send playback to YouTube");
assert.ok(stylesheet.includes(".ary-inline-official-play"),"Inline official player is styled for mobile");
assert.ok(stylesheet.includes("#titleSearchResults:has(.v674-audio-inline-result){grid-template-columns:minmax(0,1fr)!important;align-items:stretch}"),"Audio search results use a full-width layout");
const reported=[];
const repeated=await ctrl.downloadSmart({url:"https://www.youtube.com/watch?v="+goodId,platform:"youtube"},
 button,status,192,details=>reported.push(details));
assert.equal(repeated,true,"A verified MP3 job should complete in the test backend");
assert.equal(reported[0]?.percent,0,"Actual MP3 progress starts at 0%");
assert.equal(reported.at(-1)?.percent,100,"Only a ready file may report 100%");
assert.equal(reported.at(-1)?.stage,"ready");
const beforeBandcamp=downloads.length;
const recovered=await ctrl.download(bandcampSource,null,null,192);
assert.equal(recovered,true,"Bandcamp challenge should recover through a verified same-source MP3");
assert.equal(downloads.length,beforeBandcamp+1);
assert.ok(downloads.at(-1).href.includes("/api/social-file?"));
assert.ok(downloads.at(-1).href.includes(encodeURIComponent(bandcampSource)),
 "Never replace original Bandcamp recording with YouTube or another provider");
assert.ok(requests.some(r=>String(r.path).includes("probe=1")),"Verify actual MP3 bytes before offering fallback");
bandcampMime="audio/mp4";bandcampExt="m4a";
const denied=await ctrl.download(bandcampSource,null,null,192);
assert.equal(denied,false,"Never relabel M4A or unverified audio as MP3");
assert.equal(downloads.length,beforeBandcamp+1);
console.log("ARYANZZ same-source MP3: Spotify cross-provider block, YouTube audio job and in-card source identity PASS");
