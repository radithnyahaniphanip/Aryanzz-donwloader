/* ARYANZZ V73.6 — zero-server direct downloader and community handoff */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const FORMATS = {
    audio: [["mp3","MP3 Audio"],["m4a","M4A Audio"]],
    video: [[144,"144p"],[180,"180p"],[240,"240p"],[360,"360p"],[480,"480p"],[720,"720p HD"],[1080,"1080p Full HD"],[1440,"1440p · 2K"]]
  };
  const PLATFORM_NAMES = [
    ["youtube.com","YouTube"],["youtu.be","YouTube"],["tiktok.com","TikTok"],
    ["instagram.com","Instagram"],["instagr.am","Instagram"],["capcut.com","CapCut"],["facebook.com","Facebook"],["fb.watch","Facebook"],
    ["pinterest.com","Pinterest"],["pin.it","Pinterest"],["x.com","X"],["twitter.com","X"],
    ["reddit.com","Reddit"],["redd.it","Reddit"],["v.redd.it","Reddit"],
    ["vimeo.com","Vimeo"],["dailymotion.com","Dailymotion"],["soundcloud.com","SoundCloud"],
    ["twitch.tv","Twitch"],["streamable.com","Streamable"],["tumblr.com","Tumblr"],
    ["bilibili.com","Bilibili"],["b23.tv","Bilibili"],["vk.com","VK"],["ok.ru","OK.ru"],
    ["rutube.ru","Rutube"],["likee.video","Likee"],["snapchat.com","Snapchat"],
    ["imgur.com","Imgur"],["bandcamp.com","Bandcamp"],["mixcloud.com","Mixcloud"],["snapchat.com","Snapchat"],["linkedin.com","LinkedIn"],["wechat.com","WeChat"],["weixin.qq.com","WeChat"],["kakao.com","KakaoTalk"],["idntimes.com","IDN App"],
    ["ted.com","TED"],["archive.org","Internet Archive"],["snackvideo.com","SnackVideo"],["threads.net","Threads"],["threads.com","Threads"],["bluesky.app","Bluesky"],["kick.com","Kick"],["rumble.com","Rumble"],["odysee.com","Odysee"]
  ];
  let activeDownloadController=null,activeDownloadFfmpeg=null,analysisRunId=0,activeYouTubeLiveMonitor=null;
  function publishDownloadState(){
    const active=!!activeDownloadController||!!activeDownloadFfmpeg;
    window.ARYANZZDownloadState={active,isActive:()=>!!activeDownloadController||!!activeDownloadFfmpeg};
    document.documentElement.dataset.aryanzzDownloadActive=active?"true":"false";
    window.dispatchEvent(new CustomEvent("aryanzz:download-state",{detail:{active}}));
  }
  publishDownloadState();
  function downloadTimeoutSignal(ms){
    const timeout=AbortSignal.timeout(ms),parent=activeDownloadController?.signal;
    return parent&&typeof AbortSignal.any==="function"?AbortSignal.any([parent,timeout]):parent||timeout;
  }
  function stopYouTubeLiveMonitor(){
    if(activeYouTubeLiveMonitor?.timer)clearTimeout(activeYouTubeLiveMonitor.timer);
    activeYouTubeLiveMonitor=null;
  }
  const make = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  };
  function safeUrl(raw) {
    try {
      const url = new URL(raw);
      if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) return null;
      return url;
    } catch { return null; }
  }
  function platformCatalogEntries() {
    const live=Array.isArray(window.ARYANZZ_PLATFORM_CATALOG)?window.ARYANZZ_PLATFORM_CATALOG:[];
    const fallback=Array.isArray(window.ARYANZZ_PLATFORM_CATALOG_FALLBACK)?window.ARYANZZ_PLATFORM_CATALOG_FALLBACK:[];
    const seen=new Set();
    return [...live,...fallback].filter(platform=>{
      const id=String(platform?.id||"").toLowerCase();
      if(!id||seen.has(id))return false;
      seen.add(id);return true;
    });
  }
  function platformEntryForUrl(value) {
    const url=value instanceof URL?value:safeUrl(String(value||""));
    if(!url)return null;
    const host=url.hostname.toLowerCase().replace(/^www\./,"");
    return platformCatalogEntries().find(platform=>(platform.domains||[]).some(domain=>host===domain||host.endsWith("."+domain)))||null;
  }
  function platformIdForUrl(value) {
    const entry=platformEntryForUrl(value);
    return entry?(entry.aliasOf||entry.id):null;
  }
  function platformName(url) {
    const catalogItem=platformEntryForUrl(url);
    if(catalogItem)return catalogItem.name;
    const host=url.hostname.toLowerCase().replace(/^www\./,"");
    const item=PLATFORM_NAMES.find(([domain])=>host===domain||host.endsWith("."+domain));
    return item?item[1]:"Direct Media URL";
  }
  function normalizeMediaInput(raw) {
    let text=String(raw||"").trim();
    if(!text)return null;
    const domains=[...new Set([...platformCatalogEntries().flatMap(platform=>platform.domains||[]),...PLATFORM_NAMES.map(([domain])=>domain)])]
      .sort((a,b)=>b.length-a.length);
    const escapedDomains=domains.map(domain=>String(domain).replace(/[.*+?^$()|[\]\\]/g,"\\$&")).join("|");
    const social=escapedDomains?text.match(new RegExp("(?:https?:\\/\\/)?(?:[a-z0-9-]+\\.)*(?:"+escapedDomains+")(?:\\:[0-9]+)?(?:\\/[^\\s<>\"']*)?","i")):null;
    const generic=text.match(/(?:https?:\/\/|www\.)[^\s<>"']+|(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?(?:\/[^\s<>"']*)?/i);
    text=social?.[0]||generic?.[0]||text;
    text=text.replace(/^[<("'\u0060]+/,"").replace(/[>"'\u0060]+$/,"").replace(/[),.;!?}\]]+$/,"");
    if(!/^https?:\/\//i.test(text))text="https://"+text;
    const url=safeUrl(text);
    if(url&&platformEntryForUrl(url)&&url.protocol==="http:")url.protocol="https:";
    return url;
  }
  const DIRECT_MEDIA_TYPES=Object.freeze({
    mp4:{mode:"video",mimeType:"video/mp4"},webm:{mode:"video",mimeType:"video/webm"},mov:{mode:"video",mimeType:"video/quicktime"},m4v:{mode:"video",mimeType:"video/mp4"},
    mkv:{mode:"video",mimeType:"video/x-matroska"},avi:{mode:"video",mimeType:"video/x-msvideo"},mpeg:{mode:"video",mimeType:"video/mpeg"},mpg:{mode:"video",mimeType:"video/mpeg"},
    m2ts:{mode:"video",mimeType:"video/mp2t"},mts:{mode:"video",mimeType:"video/mp2t"},ts:{mode:"video",mimeType:"video/mp2t"}, "3gp":{mode:"video",mimeType:"video/3gpp"},
    ogv:{mode:"video",mimeType:"video/ogg"},asf:{mode:"video",mimeType:"video/x-ms-asf"},wmv:{mode:"video",mimeType:"video/x-ms-wmv"},
    mp3:{mode:"audio",mimeType:"audio/mpeg"},m4a:{mode:"audio",mimeType:"audio/mp4"},aac:{mode:"audio",mimeType:"audio/aac"},wav:{mode:"audio",mimeType:"audio/wav"},
    ogg:{mode:"audio",mimeType:"audio/ogg"},oga:{mode:"audio",mimeType:"audio/ogg"},flac:{mode:"audio",mimeType:"audio/flac"},opus:{mode:"audio",mimeType:"audio/ogg"},
    wma:{mode:"audio",mimeType:"audio/x-ms-wma"},aiff:{mode:"audio",mimeType:"audio/aiff"},aif:{mode:"audio",mimeType:"audio/aiff"},mka:{mode:"audio",mimeType:"audio/x-matroska"}
  });
  function directMediaDescriptorForUrl(value){
    const url=value instanceof URL?value:safeUrl(String(value||""));
    if(!url)return null;
    const extension=String(url.pathname.split(".").pop()||"").toLowerCase();
    const type=DIRECT_MEDIA_TYPES[extension];
    return type?{extension,...type}:null;
  }
  function isDirectImageLink(url,catalogPlatformId,detectedPlatform){
    return !catalogPlatformId&&detectedPlatform==="Direct Media URL"&&url.protocol==="https:"&&/\.(?:jpe?g|png|webp|gif|avif|bmp)$/i.test(url.pathname);
  }
  function safeGalleryImageProxy(raw){
    const url=safeUrl(raw);
    return url&&url.origin===location.origin&&["/api/social-image-file","/api/image/file"].includes(url.pathname)?url:null;
  }
  async function verifyDirectGalleryImage(item){
    const preview=safeGalleryImageProxy(item?.previewUrl);
    if(!preview||!safeGalleryImageProxy(item?.downloadUrl))return false;
    const image=new Image();
    let timer;
    try{
      return await new Promise(resolve=>{
        image.onload=()=>resolve(image.naturalWidth>0&&image.naturalHeight>0);
        image.onerror=()=>resolve(false);
        timer=setTimeout(()=>resolve(false),9000);
        image.src=preview.href;
      });
    }finally{
      clearTimeout(timer);image.onload=null;image.onerror=null;
      image.removeAttribute("src");
    }
  }
  function directMediaSignatureMatches(bytes,extension){
    if(!(bytes instanceof Uint8Array)||bytes.length<8)return false;
    const ascii=(start,length)=>String.fromCharCode(...bytes.subarray(start,start+length));
    const hasAscii=value=>{
      for(let index=0;index+value.length<=bytes.length;index++)if(ascii(index,value.length)===value)return true;
      return false;
    };
    const ebml=bytes[0]===0x1a&&bytes[1]===0x45&&bytes[2]===0xdf&&bytes[3]===0xa3;
    const ogg=ascii(0,4)==="OggS",riff=ascii(0,4)==="RIFF";
    const asfSignature=[0x30,0x26,0xb2,0x75,0x8e,0x66,0xcf,0x11,0xa6,0xd9,0x00,0xaa,0x00,0x62,0xce,0x6c];
    const asf=asfSignature.every((value,index)=>bytes[index]===value);
    const ftyp=hasAscii("ftyp");
    switch(extension){
      case "mp4":case "m4v":case "mov":case "3gp":case "m4a":return ftyp;
      case "webm":case "mkv":return ebml;
      case "mka":return ebml||ogg;
      case "avi":return riff&&ascii(8,3)==="AVI";
      case "wav":return riff&&ascii(8,4)==="WAVE";
      case "aiff":case "aif":return ascii(0,4)==="FORM"&&(ascii(8,4)==="AIFF"||ascii(8,4)==="AIFC");
      case "mp3":return ascii(0,3)==="ID3"||(bytes[0]===0xff&&(bytes[1]&0xe0)===0xe0);
      case "aac":return bytes[0]===0xff&&(bytes[1]&0xf0)===0xf0;
      case "ogg":case "oga":case "opus":case "ogv":return ogg;
      case "flac":return ascii(0,4)==="fLaC";
      case "asf":case "wmv":case "wma":return asf;
      case "mpeg":case "mpg":return bytes[0]===0&&bytes[1]===0&&bytes[2]===1&&(bytes[3]===0xba||bytes[3]===0xb3);
      case "m2ts":case "mts":case "ts":return bytes[0]===0x47||bytes[4]===0x47;
      default:return false;
    }
  }
  async function probeDirectMediaUrl(url,descriptor){
    const endpoint="/api/direct-file?url="+encodeURIComponent(url.href);
    const response=await fetch(endpoint,{method:"GET",headers:{Range:"bytes=0-63"},cache:"no-store",credentials:"same-origin",signal:downloadTimeoutSignal(12000)});
    if(!response.ok){
      const failure=await response.json().catch(()=>({}));
      throw new Error(String(failure.error||"File langsung tidak dapat diperiksa (HTTP "+response.status+").").slice(0,240));
    }
    const responseMime=String(response.headers.get("content-type")||"").split(";")[0].trim().toLowerCase();
    if(/^(?:text\/|application\/(?:json|xml|x-mpegurl|vnd\.apple\.mpegurl))/i.test(responseMime))throw new Error("URL tersebut mengirim halaman atau data teks, bukan file media.");
    if(descriptor.mode==="video"&&(responseMime.startsWith("audio/")||responseMime.startsWith("image/")))throw new Error("Tipe file sumber bukan video.");
    if(descriptor.mode==="audio"&&(responseMime.startsWith("video/")||responseMime.startsWith("image/")))throw new Error("Tipe file sumber bukan audio.");
    const reader=response.body?.getReader();
    if(!reader)throw new Error("Browser tidak menyediakan stream untuk memeriksa file langsung.");
    let prefix=new Uint8Array(0);
    try{
      while(prefix.length<64){
        const part=await readBrowserChunk(reader,5000);
        if(part.done)break;
        const next=new Uint8Array(prefix.length+part.value.length);
        next.set(prefix);next.set(part.value,prefix.length);prefix=next;
      }
    }finally{await reader.cancel().catch(()=>{});}
    if(!directMediaSignatureMatches(prefix,descriptor.extension))throw new Error("Ekstensi URL terdeteksi, tetapi isi file tidak cocok dengan tanda tangan "+descriptor.extension.toUpperCase()+". File tidak akan disimpan.");
    const range=String(response.headers.get("content-range")||"").match(/^bytes\s+\d+-\d+\/(\d+)$/i);
    const size=Number(range?.[1])||(response.status===206?0:Number(response.headers.get("content-length")||0))||0;
    return {mimeType:responseMime&&!responseMime.includes("octet-stream")?responseMime:descriptor.mimeType,size,rangeSupported:response.status===206};
  }
  async function directMediaInfo(url,descriptor){
    const probe=await probeDirectMediaUrl(url,descriptor);
    let filename="";
    try{filename=decodeURIComponent(url.pathname.split("/").pop()||"")}catch{}
    filename=filename.replace(/[\\\\:*?"<>|]+/g,"_").slice(0,100);
    const title=filename.replace(/\.[a-z0-9]{2,8}$/i,"").replace(/[-_]+/g," ").trim()||"File media langsung";
    return {
      ok:true,title,filename,extension:descriptor.extension,type:descriptor.mode,mimeType:probe.mimeType,size:probe.size,
      directMedia:true,sourceLabel:"File langsung",
      formats:[{mode:descriptor.mode,ext:descriptor.extension,mimeType:probe.mimeType,url:url.href,quality:"Original",height:0,sizeBytes:probe.size,verified:true}]
    };
  }
  function status(el, text, error) {
    el.textContent = text;
    el.className = error ? "warning" : "muted";
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite");
  }
  const transferRateSamples=new WeakMap();
  function formatDownloadSize(bytes){
    let value=Math.max(0,Number(bytes)||0);
    const units=["B","KB","MB","GB","TB"];let unit=0;
    while(value>=1024&&unit<units.length-1){value/=1024;unit++;}
    const digits=unit===0?0:value>=100?0:value>=10?1:2;
    return value.toFixed(digits)+" "+units[unit];
  }
  function formatDownloadRate(bytesPerSecond){
    const value=Number(bytesPerSecond)||0;
    return value>0?formatDownloadSize(value)+"/s":"mengukur…";
  }
  function sampleDownloadRate(node,received,startedAt){
    const now=Date.now(),elapsed=Math.max(.25,(now-startedAt)/1000),average=Math.max(0,Number(received)||0)/elapsed;
    const previous=node?transferRateSamples.get(node):null;let rate=average;
    if(previous&&now>previous.at&&received>=previous.bytes){
      const interval=(now-previous.at)/1000,delta=received-previous.bytes;
      if(interval>=.2&&delta>0){const instant=delta/interval;rate=previous.rate>0?previous.rate*.6+instant*.4:instant;}
      else if(previous.rate>0)rate=previous.rate*.8+average*.2;
    }
    if(node)transferRateSamples.set(node,{at:now,bytes:received,rate});
    return {rate,average,elapsed};
  }
  function resetDownloadRate(node){if(node)transferRateSamples.delete(node);}
  function finishDownloadStats(size,startedAt,node,extra=""){
    const elapsed=Math.max(.25,(Date.now()-startedAt)/1000),average=Math.max(0,Number(size)||0)/elapsed;
    if(node)node.textContent="Ukuran akhir "+formatDownloadSize(size)+" · rata-rata "+formatDownloadRate(average)+" · waktu "+formatDownloadEta(elapsed)+(extra?" · "+extra:"");
  }
  function sourceFormatBytes(item){
    const parse=value=>{
      if(typeof value==="number"&&Number.isFinite(value)&&value>0)return Math.round(value);
      const text=String(value??"").trim();
      if(/^\d{5,}$/.test(text)){const n=Number(text);return Number.isFinite(n)&&n>0?Math.round(n):0;}
      const match=text.match(/^([\d.,]+)\s*(B|KB|KIB|MB|MIB|GB|GIB)$/i);
      if(!match)return 0;
      const amount=Number(match[1].replace(",","."));
      if(!Number.isFinite(amount)||amount<=0)return 0;
      const unit=match[2].toUpperCase(),factor=unit==="B"?1:unit==="KB"?1000:unit==="KIB"?1024:unit==="MB"?1000000:unit==="MIB"?1048576:unit==="GB"?1000000000:1073741824;
      return Math.round(amount*factor);
    };
    for(const key of ["sizeBytes","size_bytes","contentLength","content_length","fileSize","filesize"]){const bytes=parse(item?.[key]);if(bytes)return bytes;}
    return parse(item?.size);
  }
  function estimateFormatBytes(item,durationSeconds){
    const exact=sourceFormatBytes(item);
    if(exact)return {bytes:exact,exact:true};
    const raw=Number(item?.bitrate)||Number(String(item?.bitrate||"").match(/[\d.]+/)?.[0])||0;
    const bitsPerSecond=raw>0&&raw<10000?raw*1000:raw;
    const seconds=Number(durationSeconds)||0;
    return {bytes:bitsPerSecond>0&&seconds>0?Math.round(bitsPerSecond*seconds/8):0,exact:false};
  }
  function youtubeCandidateQualityOrder(formats,wanted){
    const target=Number(wanted)||480;
    return (Array.isArray(formats)?formats:[]).slice().sort((a,b)=>{
      const ah=Number(a.height)||0,bh=Number(b.height)||0;
      const aExact=ah===target,bExact=bh===target;
      if(aExact!==bExact)return aExact?-1:1;
      if(!aExact){
        const aAbove=ah>target,bAbove=bh>target;
        if(aAbove!==bAbove)return aAbove?-1:1;
        if(ah!==bh)return aAbove?ah-bh:bh-ah;
      }
      const bitrate=(Number(b.bitrate)||0)-(Number(a.bitrate)||0);
      if(bitrate)return bitrate;
      if(Boolean(a.videoOnly)!==Boolean(b.videoOnly))return a.videoOnly?1:-1;
      if((a.ext==="mp4"?0:1)!==(b.ext==="mp4"?0:1))return a.ext==="mp4"?-1:1;
      return 0;
    });
  }
  function youtubeInstantMp4Formats(info){
    // Only complete MP4 files with both video and audio qualify for instant
    // downloads. DASH/adaptive higher resolutions are video-only and require
    // merging — never advertise them as one ready MP4.
    const formats=Array.isArray(info?.formats)?info.formats:[];
    const providerNeedsDownloadUrl=info?.providerName==="Public API";
    return formats.filter(item=>item?.mode==="video"&&
      String(item.ext||"").toLowerCase()==="mp4"&&
      !item.videoOnly&&Number(item.height)>0&&
      (providerNeedsDownloadUrl?!!item.downloadUrl:!!item.url));
  }
  function youtubeRestoredMp4Formats(info){
    // Restore V1: adaptive YouTube video is usable with a matching audio stream.
    const formats=Array.isArray(info?.formats)?info.formats:[];
    const publicProvider=info?.providerName==="Public API";
    return formats.filter(item=>item?.mode==="video"&&
      ["mp4","m4v","webm"].includes(String(item.ext||"").toLowerCase())&&
      Number(item.height)>0&&(publicProvider?!!item.downloadUrl:!!item.url)&&
      (String(item.ext||"").toLowerCase()==="mp4"&&!item.videoOnly||!!youtubeAudioForVideo(item,formats)));
  }
  function youtubeInstantMp4Heights(info){
    return [...new Set(youtubeInstantMp4Formats(info).map(item=>Number(item.height)))].sort((a,b)=>a-b);
  }
  function youtubeAudioForVideo(video,formats=[]){
    // Restore the old V1 compatible-audio selection only for YouTube streams.
    // Never pair streams belonging to different instances or providers.
    const preference=["m4a","aac","mp3","webm","opus","ogg","wav","flac"];
    return (Array.isArray(formats)?formats:[])
      .filter(item=>item?.mode==="audio"&&(item.url||item.downloadUrl)&&preference.includes(String(item.ext||"").toLowerCase())
        &&(!video.instance||!item.instance||video.instance===item.instance)
        &&(!video.provider||!item.provider||video.provider===item.provider))
      .sort((a,b)=>preference.indexOf(String(a.ext||"").toLowerCase())-preference.indexOf(String(b.ext||"").toLowerCase())||(Number(b.bitrate)||0)-(Number(a.bitrate)||0))[0]||null;
  }
  function youtubeRequiresLocalMux(item){
    return !!item?.videoOnly||String(item?.ext||"").toLowerCase()!=="mp4";
  }
  function youtubeAdaptiveMp4Safe(videoItem,formats,duration,memory=4){
    if(!youtubeRequiresLocalMux(videoItem))return true;
    const audioItem=youtubeAudioForVideo(videoItem,formats);
    if(!audioItem)return false;
    const ram=Math.max(1,Number(memory)||4);
    const budget=youtubeMuxMemoryBudget(ram);
    const videoBytes=estimateFormatBytes(videoItem,duration).bytes;
    const audioBytes=estimateFormatBytes(audioItem,duration).bytes;
    // On phones with 4 GB RAM or less, do not advertise an adaptive quality
    // unless both source sizes are known and fit the actual mux budget.
    if(!videoBytes||!audioBytes)return ram>4;
    return videoBytes<=budget.maxTrack&&audioBytes<=budget.maxTrack&&videoBytes+audioBytes<=budget.maxCombined;
  }
  function youtubeQualityEstimate(info,height){
    const formats=Array.isArray(info?.formats)?info.formats:[];
    const wanted=Number(height)||480;
    // Reuse V1's broader audio pairing when a video track is WebM and a
    // provider offers only M4A/AAC. FFmpeg verifies MP4 output later.
    const compatibleAudioFor=video=>{
      const preferences=["m4a","aac","mp3","webm","opus","ogg","wav","flac"];
      return formats.filter(item=>item.mode==="audio"&&preferences.includes(String(item.ext||"").toLowerCase())&&(!video.instance||!item.instance||item.instance===video.instance)&&(!video.provider||!item.provider||video.provider===item.provider)).sort((a,b)=>preferences.indexOf(String(a.ext||"").toLowerCase())-preferences.indexOf(String(b.ext||"").toLowerCase())||(Number(b.bitrate)||0)-(Number(a.bitrate)||0))[0]||null;
    };
    const candidates=formats.filter(item=>item.mode==="video"&&["mp4","m4v","webm"].includes(String(item.ext||"").toLowerCase())&&Number(item.height)>0&&(!item.videoOnly||compatibleAudioFor(item)));
    const selected=youtubeCandidateQualityOrder(candidates,wanted)[0];
    if(!selected)return null;
    const videoSize=estimateFormatBytes(selected,info.duration);
    if(!selected.videoOnly)return {kind:"direct",actualHeight:Number(selected.height)||0,bytes:videoSize.bytes,exact:videoSize.exact,format:selected};
    const audio=compatibleAudioFor(selected);
    const audioSize=audio?estimateFormatBytes(audio,info.duration):{bytes:0,exact:false};
    return {kind:"adaptive",actualHeight:Number(selected.height)||0,bytes:videoSize.bytes&&audioSize.bytes?videoSize.bytes+audioSize.bytes:0,exact:videoSize.exact&&audioSize.exact,format:selected,audioFormat:audio};
  }
  function formatDownloadEta(seconds){
    if(!Number.isFinite(seconds)||seconds<0)return "menghitung…";
    const value=Math.max(0,Math.ceil(seconds));
    if(value<60)return value+" dtk";
    const minutes=Math.floor(value/60),remaining=value%60;
    if(minutes<60)return minutes+" m "+String(remaining).padStart(2,"0")+" dtk";
    const hours=Math.floor(minutes/60),remainingMinutes=minutes%60;
    return hours+" j "+String(remainingMinutes).padStart(2,"0")+" m";
  }
  function updateDownloadProgress(bar,progressText,progressMeta,options={}){
    const {stage="Mengunduh",received=0,total=0,startedAt=Date.now(),base=0,span=95,target="1 file MP4",indeterminate=false}=options;
    const track=bar?.parentElement,known=Number(total)>0,stats=sampleDownloadRate(progressMeta,received,startedAt);
    let overall=0;
    if(track){
      if(known&&!indeterminate){
        const local=Math.min(1,received/total);overall=Math.min(98,base+local*span);
        track.classList.remove("is-indeterminate");bar.style.width=overall.toFixed(1)+"%";track.setAttribute("aria-valuenow",String(Math.round(overall)));
      }else{track.classList.add("is-indeterminate");bar.style.width="34%";}
    }
    const localPercent=known?Math.min(100,Math.round(received/total*100)):null;
    progressText.textContent=stage+(localPercent===null?"":" · "+localPercent+"%");
    const eta=known&&stats.rate>0?Math.max(0,total-received)/stats.rate:null;
    progressMeta.textContent=(known?"Total "+localPercent+"% · ":"")+"Terunduh "+formatDownloadSize(received)+(known?" / "+formatDownloadSize(total):" · ukuran total belum tersedia")+" · "+formatDownloadRate(stats.rate)+(eta===null?"":" · sisa ±"+formatDownloadEta(eta))+" · "+target;
  }
  function duration(value) {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return "";
    const s = Math.floor(n), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    return h ? [h, String(m).padStart(2,"0"), String(sec).padStart(2,"0")].join(":") : [m, String(sec).padStart(2,"0")].join(":");
  }
  function remember(url, name, mode, quality) {
    try {
      const key = "aryanzz.history.v2";
      const old = JSON.parse(localStorage.getItem(key) || "[]");
      localStorage.setItem(key, JSON.stringify([{url,name,mode,quality,at:Date.now()}, ...old.filter(x => x.url !== url)].slice(0,40)));
      window.dispatchEvent(new Event("aryanzz:history-updated"));
    } catch {}
  }
  function favorite(url, name, button) {
    try {
      const key = "aryanzz.favorites.v2";
      const list = JSON.parse(localStorage.getItem(key) || "[]");
      const exists = list.some(x => x.url === url);
      const next = exists ? list.filter(x => x.url !== url) : [{url,name,at:Date.now()}, ...list].slice(0,40);
      localStorage.setItem(key, JSON.stringify(next));
      window.dispatchEvent(new Event("aryanzz:history-updated"));
      button.textContent = exists ? "♡ Favorit" : "♥ Tersimpan";
    } catch { button.textContent = "Favorit tidak tersimpan"; }
  }
  async function postJson(path, body, timeoutMs=18000) {
    const response = await fetch(path, {
      method: "POST",
      headers: {"Content-Type":"application/json","Accept":"application/json"},
      body: JSON.stringify(body),
      cache: "no-store",
      credentials: "same-origin",
      signal: downloadTimeoutSignal(timeoutMs)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Server downloader tidak dapat memproses tautan.");
    return data;
  }
  function safeFilename(value,fallback){
    const clean=String(value||fallback||"aryanzz-media.bin").replace(/[\\/:*?"<>|\u0000-\u001f]/g,"_").replace(/\s+/g," ").trim().slice(0,140);
    return clean||fallback||"aryanzz-media.bin";
  }
  function responseFilename(header){
    if(!header)return "";
    const star=/filename\*=(?:UTF-8'')?([^;]+)/i.exec(header);
    if(star){try{return decodeURIComponent(star[1].trim().replace(/^"|"$/g,""))}catch{}}
    const plain=/filename="?([^";]+)"?/i.exec(header);
    return plain?plain[1].trim():"";
  }
  function youtubeFormat(mode,quality,audioFormat="mp3"){
    if(mode==="audio")return audioFormat==="m4a"?"m4a":"mp3";
    const q=Number(quality)||720;
    return q>=4320?"8k":q>=2160?"4k":String([144,180,240,360,480,720,1080,1440].includes(q)?q:720);
  }
  function browserMediaContentType(response,mode){
    const type=String(response.headers.get("content-type")||"").toLowerCase();
    if(type.includes("text/html")||type.includes("application/json")||type.includes("text/plain"))throw new Error("Provider mengirim halaman error, bukan file media.");
    if(mode==="video"&&type&&!type.includes("video/")&&!type.includes("application/octet-stream"))throw new Error("Tipe file yang diterima bukan video.");
    if(mode==="audio"&&type&&!type.includes("audio/")&&!type.includes("application/octet-stream"))throw new Error("Tipe file yang diterima bukan audio.");
  }
  function addReadyDownloadLink(container,href,filename,label){
    document.querySelector("[data-aryanzz-auto-download]")?.remove();
    const link=document.createElement("a");
    link.href=href;
    if(filename)link.download=filename;
    link.rel="noopener";
    link.setAttribute("aria-label",filename?"Unduh "+filename:(label||"Unduh media"));
    link.dataset.aryanzzAutoDownload="true";
    link.style.cssText="position:fixed;left:-10000px;top:0;width:1px;height:1px;opacity:0;pointer-events:none;z-index:-1";
    (document.body||container||document.documentElement).append(link);
    link.click();
    setTimeout(()=>link.remove(),1500);
    return link;
  }
  async function saveBrowserBlob(blob,filename,container,label="⬇ Unduh file sekarang"){
    if(!blob||!blob.size)throw new Error("File kosong.");
    const objectUrl=URL.createObjectURL(blob);
    addReadyDownloadLink(container,objectUrl,filename,label);
    setTimeout(()=>URL.revokeObjectURL(objectUrl),10*60*1000);
    return objectUrl;
  }
  async function holdSlideshowFrame(drawFrame,duration=1500){
    drawFrame();
    await new Promise((resolve,reject)=>{
      const finish=()=>{
        clearInterval(interval);
        clearTimeout(timeout);
      };
      // Canvas capture sends only changed frames. Repaint a still while it
      // is on screen so the encoded timestamps span the whole slide.
      const interval=setInterval(()=>{
        try{drawFrame()}catch(error){finish();reject(error);}
      },100);
      const timeout=setTimeout(()=>{finish();resolve();},duration);
    });
  }
  async function createPhotoSlideshow(imageUrls,container,button,title){
    if(!Array.isArray(imageUrls)||!imageUrls.length)throw new Error("Galeri foto kosong.");
    if(typeof MediaRecorder==="undefined")throw new Error("Browser ini belum mendukung pembuatan video langsung.");
    const canvas=document.createElement("canvas");canvas.width=720;canvas.height=1280;
    const context=canvas.g