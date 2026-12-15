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
    const parent=activeDownloadController?.signal;
    const controller=new AbortController();
    const timeout=typeof AbortSignal.timeout==="function"?AbortSignal.timeout(ms):null;
    if(timeout&&!parent)return timeout;
    if(timeout&&parent&&typeof AbortSignal.any==="function")return AbortSignal.any([parent,timeout]);
    let timer;
    const cancel=()=>controller.abort(parent?.reason||new DOMException("Unduhan dibatalkan.","AbortError"));
    const expire=()=>controller.abort(timeout?.reason ?? new DOMException("Waktu pemeriksaan atau transfer habis.","TimeoutError"));
    const cleanup=()=>{if(timer!==undefined)clearTimeout(timer);parent?.removeEventListener("abort",cancel);timeout?.removeEventListener("abort",expire);};
    controller.signal.addEventListener("abort",cleanup,{once:true});
    if(parent?.aborted){cancel();return controller.signal;}
    parent?.addEventListener("abort",cancel,{once:true});
    if(timeout){if(timeout.aborted)expire();else timeout.addEventListener("abort",expire,{once:true});}
    else timer=setTimeout(expire,Math.max(1,Number(ms)||18000));
    return controller.signal;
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
  function verifiedTikTokPhotoSource(value){
    const source=safeUrl(value);
    if(!source||source.origin!=="https://www.tiktok.com"||
      !/^\/(?:@[\w.-]+\/)?photo\/\d{8,24}\/?$/.test(source.pathname))return null;
    source.search="";source.hash="";
    return source.href;
  }
  function normalizeMediaInput(raw) {
    let text=String(raw||"").trim();
    if(!text)return null;
    // Parse the entire URL before testing its hostname. Never extract a
    // trusted-domain substring from an untrusted host or credential field.
    const explicit=text.match(/https?:\/\/[^\s<>"']+/gi)||[];
    const bare=text.match(/(?:^|[\s(<"'])(?:[a-z0-9-]+\.)+[a-z]{2,}[^\s<>"']*/gi)||[];
    const candidates=(explicit.length?explicit:bare.length?bare:[text]).map(value=>{
      value=value.trim().replace(/^[<("'`]+/,"").replace(/[>"'`]+$/,"").replace(/[),.;!?}\]]+$/,"");
      if(!/^https?:\/\//i.test(value))value="https://"+value;
      return safeUrl(value);
    }).filter(Boolean);
    const url=candidates.find(candidate=>platformEntryForUrl(candidate))||candidates[0]||null;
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
    if(!preview||!safeGalleryImageProxy(item?.downloadUrl))return {ok:false,reason:"metadata"};
    const allowed=new Set(["image/jpeg","image/png","image/webp","image/gif","image/avif","image/bmp"]);
    const limit=25*1024*1024;
    const signal=downloadTimeoutSignal(18000);
    let bitmap;
    try{
      const response=await fetch(preview.href,{credentials:"same-origin",redirect:"error",cache:"no-store",signal});
      if(!response.ok){
        // The same-origin proxy may explicitly report the upstream refusal.
        // Map only the HTTP code, never display arbitrary upstream text.
        let upstream=0;
        if(response.status===502&&/^application\/json(?:;|$)/i.test(response.headers.get("content-type")||"")){
          const failure=await response.json().catch(()=>null);
          upstream=Number(String(failure?.error||"").match(/^File gambar tidak tersedia \(HTTP (\d{3})\)\.$/)?.[1]||0);
        }
        if(response.status===413)return {ok:false,reason:"too-large"};
        if(response.status===415)return {ok:false,reason:"format"};
        if([401,403].includes(upstream)||[401,403].includes(response.status))return {ok:false,reason:"denied"};
        if([429,503].includes(upstream)||[429,503].includes(response.status))return {ok:false,reason:"busy"};
        return {ok:false,reason:"network"};
      }
      const mime=String(response.headers.get("content-type")||"").split(";")[0].toLowerCase();
      if(!allowed.has(mime))return {ok:false,reason:"format"};
      if(Number(response.headers.get("content-length")||0)>limit)return {ok:false,reason:"too-large"};
      const blob=await response.blob();
      if(!blob.size)return {ok:false,reason:"format"};
      if(blob.size>limit)return {ok:false,reason:"too-large"};
      try{bitmap=await createImageBitmap(blob);}
      catch{return {ok:false,reason:"decode"};}
      return bitmap.width>0&&bitmap.height>0?{ok:true}:{ok:false,reason:"decode"};
    }catch(error){
      return {ok:false,reason:signal.aborted||error?.name==="TimeoutError"?"timeout":"network"};
    }finally{bitmap?.close?.();}
  }
  function directImageVerifyMessage(reason){
    return ({
      denied:"Server asal menolak akses gambar dari website ini. Tidak ada file yang disimpan.",
      busy:"Server asal sedang membatasi permintaan. Coba lagi nanti.",
      timeout:"Pemeriksaan gambar belum selesai dalam batas waktu. Coba lagi.",
      network:"File gambar belum bisa diambil dari server asal. Coba lagi nanti.",
      "too-large":"Gambar melebihi batas 25 MB.",
      format:"Alamat tidak mengirim format gambar yang didukung.",
      decode:"File tidak dapat dibuka sebagai gambar. Tidak ada file yang disimpan.",
      metadata:"Alamat file gambar asli belum ditemukan."
    })[reason]||"Alamat tidak mengirim gambar yang bisa dibuka. Periksa kembali tautan file asli.";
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
    const track=bar?.parentElement,known=Number.isFinite(Number(total))&&Number(total)>0,stats=sampleDownloadRate(progressMeta,received,startedAt);
    const stagePercent=known?Math.max(0,Math.min(100,Math.floor(received/total*100))):null;
    let overall=0;
    if(track){
      if(known&&!indeterminate){
        const local=Math.min(1,received/total);overall=Math.min(98,base+local*span);
        track.classList.remove("is-indeterminate");bar.style.width=overall.toFixed(1)+"%";track.setAttribute("aria-valuenow",String(Math.round(overall)));
      }else{track.classList.add("is-indeterminate");track.removeAttribute("aria-valuenow");bar.style.width="34%";}
    }
    const bytesComplete=stagePercent===100;
    progressText.textContent=bytesComplete?"Data tahap ini diterima · file belum siap.":stage+(stagePercent===null?"":" · "+stagePercent+"% tahap ini");
    const eta=known&&stats.rate>0?Math.max(0,total-received)/stats.rate:null;
    progressMeta.textContent="Transfer tahap ini: "+formatDownloadSize(received)+(known?" / "+formatDownloadSize(total):" · ukuran total belum tersedia")+" · "+formatDownloadRate(stats.rate)+(eta===null?"":" · sisa ±"+formatDownloadEta(eta))+" · "+target;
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
    if (!response.ok) {
      const maintenance=response.status===503&&(/maintenance/i.test(String(data.code||""))||/sedang dalam perbaikan/i.test(String(data.error||"")));
      const message=maintenance?"Layanan unduhan sedang dalam perbaikan. Tautan kamu belum diperiksa.":response.status===429?"Layanan sedang membatasi permintaan. Coba lagi nanti.":data.error||"Server downloader tidak dapat memproses tautan.";
      throw Object.assign(new Error(message),{httpStatus:response.status,code:data.code||"",errorType:data.errorType||"",canonicalUrl:typeof data.canonicalUrl==="string"?data.canonicalUrl:""});
    }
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
    if(container){
      container.querySelector("[data-aryanzz-retry-download]")?.remove();
      const retry=document.createElement("a");
      retry.href=href;
      if(filename)retry.download=filename;
      retry.rel="noopener";
      retry.className="btn";
      retry.dataset.aryanzzRetryDownload="true";
      retry.textContent=label||"⬇ Simpan lewat Chrome";
      retry.style.cssText="display:inline-flex;align-items:center;min-height:44px;margin-top:8px";
      container.append(retry);
    }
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
    const context=canvas.getContext("2d",{alpha:false});
    if(!context||typeof canvas.captureStream!=="function")throw new Error("Perekam video canvas tidak tersedia di browser ini.");
    const stream=canvas.captureStream(24);
    const choices=["video/mp4;codecs=avc1.42E01E","video/mp4","video/webm;codecs=vp8","video/webm;codecs=vp9","video/webm"];
    const mimeType=choices.find(type=>MediaRecorder.isTypeSupported?.(type))||"";
    let recorder;
    try{recorder=new MediaRecorder(stream,mimeType?{mimeType}:undefined)}catch(error){stream.getTracks().forEach(track=>track.stop());throw new Error("Browser tidak dapat membuat file video: "+String(error?.message||error));}
    const chunks=[];
    const stopped=new Promise((resolve,reject)=>{
      recorder.addEventListener("stop",resolve,{once:true});
      recorder.addEventListener("error",event=>reject(event.error||new Error("Perekaman slideshow gagal.")),{once:true});
    });
    recorder.addEventListener("dataavailable",event=>{if(event.data?.size)chunks.push(event.data)});
    const originalLabel=button?.textContent||"Buat video slideshow";
    try{
      recorder.start(500);
      for(let index=0;index<imageUrls.length;index++){
        if(button)button.textContent="Membuat video "+(index+1)+"/"+imageUrls.length+"…";
        const response=await fetch(imageUrls[index],{cache:"no-store",credentials:"same-origin",signal:downloadTimeoutSignal(90000)});
        if(!response.ok)throw new Error("Foto ke-"+(index+1)+" gagal dimuat (HTTP "+response.status+").");
        const blob=await response.blob();
        if(!String(blob.type||"").startsWith("image/"))throw new Error("Sumber foto ke-"+(index+1)+" bukan file gambar.");
        const bitmap=await createImageBitmap(blob);
        try{
          const scale=Math.min(canvas.width/bitmap.width,canvas.height/bitmap.height);
          const width=bitmap.width*scale,height=bitmap.height*scale;
          const track=stream.getVideoTracks()[0];
          await holdSlideshowFrame(()=>{
            context.fillStyle="#050914";
            context.fillRect(0,0,canvas.width,canvas.height);
            context.drawImage(bitmap,(canvas.width-width)/2,(canvas.height-height)/2,width,height);
            track?.requestFrame?.();
          });
        }finally{bitmap.close?.();}
      }
      recorder.stop();
      await stopped;
      const actualMime=recorder.mimeType||mimeType||"video/webm";
      const videoBlob=new Blob(chunks,{type:actualMime});
      if(!videoBlob.size||!actualMime.startsWith("video/"))throw new Error("Hasil slideshow tidak menghasilkan file video yang valid.");
      const extension=actualMime.includes("mp4")?"mp4":"webm";
      const safeTitle=String(title||"aryanzz-photo-slideshow").replace(/[\\:*?"<>|]+/g," ").replace(/\//g," ").trim().slice(0,70)||"aryanzz-photo-slideshow";
      const filename=safeTitle.replace(/\.(?:jpe?g|png|webp|gif|avif|bmp)$/i,"")+"-slideshow."+extension;
      const readyUrl=await saveBrowserBlob(videoBlob,filename,container,"⬇ Simpan video slideshow");
      // A late automatic download can be blocked by a mobile browser.
      // Keep an explicit download action using the same generated file.
      const save=make("a","tag","⬇ Simpan video slideshow");
      save.href=readyUrl;save.download=filename;
      container.append(save);
      if(button){button.textContent="Video slideshow siap ✓";button.disabled=true;}
      return {mime:actualMime,extension,size:videoBlob.size};
    }catch(error){
      if(recorder.state!=="inactive"){try{recorder.stop();await stopped.catch(()=>{})}catch{}}
      if(button){button.textContent=originalLabel;button.disabled=false;}
      throw error;
    }finally{stream.getTracks().forEach(track=>track.stop())}
  }
  async function readBrowserChunk(reader,idleMs=60000){
    let timer;
    try{
      return await Promise.race([
        reader.read(),
        new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error("Transfer berhenti mengirim data selama 60 detik. Unduhan dihentikan agar tidak menggantung.")),idleMs);})
      ]);
    }finally{if(timer)clearTimeout(timer);}
  }
  function mp4FourCC(bytes,offset){return String.fromCharCode(bytes[offset],bytes[offset+1],bytes[offset+2],bytes[offset+3]);}
  function mp4ReadMvhdDuration(bytes){
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);let offset=0;
    while(offset+8<=bytes.byteLength){
      let size=view.getUint32(offset),header=8;const type=mp4FourCC(bytes,offset+4);
      if(size===1){if(offset+16>bytes.byteLength)break;size=Number(view.getBigUint64(offset+8));header=16;}
      else if(size===0)size=bytes.byteLength-offset;
      if(size<header||offset+size>bytes.byteLength)break;
      if(type==="mvhd"){
        const p=offset+header,version=view.getUint8(p);
        const scale=view.getUint32(p+(version===1?20:12));
        const duration=version===1?Number(view.getBigUint64(p+24)):view.getUint32(p+16);
        return scale>0&&duration>0?duration/scale:null;
      }
      offset+=size;
    }
    return null;
  }
  function mp4VideoDimensions(moov,requireVideoTrack=false){
    // Read track display dimensions from ISO BMFF tkhd (16.16 fixed-point).
    // This is independent of provider labels like "2K" or "1080p".
    const view=new DataView(moov.buffer,moov.byteOffset,moov.byteLength);
    const readBoxes=(start,end,callback)=>{
      let pos=start,count=0;
      while(pos+8<=end&&count++<512){
        let size=view.getUint32(pos),header=8;
        if(size===1){if(pos+16>end)break;size=Number(view.getBigUint64(pos+8));header=16;}
        else if(size===0)size=end-pos;
        if(!Number.isSafeInteger(size)||size<header||pos+size>end)break;
        callback(mp4FourCC(moov,pos+4),pos+header,pos+size);
        pos+=size;
      }
    };
    let dimensions=null;
    readBoxes(0,moov.length,(type,start,end)=>{
      if(type!=="trak"||dimensions)return;
      if(requireVideoTrack){
        let isVideo=false,coded=null;
        const videoEntries=new Set(["avc1","avc3","hvc1","hev1","av01","vp09","mp4v"]);
        readBoxes(start,end,(child,p,q)=>{
          if(child==="mdia")readBoxes(p,q,(kind,data,endData)=>{
            if(kind==="hdlr"&&data+12<=endData&&mp4FourCC(moov,data+8)==="vide")isVideo=true;
            if(kind==="minf")readBoxes(data,endData,(minf,a,b)=>{
              if(minf==="stbl")readBoxes(a,b,(table,c,e)=>{
                if(table==="stsd"&&c+8<=e)readBoxes(c+8,e,(codec,u,v)=>{
                  if(!coded&&videoEntries.has(codec)&&u+28<=v){
                    const width=view.getUint16(u+24),height=view.getUint16(u+26);
                    if(width>=100&&height>=100&&width<=16384&&height<=16384)coded={width,height};
                  }
                });
              });
            });
          });
        });
        if(isVideo&&coded)dimensions=coded;
        return;
      }
      readBoxes(start,end,(child,dataStart,dataEnd)=>{
        if(child!=="tkhd"||dimensions||dataStart+4>dataEnd)return;
        const version=view.getUint8(dataStart);
        const offset=version===1?88:76;
        if(dataStart+offset+8>dataEnd)return;
        const width=Math.round(view.getUint32(dataStart+offset)/65536);
        const height=Math.round(view.getUint32(dataStart+offset+4)/65536);
        if(width>=100&&height>=100&&width<=16384&&height<=16384)dimensions={width,height};
      });
    });
    return dimensions;
  }
  async function inspectMp4Blob(blob,expectedDuration=0,expectedHeight=0,requireVideoTrack=false){
    let offset=0,boxes=0,hasFtyp=false,hasMoov=false,hasMdat=false,duration=null,dimensions=null;
    while(offset+8<=blob.size&&boxes++<4096){
      const head=new Uint8Array(await blob.slice(offset,Math.min(blob.size,offset+16)).arrayBuffer());
      if(head.length<8)break;
      const view=new DataView(head.buffer,head.byteOffset,head.byteLength);
      let size=view.getUint32(0),header=8;const type=mp4FourCC(head,4);
      if(size===1){if(head.length<16)throw new Error("Header MP4 64-bit tidak lengkap.");size=Number(view.getBigUint64(8));header=16;}
      else if(size===0)size=blob.size-offset;
      if(!Number.isFinite(size)||size<header||offset+size>blob.size)throw new Error("Struktur MP4 terpotong atau ukuran kotaknya tidak valid ("+type+").");
      if(type==="ftyp")hasFtyp=true;
      if(type==="mdat")hasMdat=true;
      if(type==="moov"){
        hasMoov=true;
        const moov=new Uint8Array(await blob.slice(offset+header,offset+size).arrayBuffer());
        duration=mp4ReadMvhdDuration(moov);
        dimensions=mp4VideoDimensions(moov,requireVideoTrack);
      }
      offset+=size;
    }
    if(boxes>=4096||offset!==blob.size||!hasFtyp||!hasMoov||!hasMdat)throw new Error("File MP4 belum utuh: struktur ftyp/moov/mdat tidak lengkap. File tidak disimpan.");
    if(expectedDuration>0&&duration>0){
      const tolerance=Math.max(3,expectedDuration*0.12);
      if(Math.abs(duration-expectedDuration)>tolerance)throw new Error("Durasi MP4 hasil unduhan ("+duration.toFixed(1)+" detik) berbeda jauh dari durasi sumber ("+expectedDuration.toFixed(1)+" detik). File ditahan agar tidak menyimpan video yang terpotong.");
    }
    if(expectedDuration>5&&duration!==null&&duration<1)throw new Error("Metadata MP4 menunjukkan durasi kurang dari 1 detik, bukan video utuh.");
    if(expectedHeight>0&&dimensions&&Math.abs(dimensions.height-expectedHeight)>3&&Math.abs(dimensions.width-expectedHeight)>3){
      throw new Error("Resolusi file MP4 sesungguhnya "+dimensions.width+"×"+dimensions.height+" px, tidak sesuai kualitas "+expectedHeight+"p yang dipilih. File ditahan agar video SD tidak disamarkan sebagai HD/2K/4K/8K.");
    }
    return {duration,dimensions,hasFtyp,hasMoov,hasMdat};
  }

  function exactRangeTotal(value){
    const match=String(value||"").match(/^bytes\s+0-(\d+)\/(\d+)$/i);
    if(!match)return 0;
    const end=Number(match[1]),total=Number(match[2]);
    return Number.isSafeInteger(total)&&Number.isSafeInteger(end)&&total>end?total:0;
  }
  function youtubeExactProbedBytes(check){
    const bytes=check?.status===206?exactRangeTotal(check.contentRange):check?.status===200?Number(check.contentLength):0;
    return Number.isSafeInteger(bytes)&&bytes>0&&bytes===Number(check.totalBytes)?bytes:0;
  }
  function canStageExactMp4(bytes,height,memory=Number(navigator.deviceMemory)||2){
    const budget=(memory>=4?48:24)*1024*1024;
    return Number.isSafeInteger(bytes)&&bytes>0&&bytes<=budget&&Number.isSafeInteger(height)&&height>0;
  }
  async function inspectExactPreparedMp4(blob,expectedBytes,expectedHeight,expectedDuration=0){
    if(blob.size!==expectedBytes)throw new Error("Ukuran MP4 akhir tidak sama dengan jumlah byte sumber yang diperiksa.");
    const result=await inspectMp4Blob(blob,expectedDuration,expectedHeight,true);
    const d=result.dimensions;
    // Horizontal renditions report frame height; portrait renditions may report
    // the shorter frame dimension. Do not accept an absent or approximate size.
    if(!d||(d.height!==expectedHeight&&!(d.height>d.width&&d.width===expectedHeight)))
      throw new Error("Resolusi MP4 asli tidak dapat dipastikan tepat "+expectedHeight+"p. File tidak dikirim.");
    return result;
  }

  let aryanzzFfmpegPromise=null;
  async function loadBrowserFfmpeg(progressText,progressMeta,bar,sizeNote=""){
    const engineStatus=progressMeta?.parentElement?.querySelector(".youtube-engine-status");
    const controller=activeDownloadController;
    const showEngine=text=>{if(engineStatus&&activeDownloadController===controller&&!controller?.signal.aborted){engineStatus.hidden=false;engineStatus.style.display="block";engineStatus.textContent=text;}};
    if(aryanzzFfmpegPromise){
      progressText.textContent="Mesin perakit MP4 sedang disiapkan…";
      if(sizeNote)progressMeta.textContent=sizeNote+" Menunggu mesin FFmpeg yang sedang dimuat.";
      showEngine("Mesin MP4 · menunggu proses pemuatan yang sedang berjalan…");
      const engine=await aryanzzFfmpegPromise;
      if(controller?.signal.aborted||activeDownloadController!==controller)throw new Error("Unduhan dibatalkan.");
      showEngine("Mesin MP4 siap ✓ · menyiapkan penggabungan file.");
      activeDownloadFfmpeg=engine;publishDownloadState();
      return engine;
    }
    const moduleUrls=[
      "https://cdn.jsdelivr.net/npm/@ffmpeg/ffmpeg@0.12.10/dist/esm/index.js",
      "https://unpkg.com/@ffmpeg/ffmpeg@0.12.10/dist/esm/index.js"
    ];
    const coreBases=[
      "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm",
      "https://unpkg.com/@ffmpeg/core@0.12.10/dist/esm"
    ];
    // Use the pinned official class worker directly. A deferred CDN import in
    // a bootstrap worker can leave the initial LOAD without a registered handler.
    const workerUrl=new URL("/vendor/ffmpeg-0.12.10/worker.js",location.origin).href;
    const assertActive=()=>{
      if(controller?.signal.aborted||activeDownloadController!==controller)throw new Error("Unduhan dibatalkan.");
    };
    const withTimeout=(promise,ms,message)=>{
      let timer;
      return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(message)),ms);})]).finally(()=>clearTimeout(timer));
    };
    const loadBlob=async(url,type,label)=>{
      const controller=new AbortController();
      const maxBytes=label==="CORE"?2*1024*1024:64*1024*1024;
      let idleTimer=null;
      const resetIdle=()=>{
        clearTimeout(idleTimer);
        idleTimer=setTimeout(()=>controller.abort(),15000);
      };
      const abortFromDownload=()=>controller.abort();
      activeDownloadController?.signal.addEventListener("abort",abortFromDownload,{once:true});
      resetIdle();
      try{
        const response=await fetch(url,{mode:"cors",credentials:"omit",cache:"force-cache",signal:controller.signal});
        if(!response.ok)throw new Error("CDN "+label+" HTTP "+response.status);
        const total=Number(response.headers.get("content-length"))||0;
        if(total>maxBytes){await response.body?.cancel().catch(()=>{});throw new Error("Komponen FFmpeg "+label+" melewati batas ukuran aman.");}
        const reader=response.body?.getReader();
        if(!reader){
          if(!total)throw new Error("Ukuran komponen FFmpeg "+label+" tidak bisa diperiksa pada browser ini.");
          const bytes=await response.arrayBuffer();
          if(bytes.byteLength>maxBytes)throw new Error("Komponen FFmpeg "+label+" melewati batas ukuran aman.");
          const blob=new Blob([bytes],{type});
          assertActive();showEngine("Mesin MP4 · "+label+" siap · "+formatDownloadSize(blob.size));
          return URL.createObjectURL(blob);
        }
        const chunks=[];let received=0;
        while(true){
          assertActive();
          const part=await reader.read();if(part.done)break;
          received+=part.value.byteLength;
          if(received>maxBytes){await reader.cancel().catch(()=>{});throw new Error("Komponen FFmpeg "+label+" melewati batas ukuran aman.");}
          chunks.push(part.value);resetIdle();
          showEngine("Mesin MP4 · "+label+" "+formatDownloadSize(received)+(total?" / "+formatDownloadSize(total):"")+" · memuat komponen…");
        }
        const blob=new Blob(chunks,{type});
        if(!blob.size)throw new Error("CDN "+label+" mengirim file kosong.");
        showEngine("Mesin MP4 · "+label+" selesai · "+formatDownloadSize(blob.size));
        return URL.createObjectURL(blob);
      }catch(error){
        if(activeDownloadController?.signal.aborted)throw new Error("Unduhan dibatalkan.");
        if(controller.signal.aborted)throw new Error("CDN "+label+" tidak mengirim data selama 15 detik.");
        throw error;
      }finally{
        clearTimeout(idleTimer);
        activeDownloadController?.signal.removeEventListener("abort",abortFromDownload);
      }
    };
    aryanzzFfmpegPromise=(async()=>{
      let lastError=null;
      try{
        let mod=null;
        for(let i=0;i<moduleUrls.length;i++){
          assertActive();
          try{
            showEngine("Mesin MP4 · memuat library "+(i?"cadangan ":"")+"JavaScript…");
            mod=await withTimeout(import(moduleUrls[i]),15000,"Library FFmpeg tidak merespons dalam 15 detik.");
            if(mod?.FFmpeg)break;
            throw new Error("Library CDN tidak menyediakan kelas FFmpeg.");
          }catch(error){lastError=error;if(activeDownloadController?.signal.aborted)throw new Error("Unduhan dibatalkan.");}
        }
        if(!mod?.FFmpeg)throw new Error("Library FFmpeg gagal dimuat dari CDN utama maupun cadangan: "+String(lastError?.message||lastError));
        for(let index=0;index<coreBases.length;index++){
          assertActive();
          let ffmpeg=null,coreURL=null,wasmURL=null;
          try{
            showEngine("Mesin MP4 · mengambil komponen "+(index?"CDN cadangan":"CDN utama")+"…");
            coreURL=await loadBlob(coreBases[index]+"/ffmpeg-core.js","text/javascript","CORE");
            wasmURL=await loadBlob(coreBases[index]+"/ffmpeg-core.wasm","application/wasm","WASM");
            assertActive();
            ffmpeg=new mod.FFmpeg();activeDownloadFfmpeg=ffmpeg;publishDownloadState();
            showEngine("Mesin MP4 · menyiapkan worker lokal…");
            await withTimeout(
              ffmpeg.load({coreURL,wasmURL,classWorkerURL:workerUrl}),
              15000,
              "Worker FFmpeg belum siap setelah 15 detik pada CDN "+(index?"cadangan":"utama")+"."
            );
            assertActive();
            if(!ffmpeg.loaded)throw new Error("Worker merespons, tetapi mesin FFmpeg belum siap.");
            showEngine("Mesin MP4 siap ✓ · menyiapkan penggabungan file.");
            return ffmpeg;
          }catch(error){
            lastError=error;
            try{ffmpeg?.terminate()}catch{}
            if(activeDownloadFfmpeg===ffmpeg){activeDownloadFfmpeg=null;publishDownloadState();}
            if(activeDownloadController?.signal.aborted)throw new Error("Unduhan dibatalkan.");
          }finally{
            if(coreURL)URL.revokeObjectURL(coreURL);
            if(wasmURL)URL.revokeObjectURL(wasmURL);
          }
        }
        throw new Error("Mesin FFmpeg gagal dimuat dari CDN utama maupun cadangan: "+String(lastError?.message||lastError));
      }catch(error){
        if(error&&typeof error==="object"&&!error.code)error.code="FFMPEG_LOAD_FAILED";
        throw error;
      }
    })().catch(error=>{aryanzzFfmpegPromise=null;throw error;});
    return aryanzzFfmpegPromise;
  }
  let downloadResumeDbPromise=null;
  function openDownloadResumeDb(){
    if(!("indexedDB" in window))return Promise.resolve(null);
    if(downloadResumeDbPromise)return downloadResumeDbPromise;
    downloadResumeDbPromise=new Promise(resolve=>{
      try{
        const request=indexedDB.open("aryanzz-download-resume",1);
        request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains("chunks"))db.createObjectStore("chunks",{keyPath:"key"});};
        request.onsuccess=()=>resolve(request.result);
        request.onerror=()=>resolve(null);
        request.onblocked=()=>resolve(null);
      }catch{resolve(null);}
    });
    return downloadResumeDbPromise;
  }
  async function readDownloadChunk(key){
    const db=await openDownloadResumeDb();if(!db)return null;
    return new Promise(resolve=>{
      try{
        const request=db.transaction("chunks","readonly").objectStore("chunks").get(key);
        request.onsuccess=()=>{const data=request.result?.data;resolve(data?new Uint8Array(data):null);};
        request.onerror=()=>resolve(null);
      }catch{resolve(null);}
    });
  }
  async function writeDownloadChunk(key,bytes){
    const db=await openDownloadResumeDb();if(!db)return false;
    return new Promise(resolve=>{
      try{
        const tx=db.transaction("chunks","readwrite");
        tx.objectStore("chunks").put({key,data:bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),savedAt:Date.now()});
        tx.oncomplete=()=>resolve(true);tx.onerror=()=>resolve(false);tx.onabort=()=>resolve(false);
      }catch{resolve(false);}
    });
  }
  async function clearDownloadChunks(prefix){
    const db=await openDownloadResumeDb();if(!db)return;
    await new Promise(resolve=>{
      try{
        const tx=db.transaction("chunks","readwrite"),store=tx.objectStore("chunks"),request=store.openCursor();
        request.onsuccess=()=>{const cursor=request.result;if(cursor){if(String(cursor.key).startsWith(prefix))cursor.delete();cursor.continue();}};
        tx.oncomplete=()=>resolve();tx.onerror=()=>resolve();tx.onabort=()=>resolve();
      }catch{resolve();}
    });
  }
  function downloadResumePrefix(originalUrl,item){
    const identity=[originalUrl,item?.instance||"",item?.provider||"",item?.mode||"",item?.height||0,item?.bitrate||0,item?.ext||""].join("|");
    let hash=2166136261;
    for(let i=0;i<identity.length;i++)hash=Math.imul(hash^identity.charCodeAt(i),16777619);
    return "v729:"+((hash>>>0).toString(36))+":";
  }
  async function fetchWithHeaderTimeout(input,init={},timeout=30000){
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout),parent=activeDownloadController?.signal;
    const abort=()=>controller.abort(parent?.reason);
    if(parent?.aborted)abort();else parent?.addEventListener("abort",abort,{once:true});
    try{return await fetch(input,{...init,signal:controller.signal});}
    finally{clearTimeout(timer);parent?.removeEventListener("abort",abort);}
  }
  async function fetchYoutubeTrackRanges(target,total,info,item,bar,progressText,progressMeta,label,base,span,speed){
    const chunkSize=1024*1024,count=Math.ceil(total/chunkSize),output=(()=>{try{return new Uint8Array(total)}catch{throw new Error("Ukuran komponen terlalu besar untuk memori HP. Pilih kualitas MP4 lebih rendah.")}})();
    const prefix=downloadResumePrefix(info.url||"",item),networkPlan=socialNetworkPlan(Number(speed)||0),requested=Math.max(1,Math.min(5,Number(speed)||3)),concurrency=Math.max(1,Math.min(requested,networkPlan.automatic));
    let next=0,received=0,resumed=0,inFlight=0,failure=null;
    const startedAt=Date.now();
    const worker=async()=>{
      while(!failure){
        const index=next++;if(index>=count)return;
        const start=index*chunkSize,end=Math.min(total-1,start+chunkSize-1),expected=end-start+1,key=prefix+index;
        try{
          let part=await readDownloadChunk(key);
          if(!part||part.byteLength!==expected){
            const response=await fetchWithHeaderTimeout(target,{headers:{Range:"bytes="+start+"-"+end},cache:"no-store"},45000);
            if(response.status!==206){
              if(response.body)await response.body.cancel().catch(()=>{});
              if(response.status===200)throw new Error("Server sumber tidak mendukung Range untuk mode paralel.");
              throw new Error("Potongan "+(index+1)+"/"+count+" ditolak (HTTP "+response.status+").");
            }
            const contentRange=response.headers.get("content-range")||"";
            if(contentRange!=="bytes "+start+"-"+end+"/"+total)throw new Error("Rentang byte dari provider tidak cocok; unduhan dihentikan agar file tidak rusak.");
            const reader=response.body?.getReader();
            if(!reader)throw new Error("Browser tidak dapat membaca potongan unduhan.");
            part=new Uint8Array(expected);
            let offset=0;
            while(true){
              const result=await reader.read();if(result.done)break;
              if(offset+result.value.byteLength>expected){await reader.cancel().catch(()=>{});throw new Error("Provider mengirim potongan lebih besar dari rentang yang diminta.");}
              part.set(result.value,offset);offset+=result.value.byteLength;inFlight+=result.value.byteLength;
              updateDownloadProgress(bar,progressText,progressMeta,{stage:resumed?label+" · melanjutkan data tersimpan":label,received:received+inFlight,total,startedAt,base,span,target:"1 file "+String(item.ext||"media").toUpperCase()});
            }
            if(offset!==expected)throw new Error("Ukuran potongan unduhan tidak lengkap.");
            inFlight-=expected;
            const saved=await writeDownloadChunk(key,part);
            if(!saved)progressMeta.textContent="Penyimpanan sementara HP tidak tersedia. Biarkan tab tetap terbuka sampai selesai.";
          }else resumed+=expected;
          output.set(part,start);received+=expected;
          updateDownloadProgress(bar,progressText,progressMeta,{stage:resumed?label+" · melanjutkan data tersimpan":label,received:received+inFlight,total,startedAt,base,span,target:"1 file "+String(item.ext||"media").toUpperCase()});
        }catch(error){failure=error;throw error;}
      }
    };
    const workers=Array.from({length:Math.min(concurrency,count)},()=>worker());
    const settled=await Promise.allSettled(workers);
    const rejected=settled.find(item=>item.status==="rejected");
    if(rejected)throw rejected.reason;
    return output;
  }
  function youtubeMuxMemoryBudget(memoryValue=Number(navigator.deviceMemory)||4){
    const memory=Number(memoryValue)||4;
    if(memory<=2)return {maxTrack:40*1024*1024,maxCombined:64*1024*1024};
    if(memory<=4)return {maxTrack:280*1024*1024,maxCombined:440*1024*1024};
    return {maxTrack:340*1024*1024,maxCombined:540*1024*1024};
  }
  async function probeYoutubeTrack(item,info){
    const direct=browserHybridMediaUrl(item.url,item.instance||info.instance);
    if(!direct)return null;
    const instance=item.instance||info.instance||"";
    const params="url="+encodeURIComponent(direct.href)+"&ext="+encodeURIComponent(item.ext)+"&title="+encodeURIComponent((info.title||"youtube")+"-preflight")+"&instance="+encodeURIComponent(instance)+"&videoId="+encodeURIComponent(info.videoId||"")+"&height="+encodeURIComponent(Number(item.height)||0)+"&mode="+encodeURIComponent(item.mode||"video");
    const target="/api/youtube/hybrid/file?"+params;
    const browserTarget="/api/youtube/hybrid/browser-file?"+params;
    try{
      const response=await fetch(target+"&probe=1",{cache:"no-store",signal:downloadTimeoutSignal(12000)});
      const check=await response.json().catch(()=>({}));
      if(response.ok&&check.ok)return {target,totalBytes:Number(check.totalBytes)||0,status:Number(check.status)||0,resolvedUrl:check.resolvedUrl||"",resolvedInstance:check.resolvedInstance||"",resolvedProvider:check.resolvedProvider||""};
    }catch(error){if(activeDownloadController?.signal.aborted)throw new Error("Unduhan dibatalkan.");}
    // Adaptive tracks use the same phone-network fallback as progressive MP4.
    try{
      if(!await waitForServiceWorkerController())return null;
      const browserProbe=await fetch(browserTarget,{headers:{Range:"bytes=0-63"},cache:"no-store",signal:downloadTimeoutSignal(12000)});
      if(!browserProbe.ok||browserProbe.status!==206){await browserProbe.body?.cancel().catch(()=>{});return null;}
      const contentType=String(browserProbe.headers.get("content-type")||"").toLowerCase();
      if(contentType.startsWith("text/")||contentType.includes("application/json")){await browserProbe.body?.cancel().catch(()=>{});return null;}
      const prefix=new Uint8Array(await browserProbe.arrayBuffer());
      if(!directMediaSignatureMatches(prefix,item.ext))return null;
      const totalMatch=String(browserProbe.headers.get("content-range")||"").match(/\/(\d+)$/);
      return {target:browserTarget,totalBytes:Number(totalMatch?.[1])||0,status:206,resolvedUrl:direct.href,resolvedInstance:instance,resolvedProvider:"browser",browserStream:true,browserTarget,signatureValid:true};
    }catch(error){if(activeDownloadController?.signal.aborted)throw new Error("Unduhan dibatalkan.");}
    return null;
  }
  async function fetchYoutubeTrack(item,info,maxBytes,bar,progressText,progressMeta,label,base,span,speed,probeResult=null){
    let resolvedInstance=String(probeResult?.resolvedInstance||item.instance||info.instance||"");
    let resolved=probeResult?.resolvedUrl?browserHybridMediaUrl(probeResult.resolvedUrl,resolvedInstance):null;
    let effectiveItem=resolved?{...item,url:resolved.href,instance:resolvedInstance}:item;
    let direct=browserHybridMediaUrl(effectiveItem.url,effectiveItem.instance||info.instance);
    if(!direct)throw new Error("Alamat stream "+label+" tidak lolos pemeriksaan keamanan.");
    let transferTarget="/api/youtube/hybrid/file?url="+encodeURIComponent(direct.href)+"&ext="+encodeURIComponent(item.ext)+"&title="+encodeURIComponent((info.title||"youtube")+"-"+label)+"&instance="+encodeURIComponent(effectiveItem.instance||info.instance||"")+"&videoId="+encodeURIComponent(info.videoId||"")+"&height="+encodeURIComponent(Number(item.height)||0)+"&mode="+encodeURIComponent(item.mode||"video");
    let probedTotal=0;
    try{
      const check=probeResult||await (async()=>{const probe=await fetch(transferTarget+"&probe=1",{cache:"no-store",signal:downloadTimeoutSignal(45000)});return probe.json().catch(()=>({}));})();
      if(check.browserStream&&check.browserTarget){
        transferTarget=check.browserTarget;
      }else if(check.resolvedUrl){
        resolvedInstance=String(check.resolvedInstance||resolvedInstance||"");
        resolved=browserHybridMediaUrl(check.resolvedUrl,resolvedInstance);
        if(!resolved)throw new Error("URL sumber yang diperbarui tidak lolos validasi keamanan.");
        effectiveItem={...item,url:resolved.href,instance:resolvedInstance};
        direct=resolved;
        const params=new URLSearchParams(transferTarget.split("?")[1]||"");
        params.set("url",resolved.href);
        params.set("instance",resolvedInstance);
        transferTarget="/api/youtube/hybrid/file?"+params.toString();
      }
      const total=Number(check.totalBytes)||0;probedTotal=total;
      if(check.ok&&check.status===206&&total>0){
        if(total>maxBytes)throw new Error(label+" berukuran "+formatDownloadSize(total)+" dan melewati batas aman memori perangkat. Coba kualitas lebih rendah.");
        try{return await fetchYoutubeTrackRanges(transferTarget,total,info,effectiveItem,bar,progressText,progressMeta,label,base,span,speed);}
        catch(error){if(!/tidak mendukung Range/i.test(String(error.message||error)))throw error;}
      }
    }catch(error){
      if(/melewati batas aman memori/.test(String(error.message||error)))throw error;
    }
    let response,browserError;
    try{
      response=await fetchWithHeaderTimeout(direct.href,{mode:"cors",credentials:"omit",cache:"no-store"},45000);
      if(!response.ok)throw new Error("HTTP "+response.status);
    }catch(error){
      browserError=error;
      response=await fetchWithHeaderTimeout(transferTarget,{cache:"no-store"},45000);
      if(!response.ok){const detail=await response.json().catch(()=>({}));throw new Error(label+" tidak bisa diambil: "+(detail.error||browserError.message||"CORS"));}
    }
    const type=String(response.headers.get("content-type")||"").toLowerCase();
    if(type.includes("text/html")||type.includes("application/json")||type.includes("text/plain")){const error=new Error("Provider mengirim halaman error untuk "+label+".");error.code="MEDIA_VALIDATION_FAILED";throw error;}
    const total=Number(response.headers.get("content-length")||0)||probedTotal;
    if(total>maxBytes)throw new Error(label+" berukuran "+formatDownloadSize(total)+" dan melewati batas aman memori perangkat. Coba kualitas lebih rendah.");
    const reader=response.body?.getReader();
    if(!reader)throw new Error("Browser tidak bisa membaca "+label+".");
    const chunks=[],startedAt=Date.now();let received=0,output=total?new Uint8Array(total):null;
    while(true){
      const part=await reader.read();if(part.done)break;
      received+=part.value.byteLength;
      if(received>maxBytes){await reader.cancel();throw new Error(label+" melewati batas aman memori perangkat. Coba kualitas lebih rendah.");}
      if(output){if(received>output.byteLength)throw new Error("Ukuran stream berubah saat diunduh.");output.set(part.value,received-part.value.byteLength);}
      else chunks.push(part.value);
      updateDownloadProgress(bar,progressText,progressMeta,{stage:label,received,total,startedAt,base,span,target:"1 file "+String(item.ext||"media").toUpperCase()});
    }
    if(!received)throw new Error("Komponen media kosong.");
    if(probedTotal&&received!==probedTotal)throw new Error("Komponen "+label+" terpotong: "+formatDownloadSize(received)+" dari "+formatDownloadSize(probedTotal)+".");
    if(output&&received!==output.byteLength)output=output.slice(0,received);
    if(!output){output=new Uint8Array(received);let offset=0;for(const chunk of chunks){output.set(chunk,offset);offset+=chunk.byteLength;}}
    return output;
  }
  async function muxYoutubeMp4(videoItem,audioItem,info,bar,progressText,progressMeta,speed){
    const transferStartedAt=Date.now();
    const lowMemory=(Number(navigator.deviceMemory)||4)<=2;
    const {maxTrack,maxCombined}=youtubeMuxMemoryBudget();
    const videoPrefix=downloadResumePrefix(info.url||"",videoItem),audioPrefix=downloadResumePrefix(info.url||"",audioItem);
    let videoBytes=null,audioBytes=null,completed=false;
    // Resolve the output container before using it in the progress UI.
    // Previously this was declared below the first use, throwing a TDZ
    // ReferenceError on every adaptive YouTube MP4/WebM mux attempt.
    // Restore the proven V1 MP4 recovery path while keeping V2 stream
    // validation, exact source quality and bounded device-memory checks.
    // The input container must retain its original extension; output is MP4
    // only after FFmpeg produces a valid MP4, never WebM renamed to .mp4.
    const outputExt="mp4";
    const videoExt=String(videoItem.ext||"mp4").toLowerCase();
    const audioExt=String(audioItem.ext||"m4a").toLowerCase();
    const inputVideo="aryanzz-video."+videoExt,inputAudio="aryanzz-audio."+audioExt,output="aryanzz-output.mp4";
    progressText.textContent="Memeriksa ukuran komponen dan menyiapkan satu file MP4…";
    progressMeta.textContent="Mode kecepatan aktif · "+(Math.max(1,Math.min(5,Number(speed)||3)))+" jalur paralel jika sumber mendukung. Ukuran video dan audio diperiksa sebelum penggabungan.";
    let ffmpeg;
    try{
      const [videoProbe,audioProbe]=await Promise.all([probeYoutubeTrack(videoItem,info),probeYoutubeTrack(audioItem,info)]);
      const videoTotal=Number(videoProbe?.totalBytes)||0,audioTotal=Number(audioProbe?.totalBytes)||0;
      if(videoTotal>maxTrack)throw new Error("Komponen video berukuran "+formatDownloadSize(videoTotal)+" dan melewati batas aman memori perangkat. Pilih kualitas lebih rendah.");
      if(audioTotal>maxTrack)throw new Error("Komponen suara berukuran "+formatDownloadSize(audioTotal)+" dan melewati batas aman memori perangkat. Pilih kualitas lebih rendah.");
      if(videoTotal&&audioTotal&&videoTotal+audioTotal>maxCombined)throw new Error("Gabungan media "+formatDownloadSize(videoTotal+audioTotal)+" melewati batas aman memori HP. ARYANZZ mencoba kualitas lebih rendah.");
      if(lowMemory&&(!videoTotal||!audioTotal)){
        const error=new Error("RAM perangkat terbatas dan provider tidak memberikan ukuran kedua komponen. ARYANZZ memilih file video langsung yang lebih aman.");
        error.code="FFMPEG_SKIPPED_LOW_MEMORY";
        throw error;
      }
      const measuredSizeNote=videoTotal&&audioTotal?"Ukuran terukur: video "+formatDownloadSize(videoTotal)+" + audio "+formatDownloadSize(audioTotal)+" = "+formatDownloadSize(videoTotal+audioTotal)+".":"Ukuran komponen belum diberikan provider.";
      progressMeta.textContent=measuredSizeNote+" Mode "+({1:"Speed",3:"Max Speed",5:"Mega Speed"}[Number(speed)]||"Max Speed")+" aktif jika sumber mendukung Range.";
      const track=bar.parentElement;
      const assertComponent=(bytes,item,label)=>{
        if(activeDownloadController?.signal.aborted)throw new Error("Unduhan dibatalkan.");
        const ext=String(item.ext||"").toLowerCase();
        if(!directMediaSignatureMatches(bytes?.subarray(0,256),ext)){
          const error=new Error("Signature "+label+" tidak valid. Mesin MP4 tidak dimuat.");
          error.code="MEDIA_VALIDATION_FAILED";
          throw error;
        }
      };
      // Keep the established transfer fallbacks when a Range probe gives no
      // size, but do not run its duplicate probe before trying the actual file.
      // Only valid source bytes can justify loading FFmpeg (large WASM assets).
      progressText.textContent="Tahap 1/3 · Mengambil komponen video…";
      videoBytes=await fetchYoutubeTrack(videoItem,info,maxTrack,bar,progressText,progressMeta,"Tahap 1/3 · Video",0,38,speed,videoProbe||{});
      assertComponent(videoBytes,videoItem,"video");
      const videoSize=videoBytes.byteLength;
      progressText.textContent="Tahap 2/3 · Mengambil komponen suara…";
      progressMeta.textContent=measuredSizeNote+" Video selesai; memeriksa file audio sumber.";
      audioBytes=await fetchYoutubeTrack(audioItem,info,Math.min(maxTrack,maxCombined-videoSize),bar,progressText,progressMeta,"Tahap 2/3 · Audio",38,38,speed,audioProbe||{});
      assertComponent(audioBytes,audioItem,"audio");
      const transferBytes=videoSize+audioBytes.byteLength,transferElapsed=Math.max(.25,(Date.now()-transferStartedAt)/1000),transferRate=transferBytes/transferElapsed;
      if(transferBytes>maxCombined)throw new Error("Gabungan media "+formatDownloadSize(transferBytes)+" melewati batas aman memori HP. Pilih kualitas lebih rendah.");
      ffmpeg=await loadBrowserFfmpeg(progressText,progressMeta,bar,measuredSizeNote);
      await ffmpeg.writeFile(inputVideo,videoBytes);videoBytes=null;
      await ffmpeg.writeFile(inputAudio,audioBytes);audioBytes=null;
      track?.classList.add("is-indeterminate");
      progressText.textContent="Tahap 3/3 · Menyatukan MP4…";
      progressMeta.textContent="Target: 1 file "+outputExt.toUpperCase()+" · penggabungan lokal. Jangan tutup tab sampai file diserahkan ke Chrome.";
      const onProgress=event=>{
        const value=Number(event?.progress);if(!Number.isFinite(value))return;
        const pct=Math.max(0,Math.min(1,value)),overall=Math.min(98,78+pct*20);
        track?.classList.remove("is-indeterminate");bar.style.width=overall.toFixed(1)+"%";track?.setAttribute("aria-valuenow",String(Math.round(overall)));
        progressText.textContent="Tahap 3/3 · Menyatukan MP4 · "+Math.round(pct*100)+"%";
        progressMeta.textContent="Penggabungan berlangsung. Struktur file akan diperiksa sebelum diserahkan ke Chrome.";
      };
      // Legacy V1 MP4 recovery: remux first, then AAC audio repair, then
      // bounded H.264 only if the phone has sufficient RAM and <=1080p video.
      // Keep the source resolution; never fake 1080p by upscaling 360p.
      const allowVideoReencode=!lowMemory&&Number(videoItem.height)>0&&Number(videoItem.height)<=1080&&transferBytes<=120*1024*1024;
      const muxStrategies=[
        {label:"MP4 tanpa konversi",args:["-c:v","copy","-c:a","copy"]},
        {label:"MP4 dengan audio AAC",args:["-c:v","copy","-c:a","aac","-b:a","192k"]},
        ...(allowVideoReencode?[{label:"MP4 H.264 kompatibel",args:["-c:v","libx264","-preset","ultrafast","-crf","20","-pix_fmt","yuv420p","-c:a","aac","-b:a","192k"]}]:[])
      ];
      let blob=null,lastMuxError=null;
      ffmpeg.on?.("progress",onProgress);
      try{
        for(const strategy of muxStrategies){
          if(activeDownloadController?.signal.aborted)throw new Error("Unduhan dibatalkan.");
          try{await ffmpeg.deleteFile(output)}catch{}
          progressText.textContent="Tahap 3/3 · "+strategy.label+"…";
          try{
            const code=await ffmpeg.exec(["-i",inputVideo,"-i",inputAudio,"-map","0:v:0","-map","1:a:0",...strategy.args,"-movflags","+faststart","-shortest",output],300000);
            if(code!==0)throw new Error("FFmpeg kode "+code+" pada "+strategy.label+".");
            const result=await ffmpeg.readFile(output);
            if(!result||result.length<1024)throw new Error("File hasil "+strategy.label+" kosong.");
            const candidate=new Blob([result],{type:"video/mp4"});
            // Validation is essential: provider HTML, WebM, and incomplete MP4
            // cannot be mislabeled as a successful .mp4 download.
            await inspectMp4Blob(candidate,info.duration,Number(videoItem.height)||0);
            blob=candidate;break;
          }catch(error){
            if(activeDownloadController?.signal.aborted)throw error;
            lastMuxError=error;
          }
        }
      }finally{ffmpeg.off?.("progress",onProgress);}
      if(!blob)throw new Error("Sumber video/audio belum bisa dikonversi menjadi MP4. "+String(lastMuxError?.message||"Codec tidak kompatibel.").slice(0,170));
      const filename=safeFilename((info.outputName||info.title||"aryanzz-youtube").replace(/\.(?:mp4|mp3|m4a|webm|mov)$/i,"")+".mp4");
      progressText.textContent="MP4 selesai dirakit dan diperiksa.";
      progressMeta.textContent="File MP4 tervalidasi · "+formatDownloadSize(blob.size)+" · tekan tombol unduh di bawah.";
      await saveBrowserBlob(blob,filename,progressText.parentElement);
      completed=true;
      track?.classList.remove("is-indeterminate");
      bar.style.width="100%";track?.setAttribute("aria-valuenow","100");
      progressText.textContent="File "+outputExt.toUpperCase()+" siap · "+formatDownloadSize(blob.size)+" ✓";
      progressMeta.textContent="Ukuran akhir "+formatDownloadSize(blob.size)+" · rata-rata transfer "+formatDownloadRate(transferRate)+" · MP4 hasil gabungan.";
      remember(info.url||"",filename,"video",videoItem.height);
      return filename;
    }finally{
      videoBytes=null;audioBytes=null;
      if(ffmpeg)for(const name of [inputVideo,inputAudio,output])try{await ffmpeg.deleteFile(name)}catch{}
      if(completed){await clearDownloadChunks(videoPrefix);await clearDownloadChunks(audioPrefix);}
    }
  }
  async function waitForServiceWorkerController(timeoutMs=3500){
    if(navigator.serviceWorker?.controller)return true;
    if(!("serviceWorker" in navigator))return false;
    if(navigator.serviceWorker.controller)return true;
    return new Promise(resolve=>{
      let settled=false;
      const finish=value=>{if(settled)return;settled=true;clearTimeout(timer);navigator.serviceWorker.removeEventListener("controllerchange",changed);resolve(value);};
      const changed=()=>finish(!!navigator.serviceWorker.controller);
      const timer=setTimeout(()=>finish(!!navigator.serviceWorker.controller),timeoutMs);
      navigator.serviceWorker.addEventListener("controllerchange",changed,{once:true});
    });
  }
  // MP3 output from an actual available audio-only media stream.
  // Spotify embeds do not provide downloadable audio bytes.
  function directMediaSourceAvailable(info,item){
    const ext=String(item?.ext||"").toLowerCase();
    if(!["m4a","aac","mp3","webm","opus","ogg","wav","flac","oga","wma","aiff","aif","mka"].includes(ext))return false;
    if(info?.directMedia===true)return item.verified===true&&!!item.url;
    const source=safeUrl(item.downloadUrl);
    return !!source&&source.origin===location.origin&&source.pathname==="/api/social-file";
  }
  async function convertYoutubeAudioStreamToMp3(bytes,sourceExt,info,bar,progressText,progressMeta,bitrate=192){
    const allowed=new Set(["m4a","aac","mp3","webm","opus","ogg","wav","flac","oga","wma","aiff","aif","mka"]);
    const ext=String(sourceExt||"").toLowerCase();
    if(!allowed.has(ext)||!bytes?.byteLength)throw new Error("Stream audio tidak valid untuk konversi MP3.");
    const lowMemory=(Number(navigator.deviceMemory)||4)<=2;
    const maxInput=lowMemory?24*1024*1024:80*1024*1024;
    if(bytes.byteLength>maxInput)throw new Error("Audio terlalu besar untuk konversi MP3 di HP ini. Pilih format audio asli.");
    const rate=Number(bitrate);
    if(![128,192,256,320].includes(rate))throw new Error("Bitrate MP3 yang dipilih tidak tersedia.");
    const signal=activeDownloadController?.signal;
    signal?.throwIfAborted();
    const input="aryanzz-input-audio."+ext,output="aryanzz-output-audio.mp3";
    let engine=null;
    try{
      const build=String(document.querySelector('meta[name="aryanzz-build-id"]')?.content||"");
      if(!/^\d+\.\d+\.\d+(?:-preview\.[a-f0-9]{8})?$/.test(build))
        throw new Error("Versi pemeriksa MP3 tidak dapat dipastikan.");
      const proofUrl=new URL("/exact-mp3-output.mjs",location.origin);
      proofUrl.searchParams.set("v",build);
      const {verifyExactMp3Output}=await import(proofUrl.href);
      signal?.throwIfAborted();
      engine=await loadBrowserFfmpeg(progressText,progressMeta,bar,"Mengonversi audio asli "+formatDownloadSize(bytes.byteLength)+" menjadi MP3.");
      signal?.throwIfAborted();
      const track=bar?.parentElement;
      track?.classList.add("is-indeterminate");track?.removeAttribute("aria-valuenow");
      progressText.textContent="Mengubah stream audio menjadi MP3…";
      progressMeta.textContent="Audio asli sudah diunduh. Menggunakan encoder MP3 pada perangkat, tanpa mengambil video.";
      await engine.writeFile(input,bytes);
      signal?.throwIfAborted();
      const code=await engine.exec(["-v","error","-xerror","-i",input,"-map","0:a:0","-vn","-c:a","libmp3lame","-b:a",rate+"k","-ar","44100","-id3v2_version","3","-fs",String(maxInput),"-y",output],300000);
      signal?.throwIfAborted();
      if(code!==0)throw new Error("Encoder MP3 gagal (kode "+code+").");
      const encoded=await engine.readFile(output);
      signal?.throwIfAborted();
      // FFmpeg can report success with a clean end after -fs stops encoding.
      // Do not hand off a file close enough to that ceiling to be partial.
      if(encoded?.byteLength>=maxInput-4096)throw new Error("Hasil MP3 mencapai batas ukuran sebelum dapat dipastikan utuh.");
      progressText.textContent="Memeriksa bitrate dan keterbacaan MP3…";
      progressMeta.textContent="Seluruh frame dan pemutaran diperiksa sebelum diserahkan ke Chrome.";
      const proof=verifyExactMp3Output(encoded,{bitrate:rate,sampleRate:44100,maxBytes:maxInput});
      const decoded=await engine.exec(["-v","error","-xerror","-err_detect","explode","-i",output,"-map","0:a:0","-f","null","-"],120000);
      signal?.throwIfAborted();
      if(decoded!==0)throw new Error("Hasil MP3 tidak dapat didekode lengkap.");
      const blob=new Blob([encoded],{type:"audio/mpeg"});
      const filename=safeFilename((info.outputName||info.title||"aryanzz-audio").replace(/\.(?:mp4|mp3|m4a|webm|mov|aac|opus|ogg)$/i,"")+".mp3");
      const parent=progressText.parentElement;
      signal?.throwIfAborted();
      const readyUrl=await saveBrowserBlob(blob,filename,parent,"⬇ Simpan MP3");
      if(parent){
        parent.querySelector("[data-ary-mp3-manual-save]")?.remove();
        const save=make("a","tag","⬇ Simpan MP3 "+proof.bitrate+" kbps");
        save.href=readyUrl;save.download=filename;save.dataset.aryMp3ManualSave="true";
        parent.append(save);
      }
      bar.style.width="100%";bar.parentElement?.classList.remove("is-indeterminate");bar.parentElement?.setAttribute("aria-valuenow","100");
      progressText.textContent="File MP3 siap · "+formatDownloadSize(blob.size);
      progressMeta.textContent="MP3 "+proof.bitrate+" kbps terverifikasi dan diserahkan ke Chrome. Periksa daftar Unduhan untuk penyimpanan.";
      return filename;
    }catch(error){
      if(error&&typeof error==="object"&&!error.code)error.code="AUDIO_MP3_CONVERSION_FAILED";
      throw error;
    }finally{
      if(engine)for(const name of [input,output])try{await engine.deleteFile(name);}catch{}
    }
  }
  async function downloadYoutubeProgressiveCandidate(url,mode,selected,info,bar,progressText,progressMeta,quality,outputAudioFormat="m4a",audioBitrate=192){
    // An existing MP3 can have a different bitrate than the one requested.
    const convertToMp3=mode==="audio"&&outputAudioFormat==="mp3";
    const filename=safeFilename((info.outputName||info.title||"aryanzz-youtube").replace(/\.(?:mp4|mp3|m4a|webm|mov)$/i,"")+"."+(convertToMp3?"mp3":selected.ext));
    const instance=selected.instance||info.instance;
    const direct=browserHybridMediaUrl(selected.url,instance);
    if(!direct)throw new Error("Alamat stream tidak lolos pemeriksaan keamanan.");
    const params="url="+encodeURIComponent(direct.href)+"&ext="+encodeURIComponent(selected.ext)+"&title="+encodeURIComponent(info.title||"aryanzz-youtube")+"&instance="+encodeURIComponent(instance||"")+"&videoId="+encodeURIComponent(info.videoId||"")+"&height="+encodeURIComponent(Number(selected.height)||0)+"&mode="+encodeURIComponent(mode);
    const target="/api/youtube/hybrid/file?"+params;
    const browserTarget="/api/youtube/hybrid/browser-file?"+params;
    let transferTarget=target,actualBytes=0,actualSizeExact=false,probeResult=null,browserStream=false;
    try{
      const probe=await fetch(target+"&probe=1",{cache:"no-store",signal:downloadTimeoutSignal(12000)});
      const check=await probe.json().catch(()=>({}));
      if(!probe.ok||!check.ok)throw new Error(check.error||"Pemeriksaan stream gagal (HTTP "+probe.status+").");
      probeResult=check;actualBytes=Number(check.totalBytes)||0;actualSizeExact=actualBytes>0;
      if(check.resolvedUrl){
        const resolvedInstance=String(check.resolvedInstance||instance||"");
        const resolved=browserHybridMediaUrl(check.resolvedUrl,resolvedInstance);
        if(!resolved)throw new Error("Provider mengembalikan URL failover yang tidak lolos validasi keamanan.");
        const resolvedParams=new URLSearchParams(params);
        resolvedParams.set("url",resolved.href);
        resolvedParams.set("instance",resolvedInstance);
        transferTarget="/api/youtube/hybrid/file?"+resolvedParams.toString();
      }
    }catch(workerError){
      if(activeDownloadController?.signal.aborted)throw new Error("Unduhan dibatalkan.");
      // The Service Worker can fetch a public stream from the phone's own
      // network when Cloudflare's egress is denied. Keep this as a second path
      // after the Worker has attempted same-quality provider refresh.
      if(!await waitForServiceWorkerController())
        throw new Error("Server sumber menolak koneksi dan Service Worker browser belum aktif. Muat ulang ARYANZZ sekali, lalu coba lagi. Detail: "+String(workerError?.message||workerError).slice(0,140));
      progressText.textContent="Mencoba koneksi provider dari jaringan HP…";
      progressMeta.textContent="Jalur server ditolak; Chrome mencoba stream publik melalui jaringan perangkat.";
      const browserProbe=await fetch(browserTarget,{headers:{Range:"bytes=0-63"},cache:"no-store",signal:downloadTimeoutSignal(12000)});
      if(!browserProbe.ok||browserProbe.status!==206){
        const failure=await browserProbe.json().catch(()=>({}));
        throw new Error(failure.error||"Provider juga menolak koneksi browser (HTTP "+browserProbe.status+"). Coba instance lain.");
      }
      const browserType=String(browserProbe.headers.get("content-type")||"").toLowerCase();
      if(browserType.startsWith("text/")||browserType.includes("application/json")){await browserProbe.body?.cancel().catch(()=>{});throw new Error("Provider browser mengirim respons non-media.");}
      const prefix=new Uint8Array(await browserProbe.arrayBuffer());
      if(!directMediaSignatureMatches(prefix,selected.ext))throw new Error("Byte awal stream dari browser tidak cocok dengan format "+String(selected.ext||"media").toUpperCase()+".");
      const totalMatch=String(browserProbe.headers.get("content-range")||"").match(/\/(\d+)$/);
      actualBytes=Number(totalMatch?.[1])||0;actualSizeExact=actualBytes>0;
      browserStream=true;transferTarget=browserTarget;
      probeResult={ok:true,status:206,totalBytes:actualBytes,signatureValid:true,resolvedUrl:direct.href,resolvedInstance:instance||"",resolvedProvider:"browser",browserStream:true,browserTarget,contentRange:browserProbe.headers.get("content-range")};
    }
    const probedBytes=youtubeExactProbedBytes(probeResult);
    const estimate=estimateFormatBytes(selected,info.duration);
    if(!actualBytes){actualBytes=estimate.bytes||0;actualSizeExact=estimate.exact;}
    const actualQuality=Number(selected.height)||0,requestedQuality=Number(quality)||0;
    // The probe returns the exact refreshed URL that passed signature validation.
    // Chrome receives that URL; if it expires before transfer, the Worker can
    // resolve the same video/quality again using videoId + mode + height.
    const progressiveMp4=mode==="video"&&String(selected.ext||"").toLowerCase()==="mp4";
    if(progressiveMp4&&(!probeResult?.signatureValid||requestedQuality>0&&requestedQuality!==actualQuality))
      throw new Error("MP4 dari sumber tidak lolos pemeriksaan awal untuk kualitas yang dipilih.");
    const stageExactMp4=progressiveMp4&&requestedQuality===actualQuality&&canStageExactMp4(probedBytes,requestedQuality);
    if(stageExactMp4&&bar.parentElement)bar.parentElement.dataset.exactPreparation="true";
    if(progressiveMp4&&!stageExactMp4){
      progressText.textContent="MP4 asli "+actualQuality+"p diperiksa · membuka unduhan Chrome…";
      progressMeta.textContent="Stream MP4 lolos pemeriksaan byte dan sumber. Chrome mengelola transfer; bila URL CDN kedaluwarsa, server mencoba sumber setara.";
      handoffDownloadToChrome(progressText.parentElement,transferTarget,filename,bar,progressText,progressMeta,{
        size:actualBytes,exact:actualSizeExact,reason:"MP4 dari sumber tervalidasi. Chrome mengelola transfer langsung."
      });
      remember(url,filename,mode,actualQuality||quality);
      return filename;
    }
    const maxClientBytes=convertToMp3?Math.min((Number(navigator.deviceMemory)||4)<=2?24*1024*1024:80*1024*1024,youtubeMuxMemoryBudget().maxTrack):Math.min(180*1024*1024,youtubeMuxMemoryBudget().maxTrack);
    if(convertToMp3&&actualBytes>maxClientBytes)throw new Error("Audio terlalu besar untuk konversi MP3 di perangkat ini. Pilih format sumber seperti M4A.");
    const sizeLabel=actualBytes?(actualSizeExact?"Ukuran sumber: ":"Perkiraan ukuran: ±")+formatDownloadSize(actualBytes):"Ukuran total belum diberikan provider";
    if(actualBytes>0&&actualBytes<=maxClientBytes){
      const transferStartedAt=Date.now();
      try{
        progressText.textContent="Mengunduh "+(mode==="video"?"MP4":"audio")+(actualQuality?" "+actualQuality+"p":"")+"…";
        progressMeta.textContent=sizeLabel+" · mengukur kecepatan transfer langsung.";
        const bytes=await fetchYoutubeTrack(selected,{...info,url},maxClientBytes,bar,progressText,progressMeta,"Mengunduh "+(mode==="video"?"MP4":"audio"),0,convertToMp3?65:96,Number(document.getElementById("aryDownloadSpeed")?.value)||3,probeResult);
        if(convertToMp3){
          const resultName=await convertYoutubeAudioStreamToMp3(bytes,selected.ext,{...info,url},bar,progressText,progressMeta,audioBitrate);
          await clearDownloadChunks(downloadResumePrefix(url,selected));
          remember(url,resultName,"audio",0);
          return resultName;
        }
        const finalMime=selected.ext==="webm"?"video/webm":mode==="audio"?(selected.ext==="mp3"?"audio/mpeg":"audio/mp4"):"video/mp4";
        const blob=new Blob([bytes],{type:finalMime});
        if(mode==="video"&&selected.ext==="mp4"){
          if(stageExactMp4){bar.parentElement?.classList.add("is-indeterminate");bar.parentElement?.removeAttribute("aria-valuenow");}
          progressText.textContent="Memeriksa struktur MP4…";
          progressMeta.textContent="Transfer selesai · memvalidasi file "+formatDownloadSize(blob.size)+".";
          try{
            if(stageExactMp4)await inspectExactPreparedMp4(blob,probedBytes,requestedQuality,info.duration);
            else await inspectMp4Blob(blob,info.duration,actualQuality);
          }catch(error){error.code="MEDIA_VALIDATION_FAILED";throw error;}
        }
        if(activeDownloadController?.signal.aborted)throw new Error("Unduhan dibatalkan.");
        await saveBrowserBlob(blob,filename,progressText.parentElement,"⬇ Simpan "+(mode==="video"?"MP4":"audio")+" sekarang");
        bar.style.width="100%";bar.parentElement?.classList.remove("is-indeterminate");bar.parentElement?.setAttribute("aria-valuenow","100");
        progressText.textContent=(mode==="video"?"MP4 "+(actualQuality?actualQuality+"p ":""):"Audio ")+"file siap · "+formatDownloadSize(blob.size)+" · permintaan simpan diserahkan ke Chrome.";
        finishDownloadStats(blob.size,transferStartedAt,progressMeta,(actualQuality?actualQuality+"p · ":"")+"siap disimpan");
        await clearDownloadChunks(downloadResumePrefix(url,selected));
        remember(url,filename,mode,actualQuality||quality);
        return filename;
      }catch(error){
        if(activeDownloadController?.signal.aborted)throw new Error("Unduhan dibatalkan.");
        if(stageExactMp4){error.code="EXACT_MP4_PREPARATION_FAILED";throw error;}
        if(error.code==="MEDIA_VALIDATION_FAILED"||error.code==="AUDIO_MP3_CONVERSION_FAILED"||error.code==="FFMPEG_LOAD_FAILED"||convertToMp3)throw error;
        // A rejected source is not a download. Let the caller try other real URLs.
        const reason=String(error?.message||error);
        if(/HTTP (?:403|404|410|429|5\d\d)|stream tidak tersedia|ditolak|403 Forbidden|expired/i.test(reason))throw error;
        handoffDownloadToChrome(progressText.parentElement,transferTarget,filename,bar,progressText,progressMeta,{size:actualBytes,exact:actualSizeExact,reason:"Transfer dalam halaman tidak tersedia; Chrome melanjutkan file sumber. "+reason.slice(0,110)});
        remember(url,filename,mode,actualQuality||quality);return filename;
      }
    }
    if(convertToMp3)throw new Error("Sumber tidak mengizinkan konversi MP3 dalam browser. Pilih format audio sumber atau coba video lain.");
    const reason=actualBytes>maxClientBytes?"File besar dialihkan ke Chrome agar RAM HP tidak penuh.":"Provider tidak memberikan ukuran yang cukup untuk transfer dalam halaman.";
    handoffDownloadToChrome(progressText.parentElement,transferTarget,filename,bar,progressText,progressMeta,{size:actualBytes,exact:actualSizeExact,reason});
    remember(url,filename,mode,actualQuality||quality);
    return filename;
  }
  async function refreshYoutubeProviderInfo(raw,previousInfo){
    const endpoint="/api/youtube/hybrid/info?url="+encodeURIComponent(raw);
    const response=await fetch(endpoint,{cache:"no-store",signal:downloadTimeoutSignal(12000)});
    const data=await response.json().catch(()=>({}));
    if(!response.ok||!data.providerReady||!Array.isArray(data.formats)||!data.formats.length)return null;
    const fresh=data.formats.map(item=>({...item,instance:item.instance||data.instance,provider:item.provider||data.provider}));
    const old=Array.isArray(previousInfo.formats)?previousInfo.formats:[];
    const formats=browserDedupeFormats([...fresh,...old]);
    const providers=[...(Array.isArray(data.providers)?data.providers:[]),...(Array.isArray(previousInfo.providers)?previousInfo.providers:[])];
    const uniqueProviders=[...new Map(providers.filter(item=>item?.instance).map(item=>[item.instance,item])).values()];
    return {...data,...previousInfo,providerName:"Hybrid",providerReady:true,formats,providers:uniqueProviders,diagnostics:[...(data.diagnostics||[]),...(previousInfo.diagnostics||[])].slice(0,20)};
  }
  function selectDistinctYoutubeSources(formats,maxPerSource=3,maxTotal=8){
    // A single YouTube InnerTube instance can expose several genuine streams
    // for the same resolution (H.264, VP9, AV1, different CDN signed URLs).
    // Never discard these solely because their height and instance coincide.
    // Only unique *real URLs* are attempted; each source stays bounded.
    const seen=new Set(),counts=new Map(),selected=[];
    for(const item of Array.isArray(formats)?formats:[]){
      const href=String(item?.url||"");
      if(!href||seen.has(href))continue;
      const source=[String(item.instance||item.provider||"unknown"),item.mode||"video",Number(item.height)||0,String(item.ext||"")].join("|");
      if((counts.get(source)||0)>=maxPerSource)continue;
      seen.add(href);counts.set(source,(counts.get(source)||0)+1);
      selected.push(item);
      if(selected.length>=maxTotal)break;
    }
    return selected;
  }
  async function inspectServerMp4(raw,timeout=38000,loadInfo=null){
    try{
      const data=await (loadInfo?loadInfo():postJson("/api/info",{url:raw},timeout));
      const backendReady=data.providerName==="Self-hosted yt-dlp"&&data.providerReady===true;
      if(!backendReady)return {id:"",heights:[],audioAvailable:false,backendReady:false,error:String(data.error||"Backend yt-dlp + FFmpeg belum terhubung.").slice(0,240)};
      const heights=[...new Set((Array.isArray(data.formats)?data.formats:[]).map(item=>Number(item?.height)).filter(height=>Number.isFinite(height)&&[144,180,240,360,480,720,1080,1440,2160,4320].includes(height)))].sort((a,b)=>a-b);
      const audioAvailable=data.audioAvailable===true||(Array.isArray(data.formats)&&data.formats.some(item=>item?.mode==="audio"));
      return {id:"",heights,audioAvailable,backendReady:true,backend:data.backend||"",error:heights.length||audioAvailable?"":"Backend tidak menemukan format MP4 atau audio yang dapat diproses."};
    }catch(error){
      return {id:"",heights:[],audioAvailable:false,error:String(error?.message||error||"Backend ekstraksi belum tersedia.").slice(0,240)};
    }
  }
  async function downloadSelfHostedFile(raw,mode,height,bar,progressText,progressMeta,info={},audioBitrate=192){
    const source=safeUrl(raw);
    if(!source||!platformEntryForUrl(source))throw new Error("Tautan sumber tidak valid untuk backend downloader.");
    const audio=mode==="audio";
    const bitrate=[128,192,256,320].includes(Number(audioBitrate))?Number(audioBitrate):192;
    const quality=Number(height)||720;
    // Use the backend that actually reported the available formats. YouTube
    // can also be served by the general backend; a provider name alone is ambiguous.
    const generalBackend=info.serverBackend==="self-hosted-yt-dlp-ffmpeg"||info.backend==="self-hosted-yt-dlp-ffmpeg"||
      (platformIdForUrl(source)!=="youtube"&&info.providerName==="Self-hosted yt-dlp"&&info.providerReady===true);
    if(generalBackend){
      if(audio?info.serverMp3Available!==true:!(info.serverMp4Heights||[]).includes(quality))
        throw new Error("Backend belum mengonfirmasi format yang dipilih.");
      const target=new URL("/api/download",location.origin);
      const title=String(info.outputName||info.title||"aryanzz-media").replace(/\.(?:mp4|mp3|m4a|webm|mov)$/i,"");
      target.searchParams.set("url",source.href);
      target.searchParams.set("mode",audio?"audio":"video");
      target.searchParams.set("title",title);
      target.searchParams.set(audio?"bitrate":"quality",String(audio?bitrate:quality));
      const filename=safeFilename(title+(audio?".mp3":"-"+quality+"p.mp4"));
      progressText.textContent=audio?"Membuat MP3 di backend platform…":"Membuat MP4 "+quality+"p di backend platform…";
      if(progressMeta)progressMeta.textContent="Menunggu file hasil server; transfer akan diukur setelah file tersedia.";
      await downloadStreamToBlob(target.href,0,filename,audio?"audio/mpeg":"video/mp4",mode,bar,progressText,progressMeta,bar?.parentElement?.parentElement,{
        maxBytes:(Number(navigator.deviceMemory)||2)>=4?80*1024*1024:24*1024*1024,
        timeoutMs:330000,serverPrepared:true,exactHeight:audio?0:quality,exactAudioBitrate:audio?bitrate:0,expectedDuration:info.duration
      });
      remember(source.href,filename,mode,audio?bitrate:quality);
      return filename;
    }
    const endpoint=audio?"/api/youtube/server/audio/jobs":"/api/youtube/server/mp4/jobs";
    const payload=audio?{url:source.href,bitrate}:{url:source.href,height:quality};
    const startResponse=await fetch(endpoint,{
      method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(payload),
      cache:"no-store",signal:downloadTimeoutSignal(30000)
    });
    const startData=await startResponse.json().catch(()=>({}));
    if(!startResponse.ok||!startData.id)throw new Error(startData.error||"Server Railway gagal memulai pekerjaan unduhan.");
    const statusUrl=endpoint+"/"+encodeURIComponent(startData.id);
    const deadline=Date.now()+(audio?240000:540000);
    let job=startData;
    let lastChange=Date.now(),lastPercent=-1,lastStatus="";
    while(!job.fileReady&&job.status!=="ready"&&job.status!=="failed"){
      if(activeDownloadController?.signal.aborted)throw new DOMException("Unduhan dibatalkan.","AbortError");
      if(Date.now()>=deadline)throw new Error("Proses server melewati batas waktu. Coba lagi setelah antrean kosong.");
      await new Promise(resolve=>setTimeout(resolve,1500));
      const statusResponse=await fetch(statusUrl,{cache:"no-store",signal:downloadTimeoutSignal(15000)});
      job=await statusResponse.json().catch(()=>({}));
      if(!statusResponse.ok)throw new Error(job.error||"Status pekerjaan unduhan tidak dapat diperiksa.");
      const reported=job.progress==null||job.progress===""?NaN:Number(job.progress);
      const percent=job.status!=="queued"&&Number.isFinite(reported)?Math.max(0,Math.min(98,Math.floor(reported))):null;
      if(job.status!==lastStatus||(percent!==null&&percent>lastPercent)){
        lastChange=Date.now();lastStatus=job.status;if(percent!==null)lastPercent=percent;
      }
      const track=bar?.parentElement;
      if(track&&bar){
        track.classList.toggle("is-indeterminate",percent===null);
        if(percent===null){track.removeAttribute("aria-valuenow");bar.style.width="34%";}
        else{bar.style.width=percent+"%";track.setAttribute("aria-valuenow",String(percent));}
      }
      if(progressText)progressText.textContent=job.status==="queued"?"Menunggu antrean server…":audio?"Memproses MP3 di server…":"Memproses MP4 "+quality+"p di server…";
      if(progressMeta)progressMeta.textContent=(percent===null?"Persentase belum tersedia.":"Proses server: "+percent+"%.")+" File belum siap dikirim ke Chrome."+(Date.now()-lastChange>=30000?" Belum ada kemajuan baru; kamu bisa membatalkan penantian.":"");
    }
    if(job.status==="failed")throw new Error(job.error||"Server tidak dapat membuat file dari sumber ini.");
    if(!job.fileReady&&job.status!=="ready")throw new Error("File belum siap. Coba lagi setelah proses server selesai.");
    const fileUrl=statusUrl+"/file";
    const extension=audio?"mp3":"mp4";
    const suffix=audio?"":"-"+quality+"p";
    const filename=safeFilename(String(info.outputName||info.title||"aryanzz-media").replace(/\.(?:mp4|mp3|m4a|webm|mov)$/i,"")+suffix+"."+extension);
    const container=bar?.parentElement?.parentElement;
    handoffDownloadToChrome(container,fileUrl,filename,bar,progressText,progressMeta,{
      reason:audio?"Server Railway membuat MP3 dan memeriksa tanda tangan file sebelum diunduh.":"Server Railway membuat MP4 dan memeriksa file sebelum diunduh."
    });
    remember(source.href,filename,mode,audio?bitrate:quality);
    return filename;
  }
  async function downloadServerMp4(raw,height,bar,progressText,progressMeta,info={}){
    if(!(Array.isArray(info.serverMp4Heights)&&info.serverMp4Heights.includes(Number(height))))
      throw new Error(info.serverMp4Error||"Backend belum mengonfirmasi kualitas MP4 yang dapat dibuat.");
    return await downloadSelfHostedFile(raw,"video",height,bar,progressText,progressMeta,info);
  }
  async function downloadYouTube(url,mode,quality,bar,progressText,progressMeta,info={},audioFormat="m4a",speed=3,retryState={refreshed:false,attempted:[]},audioBitrate=192){
    const mustStopExactMp3=error=>mode==="audio"&&audioFormat==="mp3"&&
      (error?.name==="AbortError"||["AUDIO_MP3_CONVERSION_FAILED","FFMPEG_LOAD_FAILED","FFMPEG_SKIPPED_LOW_MEMORY"].includes(error?.code));
    if(info.providerName==="Self-hosted yt-dlp"&&info.providerReady){
      if(mode==="audio"&&info.serverMp3Available===true)
        return await downloadSelfHostedFile(url,"audio",0,bar,progressText,progressMeta,info,audioBitrate);
      if(mode==="video"&&(info.serverMp4Heights||[]).includes(Number(quality)||720))
        return await downloadSelfHostedFile(url,"video",quality,bar,progressText,progressMeta,info,audioBitrate);
    }
    if(info.providerName!=="Hybrid"||!info.providerReady){
      if(mode==="video"&&(info.serverMp4Heights||[]).includes(Number(quality)||480))
        return await downloadServerMp4(url,Number(quality)||480,bar,progressText,progressMeta,info);
      if(mode==="audio"&&info.serverMp3Available===true)
        return await downloadSelfHostedFile(url,"audio",0,bar,progressText,progressMeta,info,audioBitrate);
      throw new Error(info.serverMp4Error||"Tidak ada stream MP4/MP3 terverifikasi yang tersedia dari sumber ini.");
    }
    const attempted=new Set(Array.isArray(retryState.attempted)?retryState.attempted:[]);
    let ffmpegUnavailable=!!retryState.ffmpegUnavailable;
    const candidateKey=item=>[item.instance||info.instance,item.mode,item.height||0,item.videoOnly?"video-only":"muxed",item.url].join("|");
    const selectProviderCandidates=(formats,maxPerHeight=2,maxTotal=3)=>
      selectDistinctYoutubeSources(formats,maxPerHeight,maxTotal);
    const all=(Array.isArray(info.formats)?info.formats:[]).filter(item=>item.mode===mode&&item.url);
    let candidates=[];
    if(mode==="audio"){
      candidates=selectProviderCandidates(all.filter(item=>item.ext===audioFormat),3,12);
      if(!candidates.length)candidates=selectProviderCandidates(all,3,12);
    }else{
      const wanted=Number(quality)||480;
      const videoFormats=youtubeRestoredMp4Formats(info).filter(item=>Number(item.height)===wanted);
      if(!videoFormats.length)return await downloadServerMp4(url,wanted,bar,progressText,progressMeta,info);
      candidates=selectProviderCandidates(youtubeCandidateQualityOrder(videoFormats,wanted)
        .sort((a,b)=>(a.videoOnly?1:0)-(b.videoOnly?1:0)),3,12);
      progressText.textContent="Memeriksa MP4 "+wanted+"p beserta audionya…";
      progressMeta.textContent="Jika video/audio terpisah, ARYANZZ mencoba menggabungkannya. File yang gagal tidak dikirim sebagai MP4.";
    }
    const seen=new Set();
    candidates=candidates.filter(item=>{
      const key=candidateKey(item);
      if(seen.has(key)||attempted.has(key))return false;
      seen.add(key);return true;
    });
    if(!candidates.length){
      if(mode==="video"&&(info.serverMp4Heights||[]).includes(Number(quality)||480))
        return await downloadServerMp4(url,Number(quality)||480,bar,progressText,progressMeta,info);
      if(mode==="audio"&&info.serverMp3Available===true)
        return await downloadSelfHostedFile(url,"audio",0,bar,progressText,progressMeta,info,audioBitrate);
      throw new Error(mode==="video"?"Provider tidak menyediakan MP4 pada kualitas yang dipilih.":"Provider tidak menyediakan audio baru yang dapat dicoba.");
    }
    const failures=[];
    for(const selected of candidates){
      if(ffmpegUnavailable&&mode==="video"&&selected.videoOnly)continue;
      const instance=selected.instance||info.instance;
      attempted.add(candidateKey(selected));
      progressText.textContent="Menguji "+(selected.provider||"provider")+" · "+(selected.height?selected.height+"p":"audio")+"…";
      progressMeta.textContent="Jika provider menolak stream (403/429), ARYANZZ otomatis beralih ke provider lain yang menyediakan format setara.";
      try{
        if(mode==="video"&&(selected.videoOnly||String(selected.ext||"").toLowerCase()!=="mp4")){
          if(ffmpegUnavailable)throw new Error("MP4 "+selected.height+"p memerlukan penggabungan video dan audio yang tidak dapat diproses di perangkat ini. Pilih kualitas progresif yang tersedia atau buka sumber resmi.");
          const audioItem=youtubeAudioForVideo(selected,info.formats);
          if(!audioItem)throw new Error("Stream ini tidak mempunyai audio yang cocok dari provider yang sama.");
          progressText.textContent="Menggabungkan video "+selected.height+"p dengan audio…";
          return await muxYoutubeMp4(selected,audioItem,{...info,url},bar,progressText,progressMeta,speed);
        }
        return await downloadYoutubeProgressiveCandidate(url,mode,selected,info,bar,progressText,progressMeta,quality,audioFormat,audioBitrate);
      }catch(error){
        if(activeDownloadController?.signal.aborted)throw new Error("Unduhan dibatalkan.");
        if(error?.code==="EXACT_MP4_PREPARATION_FAILED"||mustStopExactMp3(error))throw error;
        if(error?.code==="FFMPEG_LOAD_FAILED"||error?.code==="FFMPEG_SKIPPED_LOW_MEMORY"){ffmpegUnavailable=true;retryState.ffmpegUnavailable=true;const engineStatus=progressMeta?.parentElement?.querySelector(".youtube-engine-status");if(engineStatus){engineStatus.hidden=true;engineStatus.style.display="none";engineStatus.textContent="";}}
        const reason=String(error.message||error).slice(0,180);
        failures.push((selected.provider||"provider")+" "+(instance||"")+(error?.code?" ["+error.code+"]":"")+": "+reason);
        if(mode==="video"&&/memori|RAM|terlalu besar|out of memory|allocation failed/i.test(reason)){
          progressText.textContent="Kualitas "+selected.height+"p terlalu berat untuk perangkat ini.";
          progressMeta.textContent="Resolusi tidak diturunkan diam-diam. Jika perangkat tidak mampu memproses 2K/4K/8K, pilih kualitas lebih rendah secara manual.";
        }
      }
    }
    if(mode==="video"){
      progressText.textContent="Stream browser belum berhasil · mencoba mesin MP4 tambahan…";
      try{return await downloadServerMp4(url,Number(quality)||480,bar,progressText,progressMeta,info);}
      catch(error){failures.push("MP4 tambahan: "+String(error?.message||error).slice(0,180));}
    }
    const retryable=failures.some(item=>/HTTP (?:403|404|410|429|5\d\d)|koneksi browser|provider juga menolak|network|failed to fetch|ditolak|stream tidak tersedia|expired|signature/i.test(item));
    if(!retryState.refreshed&&retryable){
      progressText.textContent="Provider menolak stream · memperbarui daftar sumber…";
      progressMeta.textContent="ARYANZZ meminta ulang alamat stream agar tautan kedaluwarsa atau instance yang baru pulih bisa dicoba.";
      try{
        const refreshed=await refreshYoutubeProviderInfo(url,info);
        if(refreshed){
          const hasNew=(refreshed.formats||[]).some(item=>item.mode===mode&&item.url&&!attempted.has(candidateKey(item)));
          if(hasNew)return await downloadYouTube(url,mode,quality,bar,progressText,progressMeta,refreshed,audioFormat,speed,{refreshed:true,attempted:[...attempted],ffmpegUnavailable},audioBitrate);
        }
      }catch(error){
        if(mustStopExactMp3(error))throw error;
        failures.push("Pembaruan provider: "+String(error.message||error).slice(0,140));
      }
    }
    if(mode==="audio"&&!retryState.publicFallback){
      progressText.textContent="Provider audio menolak stream · mencoba alternatif publik…";
      progressMeta.textContent="ARYANZZ mencoba sumber publik kedua tanpa server pribadi atau layanan berbayar.";
      try{
        const publicInfo={...(await postJson("/api/info",{url})),outputName:info.outputName};
        if(publicInfo.providerName==="Public API"&&publicInfo.providerReady){
          const target=Number(quality)||0;
          if(mode==="video"&&target>0&&!(publicInfo.formats||[]).some(item=>item.mode==="video"&&item.downloadUrl&&Number(item.height)===target)){
            failures.push("Provider alternatif tidak menawarkan resolusi "+target+"p.");
          }else{
            progressText.textContent="Sumber alternatif dengan kualitas setara tersedia · menyiapkan tautan unduh…";
            return await downloadFile(url,mode,quality,bar,progressText,publicInfo,audioFormat,progressMeta,audioBitrate);
          }
        }
      }catch(error){
        if(mustStopExactMp3(error))throw error;
        failures.push("Provider publik alternatif: "+String(error.message||error).slice(0,150));
      }
    }
    if(mode==="audio"&&info.serverMp3Available===true)
      return await downloadSelfHostedFile(url,"audio",0,bar,progressText,progressMeta,info,audioBitrate);
    throw new Error((mode==="video"?"Belum berhasil menyiapkan MP4 "+(Number(quality)||480)+"p. ":"Sumber audio belum tersedia. ")+(failures.slice(0,2).join(" | ")||"Provider menolak stream.")+(mode==="video"?" Pilih kualitas MP4 lain yang tersedia atau buka video di YouTube.":" Coba format audio sumber lain atau buka sumber resmi."));
  }
  async function downloadFile(url, mode, quality, bar, progressText, info={}) {
    if(info.providerName!=="Hybrid"||!info.providerReady)throw new Error("Tidak ada stream gratis yang tersedia dari instance komunitas saat ini.");
    const all=(Array.isArray(info.formats)?info.formats:[]).filter(item=>item.mode===mode&&item.url);
    let candidates=[];
    if(mode==="audio"){
      candidates=all.filter(item=>item.ext===audioFormat);
      if(!candidates.length)candidates=all;
    }else{
      const wanted=Number(quality)||480;
      const videoMp4=all.filter(item=>item.ext==="mp4"&&Number(item.height)>0);
      const progressive=videoMp4.filter(item=>!item.videoOnly);
      const adaptive=videoMp4.filter(item=>item.videoOnly);
      const orderByRequestedQuality=formats=>{
        const below=formats.filter(item=>Number(item.height)<=wanted).sort((a,b)=>Number(b.height)-Number(a.height)||Number(b.bitrate)-Number(a.bitrate));
        const above=formats.filter(item=>Number(item.height)>wanted).sort((a,b)=>Number(a.height)-Number(b.height)||Number(b.bitrate)-Number(a.bitrate));
        return [...below,...above];
      };
      const exactProgressive=progressive.filter(item=>Number(item.height)===wanted).sort((a,b)=>Number(b.bitrate)-Number(a.bitrate));
      const exactAdaptive=adaptive.filter(item=>Number(item.height)===wanted).sort((a,b)=>Number(b.bitrate)-Number(a.bitrate));
      const progressiveFallback=orderByRequestedQuality(progressive.filter(item=>Number(item.height)!==wanted));
      const adaptiveFallback=orderByRequestedQuality(adaptive.filter(item=>Number(item.height)!==wanted));
      const seen=new Set();
      candidates=[...exactProgressive,...exactAdaptive,...progressiveFallback,...adaptiveFallback].filter(item=>{
        const key=[item.instance,item.height,item.videoOnly,item.url].join("|");if(seen.has(key))return false;seen.add(key);return true;
      });
      if(candidates[0]?.videoOnly){
        progressText.textContent="Kualitas "+wanted+"p · menyiapkan satu MP4 otomatis.";
        progressMeta.textContent="Jika memori perangkat tidak cukup, ARYANZZ mencoba MP4 langsung pada kualitas lebih rendah yang tersedia.";
      }else{
        const best=Number(candidates[0]?.height)||0;
        progressText.textContent="Mode MP4 langsung · "+(best?best+"p":"kualitas sumber")+" diprioritaskan.";
        progressMeta.textContent="Target: 1 file MP4 · Chrome mengelola unduhan tanpa merakit file di memori.";
      }
    }
    if(!candidates.length)throw new Error("Provider tidak menyediakan format "+(mode==="video"?"MP4":"audio")+" yang dapat diunduh.");
    const failures=[];
    for(const selected of candidates){
      const instance=selected.instance||info.instance;
      try{
        if(mode==="video"&&selected.videoOnly){
          const audios=(info.formats||[]).filter(item=>item.mode==="audio"&&item.ext==="m4a"&&(!instance||!item.instance||item.instance===instance)).sort((a,b)=>Number(b.bitrate)-Number(a.bitrate));
          const audioItem=audios[0];
          if(!audioItem)throw new Error("Komponen media tidak lengkap pada provider ini.");
          return await muxYoutubeMp4(selected,audioItem,{...info,url},bar,progressText,progressMeta,speed);
        }
        return await downloadYoutubeProgressiveCandidate(url,mode,selected,info,bar,progressText,progressMeta,quality,audioFormat,audioBitrate);
      }catch(error){
        if(activeDownloadController?.signal.aborted)throw new Error("Unduhan dibatalkan.");
        const reason=String(error.message||error).slice(0,180);
        failures.push((selected.provider||"provider")+" "+(instance||"")+(error?.code?" ["+error.code+"]":"")+": "+reason);
        if(mode==="video"&&/memori|RAM|terlalu besar|out of memory|allocation failed/i.test(reason)){
          const next=candidates.find(item=>item!==selected&&Number(item.height)<Number(selected.height));
          progressText.textContent="Kualitas "+selected.height+"p terlalu berat · mencoba "+(next?next.height+"p":"kualitas MP4 yang lebih ringan")+"…";
          progressMeta.textContent="Data yang sudah tersimpan tetap dipertahankan. Mode "+({1:"Speed",3:"Max Speed",5:"Mega Speed"}[Number(speed)]||"Max Speed")+" aktif untuk pengambilan potongan berikutnya.";
        }
      }
    }
    throw new Error("Semua jalur "+(mode==="video"?"MP4":"audio")+" yang tersedia gagal. "+(failures.slice(0,3).join(" | ")||"Coba kualitas lain atau ulangi nanti."));
  }
function socialNetworkPlan(selected=0){
    const connection=navigator.connection||navigator.mozConnection||navigator.webkitConnection||null;
    const type=String(connection?.type||"").toLowerCase();
    const effective=String(connection?.effectiveType||"").toLowerCase();
    const downlink=Number(connection?.downlink)||0;
    const saveData=!!connection?.saveData;
    let automatic=3;
    if(saveData||effective==="slow-2g"||effective==="2g"||(downlink>0&&downlink<1.5))automatic=1;
    else if(type==="wifi")automatic=downlink>=15?5:downlink>=8?4:downlink>=4?3:2;
    else if(type==="cellular")automatic=downlink>=15?4:downlink>=8?3:downlink>=3?2:1;
    else if(effective==="4g")automatic=4;
    else if(effective==="3g")automatic=2;
    const requestedLanes=Number(selected)>=1&&Number(selected)<=5?Number(selected):automatic;
    const lanes=Math.max(1,Math.min(requestedLanes,automatic));
    const label=type==="wifi"?"Wi-Fi":type==="cellular"?"Data seluler":effective?("Jaringan "+effective.toUpperCase()):"Jaringan otomatis";
    return {lanes,requestedLanes,label,downlink,saveData,automatic};
  }
  function socialEta(seconds){return formatDownloadEta(seconds);}
  async function downloadStreamToBlob(downloadUrl,expectedSize,filename,mime,mode,bar,progressText,progressMeta,container,options={}){
    const maxBytes=Number(options.maxBytes)||180*1024*1024,requireSignature=!!options.requireSignature;
    if(options.exactHeight&&bar.parentElement)bar.parentElement.dataset.exactPreparation="true";
    const response=await fetch(downloadUrl,{method:"GET",cache:"no-store",credentials:"same-origin",signal:downloadTimeoutSignal(options.timeoutMs||15*60*1000)});
    if(!response.ok)throw new Error("Unduhan gagal (HTTP "+response.status+").");
    const responseMime=String(response.headers.get("content-type")||"").split(";")[0].trim().toLowerCase();
    if(requireSignature&&response.headers.get("x-aryanzz-media-validation")!=="signature-ok"){
      const error=new Error("File tidak lolos validasi tanda tangan media ARYANZZ.");error.code="MEDIA_VALIDATION_FAILED";throw error;
    }
    if(requireSignature){
      try{browserMediaContentType(response,mode)}catch(error){error.code="MEDIA_VALIDATION_FAILED";throw error;}
    }else if(/^(?:text\/|application\/(?:json|xml)|application\/x-mpegurl)/i.test(responseMime)){
      const error=new Error("Sumber mengirim halaman atau data teks, bukan file media.");error.code="MEDIA_VALIDATION_FAILED";throw error;
    }
    const headerTotal=Number(response.headers.get("content-length")||0),total=headerTotal||Number(expectedSize)||0;
    const invalidFile=message=>Object.assign(new Error(message),{code:"MEDIA_VALIDATION_FAILED"});
    if(options.serverPrepared){
      const correctMime=mode==="audio"?responseMime==="audio/mpeg":responseMime==="video/mp4";
      if(!correctMime||!Number.isSafeInteger(headerTotal)||headerTotal<=0){
        await response.body?.cancel().catch(()=>{});
        throw invalidFile("Backend tidak mengirim file media utuh dengan ukuran dan format yang valid.");
      }
    }
    const expectedExactSize=options.serverPrepared?headerTotal:expectedSize;
    const checkedSize=options.exactHeight||options.verifyExpectedSize===true?Number(expectedExactSize)||0:0;
    if(response.status!==200||response.headers.has("content-range")||
      (checkedSize>0&&headerTotal>0&&headerTotal!==checkedSize)){
      await response.body?.cancel().catch(()=>{});
      throw invalidFile("Sumber tidak mengirim file utuh dengan ukuran yang diperiksa.");
    }
    const verifyTotal=headerTotal>0||checkedSize>0;
    const tooLarge=()=>{const error=new Error("File melewati batas buffer aman "+formatDownloadSize(maxBytes)+"; transfer diteruskan ke Chrome agar RAM perangkat tidak penuh.");error.code="DOWNLOAD_STREAM_TOO_LARGE";return error;};
    if(total>maxBytes){await response.body?.cancel().catch(()=>{});throw tooLarge();}
    const startedAt=Date.now(),reader=response.body?.getReader();
    let received=0,lastUi=0,blob;
    if(!reader){
      blob=await response.blob();received=blob.size;
      if(received>maxBytes)throw tooLarge();
      if(verifyTotal&&received!==total)throw invalidFile("File terpotong: "+formatDownloadSize(received)+" dari "+formatDownloadSize(total)+".");
    }else{
      const chunks=[];
      try{
        while(true){
          const part=await readBrowserChunk(reader,90000);if(part.done)break;
          received+=part.value.byteLength;
          if(received>maxBytes){await reader.cancel().catch(()=>{});throw tooLarge();}
          chunks.push(part.value);
          const now=Date.now();
          if(now-lastUi>120||(total&&received>=total)){
            lastUi=now;
            updateDownloadProgress(bar,progressText,progressMeta,{stage:"Mengunduh "+(mode==="audio"?"audio":"video"),received,total,startedAt,target:"1 file "+String((filename.split(".").pop()||"media")).toUpperCase()});
          }
        }
      }catch(error){
        await reader.cancel().catch(()=>{});
        if(!activeDownloadController?.signal.aborted&&verifyTotal&&received>0&&received<total&&error.code!=="DOWNLOAD_STREAM_TOO_LARGE")
          throw invalidFile("Transfer terputus: "+formatDownloadSize(received)+" dari "+formatDownloadSize(total)+".");
        throw error;
      }
      if(!received)throw new Error("Sumber mengirim file kosong.");
      if(verifyTotal&&received!==total)throw invalidFile("File terpotong: "+formatDownloadSize(received)+" dari "+formatDownloadSize(total)+".");
      const finalMime=mime&&mime!=="application/octet-stream"?mime:responseMime||mime||"application/octet-stream";
      blob=new Blob(chunks,{type:finalMime});
    }
    if(!blob||!blob.size)throw new Error("File hasil unduhan kosong.");
    const finalMime=String((blob.type&&blob.type!=="application/octet-stream"?blob.type:mime||responseMime)||"").toLowerCase();
    if(options.exactHeight||mode==="video"&&["video/mp4","video/quicktime"].includes(finalMime)){
      if(options.exactHeight){bar.parentElement?.classList.add("is-indeterminate");bar.parentElement?.removeAttribute("aria-valuenow");}
      progressText.textContent="Memeriksa struktur video…";
      if(progressMeta)progressMeta.textContent="Transfer selesai · memvalidasi file "+formatDownloadSize(blob.size)+".";
      try{
        if(options.exactHeight)await inspectExactPreparedMp4(blob,expectedExactSize,options.exactHeight,options.expectedDuration);
        else await inspectMp4Blob(blob);
      }catch(error){error.code="MEDIA_VALIDATION_FAILED";throw error;}
    }
    if(options.exactAudioBitrate){
      progressText.textContent="Memeriksa seluruh frame dan bitrate MP3…";
      try{
        const proofUrl=new URL("/exact-mp3-output.mjs",location.origin);
        const build=String(document.querySelector('meta[name="aryanzz-build-id"]')?.content||"");
        if(!/^\d+\.\d+\.\d+(?:-preview\.[a-f0-9]{8})?$/.test(build))throw new Error("Versi pemeriksa MP3 tidak dapat dipastikan.");
        proofUrl.searchParams.set("v",build);
        const {verifyExactMp3Output}=await import(proofUrl.href);
        verifyExactMp3Output(new Uint8Array(await blob.arrayBuffer()),{bitrate:options.exactAudioBitrate,maxBytes});
      }catch(error){error.code="MEDIA_VALIDATION_FAILED";throw error;}
    }
    if(activeDownloadController?.signal.aborted)throw new Error("Unduhan dibatalkan.");
    await saveBrowserBlob(blob,filename,container,mode==="audio"?"⬇ Simpan audio sekarang":"⬇ Simpan video sekarang");
    bar.style.width="100%";bar.parentElement?.classList.remove("is-indeterminate");bar.parentElement?.setAttribute("aria-valuenow","100");
    progressText.textContent=(mode==="audio"?"Audio ":"Video ")+"siap · permintaan simpan diserahkan ke Chrome.";
    finishDownloadStats(blob.size,startedAt,progressMeta,"siap disimpan");
    return blob;
  }
  function handoffDownloadToChrome(container,href,filename,bar,progressText,progressMeta,options={}){
    addReadyDownloadLink(container,href,filename,options.label||"⬇ Unduh file sekarang");
    const track=bar?.parentElement;track?.classList.remove("is-indeterminate");
    if(bar)bar.style.width="0%";
    if(track){track.removeAttribute("aria-valuenow");track.hidden=true;}
    progressText.dataset.downloadHandoff="native";
    const videoResult=progressText.closest?.("[data-download-result-mode]")?.dataset.downloadResultMode==="video";
    progressText.textContent=videoResult?"Diserahkan ke Chrome":"Diserahkan ke Chrome · "+filename;
    const size=Number(options.size)||0;
    const sizeLabel=size?(options.exact===false?"Perkiraan ukuran: ±":"Ukuran file terdeteksi: ")+formatDownloadSize(size)+" · ":"Ukuran total belum diberikan provider · ";
    progressMeta.textContent=videoResult?"Cek Unduhan Chrome. Kalau belum muncul, ketuk tombol unduh di bawah.":sizeLabel+(options.reason||"Chrome menangani transfer langsung agar memori perangkat tetap aman.")+" ARYANZZ tidak dapat melihat progres atau memastikan file tersimpan. Cek daftar Unduhan Chrome.";
  }
  async function downloadSocialRanges(downloadUrl,size,filename,mime,mode,lanes,bar,progressText,progressMeta,container){
    const chunkSize=8*1024*1024,count=Math.ceil(size/chunkSize),parts=new Array(count),controllers=new Set();
    let nextIndex=0,received=0,failure=null,lastUi=0;
    const startedAt=Date.now();
    const update=()=>{
      const stats=sampleDownloadRate(progressMeta,received,startedAt),pct=Math.min(99,Math.floor(received/size*100));
      bar.style.width=pct+"%";bar.parentElement?.classList.remove("is-indeterminate");bar.parentElement?.setAttribute("aria-valuenow",String(pct));
      progressText.textContent="Mengunduh "+(mode==="audio"?"audio":"video")+" · "+pct+"%";
      if(progressMeta)progressMeta.textContent="Terunduh "+formatDownloadSize(received)+" / "+formatDownloadSize(size)+" · "+formatDownloadRate(stats.rate)+" · sisa "+socialEta((size-received)/Math.max(1,stats.rate))+" · "+lanes+" jalur";
    };
    const worker=async()=>{
      while(!failure){
        const index=nextIndex++;if(index>=count)return;
        const start=index*chunkSize,end=Math.min(size-1,start+chunkSize-1),expected=end-start+1;
        const controller=new AbortController(),parent=activeDownloadController?.signal;
        controllers.add(controller);
        const abortParent=()=>controller.abort(parent?.reason);
        if(parent?.aborted)abortParent();else parent?.addEventListener("abort",abortParent,{once:true});
        const timer=setTimeout(()=>controller.abort(new Error("Waktu unduhan potongan habis.")),15*60*1000);
        try{
          const response=await fetch(downloadUrl,{method:"GET",headers:{Range:"bytes="+start+"-"+end},cache:"no-store",credentials:"same-origin",signal:controller.signal});
          if(response.status!==206){if(response.body)await response.body.cancel().catch(()=>{});throw new Error("Provider tidak mendukung rentang paralel (HTTP "+response.status+").");}
          if(response.headers.get("x-aryanzz-media-validation")!=="signature-ok")throw new Error("Potongan media tidak lolos validasi ARYANZZ.");
          browserMediaContentType(response,mode);
          const range=String(response.headers.get("content-range")||"").match(/^bytes\s+(\d+)-(\d+)\/(\d+)$/i);
          if(!range||Number(range[1])!==start||Number(range[2])!==end||Number(range[3])!==size)throw new Error("Provider/CDN mengirim rentang byte yang tidak sesuai; jalur paralel dihentikan.");
          const reader=response.body?.getReader();if(!reader)throw new Error("Stream potongan tidak tersedia.");
          const local=[];let localBytes=0;
          try{
            while(true){
              const part=await readBrowserChunk(reader,90000);if(part.done)break;
              local.push(part.value);localBytes+=part.value.byteLength;received+=part.value.byteLength;
              const now=Date.now();if(now-lastUi>120||received===size){lastUi=now;update();}
              if(localBytes>expected)throw new Error("Potongan melebihi rentang byte yang diminta.");
            }
          }catch(error){await reader.cancel().catch(()=>{});throw error;}
          if(localBytes!==expected)throw new Error("Potongan tidak lengkap: "+localBytes+" dari "+expected+" byte.");
          parts[index]=new Blob(local,{type:mime});
        }catch(error){
          failure=error;for(const active of controllers)if(active!==controller)active.abort();
          throw error;
        }finally{
          clearTimeout(timer);parent?.removeEventListener("abort",abortParent);controllers.delete(controller);
        }
      }
    };
    try{
      await Promise.all(Array.from({length:Math.min(lanes,count)},()=>worker()));
      if(received!==size||parts.some(part=>!part))throw new Error("Ukuran akhir hasil unduhan tidak lengkap.");
      const blob=new Blob(parts,{type:mime});
      if(blob.size!==size)throw new Error("Ukuran file akhir tidak cocok dengan ukuran sumber.");
      if(mode==="video"&&["video/mp4","video/quicktime"].includes(mime)){
        progressText.textContent="Memeriksa struktur video…";
        if(progressMeta)progressMeta.textContent="Memvalidasi struktur MP4 setelah semua potongan selesai.";
        try{await inspectMp4Blob(blob);}catch(error){error.code="MEDIA_VALIDATION_FAILED";throw error;}
      }
      await saveBrowserBlob(blob,filename,container,mode==="audio"?"⬇ Simpan audio sekarang":"⬇ Simpan video sekarang");
      bar.style.width="100%";bar.parentElement?.classList.remove("is-indeterminate");bar.parentElement?.setAttribute("aria-valuenow","100");
      progressText.textContent=(mode==="audio"?"Audio ":"Video ")+"siap · permintaan simpan diserahkan ke Chrome.";
      if(progressMeta)finishDownloadStats(size,startedAt,progressMeta,lanes+" jalur paralel");
      return blob;
    }catch(error){for(const controller of controllers)controller.abort();throw error;}
  }
    function providerAudioForVideo(videoItem,formats){
      const compatible=videoItem.ext==="webm"?["webm","opus","ogg"]:["m4a","aac","mp3"];
      return (formats||[]).filter(item=>item?.mode==="audio"&&item?.downloadUrl&&compatible.includes(String(item.ext||"").toLowerCase())&&(!videoItem.instance||!item.instance||item.instance===videoItem.instance)).sort((a,b)=>(Number(b.bitrate)||0)-(Number(a.bitrate)||0))[0]||null;
    }
    async function muxSocialVideo(videoItem,info,bar,progressText,progressMeta,quality){
      const audioItem=providerAudioForVideo(videoItem,info.formats);
      if(!audioItem)throw new Error("Provider memisahkan video "+videoItem.height+"p dari audio, tetapi tidak memberikan audio yang kompatibel.");
      const budget=youtubeMuxMemoryBudget(),transferStartedAt=Date.now();
      const probeTrack=async(item,label,mode)=>{
        const target=safeUrl(item.downloadUrl);
        if(!target||target.origin!==location.origin||target.pathname!=="/api/social-file")throw new Error("URL "+label+" tidak melewati proxy media ARYANZZ.");
        const probeUrl=new URL(target.href);probeUrl.searchParams.set("probe","1");
        const probeResponse=await fetch(probeUrl.href,{cache:"no-store",credentials:"same-origin",signal:downloadTimeoutSignal(20000)});
        const check=await probeResponse.json().catch(()=>({}));
        if(!probeResponse.ok||check.valid!==true)throw new Error(String(check.error||"Pemeriksaan "+label+" gagal (HTTP "+probeResponse.status+").").slice(0,180));
        const expected=Number(check.bytes)||Number(item.filesize)||0;
        if(expected>budget.maxTrack)throw new Error(label+" berukuran "+formatDownloadSize(expected)+" dan melewati batas aman memori perangkat.");
        return {target,expected,mode};
      };
      const [videoSource,audioSource]=await Promise.all([probeTrack(videoItem,"video","video"),probeTrack(audioItem,"audio","audio")]);
      const expectedTotal=videoSource.expected>0&&audioSource.expected>0?videoSource.expected+audioSource.expected:0;
      if(expectedTotal>budget.maxCombined)throw new Error("Gabungan media "+formatDownloadSize(expectedTotal)+" melewati batas aman memori HP.");
      let totalReceived=0;
      const readTrack=async(source,label)=>{
        const response=await fetch(source.target.href,{cache:"no-store",credentials:"same-origin",signal:downloadTimeoutSignal(120000)});
        if(!response.ok)throw new Error("Unduhan "+label+" gagal (HTTP "+response.status+").");
        if(response.headers.get("x-aryanzz-media-validation")!=="signature-ok")throw new Error("Track "+label+" tidak lolos validasi media ARYANZZ.");
        browserMediaContentType(response,source.mode);
        const headerTotal=Number(response.headers.get("content-length")||0),expected=headerTotal||source.expected;
        if(expected>budget.maxTrack)throw new Error(label+" berukuran "+formatDownloadSize(expected)+" dan melewati batas aman memori perangkat.");
        const reader=response.body?.getReader();
        if(!reader){
          const bytes=new Uint8Array(await response.arrayBuffer());
          if(!bytes.byteLength||bytes.byteLength>budget.maxTrack)throw new Error(label+" kosong atau melewati batas aman memori.");
          if(source.expected&&bytes.byteLength<source.expected)throw new Error(label+" terpotong: "+formatDownloadSize(bytes.byteLength)+" dari "+formatDownloadSize(source.expected)+".");
          totalReceived+=bytes.byteLength;
          updateDownloadProgress(bar,progressText,progressMeta,{stage:"Mengunduh video + audio",received:totalReceived,total:expectedTotal,startedAt:transferStartedAt,base:0,span:65,target:"1 file MP4"});
          return bytes;
        }
        const chunks=[];let received=0,lastUi=0;
        try{
          while(true){
            const part=await readBrowserChunk(reader,90000);if(part.done)break;
            received+=part.value.byteLength;totalReceived+=part.value.byteLength;
            if(received>budget.maxTrack||totalReceived>budget.maxCombined)throw new Error(label+" melewati batas aman memori perangkat.");
            if(expected&&received>expected)throw new Error(label+" melebihi ukuran sumber yang dilaporkan.");
            chunks.push(part.value);
            const now=Date.now();
            if(now-lastUi>120){lastUi=now;updateDownloadProgress(bar,progressText,progressMeta,{stage:"Mengunduh video + audio",received:totalReceived,total:expectedTotal,startedAt:transferStartedAt,base:0,span:65,target:"1 file MP4"});}
          }
        }catch(error){await reader.cancel().catch(()=>{});throw error;}
        if(!received)throw new Error(label+" kosong.");
        if(headerTotal&&received!==headerTotal)throw new Error(label+" terpotong: "+formatDownloadSize(received)+" dari "+formatDownloadSize(headerTotal)+".");
        if(source.expected&&received<source.expected)throw new Error(label+" terpotong: "+formatDownloadSize(received)+" dari "+formatDownloadSize(source.expected)+".");
        const bytes=new Uint8Array(received);let offset=0;
        for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
        return bytes;
      };
      let ffmpeg=null,videoBytes=null,audioBytes=null;
      const outputExt=String(videoItem.ext||"mp4").toLowerCase()==="webm"?"webm":"mp4";
      const inputVideo="aryanzz-social-video."+outputExt,inputAudio="aryanzz-social-audio."+String(audioItem.ext||"m4a"),output="aryanzz-social-output."+outputExt;
      try{
        progressText.textContent="Memeriksa ukuran video dan audio…";
        progressMeta.textContent=expectedTotal?"Ukuran sumber: video "+formatDownloadSize(videoSource.expected)+" + audio "+formatDownloadSize(audioSource.expected)+" = "+formatDownloadSize(expectedTotal)+".":"Ukuran total belum diberikan kedua stream; byte terunduh dan kecepatan tetap ditampilkan.";
        [videoBytes,audioBytes]=await Promise.all([readTrack(videoSource,"video"),readTrack(audioSource,"audio")]);
        const actualVideoSize=videoBytes.byteLength,actualAudioSize=audioBytes.byteLength;
        const transferElapsed=Math.max(.25,(Date.now()-transferStartedAt)/1000),transferRate=totalReceived/transferElapsed;
        if(actualVideoSize+actualAudioSize>budget.maxCombined)throw new Error("Gabungan media "+formatDownloadSize(actualVideoSize+actualAudioSize)+" melewati batas aman memori HP.");
        ffmpeg=await loadBrowserFfmpeg(progressText,progressMeta,bar,"Video "+formatDownloadSize(actualVideoSize)+" + audio "+formatDownloadSize(actualAudioSize));
        await ffmpeg.writeFile(inputVideo,videoBytes);
        await ffmpeg.writeFile(inputAudio,audioBytes);
        videoBytes=null;audioBytes=null;
        progressText.textContent="Menyatukan video dan audio tanpa mengubah resolusi…";
        progressMeta.textContent="Transfer video + audio selesai · "+formatDownloadRate(transferRate)+" rata-rata · merakit satu file "+outputExt.toUpperCase()+".";
        let code=await ffmpeg.exec(["-i",inputVideo,"-i",inputAudio,"-map","0:v:0","-map","1:a:0","-c","copy",...(outputExt==="mp4"?["-movflags","+faststart"]:[]),"-shortest",output],300000);
        if(code!==0&&outputExt==="mp4"){
          try{await ffmpeg.deleteFile(output)}catch{}
          code=await ffmpeg.exec(["-i",inputVideo,"-i",inputAudio,"-map","0:v:0","-map","1:a:0","-c:v","copy","-c:a","aac","-b:a","192k","-movflags","+faststart","-shortest",output],300000);
        }
        if(code!==0)throw new Error("FFmpeg tidak dapat menggabungkan track media (kode "+code+").");
        const result=await ffmpeg.readFile(output);
        if(!result||result.length<1024)throw new Error("Hasil gabungan media kosong atau tidak lengkap.");
        const blob=new Blob([result],{type:outputExt==="webm"?"video/webm":"video/mp4"});
        const filename=safeFilename((info.outputName||info.title||"aryanzz-media").replace(/\.(?:mp4|mp3|m4a|webm|mov)$/i,"")+"."+outputExt);
        await saveBrowserBlob(blob,filename,progressText.parentElement,"⬇ Unduh "+outputExt.toUpperCase()+" sekarang");
        bar.style.width="100%";bar.parentElement?.classList.remove("is-indeterminate");bar.parentElement?.setAttribute("aria-valuenow","100");
        progressText.textContent=outputExt.toUpperCase()+" "+(Number(videoItem.height)||quality||"asli")+"p siap ✓";
        progressMeta.textContent="Ukuran akhir "+formatDownloadSize(blob.size)+" · rata-rata transfer "+formatDownloadRate(transferRate)+" · video "+formatDownloadSize(actualVideoSize)+" + audio "+formatDownloadSize(actualAudioSize)+" · Resolusi video sumber tetap "+(Number(videoItem.height)||"asli")+"p.";
        remember(info.url||"",filename,"video",Number(videoItem.height)||quality);
        return filename;
      }finally{
        videoBytes=null;audioBytes=null;
        if(ffmpeg)for(const name of [inputVideo,inputAudio,output])try{await ffmpeg.deleteFile(name)}catch{}
      }
    }
  async function readSocialMp3Input(url,size,bar,progressText,progressMeta){
    const lowMemory=(Number(navigator.deviceMemory)||4)<=2;
    const limit=lowMemory?24*1024*1024:80*1024*1024;
    if(size>limit)throw new Error("Audio terlalu besar untuk dikonversi ke MP3 di HP ini. Pilih format sumber.");
    const response=await fetch(url.href,{cache:"no-store",credentials:"same-origin",signal:downloadTimeoutSignal(90000)});
    if(!response.ok)throw new Error("File audio asli tidak bisa diambil (HTTP "+response.status+").");
    const invalidAudio=message=>Object.assign(new Error(message),{code:"MEDIA_VALIDATION_FAILED"});
    const headerSize=Number(response.headers.get("content-length"))||0;
    if(response.status!==200||response.headers.has("content-range")||(size>0&&headerSize>0&&size!==headerSize)){
      await response.body?.cancel().catch(()=>{});
      throw invalidAudio("Sumber tidak mengirim file audio utuh.");
    }
    const expected=size||headerSize;
    const contentType=String(response.headers.get("content-type")||"").toLowerCase();
    if(contentType.includes("text/html")||contentType.includes("application/json")||contentType.includes("text/plain"))
      throw new Error("Sumber mengembalikan halaman atau respons JSON, bukan audio.");
    const reader=response.body?.getReader();
    if(!reader)throw new Error("Browser ini tidak mendukung transfer audio aman untuk konversi MP3.");
    const chunks=[];let total=0;const startedAt=Date.now();
    try{
      while(true){
        if(activeDownloadController?.signal.aborted)throw new Error("Unduhan dibatalkan.");
        const part=await reader.read();
        if(part.done)break;
        total+=part.value.byteLength;
        if(total>limit)throw new Error("Audio melewati batas memori untuk konversi MP3.");
        chunks.push(part.value);
        updateDownloadProgress(bar,progressText,progressMeta,{stage:"Mengunduh audio asli",received:total,total:expected,startedAt,base:0,span:65,target:"MP3"});
      }
    }catch(error){
      try{await reader.cancel();}catch{}
      if(!activeDownloadController?.signal.aborted&&expected>0&&total>0&&total<expected&&error instanceof TypeError)
        throw invalidAudio("Transfer audio terputus sebelum file selesai.");
      throw error;
    }
    if(expected>0&&total!==expected)throw invalidAudio("Audio dari sumber terpotong.");
    if(!total)throw new Error("Stream audio kosong.");
    const input=new Uint8Array(total);let offset=0;
    for(const chunk of chunks){input.set(chunk,offset);offset+=chunk.byteLength;}
    return input;
  }
    async function downloadFile(url, mode, quality, bar, progressText, info={}, requestedAudioFormat="mp3",progressMeta=null,audioBitrate=192) {
      if(info.providerName==="Self-hosted yt-dlp"&&info.providerReady)
        return await downloadSelfHostedFile(url,mode,quality,bar,progressText,progressMeta,info,audioBitrate);
      const hasSocialDownloadFormats=Array.isArray(info.formats)&&info.formats.some(item=>item?.downloadUrl);
      if(hasSocialDownloadFormats){
        const formats=Array.isArray(info.formats)?info.formats:[];
        const all=mode==="video"
          ?formats.filter(item=>item.mode==="video"&&item.downloadUrl&&["mp4","m4v","webm"].includes(String(item.ext||"").toLowerCase())&&(!item.videoOnly||providerAudioForVideo(item,formats)))
          :formats.filter(item=>item.mode===mode&&item.downloadUrl);
        let orderedCandidates=[];
        if(mode==="audio"){
          orderedCandidates=[...all.filter(item=>item.ext===requestedAudioFormat),...all.filter(item=>item.ext!==requestedAudioFormat)];
        }else{
          const wanted=Number(quality)||0;
          const eligible=wanted>0?all.filter(item=>Number(item.height)===wanted):all;
          if(wanted>0&&!eligible.length)
            throw new Error("Sumber tidak menyediakan video "+wanted+"p yang dapat diunduh. Pilih resolusi lain; kualitas tidak diganti otomatis.");
          orderedCandidates=eligible.slice().sort((a,b)=>{
            if(!wanted&&Number(a.height)!==Number(b.height))return (Number(b.height)||0)-(Number(a.height)||0);
            if(Boolean(a.videoOnly)!==Boolean(b.videoOnly))return a.videoOnly?1:-1;
            return (Number(b.bitrate)||0)-(Number(a.bitrate)||0);
          });
        }
        const seenCandidates=new Set();
        orderedCandidates=orderedCandidates.filter(item=>{
          const key=String(item.downloadUrl||"")+"|"+String(item.mode||"");
          if(!item.downloadUrl||seenCandidates.has(key))return false;
          seenCandidates.add(key);return true;
        }).slice(0,3);
        if(!orderedCandidates.length)throw new Error(mode==="audio"?"Provider gratis tidak menyediakan audio yang dapat diunduh.":"Provider gratis tidak menyediakan video lengkap dengan suara yang kompatibel. Resolusi yang tidak tersedia tidak akan dibuat-buat.");
        let lastMuxError="";
        progressText.textContent="Memeriksa kualitas asli dan stream yang tersedia…";
        if(progressMeta)progressMeta.textContent="ARYANZZ memeriksa resolusi, tanda tangan file, dan pasangan audio/video sebelum memilih unduhan.";
        const probeTasks=orderedCandidates.map(async candidate=>{
          const candidateUrl=safeUrl(candidate.downloadUrl);
          if(!candidateUrl||candidateUrl.origin!==location.origin||candidateUrl.pathname!=="/api/social-file")return {candidate,error:"Tautan unduhan tidak melewati pemeriksaan keamanan ARYANZZ."};
          const probeUrl=new URL(candidateUrl.href);probeUrl.searchParams.delete("expected");probeUrl.searchParams.set("probe","1");
          try{
            const probeResponse=await fetch(probeUrl.href,{cache:"no-store",credentials:"same-origin",signal:downloadTimeoutSignal(9000)});
            const candidateCheck=await probeResponse.json().catch(()=>({}));
            if(probeResponse.ok&&candidateCheck.valid===true)return {candidate,candidateUrl,check:candidateCheck};
            return {candidate,error:String(candidateCheck.error||"File tidak lolos validasi (HTTP "+probeResponse.status+").").slice(0,180)};
          }catch(error){return {candidate,error:String(error?.message||error).slice(0,180)}}
        });
        const probeErrors=[];
        let selectedResult=null;
        for(const probeTask of probeTasks){
          const result=await probeTask;
          if(activeDownloadController?.signal.aborted)throw new DOMException("Unduhan dibatalkan.","AbortError");
          if(!result.check?.valid){
            if(result.error)probeErrors.push(result.error);
            continue;
          }
          if(mode==="audio"&&requestedAudioFormat==="mp3"){
            const size=Number(result.check.bytes)||Number(result.candidate.filesize)||0;
            const sourceUrl=new URL(result.candidateUrl.href);
            if(size)sourceUrl.searchParams.set("expected",String(size));
            let input;
            try{
              input=await readSocialMp3Input(sourceUrl,size,bar,progressText,progressMeta);
            }catch(error){
              if(activeDownloadController?.signal.aborted)throw new DOMException("Unduhan dibatalkan.","AbortError");
              probeErrors.push(String(error?.message||error).slice(0,180));
              continue;
            }
            try{
              const resultName=await convertYoutubeAudioStreamToMp3(input,result.check.extension,info,bar,progressText,progressMeta,audioBitrate);
              remember(url,resultName,"audio",audioBitrate);
              return resultName;
            }catch(error){
              if(activeDownloadController?.signal.aborted||error?.name==="AbortError")throw error;
              probeErrors.push(String(error?.message||error).slice(0,180));
              continue;
            }
          }
          if(mode==="video"&&result.candidate.videoOnly){
            try{return await muxSocialVideo(result.candidate,info,bar,progressText,progressMeta,quality)}
            catch(error){lastMuxError=String(error?.message||error).slice(0,200);continue;}
          }
          selectedResult=result;break;
        }
        if(!selectedResult){
          const errors=probeErrors;
          const details=(mode==="video"?[...new Set(errors)]:errors).slice(0,3).join(" | ");
          const error=new Error("Tidak ada format yang lolos validasi media. "+(lastMuxError?lastMuxError+" · ":"")+(details||"Semua provider mengirim file yang tidak cocok."));
          if(mode==="video")error.code="VIDEO_SOURCE_UNAVAILABLE";
          throw error;
        }
        const selected=selectedResult.candidate,ready=selectedResult.candidateUrl,check=selectedResult.check;
        const size=Number(check.bytes)||Number(selected.filesize)||0;
        const filenameBase=safeFilename(info.outputName||info.title||"aryanzz-media").replace(/\.[a-z0-9]{2,5}$/i,"");
        const filename=filenameBase+"."+check.extension;
        const downloadUrl=new URL(ready.href);downloadUrl.searchParams.set("filename",filenameBase);
        if(size)downloadUrl.searchParams.set("expected",String(size));
        const container=bar.parentElement?.parentElement,reportedSize=Number(check.bytes)||0;
        const sizeExact=reportedSize>0;
        const nativeHandoff=reason=>{
          handoffDownloadToChrome(container,downloadUrl.href,filename,bar,progressText,progressMeta,{size,exact:sizeExact,reason});
          remember(url,filename,mode,quality);return filename;
        };
        // The Worker already verified the actual media signature. Let Chrome stream
        // progressive MP4/native MP3 instead of assembling multi-megabyte Blobs in RAM.
        // Adaptive video-only sources still use the mux path to preserve their audio.
        if(mode==="video"&&check.extension==="mp4"&&!selected.videoOnly){
          const exactHeight=Number(quality)||0;
          const probedSize=check.rangeSupported?exactRangeTotal(check.contentRange):reportedSize;
          if(canStageExactMp4(probedSize,exactHeight)&&probedSize===reportedSize){
            await downloadStreamToBlob(downloadUrl.href,reportedSize,filename,"video/mp4",mode,bar,progressText,progressMeta,container,{
              maxBytes:reportedSize,requireSignature:true,verifyExpectedSize:true,exactHeight,expectedDuration:info.duration
            });
            remember(url,filename,mode,quality);return filename;
          }
          return nativeHandoff("Tanda awal MP4 terverifikasi. Chrome mengunduh stream langsung tanpa merakit Blob di memori.");
        }
        if(mode==="audio"&&requestedAudioFormat!=="mp3")
          return nativeHandoff("Audio asli tervalidasi. Chrome mengunduh langsung tanpa konversi ulang.");
        if(size>180*1024*1024)return nativeHandoff("File besar dialihkan ke Chrome agar RAM HP tidak penuh.");
        const selectedProfile=Number(document.getElementById("aryDownloadSpeed")?.value)||0;
        const networkPlan=socialNetworkPlan(selectedProfile);
        const streamFallback=()=>{
          resetDownloadRate(progressMeta);
          return downloadStreamToBlob(downloadUrl.href,size,filename,check.mimeType||selected.mimeType||"application/octet-stream",mode,bar,progressText,progressMeta,container,{maxBytes:180*1024*1024,requireSignature:true,verifyExpectedSize:sizeExact});
        };
        if(size&&check.rangeSupported){
          progressText.textContent="Menyiapkan unduhan "+networkPlan.label+"…";
          if(progressMeta)progressMeta.textContent="Ukuran sumber: "+formatDownloadSize(size)+" · "+networkPlan.lanes+" jalur paralel sedang disiapkan.";
          try{
            await downloadSocialRanges(downloadUrl.href,size,filename,check.mimeType||selected.mimeType||"application/octet-stream",mode,networkPlan.lanes,bar,progressText,progressMeta,container);
            remember(url,filename,mode,quality);return filename;
          }catch(rangeError){
            if(activeDownloadController?.signal.aborted)throw new Error("Unduhan dibatalkan.");
            try{
              await streamFallback();
              remember(url,filename,mode,quality);return filename;
            }catch(streamError){
              if(activeDownloadController?.signal.aborted)throw new Error("Unduhan dibatalkan.");
              if(streamError.code==="MEDIA_VALIDATION_FAILED")throw streamError;
              if(streamError.code==="DOWNLOAD_STREAM_TOO_LARGE")return nativeHandoff("File melewati batas buffer aman; Chrome melanjutkan unduhan langsung.");
              return nativeHandoff("Mode transfer halaman tidak tersedia; Chrome mengambil file asli. "+String(streamError.message||rangeError.message||streamError).slice(0,100));
            }
          }
        }
        try{
          await streamFallback();
          remember(url,filename,mode,quality);return filename;
        }catch(streamError){
          if(activeDownloadController?.signal.aborted)throw new Error("Unduhan dibatalkan.");
          if(streamError.code==="MEDIA_VALIDATION_FAILED")throw streamError;
          if(streamError.code==="DOWNLOAD_STREAM_TOO_LARGE")return nativeHandoff("File melewati batas buffer aman; Chrome melanjutkan unduhan langsung.");
          return nativeHandoff("Browser tidak dapat membaca stream langsung; Chrome menangani transfer asli. "+String(streamError.message||streamError).slice(0,100));
        }
      }
      let sourcePlatform="Direct Media URL";try{sourcePlatform=platformName(new URL(url));}catch{}
      if(sourcePlatform!=="Direct Media URL")throw new Error("Provider "+sourcePlatform+" belum memberikan tautan file media yang valid. ARYANZZ menghentikan unduhan agar halaman atau respons JSON tidak tersimpan sebagai MP4.");
      const sourceExt=/^[a-z0-9]{2,8}$/i.test(info.extension||"")?info.extension.toLowerCase():"";
      const ext=sourceExt||(mode==="audio"?"mp3":"mp4");
      const requestedName=safeFilename(info.outputName||info.filename||info.title||("aryanzz-"+(mode==="audio"?"audio":"video-"+quality+"p")));
      const filename=requestedName.replace(/\.[a-z0-9]{2,8}$/i,"")+"."+ext;
      const fileUrl="/api/direct-file?url="+encodeURIComponent(url),container=bar.parentElement?.parentElement;
      let directSize=0;
      try{
        const probe=await fetch(fileUrl,{headers:{Range:"bytes=0-0"},cache:"no-store",credentials:"same-origin",signal:downloadTimeoutSignal(9000)});
        const range=String(probe.headers.get("content-range")||"").match(/^bytes\s+0-0\/(\d+)$/i);
        directSize=Number(range?.[1])||Number(probe.headers.get("content-length")||0)||0;
        await probe.body?.cancel().catch(()=>{});
      }catch{}
      const directHandoff=reason=>{
        handoffDownloadToChrome(container,fileUrl,filename,bar,progressText,progressMeta,{size:directSize,exact:directSize>0,reason});
        remember(url,filename,mode,quality);return filename;
      };
      // Direct media URLs are already validated by the server-side signature probe.
      // Hand the original response straight to Chrome instead of buffering the whole
      // file in page memory. This avoids stalled Blob assembly on slower mobile links
      // and lets Chrome manage resumable/progress-aware downloads natively.
      return directHandoff("Chrome mengunduh file asli langsung tanpa menampung seluruh file di memori halaman.");
    }

  function addAudioDiscovery(container,sourceTitle=""){
    if(!container||container.querySelector(".ary-audio-alternative"))return;
    const wrap=make("div","ary-audio-alternative");
    wrap.style.cssText="display:flex;flex-direction:column;gap:8px;min-width:0;margin:10px 0;width:100%;max-width:100%";
    const label=make("small","muted","Cari rekaman audio yang cocok dari sumber lain");
    const input=make("input","field");
    input.type="search";input.autocomplete="off";input.placeholder="Ketik judul lagu atau nama artis";
    input.setAttribute("aria-label","Judul untuk mencari sumber audio alternatif");
    const suggested=String(sourceTitle||"").trim();
    if(suggested&&!/^(?:media siap|media|audio|soundcloud|bandcamp|spotify|lagu|file|music|apple music)$/i.test(suggested))
      input.value=suggested.slice(0,140);
    const find=make("button","tag","⌕ Cari audio MP3");
    find.type="button";
    const feedback=make("small","muted","");
    const search=()=>{
      const title=input.value.trim();
      if(title.length<2){feedback.textContent="Masukkan judul lagu atau artis terlebih dahulu.";input.focus();return;}
      if(typeof window.aryanzzFindAudioByTitle==="function")window.aryanzzFindAudioByTitle(title);
      else feedback.textContent="Pencarian audio belum siap. Muat ulang halaman.";
    };
    find.addEventListener("click",search);input.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();search();}});
    wrap.append(label,input,find,feedback);container.append(wrap);
  }

  function showError(out, error, url) {
    out.hidden = false;
    out.replaceChildren();
    const message=error.message||"Terjadi kesalahan saat memeriksa tautan.";
    const title = make("b", "", "Link belum dapat diproses");
    const note = make("p", "warning", message);
    out.append(title, note);
    let guidance="";
    if(/quota|not enough balance|insufficient balance|saldo/i.test(message))guidance="Batas penggunaan berasal dari penyedia layanan. Periksa paket atau saldo provider; ARYANZZ tidak dapat menambah kuota provider.";
    else if(/backend|platform_api|cloudflare container|yt-dlp|belum dihubungkan|tidak dapat dijangkau|pencarian judul membutuhkan/i.test(message))guidance="Tautan platform dan pencarian judul memerlukan backend yt-dlp yang aktif. Gunakan Cloudflare Container atau backend HTTPS yang sudah dikonfigurasi. Tautan file media langsung tetap dapat diproses tanpa ekstraksi platform.";
    else if(/429|batas pencarian|rate limit/i.test(message))guidance="Terlalu banyak permintaan dalam waktu singkat. Tunggu sebentar sebelum mencoba lagi.";
    else if(/format|kualitas|file melebihi/i.test(message))guidance="Periksa format sumber dan batas ukuran file. Tidak semua platform menyediakan semua kualitas.";
    if(guidance)out.append(make("p","muted",guidance));
    if(url){
      let entry=null;
      try{entry=platformEntryForUrl(new URL(url));}catch{}
      const audioOnly=!!entry?.mediaModes?.includes("audio")&&!entry?.mediaModes?.includes("video");
      const canServer=!!window.ARYANZZAudioMP3?.canDownload?.(url);
      if(canServer)window.ARYANZZAudioMP3.addFallback(out,url,"⬇ Periksa MP3 asli");
      if(audioOnly){
        title.textContent="Audio terdeteksi · pilihan MP3";
        if(!canServer)note.textContent="Platform ini belum mengirim file MP3 publik dari tautan tersebut.";
        addAudioDiscovery(out,"");
      }
    }
    if (url) {
      const link = make("a", "tag", "Buka sumber ↗");
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.style.display = "inline-block";
      out.append(link);
    }
  }
  function showCommunityFallback(out,error,url){
    out.hidden=false;out.replaceChildren();
    const box=make("section","youtube-result v690-fallback");
    box.append(make("span","v690-kicker",platformName(url).toUpperCase()));
    box.append(make("b","v690-title","Tautan "+platformName(url)+" terdeteksi"));
    box.append(make("p","muted","Untuk tautan sosial, buka postingan di platformnya. Salin tautan file media langsung jika tersedia."));
    const actions=make("div","v690-actions");
    const source=make("a","primary","Buka "+platformName(url)+" ↗");
    source.href=url.href;source.target="_blank";source.rel="noopener noreferrer";
    const copy=make("button","tag","Salin link");copy.type="button";
    copy.addEventListener("click",async()=>{
      try{
        if(navigator.clipboard&&window.isSecureContext)await navigator.clipboard.writeText(url.href);
        else{const area=make("textarea");area.value=url.href;area.style.position="fixed";area.style.opacity="0";document.body.append(area);area.select();if(!document.execCommand("copy"))throw new Error("copy");area.remove();}
        copy.textContent="Link tersalin ✓";
      }catch{copy.textContent="Salin manual dari kolom URL";}
    });
    actions.append(source,copy);box.append(actions);
    if(error?.message)box.append(make("p","v690-debug",String(error.message).slice(0,180)));
    out.append(box);
  }
  const BROWSER_PIPED_INSTANCES=[
    "https://pipedapi.kavin.rocks","https://pipedapi.leptons.xyz","https://pipedapi.nosebs.ru",
    "https://pipedapi-libre.kavin.rocks","https://piped-api.privacy.com.de","https://pipedapi.adminforge.de",
    "https://api.piped.yt","https://pipedapi.drgns.space","https://pipedapi.owo.si",
    "https://pipedapi.ducks.party","https://piped-api.codespace.cz","https://pipedapi.reallyaweso.me",
    "https://api.piped.private.coffee","https://pipedapi.darkness.services","https://pipedapi.orangenet.cc"
  ];
  async function currentPipedInstances(){
    const fallback=BROWSER_PIPED_INSTANCES.slice();
    try{
      const response=await fetch("https://raw.githubusercontent.com/TeamPiped/documentation/main/content/docs/public-instances/index.md",{mode:"cors",credentials:"omit",cache:"no-store",signal:AbortSignal.timeout(2500)});
      if(!response.ok)return fallback;
      const markdown=await response.text();
      const found=[...markdown.matchAll(/https:\/\/(?:pipedapi(?:-libre)?|piped-api|api\.piped)\.[a-z0-9.-]+/gi)].map(m=>m[0].replace(/\/$/,""));
      const safe=found.filter(origin=>{try{const u=new URL(origin);return u.protocol==="https:"&&/^(?:pipedapi(?:-libre)?|piped-api|api\.piped)\.[a-z0-9.-]+$/i.test(u.hostname);}catch{return false;}});
      return [...new Set([...safe,...fallback])].slice(0,24);
    }catch{return fallback;}
  }
  const BROWSER_INVIDIOUS_INSTANCES=[
    "https://inv.nadeko.net","https://invidious.nerdvpn.de","https://invidious.tiekoetter.com"
  ];
  async function currentInvidiousInstances(){
    const fallback=BROWSER_INVIDIOUS_INSTANCES.slice();
    try{
      const response=await fetch("https://api.invidious.io/instances.json?sort_by=type,health",{mode:"cors",credentials:"omit",cache:"no-store",signal:AbortSignal.timeout(3000)});
      if(!response.ok)return fallback;
      const rows=await response.json();
      if(!Array.isArray(rows))return fallback;
      const discovered=rows.map(row=>{
        const raw=Array.isArray(row)?row[0]:row?.uri;
        const meta=Array.isArray(row)?row[1]:row;
        try{
          const u=new URL(raw);
          if(u.protocol!=="https:"||u.username||u.password||u.port||meta?.api!==true||meta?.cors!==true||u.hostname.toLowerCase().includes("chocolatemoo")||u.hostname.endsWith(".onion"))return null;
          return u.origin;
        }catch{return null;}
      }).filter(Boolean);
      return [...new Set([...discovered,...fallback])].slice(0,18);
    }catch{return fallback;}
  }
  const BROWSER_MEDIA_ROOTS=["kavin.rocks","leptons.xyz","nosebs.ru","privacy.com.de","adminforge.de","piped.yt","drgns.space","owo.si","ducks.party","codespace.cz","reallyaweso.me","private.coffee","darkness.services","orangenet.cc"];
  function browserProviderRoot(host){
    const labels=String(host||"").toLowerCase().split(".").filter(Boolean);
    if(labels.length<2)return labels.join(".");
    const lastTwo=labels.slice(-2).join(".");
    const compound=new Set(["com.de","co.uk","org.uk","com.au","net.au","co.nz","com.br","co.jp","com.sg"]);
    return compound.has(lastTwo)&&labels.length>=3?labels.slice(-3).join("."):lastTwo;
  }
  function browserHybridMediaUrl(raw,trustedOrigin){
    try{
      const u=new URL(raw,trustedOrigin||undefined);
      if(u.protocol!=="https:"||u.username||u.password)return null;
      const h=u.hostname.toLowerCase();
      if(h==="googlevideo.com"||h.endsWith(".googlevideo.com"))return u;
      if(BROWSER_MEDIA_ROOTS.some(root=>h===root||h.endsWith("."+root)))return u;
      if(trustedOrigin){
        const trusted=new URL(trustedOrigin);
        if(u.origin===trusted.origin)return u;
        const root=browserProviderRoot(trusted.hostname);
        if(root&&(h===root||h.endsWith("."+root)))return u;
      }
      return null;
    }catch{return null;}
  }
  function browserVideoHeight(item,url){
    const direct=Number(item?.height);
    if(Number.isFinite(direct)&&direct>=100&&direct<=4320)return direct;
    const labels=[item?.qualityLabel,item?.quality,item?.resolution,item?.size,item?.label].filter(Boolean).map(String);
    for(const label of labels){
      const dimensions=label.match(/\d{2,4}\s*[x×]\s*(\d{2,4})/i);
      if(dimensions)return Number(dimensions[1]);
      const p=label.match(/(?:^|\D)(\d{3,4})\s*p(?:\D|$)/i);
      if(p)return Number(p[1]);
    }
    const itag=Number(url?.searchParams?.get("itag")||item?.itag);
    return ({18:360,22:720,37:1080,59:480,78:480,82:360,83:480,84:720,85:1080,133:240,134:360,135:480,136:720,137:1080,160:144,264:1440,266:2160,271:1440,272:2160,298:720,299:1080,308:1440,313:2160,315:2160,337:2160,401:2160,402:4320,571:4320})[itag]||0;
  }
  function browserFormatSizeBytes(item){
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
    for(const key of ["contentLength","content_length","sizeBytes","size_bytes","fileSize","filesize"]){const bytes=parse(item?.[key]);if(bytes)return bytes;}
    return parse(item?.size);
  }
  function browserVideoFormat(item,providerInstance,progressiveSource=false,adaptiveSource=false){
    const mime=String(item?.mimeType||item?.type||item?.mime_type||item?.mime||"").toLowerCase();
    const container=String(item?.format||item?.container||item?.ext||"").toLowerCase();
    const url=browserHybridMediaUrl(item?.url||item?.urlTemplate||"",providerInstance);
    const height=browserVideoHeight(item,url);
    const itag=Number(url?.searchParams?.get("itag")||item?.itag),declaredExt=String(item?.ext||"").toLowerCase();
    const mp4=mime.includes("video/mp4")||mime.includes("video/x-m4v")||container.includes("mpeg_4")||container==="mp4"||container==="m4v"||declaredExt==="mp4"||String(url?.searchParams?.get("mime")||"").toLowerCase().includes("video/mp4")||(/\.mp4(?:$|[?#])/i.test(url?.pathname||""))||(progressiveSource&&[18,22,37,59,78,82,83,84,85,264,266,401,402].includes(itag));
    const webm=mime.includes("video/webm")||container==="webm"||declaredExt==="webm"||(/\.webm(?:$|[?#])/i.test(url?.pathname||""))||(progressiveSource&&[337,571].includes(itag));
    const ext=mp4?"mp4":webm?"webm":"";
    const videoOnly=adaptiveSource||item?.videoOnly===true||item?.isVideoOnly===true||item?.video_only===true||item?.hasAudio===false||item?.has_audio===false;
    if(!url||![144,180,240,360,480,720,1080,1440,2160,4320].includes(height)||!ext)return null;
    return {mode:"video",height,quality:height+"p",ext,mimeType:ext==="webm"?"video/webm":"video/mp4",url:url.href,bitrate:Number(item.bitrate)||0,sizeBytes:browserFormatSizeBytes(item),progressive:!videoOnly,videoOnly};
  }
  function browserAudioFormat(item,providerInstance){
    const mime=String(item?.mimeType||item?.type||item?.mime_type||item?.mime||"").toLowerCase(),container=String(item?.format||item?.container||item?.ext||"").toLowerCase(),url=browserHybridMediaUrl(item?.url||"",providerInstance);
    if(!url||!(mime.startsWith("audio/")||["m4a","mp3","webm","opus","ogg"].includes(container)))return null;
    let ext=container==="mpeg"?"mp3":container==="mp4"?"m4a":container;
    if(!["m4a","mp3","webm","opus","ogg","wav","flac"].includes(ext)){if(mime.includes("audio/mp4"))ext="m4a";else if(mime.includes("audio/mpeg"))ext="mp3";else if(mime.includes("audio/webm"))ext="webm";else return null;}
    return {mode:"audio",height:0,quality:String(item.quality||item.audioQuality||item.bitrate||"Audio"),ext,mimeType:mime.split(";")[0],url:url.href,bitrate:Number(item.bitrate)||0,sizeBytes:browserFormatSizeBytes(item)};
  }
  function browserDedupeFormats(formats){
    // Keep distinct signed CDN URLs: the same /videoplayback path can carry
    // different client signatures and expiry tokens, which are real failover candidates.
    const seen=new Set();return formats.filter(f=>{const key=f.mode+":"+f.height+":"+f.ext+":"+(f.videoOnly?"video-only":"muxed")+":"+(f.instance||"")+":"+String(f.url||"");if(seen.has(key))return false;seen.add(key);return true;}).sort((a,b)=>a.mode===b.mode?(a.mode==="video"?a.height-b.height:b.bitrate-a.bitrate):a.mode==="video"?-1:1).map((f,i)=>({...f,id:"f"+i}));
  }
  async function browserProviderJson(url,signal){
    const response=await fetch(url,{mode:"cors",credentials:"omit",headers:{accept:"application/json"},cache:"no-store",signal});
    if(!response.ok)throw new Error("HTTP "+response.status);
    if(!(response.headers.get("content-type")||"").toLowerCase().includes("json"))throw new Error("Respons bukan JSON");
    return response.json();
  }
  function browserProviderTimeout(ms){
    const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),ms);
    return {signal:controller.signal,clear:()=>clearTimeout(timer),abort:()=>controller.abort()};
  }
  async function browserPipedInfo(instance,id,signal){
    const data=await browserProviderJson(instance+"/streams/"+encodeURIComponent(id),signal);
      const formats=browserDedupeFormats([...(Array.isArray(data.videoStreams)?data.videoStreams.map(item=>browserVideoFormat(item,instance)).filter(Boolean):[]),...(Array.isArray(data.audioStreams)?data.audioStreams.map(item=>browserAudioFormat(item,instance)).filter(Boolean):[])]);
      const hasUsableVideo=formats.some(item=>item.mode==="video"&&["mp4","webm"].includes(item.ext)&&(!item.videoOnly||formats.some(audio=>audio.mode==="audio"&&(item.ext==="webm"?["webm","opus"].includes(audio.ext):audio.ext==="m4a"))));
      if(!data.title||!hasUsableVideo)throw new Error("Instance Piped tidak menyediakan stream MP4 dan audio yang kompatibel");
      return {ok:true,providerReady:true,providerName:"Hybrid",provider:"Piped",instance,title:String(data.title).slice(0,300),thumbnail:typeof data.thumbnailUrl==="string"?data.thumbnailUrl:null,duration:Number(data.duration)||null,uploader:String(data.uploader||"").slice(0,160),formats,message:"Stream diperoleh langsung dari browser melalui instance komunitas."};
  }
  async function browserInvidiousInfo(instance,id,signal){
    const data=await browserProviderJson(instance+"/api/v1/videos/"+encodeURIComponent(id)+"?local=true",signal);
      const adaptive=Array.isArray(data.adaptiveFormats)?data.adaptiveFormats:Array.isArray(data.adaptive_formats)?data.adaptive_formats:[];
      const formats=browserDedupeFormats([...((Array.isArray(data.formatStreams)?data.formatStreams:Array.isArray(data.format_streams)?data.format_streams:[]).map(item=>browserVideoFormat(item,instance,true)).filter(Boolean)),...adaptive.map(item=>String(item?.type||item?.mimeType||"").toLowerCase().startsWith("video/")?browserVideoFormat(item,instance,true,true):browserAudioFormat(item,instance)).filter(Boolean)]);
      const rawVideo=Array.isArray(data.formatStreams)?data.formatStreams:Array.isArray(data.format_streams)?data.format_streams:[];
      const videoFormats=formats.filter(item=>item.mode==="video"&&item.ext==="mp4");
      const hasUsableVideo=videoFormats.some(item=>!item.videoOnly||formats.some(audio=>audio.mode==="audio"&&audio.ext==="m4a"));
      if(!data.title||!hasUsableVideo)throw new Error("Tidak menemukan pasangan stream MP4 dan audio di "+instance+" (formatStreams: "+rawVideo.length+", MP4 valid: "+videoFormats.length+").");
      const thumb=Array.isArray(data.videoThumbnails)?data.videoThumbnails.find(x=>x.quality==="maxresdefault")||data.videoThumbnails[0]:null;
      return {ok:true,providerReady:true,providerName:"Hybrid",provider:"Invidious",instance,title:String(data.title).slice(0,300),thumbnail:typeof thumb?.url==="string"?thumb.url:null,duration:Number(data.lengthSeconds)||null,uploader:String(data.author||"").slice(0,160),formats,message:"Stream diperoleh langsung dari browser melalui instance komunitas."};
  }
  async function browserHybridYoutubeInfo(raw,timeoutMs=25000){
    const parsed=new URL(raw);
    const match=parsed.hostname.toLowerCase().includes("youtu.be")
      ?parsed.pathname.split("/").filter(Boolean)[0]||""
      :parsed.searchParams.get("v")||parsed.pathname.match(/^\/(?:shorts|embed|live|v)\/([A-Za-z0-9_-]{6,20})/)?.[1]||"";
    if(!/^[A-Za-z0-9_-]{6,20}$/.test(match))throw new Error("ID video YouTube tidak valid.");
    const endpoint="/api/youtube/hybrid/info?url="+encodeURIComponent(parsed.href);
    const response=await fetch(endpoint,{cache:"no-store",credentials:"same-origin",signal:downloadTimeoutSignal(timeoutMs)});
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(data.error||"Worker YouTube gagal memeriksa tautan (HTTP "+response.status+").");
    if(data.isLive||data.isUpcoming||(data.isLiveArchive&&!(Array.isArray(data.formats)&&data.formats.length)))return {...data,videoId:data.videoId||match,liveEmbedUrl:"https://www.youtube-nocookie.com/embed/"+match};
    if(!data.providerReady||!Array.isArray(data.formats)||!data.formats.length){
      // A recognized title/thumbnail is useful even if file access is unavailable.
      return {...data,videoId:data.videoId||match,providerName:"Hybrid",providerReady:false,formats:[]};
    }
    return {...data,videoId:data.videoId||match};
  }
  // YouTube MP4 is offered only from verified provider streams; no separate server-side MP4 panel is exposed.
  async function verifyTikTokDownloads(formats){
    const seen=new Set(), groups=new Map();
    for(const item of formats){
      if(!["video","audio"].includes(item?.mode)||!item.downloadUrl)continue;
      const target=safeUrl(item.downloadUrl);
      if(!target||target.origin!==location.origin||target.pathname!=="/api/social-file"||target.username||target.password)continue;
      target.searchParams.delete("preview");target.searchParams.delete("expected");
      target.searchParams.set("probe","1");
      const identity=target.searchParams.get("url")||target.href;
      const seenKey=item.mode+"|"+identity;
      if(seen.has(seenKey))continue;
      seen.add(seenKey);
      const group=item.mode==="audio"?"audio":"video:"+String(Number(item.height)||0);
      if(!groups.has(group))groups.set(group,[]);
      groups.get(group).push({item,target});
    }
    // One candidate per source quality (and one audio) first. Duplicates must
    // not starve the other qualities or multiply requests for the same URL.
    const buckets=[...groups.values()], queue=[];
    for(let index=0;queue.length<6&&buckets.some(bucket=>bucket[index]);index++){
      for(const bucket of buckets){if(bucket[index]&&queue.length<6)queue.push(bucket[index]);}
    }
    const checked=await Promise.all(queue.map(async ({item,target})=>{
      try{
        const response=await fetch(target.href,{cache:"no-store",credentials:"same-origin",signal:downloadTimeoutSignal(6500)});
        const proof=await response.json().catch(()=>null);
        if(!response.ok||proof?.valid!==true||proof.signature!=="valid"||
           !String(proof.mimeType||"").startsWith(item.mode+"/"))return null;
        return {...item,verified:true,mimeType:proof.mimeType,ext:proof.extension||item.ext};
      }catch{return null;}
    }));
    return checked.filter(Boolean);
  }

  function canShowTikTokVideoBeforeGallery({isShort,canonicalVideoId,formats,signalsPhotos}){
    if(!isShort||!canonicalVideoId||signalsPhotos)return false;
    return Array.isArray(formats)&&formats.some(item=>
      item?.mode==="video"&&item.verified===true&&item.mimeType==="video/mp4"&&!!item.downloadUrl);
  }

  async function checkLink(url, button, options={}) {
    const fast=options.deep!==true;
    stopYouTubeLiveMonitor();
    const runId=++analysisRunId;
    // Capture playlist intent before network resolution: this also determines
    // which empty-state message to show when the source returns no streams.
    const pendingIntent=window.ARYANZZMediaIntent;
    const chatDownloadIntent=window.ARYANZZChatDownloadIntent;
    const chatDownloadMode=chatDownloadIntent?.url===url.href&&["video","audio"].includes(chatDownloadIntent.mode)
      ?chatDownloadIntent.mode:null;
    if(chatDownloadIntent)delete window.ARYANZZChatDownloadIntent;
    const mediaKinds=window.ARYANZZLinkMediaKinds;
    // Link media kind is ALWAYS detected from public-source evidence. The
    // user's playlist/audio intent is retained independently of post type.
    mediaKinds?.start(url.href);
    const playlistMediaMode=pendingIntent?.url===url.href&&["audio","video"].includes(pendingIntent.mode)
      ?pendingIntent.mode:null;
    const requestedMediaMode=playlistMediaMode;
    if(playlistMediaMode){
      delete window.ARYANZZMediaIntent;
      delete window.ARYANZZ_REQUESTED_MEDIA_MODE;
    }
    const out = $("downloadResult");
    out.hidden = false;
    out.replaceChildren();
     const box = make("section", "youtube-result");
    const heading = make("b", "", "Memeriksa " + platformName(url) + "…");
    const intro = make("p", "muted", "Memeriksa apakah tautan bisa diunduh langsung dari browser ARYANZZ.");
    box.append(heading, intro);
    out.append(box);
    const oldText = button.textContent;
    button.disabled = true;
    button.textContent = "Memeriksa…";
    try {
      const detectedPlatform=platformName(url);
      const selectedRaw=String(window.aryanzzSelectedPlatform?.()||$("platformPicker")?.getAttribute("data-selected-platform")||$("platformPicker")?.querySelector("[data-platform].active")?.dataset.platform||"youtube").toLowerCase();
      const aliases={tiktoklite:"tiktok",instagramlite:"instagram",facebooklite:"facebook",twitter:"x"};
      let selectedPlatform=aliases[selectedRaw]||selectedRaw;
      const selectedNames=Object.fromEntries(platformCatalogEntries().map(platform=>[platform.id,platform.name]));
      const detectedAliases={"idn app":"idnapp"};
      const knownSocialHost=url.hostname.toLowerCase().replace(/^www\./,"");
      const explicitPlatform=knownSocialHost==="threads.com"||knownSocialHost.endsWith(".threads.com")||knownSocialHost==="threads.net"||knownSocialHost.endsWith(".threads.net")?"threads"
        :knownSocialHost==="x.com"||knownSocialHost.endsWith(".x.com")||knownSocialHost==="twitter.com"||knownSocialHost.endsWith(".twitter.com")?"x":"";
      const catalogPlatformId=window.aryanzzPlatformForUrl?.(url.href)||platformIdForUrl(url)||"";
      const directMediaDescriptor=directMediaDescriptorForUrl(url);
      const isDirectMediaUrl=!catalogPlatformId&&detectedPlatform==="Direct Media URL"&&!!directMediaDescriptor;
      const detectedKey=explicitPlatform||catalogPlatformId||(detectedPlatform==="Direct Media URL"?"":(detectedAliases[detectedPlatform.toLowerCase()]||detectedPlatform.toLowerCase()));
      const detectedEntry=platformEntryForUrl(url)||platformCatalogEntries().find(platform=>platform.id===detectedKey);
      const isDirectImage=isDirectImageLink(url,catalogPlatformId,detectedPlatform);
      const isDirectFile=isDirectMediaUrl||isDirectImage;
      if(!isDirectFile&&(!detectedKey||(!detectedEntry&&detectedKey!=="threads"&&detectedKey!=="x"))){
        const message=detectedPlatform==="Direct Media URL"
          ?"Tautan ini merupakan URL file langsung atau CDN yang belum terdaftar sebagai tautan postingan platform."
          :"Domain tautan belum dikenali dalam katalog platform ARYANZZ.";
        box.replaceChildren(make("b","","GAGAL — PLATFORM BELUM DIKENALI"),make("p","warning",message+" Gunakan tautan postingan publik dari platform yang didukung."));
        button.disabled=false;
        button.textContent=oldText;
        return;
      }
      if(isDirectImage)intro.textContent="Memeriksa apakah tautan ini berisi gambar asli…";
      if(isDirectMediaUrl)intro.textContent="File media langsung terdeteksi · memeriksa isi file sebelum menampilkan unduhan…";
      // Pasted links must be routed by the ACTUAL hostname, not the platform
      // last used for a title search. Preserve the URL/result during the
      // silent switch; never fake a supported provider or bypass validation.
      if(isDirectFile){
        selectedPlatform="all";
        window.aryanzzAutoSelectPlatform?.("all");
      }else if(detectedKey&&selectedPlatform!==detectedKey){
        selectedPlatform=detectedKey;
        window.aryanzzAutoSelectPlatform?.(detectedKey);
        intro.textContent="Tautan dikenali sebagai "+(selectedNames[detectedKey]||detectedPlatform)+
          " · memeriksa jenis media dari platform asli…";
      }
      // Unknown platforms are still rejected above. Keep mismatch fallback
      // only if a future picker refuses the silent verified-source switch.
      if(selectedPlatform!=="all"&&(isDirectFile||detectedKey!==selectedPlatform)){
        const actualName=selectedNames[detectedKey]||detectedEntry?.name||detectedPlatform;
        box.replaceChildren(
          make("b","","🚫 Tautan tidak sesuai platform"),
          make("p","warning","Tautan kamu berasal dari media lain, perhatikan lagi untuk memeriksa tautan yg benar."),
          make("p","muted","Platform dipilih: "+(selectedNames[selectedPlatform]||selectedPlatform)+". Sumber tautan: "+actualName+". Pilih platform yang tepat atau Semua platform.")
        );
        return;
      }
      if(selectedPlatform==="all"&&!isDirectFile){
        selectedPlatform=detectedKey;
        intro.textContent="Sumber terdeteksi: "+(selectedNames[detectedKey]||detectedPlatform)+". Memeriksa media publik…";
      }
      const host=url.hostname.toLowerCase();
      const isYouTube=!isDirectMediaUrl&&["youtube.com","www.youtube.com","m.youtube.com","music.youtube.com","youtu.be","www.youtu.be","youtube-nocookie.com","www.youtube-nocookie.com"].includes(host);
      const isTikTokPlatform=!isDirectMediaUrl&&(selectedPlatform==="tiktok"||selectedPlatform==="tiktoklite");
      const isTikTokPhotoPost=isTikTokPlatform&&/\/photo\//i.test(url.pathname);
      const isTikTokShortLink=isTikTokPlatform&&/^(?:vt|vm)\.tiktok\.com$/i.test(host);
      const isYouTubePhotoPost=isYouTube&&/\/(?:post|community)\//i.test(url.pathname);
      const isPhotoRoute=!isDirectMediaUrl&&/\/(?:photo|photos|image|images|album|gallery|pin)\//i.test(url.pathname);
      const isExplicitVideoRoute=!isDirectMediaUrl&&/\/(?:video|reel|reels|watch|shorts|live|clip)\//i.test(url.pathname);
      const catalogPlatform=isDirectMediaUrl?null:platformCatalogEntries().find(platform=>platform.id===selectedPlatform||platform.aliasOf===selectedPlatform);
      // Photo/slide/video+photo detection does not depend on a manually
      // selected button. Check galleries for photo routes, mixed posts and
      // short share links; never assume an ordinary video cover is a photo.
      const isSocialImagePostRoute=!isDirectMediaUrl&&/\/(?:p|post|posts|status|pin|photo|photos|image|images|album|gallery|share)\//i.test(url.pathname);
      const isThreadsPlatform=!isDirectMediaUrl&&selectedPlatform==="threads";
      const isImageCapable=!!catalogPlatform?.mediaModes?.includes("image");
      // Any catalogue platform that declares image support must enter the
      // image-extraction branch. Avoid a short allow-list that excludes Flickr,
      // Bluesky, Tumblr, VK, Telegram, cloud albums and other catalogue entries.
      const isPhotoSocial=isImageCapable;
      const shouldTryImageExtraction=isDirectImage||(!isDirectMediaUrl&&(
        isTikTokPhotoPost||isTikTokShortLink||isYouTubePhotoPost||isPhotoRoute||isThreadsPlatform||
        isSocialImagePostRoute&&isImageCapable||
        isImageCapable&&selectedPlatform!=="soundcloud"
      ));
      const slowSocialSource=isThreadsPlatform||selectedPlatform==="x";
      // Share-link resolution and image extraction may require multiple upstream requests.
      // Do not cancel those requests earlier than the backend's own fallback budget.
      const imageCheckTimeout=fast?9000
        :(isThreadsPlatform?16000:(slowSocialSource?20000:((isTikTokPhotoPost||isTikTokShortLink)?28000:(isYouTubePhotoPost||isPhotoRoute||isSocialImagePostRoute)?18000:14000)));
      const requestImageExtraction=async()=>{
          const endpoint="/api/image/extract?url="+encodeURIComponent(url.href);
          const requestImage=async timeoutMs=>{
            const response=await fetch(endpoint,{cache:"no-store",credentials:"same-origin",signal:downloadTimeoutSignal(timeoutMs)});
            const data=await response.json().catch(()=>({}));
            return {ok:response.ok&&data.ok!==false,data};
          };
          try{return await requestImage(imageCheckTimeout)}
          catch(error){
            if(error?.name==="AbortError")return {ok:false,data:{error:"Pemeriksaan dibatalkan."}};
            if(!fast&&error?.name==="TimeoutError"&&(isTikTokPhotoPost||isTikTokShortLink)){
              try{return await requestImage(22000)}
              catch(retryError){return {ok:false,data:{error:"Server sumber atau provider tidak merespons tepat waktu, bukan berarti sinyal HP lemah. Coba pemeriksaan lengkap atau ulangi nanti.",diagnostics:String(retryError?.message||retryError)}}}
            }
            return {ok:false,data:{error:String(error?.message||error)}};
          }
        };
      const imageExtractionPromise=shouldTryImageExtraction?requestImageExtraction():Promise.resolve(null);
      // One server inspection per selection, shared by link, title and playlist.
      // Reuse the result (including failure); never pay for an identical call twice.
      let youtubeServerInfoPromise;
      const loadYouTubeServerInfo=()=>youtubeServerInfoPromise??=(postJson("/api/info",{url:url.href},fast?22000:30000));
      let info;
      try{
        info=isDirectMediaUrl
          ?await directMediaInfo(url,directMediaDescriptor)
          :isDirectImage
            ?{ok:true,type:"image",formats:[]}
          :isYouTube
            ?await browserHybridYoutubeInfo(url.href,fast?28000:40000).catch(error=>({
              ok:true,providerName:"Hybrid",providerReady:false,formats:[],
              title:"Video YouTube",providerMessage:String(error.message||error).slice(0,240)
            }))
            :isTikTokPhotoPost
            ?{ok:true,title:"TikTok Photo Mode",filename:"TikTok Photo Mode",type:"image",formats:[],extractor:"TikTok Photo Mode"}
            :isThreadsPlatform
              ?await (async()=>{
                // Two independent sources race: Threads public post/embed and the generic provider cascade.
                // Accept only a response containing real media formats, never a metadata-only HTTP 200.
                const direct=async()=>{
                  const response=await fetch("/api/threads/direct?url="+encodeURIComponent(url.href),{
                    cache:"no-store",credentials:"same-origin",signal:downloadTimeoutSignal(43000)
                  });
                  const data=await response.json().catch(()=>({}));
                  if(!response.ok||!Array.isArray(data.formats)||!data.formats.some(item=>item?.downloadUrl))throw new Error(String(data.error||"Threads direct: no public media"));
                  return data;
                };
                const provider=async()=>{
                  const data=await postJson("/api/platform/info",{url:url.href,expectedPlatform:"threads",fast},fast?9500:65000);
                  if(!Array.isArray(data.formats)||!data.formats.some(item=>item?.downloadUrl))throw new Error(String(data.error||"Threads provider: no public media"));
                  return data;
                };
                try{return await Promise.any([direct(),provider()])}
                catch(error){
                  const reasons=Array.isArray(error?.errors)?error.errors.map(item=>String(item?.message||item).slice(0,150)):[String(error?.message||error)];
                  return {ok:false,type:"image",title:"Threads",formats:[],error:"Belum ditemukan video/audio langsung. Memeriksa gambar Threads…",diagnostics:reasons};
                }
              })()
              :await postJson("/api/platform/info",{url:url.href,expectedPlatform:selectedPlatform,fast},slowSocialSource?(fast?11500:41000):(fast?11500:34000));
      }catch(error){
        const failure={ok:false,error:String(error?.message||error),title:"",formats:[],httpStatus:error?.httpStatus,code:error?.code,errorType:error?.errorType,canonicalUrl:error?.canonicalUrl};
        if(shouldTryImageExtraction)info={...failure,type:"image"};
        else if(fast&&!isYouTube&&!isDirectMediaUrl)info=failure;
        else throw error;
      }
      // Restore the stable two-source MP4 path: when the community YouTube
      // hybrid only returns metadata, check the older public extraction route.
      // Do not substitute HTML/embed-only responses for a playable MP4 file.
      if(isYouTube&&!isDirectMediaUrl&&!info?.isLive&&!info?.isUpcoming&&
         !(Array.isArray(info?.formats)&&info.formats.some(item=>
           item?.mode==="video"&&(item.downloadUrl||item.url)))){
        intro.textContent="Jalur YouTube utama belum menyediakan MP4 · mencoba sumber cadangan yang dulu stabil…";
        try{
          const recovered=await loadYouTubeServerInfo();
          const files=Array.isArray(recovered?.formats)?recovered.formats:[];
          if(recovered.providerName==="Self-hosted yt-dlp"&&recovered.providerReady===true){
            const heights=[...new Set(files.map(item=>Number(item?.height)).filter(height=>Number.isFinite(height)&&[144,180,240,360,480,720,1080,1440,2160,4320].includes(height)))].sort((a,b)=>a-b);
            info={...info,...recovered,title:recovered.title||info.title,thumbnail:recovered.thumbnail||info.thumbnail,
              serverMp4Heights:heights,serverMp3Available:recovered.audioAvailable===true,providerName:"Self-hosted yt-dlp",providerReady:true};
          }else if(files.some(item=>item?.mode==="video"&&item?.downloadUrl&&
              ["mp4","m4v","webm"].includes(String(item.ext||"").toLowerCase()))){
            info={...info,...recovered,title:recovered.title||info.title,thumbnail:recovered.thumbnail||info.thumbnail,providerName:"Public API",providerReady:true};
          }
        }catch(error){
          info={...info,publicFallbackError:String(error?.message||error).slice(0,120)};
        }
      }
      const hasHybridAudio=Array.isArray(info?.formats)&&info.formats.some(item=>item?.mode==="audio"&&(item.url||item.downloadUrl));
      const needsServerMuxFallback=youtubeRestoredMp4Formats(info).some(item=>youtubeRequiresLocalMux(item)&&!youtubeAdaptiveMp4Safe(item,info.formats,info.duration,Number(navigator.deviceMemory)||4));
      if(isYouTube&&!isDirectMediaUrl&&!info?.isLive&&!info?.isUpcoming&&info.providerName!=="Self-hosted yt-dlp"&&
         (!youtubeRestoredMp4Formats(info).length||(!hasHybridAudio&&info.serverMp3Available!==true)||needsServerMuxFallback)){
        intro.textContent="Sumber MP4 utama belum menyediakan file · memeriksa format MP4 tambahan…";
        try{
          const serverMp4=await inspectServerMp4(url.href,38000,loadYouTubeServerInfo);
          info={...info,serverMp4Heights:serverMp4.heights,serverMp3Available:serverMp4.backendReady===true&&serverMp4.audioAvailable===true,serverMp4Error:serverMp4.error,
            serverBackend:serverMp4.backend,serverMp4Code:serverMp4.code,serverMp4RetryAfterSeconds:serverMp4.retryAfterSeconds};
          if(serverMp4.heights.length)intro.textContent="Format MP4 asli tersedia · pilih kualitas untuk membuat file.";
        }catch(error){
          info={...info,serverMp4Heights:[],serverMp4Error:String(error?.message||error).slice(0,240)};
        }
      }
      if(runId!==analysisRunId)return;
      // Cached audio metadata is not a current, verified download source. Media
      // saved as real offline files remains accessible through Pustaka separately.
      const cachedAudioInfo=info?._aryanzzCached===true&&(
        requestedMediaMode==="audio"||!!catalogPlatform?.mediaModes?.includes("audio")||
        Array.isArray(info.formats)&&info.formats.some(item=>item?.mode==="audio")
      );
      if(cachedAudioInfo){
        const onlyAudio=!!catalogPlatform?.mediaModes?.includes("audio")&&
          !catalogPlatform?.mediaModes?.includes("video");
        const remaining=onlyAudio||requestedMediaMode==="audio"?[]
          :(Array.isArray(info.formats)?info.formats:[]).filter(item=>item?.mode!=="audio");
        // Cached audio/CDN links expire; only locally stored real files work offline.
        info={...info,formats:remaining,providerReady:false,offlineMetadataOnly:true};
        intro.textContent="Info audio tersimpan di perangkat · aktifkan Online untuk memeriksa file MP3.";
      }
      // Mode Cepat is adaptive: if a provider returns only metadata, an embed-only
      // response, or no usable stream, automatically escalate to the full cascade.
      // This applies to all public social providers, not only TikTok.
      const hasQuickPlayableMedia=Array.isArray(info?.formats)&&info.formats.some(item=>
        (item?.mode==="video"||item?.mode==="audio"||item?.type==="video"||item?.type==="audio")&&
        (item?.downloadUrl)
      );
      const stopExtraction=[401,403,429].includes(info?.httpStatus)||info?.code==="CREATOR_DOWNLOAD_DISABLED"||["login_required","source_unavailable_or_restricted"].includes(info?.errorType);
      const shouldEscalateFast=!stopExtraction&&fast&&!isYouTube&&!isDirectFile&&!isTikTokPhotoPost&&!isYouTubePhotoPost&&!isPhotoRoute&&!isThreadsPlatform&&selectedPlatform!=="spotify"&&!(catalogPlatform?.mediaModes?.length===1&&catalogPlatform.mediaModes[0]==="audio"&&!window.ARYANZZAudioMP3?.canDownload?.(url.href))&&!info?.isLive&&!info?.isUpcoming&&!hasQuickPlayableMedia;
      if(shouldEscalateFast){
        intro.textContent=detectedPlatform+" belum memberikan stream siap pada jalur cepat. ARYANZZ otomatis mencoba pemeriksaan lengkap…";
        try{
          const deepInfo=await postJson("/api/platform/info",{url:url.href,expectedPlatform:selectedPlatform,fast:false},selectedPlatform==="x"?52000:44000);
          const hasDeepPlayableMedia=Array.isArray(deepInfo?.formats)&&deepInfo.formats.some(item=>
            (item?.mode==="video"||item?.mode==="audio"||item?.type==="video"||item?.type==="audio")&&
            (item?.downloadUrl)
          );
          if(hasDeepPlayableMedia)info=deepInfo;
          else if(deepInfo?.embedUrl)info={...info,...deepInfo};
          else if(deepInfo?.error)info={...info,error:deepInfo.error,canonicalUrl:deepInfo.canonicalUrl||info.canonicalUrl,deepFallbackError:String(deepInfo.error).slice(0,240)};
        }catch(error){
          info={...info,deepFallbackError:String(error?.message||error).slice(0,240),httpStatus:error?.httpStatus||info.httpStatus,code:error?.code||info.code,errorType:error?.errorType||info.errorType,canonicalUrl:error?.canonicalUrl||info.canonicalUrl};
          if(!info.error)info.error="Pemeriksaan cepat dan lengkap belum mendapatkan stream publik. "+String(error?.message||error).slice(0,140);
        }
        if(runId!==analysisRunId)return;
      }
      const checkedTikTokPage=isTikTokPlatform?safeUrl(info.canonicalUrl||url.href):null;
      const tikTokVideoId=checkedTikTokPage?.protocol==="https:"&&
        ["www.tiktok.com","tiktok.com","m.tiktok.com"].includes(checkedTikTokPage.hostname)
        ?checkedTikTokPage.pathname.match(/^\/@[^/]+\/video\/(\d{8,})\/?$/)?.[1]:null;
      const serverPreparedTikTok=info.providerName==="Self-hosted yt-dlp"&&info.providerReady===true;
      if(tikTokVideoId&&!info.isLive&&!info.isUpcoming&&!serverPreparedTikTok&&![401,403,429].includes(info.httpStatus)&&info.code!=="CREATOR_DOWNLOAD_DISABLED"&&!["login_required","source_unavailable_or_restricted"].includes(info.errorType)){
        intro.textContent="Memeriksa file TikTok…";
        const sourceFormats=Array.isArray(info.formats)?info.formats:[];
        let downloadProbeChecked=sourceFormats.some(item=>item?.mode==="video"||item?.mode==="audio");
        let formats=await verifyTikTokDownloads(sourceFormats);
        if(runId!==analysisRunId)return;
        if(!formats.some(item=>item.mode==="video")&&info.code!=="CREATOR_DOWNLOAD_DISABLED"&&checkedTikTokPage.origin==="https://www.tiktok.com"){
          intro.textContent="File pertama gagal · mencoba sumber TikTok lain…";
          try{
            const alternate=await postJson("/api/platform/info",{url:checkedTikTokPage.href,expectedPlatform:"tiktok",verifyTikTokAlternates:true},14000);
            const verified=alternate.verifiedAlternates===true&&Array.isArray(alternate.formats)
              ?alternate.formats.filter(item=>item.mode==="video"&&item.verified===true&&item.mimeType==="video/mp4"&&item.downloadUrl):[];
            if(verified.length){
              info={...info,...alternate};
              formats=[...verified,...formats.filter(item=>item.mode==="audio")];
              downloadProbeChecked=true;
            }
          }catch{}
          if(runId!==analysisRunId)return;
        }
        const player=new URL("https://www.tiktok.com/player/v1/"+tikTokVideoId);
        info={...info,formats,embedId:tikTokVideoId,embedUrl:player.href,downloadProbeChecked};
      }
      const hasVideoFormat=(info.formats||[]).some(item=>item?.mode==="video"||item?.type==="video"||/^video\//i.test(String(item?.mimeType||item?.mime_type||""))||["mp4","m4v","webm","mov","avi","3gp"].includes(String(item?.ext||"").toLowerCase()));
      // Threads posts may contain a video and a photo carousel in the same post.
      // Wait for both branches so a valid MP4 never hides the attached photo gallery.
      const providerSignalsPhotos=["mixed-video-photo","photo-carousel","photo"].includes(String(info?.contentKind||""))||
       (Array.isArray(info?.mediaKinds)&&info.mediaKinds.includes("photo"));
      const quickTikTokVideo=canShowTikTokVideoBeforeGallery({
        isShort:isTikTokShortLink,canonicalVideoId:tikTokVideoId,formats:info.formats,signalsPhotos:providerSignalsPhotos
      });
      const imageNeedsWait=shouldTryImageExtraction&&(
       !hasVideoFormat||isThreadsPlatform||isTikTokPhotoPost||(isTikTokShortLink&&!quickTikTokVideo)||
       isYouTubePhotoPost||isPhotoRoute||isSocialImagePostRoute||providerSignalsPhotos
      );
      // Some canonical short URLs resolve to a mixed-media post only after
      // video metadata arrives. Start the photo branch when evidence requires.
      const imageResult=imageNeedsWait?await imageExtractionPromise:
       !shouldTryImageExtraction&&providerSignalsPhotos?await requestImageExtraction():null;
      if(runId!==analysisRunId)return;
      const imageData=imageResult?.data||{};
      const imageItems=Array.isArray(imageData.images)?imageData.images.slice(0,35):[];
      if(isDirectImage){
        const item=imageItems[0];
        const verified=imageResult?.ok&&imageData.ok
          ?await verifyDirectGalleryImage(item):{ok:false,reason:"metadata"};
        if(runId!==analysisRunId)return;
        if(!verified.ok){
          mediaKinds?.report({info:{},photos:0,route:mediaKinds.routeHint?.(url.href)});
          box.replaceChildren(make("b","","Foto dari tautan belum tersedia"),
            make("p","warning",imageData.error||directImageVerifyMessage(verified.reason)));
          return;
        }
      }
      // Report actual evidence rather than pretending all content types
      // exist just because they were selected on the link form.
      const updateLinkKindEvidence=(verifiedPhotoCount=0)=>{
       if(!mediaKinds?.report)return {label:""};
       // A provider's raw video candidate is not enough to claim a playable
       // video, and a poster/thumbnail is not an attached gallery photo.
       const playableVideo=(info.formats||[]).some(item=>
        (item?.mode==="video"||item?.type==="video")&&
        (item?.downloadUrl||item?.previewUrl||item?.verified===true));
       const evidence={
        info,video:playableVideo,photos:verifiedPhotoCount,
        route:mediaKinds.routeHint?.(info.canonicalUrl)||mediaKinds.routeHint?.(url.href)||"",
        recognizedVideo:isYouTube&&!isYouTubePhotoPost&&
          /^[A-Za-z0-9_-]{11}$/.test(String(
            url.hostname.toLowerCase().includes("youtu.be")?
              url.pathname.split("/").filter(Boolean)[0]:
              url.searchParams.get("v")||
                url.pathname.match(/^\/(?:shorts|live|embed)\/([A-Za-z0-9_-]{11})/)?.[1]||"")),
        audio:(info.formats||[]).some(item=>item?.mode==="audio"||item?.type==="audio"),
        live:!!info.isLive,replay:!!info.isLiveArchive||info.contentKind==="live-replay"
       };
       return mediaKinds.report(evidence);
      };
      updateLinkKindEvidence(0);
      if(selectedPlatform==="spotify"&&info?.embedUrl){
        // Spotify metadata does not expose downloadable full-track MP3 files.
        // Keep the UI compact and route optional discovery through title search,
        // never mislabel a different recording as the Spotify original.
        if(!document.getElementById("aryAudioResultCss")){
          const sheet=make("link");sheet.id="aryAudioResultCss";sheet.rel="stylesheet";
          sheet.href="/audio-result-clean.css?v=2.6";document.head.append(sheet);
        }
        box.replaceChildren();
        const card=make("section","ary-audio-v2");
        const head=make("div","ary-audio-v2-head");
        const art=String(info.thumbnail||"");
        if(/^https:\/\//i.test(art)){
          const cover=make("img","ary-audio-v2-cover");cover.src=art;
          cover.alt="Sampul lagu";cover.loading="lazy";head.append(cover);
        }else{
          head.append(make("span","ary-audio-v2-placeholder","♫"));
        }
        const details=make("div","ary-audio-v2-info");
        details.append(
          make("span","ary-audio-v2-source","SPOTIFY · AUDIO"),
          make("h3","ary-audio-v2-title",info.title||"Audio Spotify")
        );
        if(String(info.artist||"").trim())details.append(make("small","ary-audio-v2-artist",info.artist));
        head.append(details);
        const actions=make("div","ary-audio-v2-actions");
        // Spotify's official embed keeps its own play and progress controls in-page.
        const playHost=make("div","ary-audio-v2-player-host");
        window.ARYANZZAudioMP3?.mountInlinePlayer?.(playHost,info.externalUrl||url.href,{
          title:info.title||"Audio Spotify",platform:"Spotify",thumbnail:info.thumbnail,buttonClass:"ary-audio-v2-play"
        });
        const isCollection=["playlist","album","show"].includes(info.spotifyType);
        if(isCollection){
          const browse=make("button","tag ary-audio-v2-list","♫ Pilih lagu");
          browse.type="button";
          browse.addEventListener("click",()=>window.ARYANZZPlaylist?.open?.(info.externalUrl||url.href));
          actions.append(playHost,browse);
        }else{
          const status=make("small","ary-audio-v2-status",
            "Spotify diputar melalui pemutar resminya di halaman ini. Spotify tidak menyediakan file MP3 unduhan dari tautan track; pemutaran penuh mengikuti akun, wilayah, dan ketentuan Spotify.");
          status.setAttribute("role","status");status.setAttribute("aria-live","polite");
          actions.append(playHost);
          card.append(head,actions,status);
        }
        if(isCollection)card.append(head,actions);
        box.append(card);
        return;
      }
      const isTikTokResolvedPhotoPost=isTikTokPlatform&&/\/photo\//i.test(String(info?.canonicalUrl||""));
      const hasAnyFormat=Array.isArray(info.formats)&&info.formats.length>0;
      const archivePending=Boolean(info.isLiveArchive&&!hasVideoFormat);
      if(isYouTube&&(info.isLive||info.isUpcoming||archivePending)){
        const videoId=String(info.videoId||"");
        box.replaceChildren();
        box.append(make("b","youtube-title",info.title||(archivePending?"Arsip siaran YouTube":"Siaran YouTube")));
        const stateLabel=info.isLive?"● LIVE SEKARANG · PEMUTAR RESMI YOUTUBE":info.isUpcoming?"◷ SIARAN AKAN DIMULAI · PEMUTAR RESMI YOUTUBE":"✓ LIVE SELESAI · ARSIP SEDANG DIPROSES";
        box.append(make("small","muted",stateLabel));
        if(/^[A-Za-z0-9_-]{6,20}$/.test(videoId)){
          const wrap=make("div","youtube-embed-wrap"),frame=make("iframe","youtube-embed-frame");
          frame.src="https://www.youtube-nocookie.com/embed/"+videoId+"?rel=0&playsinline=1";
          frame.title="Pemutar resmi YouTube · "+(info.title||"siaran langsung");
          frame.loading="lazy";frame.referrerPolicy="strict-origin-when-cross-origin";
          frame.allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
          frame.allowFullscreen=true;wrap.append(frame);box.append(wrap);
        }
        const stateMessage=info.isLive
          ?"Siaran masih berlangsung. ARYANZZ mengenali tautan LIVE dan menampilkan pemutar resmi. File MP4 lengkap baru dapat dipilih setelah YouTube menerbitkan arsip siaran."
          :info.isUpcoming
            ?"Siaran belum dimulai. Pemutar resmi YouTube akan menampilkan jadwal atau hitung mundur."
            :"Siaran LIVE sudah berakhir, tetapi YouTube belum menyediakan arsip/stream yang dapat diunduh. ARYANZZ akan memeriksa kembali sampai pilihan kualitas tersedia.";
        box.append(make("p","warning",stateMessage));
        if(info.isLive||archivePending){
          const monitorPanel=make("section","youtube-live-monitor");
          const monitorTitle=make("b","",archivePending?"Menunggu arsip LIVE tersedia":"Unduh arsip setelah LIVE selesai");
          const monitorNote=make("p","muted","ARYANZZ memeriksa status YouTube setiap 60 detik. Setelah arsip dan stream tersedia, pilihan resolusi asli akan terbuka otomatis. Biarkan halaman ini tetap terbuka.");
          const monitorActions=make("div","youtube-live-monitor-actions");
          const monitorButton=make("button","primary","Pantau hingga arsip siap");
          monitorButton.type="button";
          const stopButton=make("button","tag","Hentikan pantauan");
          stopButton.type="button";stopButton.hidden=true;
          const monitorStatus=make("small","muted",archivePending?"Arsip belum tersedia. Siap memeriksa ulang.":"Belum ada pantauan otomatis.");
          const stopCurrent=()=>{
            const current=activeYouTubeLiveMonitor;
            if(current?.timer)clearTimeout(current.timer);
            activeYouTubeLiveMonitor=null;
            monitorButton.disabled=false;
            monitorButton.textContent="Pantau hingga arsip siap";
            stopButton.hidden=true;
          };
          stopButton.addEventListener("click",()=>{
            stopCurrent();
            monitorStatus.textContent="Pantauan dihentikan. Kamu bisa memulai lagi kapan saja.";
          });
          monitorButton.addEventListener("click",()=>{
            if(activeYouTubeLiveMonitor)stopYouTubeLiveMonitor();
            const monitor={timer:null,checks:0,startedAt:Date.now()};
            activeYouTubeLiveMonitor=monitor;
            monitorButton.disabled=true;
            monitorButton.textContent="Pantauan aktif";
            stopButton.hidden=false;
            monitorStatus.textContent="Memeriksa status YouTube…";
            const finish=message=>{
              if(monitor.timer)clearTimeout(monitor.timer);
              if(activeYouTubeLiveMonitor===monitor)activeYouTubeLiveMonitor=null;
              monitorButton.disabled=false;
              monitorButton.textContent="Pantau hingga arsip siap";
              stopButton.hidden=true;
              monitorStatus.textContent=message;
            };
            const poll=async()=>{
              if(activeYouTubeLiveMonitor!==monitor||runId!==analysisRunId)return;
              if(Date.now()-monitor.startedAt>6*60*60*1000){
                finish("Pantauan otomatis berhenti setelah 6 jam. Periksa ulang tautan untuk melanjutkan.");
                return;
              }
              if(document.hidden){
                monitorStatus.textContent="Halaman sedang di latar belakang. Pemeriksaan berikutnya dalam 60 detik.";
                monitor.timer=setTimeout(poll,60000);
                return;
              }
              monitor.checks++;
              monitorStatus.textContent="Pemeriksaan ke-"+monitor.checks+" · menghubungi provider YouTube…";
              try{
                const endpoint="/api/youtube/hybrid/info?url="+encodeURIComponent(url.href);
                const response=await fetch(endpoint,{cache:"no-store",credentials:"same-origin",signal:AbortSignal.timeout(30000)});
                const latest=await response.json().catch(()=>({}));
                if(!response.ok)throw new Error(String(latest.error||"Pemeriksaan arsip gagal (HTTP "+response.status+")."));
                if(activeYouTubeLiveMonitor!==monitor||runId!==analysisRunId)return;
                const formats=Array.isArray(latest.formats)?latest.formats:[];
                const hasDownloadableVideo=formats.some(item=>item.mode==="video"&&item.url&&["mp4","webm"].includes(String(item.ext||"").toLowerCase()));
                if(!latest.isLive&&!latest.isUpcoming&&hasDownloadableVideo){
                  finish("Arsip LIVE sudah tersedia. Membuka pilihan kualitas…");
                  checkLink(url,button,{deep:true});
                  return;
                }
                if(latest.isLive){
                  monitorStatus.textContent="Siaran masih LIVE · pemeriksaan berikutnya dalam 60 detik.";
                }else if(latest.isUpcoming){
                  monitorStatus.textContent="Siaran belum dimulai · status diperiksa kembali dalam 60 detik.";
                }else if(latest.isLiveArchive||formats.length===0){
                  monitorStatus.textContent="Siaran sudah selesai, tetapi arsip/stream belum siap dari YouTube. Menunggu dan mencoba lagi dalam 60 detik.";
                }else{
                  monitorStatus.textContent="Provider belum memastikan arsip selesai. Mencoba kembali dalam 60 detik.";
                }
              }catch(error){
                if(activeYouTubeLiveMonitor!==monitor||runId!==analysisRunId)return;
                monitorStatus.textContent="Provider sementara tidak merespons: "+String(error?.message||error).slice(0,110)+". Akan dicoba lagi dalam 60 detik.";
              }
              if(activeYouTubeLiveMonitor===monitor)monitor.timer=setTimeout(poll,60000);
            };
            poll();
          });
          monitorActions.append(monitorButton,stopButton);
          monitorPanel.append(monitorTitle,monitorNote,monitorActions,monitorStatus);
          box.append(monitorPanel);
        }
        return;
      }
      let imageGallery=null,imageGalleryNote=null,imageGalleryAction=null;
      if(imageResult?.ok&&imageData.ok&&imageItems.length){
        const grid=make("div","aryanzz-inline-image-grid");
        const galleryImageUrls=[];
        imageItems.forEach((item,index)=>{
          const previewUrl=safeGalleryImageProxy(item.previewUrl||item.downloadUrl);
          const downloadUrl=safeGalleryImageProxy(item.downloadUrl||item.previewUrl);
          if(!previewUrl||!downloadUrl)return;
          galleryImageUrls.push(previewUrl.href);
          const card=make("article","aryanzz-inline-image-card");
          const preview=make("a","aryanzz-inline-image-open");
          preview.href=previewUrl.href;preview.target="_blank";preview.rel="noopener noreferrer";preview.setAttribute("aria-label","Lihat gambar "+(index+1));
          const image=make("img","");
          image.loading="lazy";image.decoding="async";image.src=previewUrl.href;image.alt=item.title||"Gambar "+(index+1);
          preview.append(image);
          const dimensions=make("small","muted","Membaca resolusi asli…");
          image.addEventListener("load",()=>{dimensions.textContent=image.naturalWidth+" × "+image.naturalHeight+" px · gambar asli";},{once:true});
          image.addEventListener("error",()=>{dimensions.textContent="Resolusi asli tidak dapat dibaca dari provider.";},{once:true});
          const actions=make("div","aryanzz-inline-image-actions");
          const download=make("button","primary","↓ Unduh gambar");
          download.type="button";
          download.addEventListener("click",async()=>{
            download.disabled=true;download.textContent="Memeriksa gambar…";
            try{
              const response=await fetch(downloadUrl.href,{cache:"no-store",credentials:"same-origin",signal:downloadTimeoutSignal(90000)});
              if(!response.ok){const failure=await response.json().catch(()=>({}));throw new Error(failure.error||"Unduhan gambar gagal (HTTP "+response.status+").");}
              const mime=String(response.headers.get("content-type")||"").split(";")[0].trim().toLowerCase();
              if(!mime.startsWith("image/")||mime==="image/svg+xml")throw new Error("Server tidak mengirim file gambar yang valid. Respons JSON/HTML ditolak agar tidak tersimpan sebagai gambar.");
              const blob=await response.blob();
              if(!blob.size)throw new Error("File gambar kosong.");
              const head=new Uint8Array(await blob.slice(0,16).arrayBuffer());
              const valid=(mime==="image/bmp"&&head[0]===0x42&&head[1]===0x4d)||(head[0]===0xff&&head[1]===0xd8&&head[2]===0xff)||(head[0]===0x89&&head[1]===0x50&&head[2]===0x4e&&head[3]===0x47)||(head[0]===0x47&&head[1]===0x49&&head[2]===0x46)||(head[0]===0x52&&head[1]===0x49&&head[2]===0x46&&head[8]===0x57&&head[9]===0x45&&head[10]===0x42&&head[11]===0x50)||(head[4]===0x66&&head[5]===0x74&&head[6]===0x79&&head[7]===0x70);
              if(!valid)throw new Error("Isi file tidak cocok dengan format gambar. File tidak disimpan.");
              await saveBrowserBlob(blob,item.filename||("aryanzz-image-"+(index+1)+".jpg"),card,"⬇ Simpan gambar");
              download.textContent="Gambar siap ✓";
            }catch(error){
              download.textContent="Gagal · coba lagi";
              const note=make("small","warning",String(error.message||error));card.append(note);download.disabled=false;
            }
          });
          actions.append(download);
          const edit=make("button","tag","✎ Edit di Photo Studio");
          edit.type="button";
          edit.addEventListener("click",async()=>{
            edit.disabled=true;edit.textContent="Membuka Photo Studio…";
            try{
              const opened=window.aryanzzShowPanel?.("imageTools");
              if(opened!=="imageTools")throw new Error("Photo Studio belum dapat dibuka.");
              if(!window.ARYANZZPhotoStudio?.openRemoteImage)throw new Error("Photo Studio belum siap. Muat ulang halaman lalu coba lagi.");
              await window.ARYANZZPhotoStudio.openRemoteImage(downloadUrl.href);
            }catch(error){
              edit.disabled=false;edit.textContent="✎ Coba lagi di Photo Studio";
              const note=make("small","warning",String(error?.message||"Gambar gagal dibuka di Photo Studio."));
              card.append(note);
            }
          });
          if(item.sourceUrl){
            const source=make("a","tag","Sumber ↗");
            source.href=item.sourceUrl;source.target="_blank";source.rel="noopener noreferrer";
            actions.append(source);
          }
          actions.append(edit);
          card.append(preview,dimensions,actions);grid.append(card);
        });
        if(grid.childElementCount){
          imageGallery=grid;
          updateLinkKindEvidence(grid.childElementCount);
          imageGalleryNote=make("small","muted",grid.childElementCount+" foto ditemukan · resolusi asli dipertahankan tanpa menaikkan angka kualitas secara palsu.");
          imageGalleryAction=make("button","tag","▶ Buat video slideshow (tanpa audio sumber)");
          imageGalleryAction.type="button";
          imageGalleryAction.addEventListener("click",async()=>{
            imageGalleryAction.disabled=true;
            try{
              const result=await createPhotoSlideshow(galleryImageUrls,box,imageGalleryAction,imageData.title||"aryanzz-photo");
              imageGalleryNote.textContent=grid.childElementCount+" foto · video "+result.extension.toUpperCase()+" siap ("+(result.size>=1048576?(result.size/1048576).toFixed(1)+" MB":Math.ceil(result.size/1024)+" KB")+"). Audio asli postingan tidak disertakan.";
            }catch(error){
              imageGalleryAction.disabled=false;
              imageGalleryAction.textContent="Coba buat video slideshow lagi";
              const note=make("small","warning","Video slideshow gagal dibuat: "+String(error?.message||error));
              box.append(note);
            }
          });
          // Keep trusted MP4 in a mixed photo post; unverified video
          // candidates on TikTok Photo Mode must not be treated as real MP4.
          const verifiedPhotoVideo=(info.formats||[]).some(item=>
           item?.mode==="video"&&item?.verified===true&&item?.downloadUrl);
          if(!hasAnyFormat||((isTikTokPhotoPost||isTikTokResolvedPhotoPost)&&!verifiedPhotoVideo)){
            box.replaceChildren();
            box.append(make("b","youtube-title",imageData.title||("Foto dari "+detectedPlatform)),imageGallery,imageGalleryNote,imageGalleryAction);
            return;
          }
        }
      }
      // Generic pages can expose an audio recording and artwork together.
      // Keep the gallery without suppressing the audio controls. A real
      // TikTok Photo Mode still follows its dedicated path above.
      const galleryHasAudio=(info.formats||[]).some(item=>
        item?.mode==="audio"&&(isYouTube?!!(item.url||item.downloadUrl):directMediaSourceAvailable(info,item)));
      if(!hasVideoFormat&&!galleryHasAudio&&imageGallery){
        box.replaceChildren(make("b","youtube-title",imageData.title||info.title||"Galeri foto"),imageGallery,imageGalleryNote,imageGalleryAction);
        return;
      }
      const tiktokPhotoOnly=(isTikTokPhotoPost||isTikTokResolvedPhotoPost)&&!imageGallery;
      const photoSource=tiktokPhotoOnly?verifiedTikTokPhotoSource(info.canonicalUrl||url.href):null;
      const photoPage=photoSource?new URL(photoSource):null;
      const photoItemId=photoPage?.pathname.match(/\/photo\/(\d{8,})\/?$/)?.[1];
      const photoEmbed=photoItemId&&!(info.formats||[]).some(item=>item?.mode==="video"&&item?.verified===true&&item?.downloadUrl)
        ?new URL("/player/v1/"+photoItemId,photoPage.origin):null;
      if(photoEmbed)photoEmbed.searchParams.set("controls","1");
      if(tiktokPhotoOnly&&!photoEmbed){
        box.replaceChildren(make("b","youtube-title","TikTok Photo Mode terdeteksi"),
          make("p","warning","Foto asli belum dapat diverifikasi. Unduhan foto dan pembuatan slideshow tidak tersedia untuk hasil ini."),
          make("p","muted",imageData.retryable?"Penyedia tidak merespons atau sedang membatasi permintaan. Coba lagi nanti atau gunakan file foto yang kamu miliki.":"Jika kamu memiliki foto aslinya, gunakan file tersebut untuk membuat slideshow."));
        const official=verifiedTikTokPhotoSource(info.canonicalUrl);
        if(official){
          const sourceLink=make("a","tag","Buka postingan di TikTok");
          sourceLink.href=official;sourceLink.target="_blank";sourceLink.rel="noopener noreferrer";
          box.append(sourceLink);
        }
        return;
      }
      if(isTikTokPlatform&&!imageGallery&&(photoEmbed||!hasAnyFormat&&info.embedUrl)){
        box.replaceChildren();
        const title=make("b","youtube-title",info.title||"Video TikTok");
        const meta=make("small","warning",["Pratinjau saja · unduhan belum tersedia",info.embedAuthor||""].filter(Boolean).join(" · "));
        const wrap=make("div","ary-video-preview-wrap ary-tiktok-player");
        const frame=make("iframe","youtube-embed-frame");
        const embed=photoEmbed||new URL(info.embedUrl);
        if(embed.origin!=="https://www.tiktok.com"||!/^\/player\/v1\/\d{8,}$/.test(embed.pathname))throw new Error("Alamat player TikTok tidak valid.");
        frame.src=embed.href;
        frame.title="Pemutar resmi TikTok · "+(info.title||"video");
        frame.loading="lazy";frame.referrerPolicy="strict-origin-when-cross-origin";
        frame.allow="accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture; web-share";
        const dimensionFormat=(info.formats||[]).find(item=>item?.mode==="video"&&Number(item.width)>0&&Number(item.height)>0);
        const embedWidth=Number(info.width||info.videoWidth||dimensionFormat?.width)||9;
        const embedHeight=Number(info.height||info.videoHeight||dimensionFormat?.height)||16;
        const embedAspect=embedWidth+" / "+embedHeight;
        const embedRatio=embedWidth/embedHeight;
        wrap.style.setProperty("--ary-tiktok-aspect",embedAspect);
        wrap.style.setProperty("--ary-tiktok-width",Math.max(1,Math.min(420,window.innerWidth-48,window.innerHeight*.74*embedRatio))+"px");
        frame.allowFullscreen=true;
        frame.style.cssText="display:block;width:100%;height:100%;min-height:0;margin:0 auto;border:0;border-radius:14px;background:#000;aspect-ratio:"+embedAspect;
        const status=make("small","muted",photoEmbed?"Geser untuk melihat foto di pratinjau TikTok.":info.downloadProbeChecked?"Pratinjau resmi TikTok.":"Memuat pemutar resmi TikTok · durasi akan muncul saat player mengirim metadata.");
        const onPlayerMessage=event=>{
          if(event.origin!=="https://www.tiktok.com"||event.source!==frame.contentWindow)return;
          const message=event.data;
          if(!message||message["x-tiktok-player"]!==true)return;
          if(photoEmbed){
            if(message.type==="onPlayerError")status.textContent="Pratinjau foto gagal dimuat. Buka postingan di TikTok.";
            return;
          }
          if(message.type==="onCurrentTime"&&message.value&&typeof message.value==="object"){
            const current=Number(message.value.currentTime),total=Number(message.value.duration);
            if(Number.isFinite(total)&&total>0){
              const fmt=value=>Math.floor(value/60)+":"+String(Math.floor(value%60)).padStart(2,"0");
              status.textContent="Player TikTok aktif · "+(Number.isFinite(current)?fmt(Math.max(0,current))+" / ":"")+fmt(total);
            }
          }else if(message.type==="onPlayerReady")status.textContent="Player TikTok siap · tekan putar untuk memulai video.";
          else if(message.type==="onStateChange"&&Number(message.value)===1)status.textContent="Video TikTok sedang diputar.";
          else if(message.type==="onPlayerError")status.textContent="Player TikTok tidak dapat memutar video ini. Periksa akses publik di TikTok.";
        };
        window.addEventListener("message",onPlayerMessage);
        wrap.append(frame);
        const note=make("p","ary-player-note",photoEmbed?(imageData.code==="CREATOR_DOWNLOAD_DISABLED"?"Kreator menonaktifkan simpan foto.":"Ini unggahan foto, bukan video MP4. Foto belum bisa diunduh lewat ARYANZZ. Di TikTok, pilih Bagikan → Simpan foto jika tersedia."):info.downloadProbeChecked?"File MP4 atau MP3 dari sumber belum lolos pemeriksaan. Pratinjau masih tersedia.":"Hanya pratinjau resmi. Tidak ada file MP4 yang bisa diunduh dari tautan ini.");
        const source=make("a","tag",photoEmbed?"Buka postingan di TikTok ↗":"Buka video di TikTok ↗");
        source.href=photoEmbed?photoSource:"https://www.tiktok.com/video/"+encodeURIComponent(info.embedId||"");
        source.target="_blank";source.rel="noopener noreferrer";
        const preview=make("details","ary-tiktok-preview-details");
        preview.append(make("summary","","Lihat pratinjau TikTok"),wrap,status);
        box.append(title,meta,note,source,preview);
        return;
      }
      if(info.isLive&&!hasVideoFormat&&!imageGallery){
        box.replaceChildren(
          make("b","youtube-title","● LIVE TERDETEKSI"),
          make("p","warning",info.error||"Siaran langsung sedang berlangsung. ARYANZZ mengenali halaman LIVE, tetapi tidak merekam siaran aktif."),
          make("p","muted","Setelah siaran selesai dan platform menerbitkan arsip/replay, tempel tautan arsip tersebut untuk memeriksa unduhan.")
        );
        const source=make("a","tag","Buka siaran di platform ↗");source.href=url.href;source.target="_blank";source.rel="noopener noreferrer";box.append(source);
        return;
      }
      if(info.isUpcoming&&!hasVideoFormat&&!imageGallery){
        box.replaceChildren(make("b","youtube-title","◷ SIARAN AKAN DIMULAI"),make("p","muted",info.error||"Halaman siaran terjadwal terdeteksi. File video belum tersedia untuk diunduh."));
        const source=make("a","tag","Buka halaman siaran ↗");source.href=url.href;source.target="_blank";source.rel="noopener noreferrer";box.append(source);
        return;
      }
      if(!hasAnyFormat&&!imageGallery){
        const audioOnlyCatalog=!!catalogPlatform?.mediaModes?.includes("audio")&&!catalogPlatform?.mediaModes?.includes("video");
        if(audioOnlyCatalog){
          box.replaceChildren();
          const audioCard=make("section","ary-audio-source-card");
          const sourceHead=make("div","ary-audio-source-head");
          const art=String(info.thumbnail||"");
          if(/^https:\/\//i.test(art)){
            const cover=make("img","ary-audio-source-art");cover.src=art;
            cover.alt="Sampul audio";cover.loading="lazy";sourceHead.append(cover);
          }else sourceHead.append(make("span","ary-audio-source-art","♫"));
          const details=make("div","ary-audio-source-info");
          details.append(make("small","",String(catalogPlatform?.name||selectedPlatform).toUpperCase()),
            make("b","",info.title||"Audio"));
          if(info.artist)details.append(make("small","",info.artist));
          sourceHead.append(details);audioCard.append(sourceHead);box.append(audioCard);
          const audioEngine=window.ARYANZZAudioMP3;
          const direct=!!audioEngine?.publicAudioUrl?.(url.href);
          const feedback=make("div","ary-audio-one-tap-state muted","");
          feedback.setAttribute("aria-live","polite");
          if(direct){
            const downloadButton=make("button","primary ary-audio-one-tap","⬇ Periksa MP3 asli");
            downloadButton.type="button";
            if(info.offlineMetadataOnly||window.ARYANZZ_NETWORK_MODE==="offline")
              feedback.textContent="Info tersimpan · gunakan Online untuk unduh MP3.";
            downloadButton.addEventListener("click",()=>audioEngine?.downloadSmart?.({
              url:url.href,title:info.title||"",artist:info.artist||info.uploader||"",platform:selectedPlatform
            },downloadButton,feedback,192));
            audioCard.append(downloadButton);
          }else{
            feedback.classList.add("warning");
            feedback.textContent=selectedPlatform==="spotify"
              ?"Spotify dapat diputar melalui pemutar resminya, tetapi tidak menyediakan file MP3 unduhan."
              :selectedPlatform==="youtube"
              ?"YouTube diputar melalui pemutar resmi. ARYANZZ tidak mengubah stream YouTube menjadi file MP3."
              :"Sumber ini belum menyediakan file MP3 publik yang dapat diverifikasi. Pemutar resmi tetap dapat digunakan jika tersedia.";
          }
          audioCard.append(feedback);
          const playerHost=make("div","ary-audio-source-player");
          const playerMounted=window.ARYANZZAudioMP3?.mountInlinePlayer?.(playerHost,url.href,{
            title:info.title||"Audio",platform:catalogPlatform?.name||selectedPlatform,thumbnail:info.thumbnail
          });
          if(playerMounted)audioCard.append(playerHost);
          else{
            const sourceLink=make("a","ary-audio-source-link","▶ Buka sumber resmi");
            sourceLink.href=info.externalUrl||url.href;sourceLink.target="_blank";sourceLink.rel="noopener noreferrer";
            audioCard.append(sourceLink);
          }
          return;
        }
        if(isYouTube){
          const audioRequested=requestedMediaMode==="audio";
          const diagnostics=Array.isArray(info.diagnostics)?info.diagnostics:[];
          const verificationText=String(info.error||info.providerMessage||"");
          const youtubeServerVerificationRequired=
            info.code==="YOUTUBE_SERVER_VERIFICATION_REQUIRED"||
            info.errorCode==="YOUTUBE_SERVER_VERIFICATION_REQUIRED"||
            /YOUTUBE_SERVER_VERIFICATION_REQUIRED/i.test(verificationText)||
            /verifikasi keamanan/i.test(verificationText)||
            diagnostics.some(item=>{
              const message=String(item?.error||item?.message||"");
              return (/LOGIN_REQUIRED/i.test(message)&&/not a bot|automated|bot check/i.test(message))||
                /sign in to confirm.{0,40}not a bot/i.test(message);
            });
          const warningMessage=youtubeServerVerificationRequired
            ?"Server YouTube meminta verifikasi keamanan. Ini bukan berarti video privat; file MP4/MP3 belum dapat diverifikasi dari koneksi server."
            :audioRequested
              ?"Pemeriksa belum menerima URL file audio yang diizinkan untuk video ini. Ini bukan kegagalan MP4, dan metadata playlist saja tidak menyediakan MP3."
              :"Tautan YouTube dikenali, tetapi sumber belum menyediakan file MP4 yang dapat diverifikasi.";
          const detailMessage=youtubeServerVerificationRequired
            ?"Video tetap dapat diputar melalui pemutar YouTube resmi. Unduhan hanya dapat dicoba lagi ketika penyedia mengizinkan akses."
            :audioRequested
              ?"Jika kamu pemilik file audio, gunakan tautan unduhan langsung atau unggah berkas di Audio Studio. Tidak ada konversi audio otomatis dari halaman YouTube yang dibatasi."
              :"Pemutaran tetap tersedia melalui pemutar YouTube resmi. Pilihan unduhan hanya muncul jika sumber menyediakan format yang benar-benar dapat diakses.";
          box.replaceChildren(
            make("b","youtube-title",info.title&&info.title!=="Video YouTube"?info.title:(audioRequested?"Audio masih diperiksa":"Video YouTube dikenali")),
            make("p","warning",warningMessage),
            make("p","muted",detailMessage)
          );
          if(audioRequested){
            const playerHost=make("div","ary-youtube-audio-player");
            window.ARYANZZAudioMP3?.mountInlinePlayer?.(playerHost,url.href,{
              title:info.title||"Audio YouTube",platform:"YouTube",thumbnail:info.thumbnail
            });
            box.append(playerHost);
          }else{
            const original=make("a","tag","Buka video di YouTube");
            original.href=url.href;original.target="_blank";original.rel="noopener noreferrer";box.append(original);
            const videoId=url.hostname.toLowerCase().includes("youtu.be")
              ?url.pathname.split("/").filter(Boolean)[0]
              :url.searchParams.get("v")||url.pathname.match(/\/(?:shorts|live|embed)\/([A-Za-z0-9_-]{11})/)?.[1];
            if(/^[A-Za-z0-9_-]{11}$/.test(String(videoId||""))){
              const frame=make("iframe","youtube-embed-frame");
              frame.src="https://www.youtube-nocookie.com/embed/"+videoId;
              frame.title="Tonton YouTube · "+(info.title||"video");
              frame.loading="lazy";frame.allowFullscreen=true;
              frame.allow="autoplay; encrypted-media; picture-in-picture; fullscreen";
              const preview=make("div","youtube-embed-wrap");preview.append(frame);box.append(preview);
            }
          }
          // No MP3 download button is shown without a verified audio stream.
          return;
        }
        box.replaceChildren(make("b","youtube-title",requestedMediaMode==="audio"?"Audio belum tersedia dari penyedia":"Media belum dapat diambil"),make("p","warning",info.error||"Penyedia tidak mengembalikan URL file audio/video yang dapat diunduh."));
        return;
      }
      box.replaceChildren();
      const header = make("div", "youtube-heading");
      const details = make("div", "youtube-details");
      details.append(make("b", "youtube-title", info.title || info.filename || "Media siap diunduh"));
      const detectedKindLabel=updateLinkKindEvidence(imageGallery?imageGallery.childElementCount:0)?.label||"";
      const authorLabel=[info.uploader,info.author].flatMap(author=>typeof author==="string"?[author]:[author?.nickname,author?.name,author?.uniqueId])
        .find(value=>typeof value==="string"&&value.trim())||"";
      const mediaMetaLine=make("small","muted",[info.extractor||info.sourceLabel||platformName(url),authorLabel,detectedKindLabel,info.width&&info.height?Number(info.width)+" × "+Number(info.height)+" px":"",info.isLiveArchive?"Arsip siaran langsung":"",duration(info.duration),info.size?(info.size/1048576).toFixed(1)+" MB":""].filter(Boolean).join(" · "));
      details.append(mediaMetaLine);
      if(info.isLive)details.append(make("small","warning","● Siaran LIVE terdeteksi · unduhan file aktif tidak tersedia."));
      else if(info.isUpcoming)details.append(make("small","muted","◷ Siaran belum dimulai."));
      else if(info.isLiveArchive&&!hasVideoFormat)details.append(make("small","muted","Arsip siaran langsung sedang diproses oleh platform."));
      if(isYouTube&&info.thumbnail){
        try{
          const imageUrl=new URL(info.thumbnail);
          if(imageUrl.protocol==="https:"){
            const thumbAction=make("a","youtube-thumb-download","↓ Unduh thumbnail YouTube");
            thumbAction.href="/api/youtube/hybrid/thumbnail?url="+encodeURIComponent(imageUrl.href)+"&title="+encodeURIComponent(info.title||"aryanzz-thumbnail")+"&instance="+encodeURIComponent(info.instance||"");
            thumbAction.download=safeFilename((info.title||"aryanzz-thumbnail")+".jpg","aryanzz-thumbnail.jpg");
            thumbAction.rel="noopener";
            thumbAction.setAttribute("aria-label","Unduh gambar thumbnail YouTube");
            details.append(thumbAction);
          }
        }catch{}
      }
      header.append(details);
      box.append(header);
      const showGalleryAfterAudio=!!imageGallery&&!hasVideoFormat&&galleryHasAudio;
      if(imageGallery&&!showGalleryAfterAudio){box.append(imageGallery,imageGalleryNote,imageGalleryAction);}
      const audioPreview=(info.formats||[]).find(item=>
        item?.mode==="audio"&&item?.previewUrl&&item?.verified===true
      );
      if(audioPreview||requestedMediaMode==="audio"){
        const playerHost=make("div","ary-youtube-audio-player");
        const playerSource=audioPreview?.previewUrl||url.href;
        const mounted=window.ARYANZZAudioMP3?.mountInlinePlayer?.(playerHost,playerSource,{
          title:info.title||"Audio",platform:platformName(url),thumbnail:info.thumbnail,
          verified:!!audioPreview,previewUrl:audioPreview?.previewUrl
        });
        if(mounted)box.append(playerHost);
      }
      if(!isYouTube){
        const previewCandidates=(info.formats||[])
          .filter(item=>item.mode==="video"&&item.url&&(item.previewUrl||item.downloadUrl))
          .slice()
          .sort((a,b)=>{
            const aPreferred=!a.videoOnly&&["mp4","m4v"].includes(String(a.ext||"").toLowerCase())?0:1;
            const bPreferred=!b.videoOnly&&["mp4","m4v"].includes(String(b.ext||"").toLowerCase())?0:1;
            return aPreferred-bPreferred;
          })
          .filter((item,index,array)=>array.findIndex(candidate=>String(candidate.previewUrl||candidate.downloadUrl)===String(item.previewUrl||item.downloadUrl))===index)
          .slice(0,3);
        const previewFormat=previewCandidates[0]||null;
        if(previewFormat){
          const previewWrap=make("div","ary-video-preview-wrap ary-tiktok-player");
          const preview=make("video","v737-media-preview");
          preview.controls=true;
          preview.setAttribute("controls","");
          preview.controlsList="nodownload noplaybackrate noremoteplayback";
          preview.setAttribute("controlslist","nodownload noplaybackrate noremoteplayback");
          preview.disablePictureInPicture=true;
          preview.disableRemotePlayback=true;
          preview.playsInline=true;
          preview.preload="auto";
          preview.draggable=false;
          preview.setAttribute("webkit-playsinline","");
          preview.style.cssText="display:block;height:auto;max-width:100%;max-height:70svh;margin:0 auto;object-fit:contain;object-position:center;background:#000;border-radius:12px";
          preview.addEventListener("contextmenu",event=>event.preventDefault());
          preview.addEventListener("dragstart",event=>event.preventDefault());
          if(info.thumbnail)preview.poster=info.thumbnail;
          preview.setAttribute("aria-label","Pratinjau video "+(info.title||"media"));
          const previewStatus=make("small","muted","Memuat pratinjau video…");
          const playerControls=make("div","aryanzz-player-controls");
          playerControls.setAttribute("role","group");
          playerControls.setAttribute("aria-label","Kontrol pemutar video");
          const playToggle=make("button","aryanzz-player-control","▶");
          playToggle.type="button";playToggle.setAttribute("aria-label","Putar video");
          const seek=make("input","aryanzz-player-seek");
          seek.type="range";seek.min="0";seek.max="1000";seek.step="1";seek.value="0";seek.setAttribute("aria-label","Posisi video");
          const playerTime=make("span","aryanzz-player-time","0:00 / --:--");
          const muteToggle=make("button","aryanzz-player-control","🔊");
          muteToggle.type="button";muteToggle.setAttribute("aria-label","Bisukan video");
          const fullscreenToggle=make("button","aryanzz-player-control","⛶");
          fullscreenToggle.type="button";fullscreenToggle.setAttribute("aria-label","Layar penuh");
          playerControls.append(playToggle,seek,playerTime,muteToggle,fullscreenToggle);
          const playerClock=value=>{
            const seconds=Math.max(0,Math.floor(Number(value)||0));
            const hours=Math.floor(seconds/3600),minutes=Math.floor((seconds%3600)/60),remaining=String(seconds%60).padStart(2,"0");
            return hours?hours+":"+String(minutes).padStart(2,"0")+":"+remaining:minutes+":"+remaining;
          };
          const updatePlayerControls=()=>{
            const total=Number(preview.duration),current=Number(preview.currentTime)||0;
            seek.value=Number.isFinite(total)&&total>0?String(Math.max(0,Math.min(1000,Math.round(current/total*1000)))):"0";
            const metadataDuration=Number(info.duration||info.durationSeconds||info.videoDuration||0);
            const shownDuration=Number.isFinite(total)&&total>0?total:(Number.isFinite(metadataDuration)&&metadataDuration>0?metadataDuration:0);
            playerTime.textContent=playerClock(current)+" / "+(shownDuration>0?playerClock(shownDuration):"--:--");
            playToggle.textContent=preview.paused?"▶":"Ⅱ";
            playToggle.setAttribute("aria-label",preview.paused?"Putar video":"Jeda video");
            muteToggle.textContent=preview.muted||preview.volume===0?"🔇":"🔊";
            muteToggle.setAttribute("aria-label",preview.muted||preview.volume===0?"Aktifkan suara":"Bisukan video");
          };
          playToggle.addEventListener("click",()=>{
            if(preview.paused)preview.play().catch(()=>{if(!isCurrentPreview())return;previewStatus.textContent="Browser belum dapat memutar stream ini.";previewStatus.className="warning";});
            else preview.pause();
          });
          seek.addEventListener("input",()=>{
            const total=Number(preview.duration);
            if(Number.isFinite(total)&&total>0)preview.currentTime=total*(Number(seek.value)||0)/1000;
            updatePlayerControls();
          });
          muteToggle.addEventListener("click",()=>{preview.muted=!preview.muted;updatePlayerControls()});
          fullscreenToggle.addEventListener("click",()=>{
            if(document.fullscreenElement===previewWrap){document.exitFullscreen?.().catch?.(()=>{});return;}
            if(typeof previewWrap.requestFullscreen==="function")previewWrap.requestFullscreen().catch(()=>{});
            else if(typeof preview.webkitEnterFullscreen==="function")preview.webkitEnterFullscreen();
          });
          previewWrap.addEventListener("contextmenu",event=>event.preventDefault());
          ["loadedmetadata","durationchange","timeupdate","play","pause","ended","volumechange"].forEach(name=>preview.addEventListener(name,updatePlayerControls));
          let previewCandidateIndex=0,previewDirectFallbackTried=false,previewWatchdog=null,previewDeepRetryTriggered=false,bufferRecoveryTimer=null,previewReplaced=false;
          const isCurrentPreview=()=>!previewReplaced&&runId===analysisRunId;
          const clearPreviewWatchdog=()=>{
            if(previewWatchdog){clearTimeout(previewWatchdog);previewWatchdog=null;}
            if(bufferRecoveryTimer){clearTimeout(bufferRecoveryTimer);bufferRecoveryTimer=null;}
          };
          const previewSourceFor=(candidate,direct=false)=>{
            const source=safeUrl(direct?candidate?.url:(candidate?.previewUrl||candidate?.downloadUrl));
            if(!source)return null;
            if(direct)return source.protocol==="https:"?source:null;
            if(source.origin!==location.origin||source.pathname!=="/api/social-file")return null;
            source.searchParams.set("preview","1");
            return source;
          };
          const detachNativePreview=()=>{
            previewReplaced=true;
            clearPreviewWatchdog();
            window.removeEventListener("resize",applyIntrinsicRatio);
            // load() can dispatch more events after the replacement. All native
            // status handlers are guarded so those events cannot touch it.
            preview.pause();
            preview.removeAttribute("src");
            preview.load();
          };
          const showTikTokOfficialPlayer=()=>{
            if(!isCurrentPreview()||!isTikTokPlatform)return false;
            let embedUrl=String(info.embedUrl||"");
            if(!embedUrl){
              let canonical=null;try{canonical=safeUrl(info.canonicalUrl||url.href)}catch{}
              const itemId=String(info.embedId||canonical?.pathname.match(/\/(?:video|photo)\/(\d{8,})/i)?.[1]||url.pathname.match(/\/(?:video|photo)\/(\d{8,})/i)?.[1]||"");
              if(itemId){
                const embed=new URL("https://www.tiktok.com/player/v1/"+itemId);
                for(const [key,value] of Object.entries({controls:"1",timestamp:"1",description:"1",music_info:"1",rel:"0"}))embed.searchParams.set(key,value);
                embedUrl=embed.href;
              }
            }
            let embed;try{embed=new URL(embedUrl)}catch{return false}
            if(embed.origin!=="https://www.tiktok.com"||!/^\/player\/v1\/\d{8,}$/.test(embed.pathname))return false;
            const frame=make("iframe","youtube-embed-frame");
            frame.src=embed.href;frame.title="Pemutar resmi TikTok · "+(info.title||"video");
            frame.loading="lazy";frame.referrerPolicy="strict-origin-when-cross-origin";
            frame.allow="accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture; web-share";
            const dimensionFormat=(info.formats||[]).find(item=>item?.mode==="video"&&Number(item.width)>0&&Number(item.height)>0);
            const embedWidth=Number(info.width||info.videoWidth||dimensionFormat?.width)||9;
            const embedHeight=Number(info.height||info.videoHeight||dimensionFormat?.height)||16;
            const embedAspect=embedWidth+" / "+embedHeight;
            const embedRatio=embedWidth/embedHeight;
            previewWrap.style.setProperty("--ary-tiktok-aspect",embedAspect);
            previewWrap.style.setProperty("--ary-tiktok-width",Math.max(1,Math.min(420,window.innerWidth-48,window.innerHeight*.74*embedRatio))+"px");
            frame.allowFullscreen=true;
            frame.style.cssText="display:block;width:100%;height:100%;min-height:0;margin:0 auto;border:0;border-radius:14px;background:#000;aspect-ratio:"+embedAspect;
            const onPlayerMessage=event=>{
              if(runId!==analysisRunId||!frame.isConnected){
                window.removeEventListener("message",onPlayerMessage);
                return;
              }
              if(event.origin!=="https://www.tiktok.com"||event.source!==frame.contentWindow)return;
              const message=event.data;
              if(!message||message["x-tiktok-player"]!==true)return;
              if(message.type==="onCurrentTime"&&message.value&&typeof message.value==="object"){
                const current=Number(message.value.currentTime),total=Number(message.value.duration);
                if(Number.isFinite(total)&&total>0){
                  const fmt=value=>Math.floor(value/60)+":"+String(Math.floor(value%60)).padStart(2,"0");
                  previewStatus.textContent="Pratinjau TikTok · "+(Number.isFinite(current)?fmt(Math.max(0,current))+" / ":"")+fmt(total);
                  mediaMetaLine.textContent=[info.extractor||"TikTok",fmt(total),info.size?(info.size/1048576).toFixed(1)+" MB":""].filter(Boolean).join(" · ");
                }
              }
            };
            detachNativePreview();
            window.addEventListener("message",onPlayerMessage);
            previewWrap.replaceChildren(frame);
            previewStatus.textContent="Pratinjau TikTok · file unduhan diperiksa terpisah.";
            previewStatus.className="ary-player-status";
            return true;
          };
          const showUnavailablePreview=()=>{
            if(!isCurrentPreview())return;
            detachNativePreview();
            if(fast&&!previewDeepRetryTriggered&&runId===analysisRunId){
              previewDeepRetryTriggered=true;
              previewStatus.textContent="Pratinjau jalur cepat belum berhasil. Mencoba pemeriksaan lengkap otomatis…";
              checkLink(url,button,{deep:true});
              return;
            }
            const sourceLink=make("a","youtube-thumb-download","Buka video di "+platformName(url));
            sourceLink.href=url.href;sourceLink.target="_blank";sourceLink.rel="noopener";
            previewWrap.replaceChildren(sourceLink);
            previewStatus.textContent="Semua jalur pratinjau publik gagal. Video tetap dapat dibuka pada platform asal; ARYANZZ tidak akan menampilkan player 0:00 seolah-olah siap.";
            previewStatus.className="warning";
          };
          const setPreviewCandidate=(index,direct=false,reason="")=>{
            if(!isCurrentPreview())return false;
            const candidate=previewCandidates[index],source=previewSourceFor(candidate,direct);
            if(!source)return false;
            previewCandidateIndex=index;
            preview.src=source.href;preview.load();
            if(reason){previewStatus.textContent=reason+" · mencoba jalur pemutaran yang kompatibel…";previewStatus.className="muted";}
            clearPreviewWatchdog();
            armPreviewWatchdog();
            return true;
          };
          const tryNextPreviewCandidate=reason=>{
            if(previewCandidateIndex+1>=previewCandidates.length)return false;
            const next=previewCandidateIndex+1;
            return setPreviewCandidate(next,false,reason||"Stream sebelumnya gagal");
          };
          const applyIntrinsicRatio=()=>{
             const width=Number(preview.videoWidth)||0,height=Number(preview.videoHeight)||0;
             if(width>0&&height>0){
               const ratio=width/height;
               preview.dataset.aspectRatio=width+":"+height;
               preview.dataset.orientation=ratio<0.92?"portrait":ratio>1.08?"landscape":"square";
               preview.style.aspectRatio=width+" / "+height;
               preview.style.width=ratio<1?Math.min(box.clientWidth||720,window.innerHeight*.70*ratio)+"px":"100%";
               preview.style.maxWidth="100%";preview.style.maxHeight="70svh";preview.style.marginInline="auto";
               previewStatus.textContent="Rasio asli "+width+" × "+height+" px · "+(ratio<0.92?"Vertikal":ratio>1.08?"Horizontal":"Persegi")+" · "+(Number.isFinite(Number(preview.duration))?playerClock(preview.duration):"durasi belum tersedia");
             }else if(preview.readyState<1)previewStatus.textContent="Menunggu metadata video dari sumber…";
           };
           preview.addEventListener("loadedmetadata",()=>{
             if(!isCurrentPreview())return;
             clearPreviewWatchdog();
             applyIntrinsicRatio();
             const actual=Number(preview.duration),expected=Number(info.duration)||0;
             if(Number.isFinite(actual)&&actual>0){const mm=Math.floor(actual/60),ss=Math.floor(actual%60),dimensions=preview.videoWidth&&preview.videoHeight?preview.videoWidth+" × "+preview.videoHeight+" px":"";mediaMetaLine.textContent=[info.extractor||platformName(url),authorLabel,dimensions,mm+":"+String(ss).padStart(2,"0"),info.size?(info.size/1048576).toFixed(1)+" MB":""].filter(Boolean).join(" · ");}
             if(expected>0&&Number.isFinite(actual)&&Math.abs(actual-expected)>Math.max(3,expected*0.12)){
               previewStatus.textContent+=" · Periksa durasi: sumber "+expected.toFixed(1)+" detik";
               previewStatus.className="warning";
             }else previewStatus.className="muted";
           });
           preview.addEventListener("durationchange",applyIntrinsicRatio);
           preview.addEventListener("loadeddata",()=>{if(!isCurrentPreview())return;clearPreviewWatchdog();if(preview.videoWidth&&preview.videoHeight)applyIntrinsicRatio()});
           preview.addEventListener("error",()=>{
             if(!isCurrentPreview())return;
             clearPreviewWatchdog();
             if(!previewDirectFallbackTried){
               previewDirectFallbackTried=true;
               if(setPreviewCandidate(previewCandidateIndex,true,"Stream proxy gagal; mencoba CDN sumber"))return;
             }
             if(tryNextPreviewCandidate("Stream sebelumnya gagal"))return;
             if(!showTikTokOfficialPlayer())showUnavailablePreview();
           });
           preview.addEventListener("canplay",()=>{if(!isCurrentPreview())return;clearPreviewWatchdog();previewStatus.textContent="Video siap diputar · kontrol dan durasi aktif.";previewStatus.className="muted"});
           preview.addEventListener("playing",()=>{if(!isCurrentPreview())return;clearPreviewWatchdog();previewStatus.textContent="Video sedang diputar.";previewStatus.className="muted"});
           preview.addEventListener("waiting",()=>{
             if(!isCurrentPreview())return;
             if(preview.readyState<1){
               previewStatus.textContent="Menunggu metadata video dari sumber…";
               armPreviewWatchdog();
               return;
             }
             previewStatus.textContent="Buffering video · mencoba mempertahankan pemutaran.";
             // A stalled Range proxy should not lock a fast connection in an
             // endless spinner. Try the original HTTPS CDN once, retaining time.
             if(bufferRecoveryTimer||preview.paused||previewDirectFallbackTried)return;
             bufferRecoveryTimer=setTimeout(()=>{
               bufferRecoveryTimer=null;
               if(!isCurrentPreview()||preview.paused||preview.readyState>=3)return;
               const resume=Number(preview.currentTime)||0;
               previewDirectFallbackTried=true;
               preview.addEventListener("loadedmetadata",()=>{
                 if(!isCurrentPreview())return;
                 if(resume>0&&Number.isFinite(preview.duration)&&resume<preview.duration){
                   try{preview.currentTime=resume}catch{}
                 }
                 preview.play().catch(()=>{});
               },{once:true});
               setPreviewCandidate(previewCandidateIndex,true,"Mengalihkan pratinjau ke sumber HTTPS langsung");
             },7000);
           });
           preview.addEventListener("stalled",()=>{
             if(!isCurrentPreview())return;
             if(preview.readyState<1){previewStatus.textContent="Sumber lambat merespons; mencoba jalur lain…";armPreviewWatchdog();}
             else{previewStatus.textContent="Koneksi video tertahan. Pemutar mencoba melanjutkan secara otomatis.";previewStatus.className="warning";}
           });
           const armPreviewWatchdog=()=>{
             if(previewWatchdog||!isCurrentPreview())return;
             previewWatchdog=setTimeout(()=>{
               previewWatchdog=null;
               if(!isCurrentPreview()||preview.readyState>=1)return;
               if(!previewDirectFallbackTried){
                 previewDirectFallbackTried=true;
                 if(setPreviewCandidate(previewCandidateIndex,true,"Metadata belum tiba; mencoba CDN sumber"))return;
               }
               if(!tryNextPreviewCandidate("Waktu tunggu metadata habis")&&!showTikTokOfficialPlayer())showUnavailablePreview();
             },6500);
           };
           setPreviewCandidate(0,false,"Memuat pratinjau video");
           window.addEventListener("resize",applyIntrinsicRatio,{passive:true});
           previewWrap.append(preview);
           updatePlayerControls();
           box.append(previewWrap,previewStatus);
        }
      }
      if(isYouTube){
        const hasServerMp4=Array.isArray(info.serverMp4Heights)&&info.serverMp4Heights.length>0;
        const retryWait=Number(info.serverMp4RetryAfterSeconds)||0;
        const providerText=info.providerReady?"Metadata sumber ditemukan · akses file diuji saat unduh":hasServerMp4
          ?"Format MP4 tambahan terdeteksi.":String(info.serverMp4Error||info.providerMessage||"Sumber sedang sibuk.").slice(0,220)+
            (retryWait?" Coba lagi setelah "+retryWait+" detik.":"");
        const providerNote=make("p",info.providerReady||hasServerMp4?"youtube-provider-state":"youtube-provider-state is-offline",providerText);
        box.append(providerNote);
      }

      const formatLabel = make("label", "label", "FORMAT");
      const mode = make("select", "field");
      mode.id = "aryMode";
      const premiumResolutions=window.ARYANZZMembership?.canDownloadPremiumQuality?.()===true;
      const serverMp4Heights=(Array.isArray(info.serverMp4Heights)?info.serverMp4Heights:[])
        .map(Number).filter(height=>[144,180,240,360,480,720,1080,1440,2160,4320].includes(height)&&height<=(premiumResolutions?4320:1080));
      // A recognized track-page domain only identifies the provider. It does not
      // prove that a source file can be encoded at the chosen output bitrate.
      const hasAudioSource=info.serverMp3Available===true||(info.formats||[]).some(item=>
        item.mode==="audio"&&(isYouTube?!!(item.url||item.downloadUrl):directMediaSourceAvailable(info,item)));
      const isAudioOnlyCatalog=!!catalogPlatform?.mediaModes?.includes("audio")&&!catalogPlatform?.mediaModes?.includes("video");
      [["video",isYouTube?"Video · MP4 + audio otomatis":"Video · MP4 / WebM"],["audio",isYouTube?"Audio saja":"Audio MP3 / M4A"]].forEach(([value,label]) => {
        const option = make("option", "", label);
        option.value = value;
        mode.append(option);
      });
      if (info.type === "audio"||isAudioOnlyCatalog) mode.value = "audio";
      // Playlist "Periksa Audio / MP3" explicitly enters audio inspection.
      // The actual extension remains source-defined (MP3, M4A, Opus, etc.).
      if(requestedMediaMode)mode.value=requestedMediaMode;
      const hasProviderDownloadFormats=Array.isArray(info.formats)&&info.formats.some(item=>item?.downloadUrl);
      if(info.providerName==="Hybrid"||info.providerName==="Self-hosted yt-dlp"||hasProviderDownloadFormats){
        const videoOption=mode.querySelector('option[value="video"]');
        const audioOption=mode.querySelector('option[value="audio"]');
        const hasVideo=isYouTube?(serverMp4Heights.length>0||youtubeRestoredMp4Formats(info).some(item=>!youtubeRequiresLocalMux(item)||youtubeAdaptiveMp4Safe(item,info.formats,info.duration,Number(navigator.deviceMemory)||4)))
          :(info.formats||[]).some(item=>item.mode==="video"&&(hasProviderDownloadFormats?!!item.downloadUrl&&["mp4","m4v","webm"].includes(String(item.ext||"").toLowerCase())&&(!item.videoOnly||(info.formats||[]).some(audio=>audio.mode==="audio"&&!!audio.downloadUrl&&(item.ext==="webm"?["webm","opus","ogg"].includes(String(audio.ext||"").toLowerCase()):["m4a","aac","mp3"].includes(String(audio.ext||"").toLowerCase()))&&(!item.instance||!audio.instance||item.instance===audio.instance))):true));
        const hasAudio=hasAudioSource;
        if(videoOption)videoOption.disabled=!hasVideo;
        if(audioOption)audioOption.disabled=!hasAudio;
        if(!hasVideo&&hasAudio)mode.value="audio";
        if(hasProviderDownloadFormats&&!hasVideo&&(info.formats||[]).some(item=>item.mode==="video")){
          const note=make("small","warning","Video terdeteksi, tetapi provider tidak menyediakan file video dengan format asli yang dapat diunduh.");
          box.append(note);
        }
      }
      const qualityLabel = make("label", "label", "KUALITAS");
      qualityLabel.style.marginTop = "12px";
      const quality = make("select", "field");
      quality.id = "aryQuality";
      const qualityHint=make("p","youtube-quality-hint","");
      const outputNameLabel=make("label","label","NAMA FILE HASIL");
      outputNameLabel.style.marginTop="12px";
      const outputNameWrap=make("div","ary-output-name-wrap");const outputName=make("input","field");outputName.id="aryOutputName";outputName.type="text";outputName.maxLength=90;outputName.value=info.title||"aryanzz-media";outputName.autocomplete="off";outputName.placeholder="Nama file hasil unduhan";outputName.spellcheck=false;outputNameWrap.append(outputName);

      const directMedia=info.directMedia===true&&!!info.extension&&!info.extractor;
      const providerAudioFormats=(info.formats||[]).filter(item=>item.mode==="audio"&&item.downloadUrl);
      const hasCompatibleProviderAudio=item=>providerAudioFormats.some(audio=>(item.ext==="webm"?["webm","opus","ogg"]:["m4a","aac","mp3"]).includes(String(audio.ext||"").toLowerCase())&&(!item.instance||!audio.instance||item.instance===audio.instance));
      const browserYoutubeFormats=isYouTube?youtubeRestoredMp4Formats(info)
        .filter(item=>!youtubeRequiresLocalMux(item)||youtubeAdaptiveMp4Safe(item,info.formats,info.duration,Number(navigator.deviceMemory)||4)):[];
      const serverMp4Formats=serverMp4Heights
        .filter(height=>!browserYoutubeFormats.some(item=>Number(item.height)===height))
        .map(height=>({mode:"video",ext:"mp4",height,videoOnly:false,serverMp4:true}));
      const qualityFormats=isYouTube?[...browserYoutubeFormats,...serverMp4Formats]
        :hasProviderDownloadFormats?(info.formats||[]).filter(item=>item.mode==="video"&&item.downloadUrl&&["mp4","m4v","webm"].includes(String(item.ext||"").toLowerCase())&&(!item.videoOnly||hasCompatibleProviderAudio(item))):info.formats||[];
      const suppressedAdaptiveFormats=isYouTube?youtubeRestoredMp4Formats(info).filter(item=>youtubeRequiresLocalMux(item)&&!youtubeAdaptiveMp4Safe(item,info.formats,info.duration,Number(navigator.deviceMemory)||4)):[];
      // Never fabricate 2K/4K/8K: only enumerate genuine validated source
      // variants. Premium Ultra/Max yearly unlocks heights beyond 1080p.
      const heights = Array.isArray(qualityFormats)
        ? [...new Set(qualityFormats.map(item => Number(typeof item === "number" ? item : item.height))
          .filter(n => Number.isFinite(n)&&n>=100&&n<=(premiumResolutions?4320:1080)))].sort((a,b) => a-b)
        : [];
      const hasKnownVideoHeight=qualityFormats.some(item=>Number(item?.height)>0);
      const onlyLockedVideo=!premiumResolutions&&!heights.length&&[
        ...qualityFormats.map(item=>Number(item?.height)),
        ...(Array.isArray(info.serverMp4Heights)?info.serverMp4Heights.map(Number):[])
      ].some(height=>height>1080);
      const unknownOriginalVideo=!isYouTube&&hasProviderDownloadFormats&&qualityFormats.length>0&&!hasKnownVideoHeight;
      const hasVideoTransfer=directMedia||heights.length>0||unknownOriginalVideo;
      const videoUnavailableMessage=onlyLockedVideo
        ?"Sumber hanya menampilkan resolusi di atas 1080p. Paket Tahunan Ultra/Max diperlukan untuk kualitas tersebut."
        :isYouTube&&suppressedAdaptiveFormats.length
          ?"Resolusi sumber memerlukan penggabungan video dan audio yang terlalu berat untuk perangkat ini."
          :"Sumber belum mengirim resolusi video yang dapat diperiksa. Tidak ada kualitas pengganti yang dipilih otomatis.";
      const progressiveHeights=[...new Set((qualityFormats||[]).filter(item=>item.mode==="video"&&(isYouTube?String(item.ext||"").toLowerCase()==="mp4":["mp4","m4v","webm"].includes(item.ext))&&!item.videoOnly&&Number(item.height)>0).map(item=>Number(item.height)))].sort((a,b)=>a-b);
      const adaptiveHeights=[...new Set((info.formats||[]).filter(item=>item.mode==="video"&&["mp4","webm"].includes(item.ext)&&item.videoOnly&&Number(item.height)>0).map(item=>Number(item.height)))].sort((a,b)=>a-b);
      if(!hasVideoTransfer){
        const unavailable=make("option","","Kualitas sumber belum tersedia");unavailable.value="";unavailable.disabled=true;unavailable.selected=true;quality.append(unavailable);quality.disabled=true;
      }else if(directMedia){
        const sourceOption=make("option","","Original · file sumber");sourceOption.value="0";quality.append(sourceOption);quality.disabled=true;
        qualityLabel.textContent="KUALITAS SUMBER";
        const audioOption=mode.querySelector('option[value="audio"]'),videoOption=mode.querySelector('option[value="video"]');
        if(info.type==="audio"){mode.value="audio";if(videoOption)videoOption.disabled=true}
        else{mode.value="video";if(audioOption)audioOption.disabled=true}
        mode.disabled=true;
      }else{
        const available = heights;
        // Prefer a real HD/FHD source by default, not a 360p source
        // when a genuine 720p or 1080p stream is available.
        const reliableAvailable=isYouTube?[...new Set(qualityFormats.filter(item=>!youtubeRequiresLocalMux(item)).map(item=>Number(item.height)).filter(height=>available.includes(height)))]:available;
        const defaultPool=reliableAvailable.length?reliableAvailable:available;
        const quickHeight=defaultPool.filter(height=>height>=720&&height<=1080).sort((a,b)=>b-a)[0]||defaultPool.filter(height=>height<=1080).sort((a,b)=>b-a)[0]||defaultPool[0]||0;
        if(unknownOriginalVideo){
          const original=make("option","","Kualitas asli · ukuran diperiksa sebelum unduh");
          original.value="0";original.selected=true;quality.append(original);quality.disabled=true;qualityLabel.textContent="KUALITAS SUMBER";
        }else{
          const advertisedYouTubeHeights=[...new Set((info.formats||[])
            .filter(item=>item?.mode==="video"&&Number(item.height)>0&&["mp4","webm","m4v"].includes(String(item.ext||"").toLowerCase()))
            .map(item=>Number(item.height)))];
          const labelQuality=value=>value===1440?"2K (1440p)":value===2160?"4K (2160p)":value===4320?"8K (4320p)":value+"p";
          const qualityOptions=isYouTube
            ?available.map(value=>[value,labelQuality(value)+(serverMp4Heights.includes(Number(value))&&!browserYoutubeFormats.some(item=>Number(item.height)===Number(value))?" · MP4 server":" · MP4 + audio asli")])
            :available.map(value=>{
              const candidates=(qualityFormats||[]).filter(item=>Number(item.height)===Number(value));
              const best=candidates.slice().sort((a,b)=>(a.videoOnly?1:0)-(b.videoOnly?1:0)||(Number(b.bitrate)||0)-(Number(a.bitrate)||0))[0];
              const estimate=best?estimateFormatBytes(best,info.duration):{bytes:0,exact:false};
              const size=estimate.bytes?" · "+(estimate.exact?"":"±")+formatDownloadSize(estimate.bytes):"";
              return [value,labelQuality(value)+(hasProviderDownloadFormats?" · uji file saat unduh":" · tersedia")+size+(best?.videoOnly?" · gabung audio":"")];
            });
          qualityOptions.forEach(([value,label]) => {
            const option = make("option", "", label);
            option.value = String(value);
            if (Number(value) === quickHeight) option.selected = true;
            if(isYouTube){
              const direct=qualityFormats.filter(item=>Number(item.height)===Number(value));
              const ready=direct.length>0;
              const best=direct.slice().sort((a,b)=>(a.videoOnly?1:0)-(b.videoOnly?1:0)||(Number(b.bitrate)||0)-(Number(a.bitrate)||0))[0];
              const estimate=best?estimateFormatBytes(best,info.duration):{bytes:0,exact:false};
              const size=estimate.bytes?" · "+(estimate.exact?"":"±")+formatDownloadSize(estimate.bytes):"";
              option.disabled=!ready;
              option.textContent=label+(ready?(best?.serverMp4?" · MP4 server":best?.videoOnly||best?.ext!=="mp4"?" · MP4 gabung audio":" · MP4 langsung")+size+" · uji akses saat unduh":" · sumber MP4 belum tersedia");
            }
            quality.append(option);
          });
        }
      }
      const updateQualityHint=()=>{
        const height=Number(quality.value)||0,estimate=youtubeQualityEstimate(info,height);
        qualityHint.hidden=mode.value==="audio";
        if(qualityHint.hidden)return;
        if(!hasVideoTransfer){qualityHint.textContent=videoUnavailableMessage;return;}
        if(directMedia){
          qualityHint.textContent="File asli dapat diunduh pada resolusi sumber. Kualitas tidak dapat dinaikkan atau dibuat-buat.";
          return;
        }
        if(!isYouTube){
          if(!heights.length){
            qualityHint.textContent="Provider mengirim kualitas asli. Resolusi tidak dapat dipaksakan; 2K–8K memerlukan paket Tahunan Ultra/Max dan sumber yang mendukung.";
            return;
          }
          const candidates=(qualityFormats||[]).filter(item=>Number(item.height)===height);
          const best=candidates.slice().sort((a,b)=>(Number(b.bitrate)||0)-(Number(a.bitrate)||0))[0];
          const estimate=best?estimateFormatBytes(best,info.duration):{bytes:0,exact:false};
          const size=estimate.bytes?(estimate.exact?"Ukuran sumber: ":"Perkiraan ukuran: ±")+formatDownloadSize(estimate.bytes)+". ":"";
          qualityHint.textContent=(best?.videoOnly?"Video "+height+"p dan audio terpisah memerlukan penggabungan. ":hasProviderDownloadFormats?"Resolusi dilaporkan sumber; file belum diperiksa. ":"Resolusi progresif asli dari sumber. ")+size+(premiumResolutions?"Akses Tahunan Ultra/Max: hingga 8K bila sumber benar-benar menyediakan file.":"Kualitas di atas 1080p memerlukan Tahunan Ultra/Max.");
          return;
        }
        const direct=qualityFormats.filter(item=>Number(item.height)===height).sort((a,b)=>(youtubeRequiresLocalMux(a)?1:0)-(youtubeRequiresLocalMux(b)?1:0))[0];
        if(!direct){qualityHint.textContent=info.serverMp4Error||"MP4 pada kualitas ini belum tersedia dari sumber publik. Pilih kualitas lain yang benar-benar tersedia.";return;}
        if(direct.serverMp4){qualityHint.textContent="MP4 "+height+"p akan dibuat di server, lalu diverifikasi sebagai satu file video dengan audio sebelum dikirim ke Chrome.";return;}
        if(youtubeRequiresLocalMux(direct)){qualityHint.textContent="Video "+height+"p memerlukan penggabungan media. Ukuran sumber sesuai batas perangkat; ARYANZZ akan menggabungkan lalu memvalidasi satu MP4.";return;}
        const sizeEstimate=estimateFormatBytes(direct,info.duration);
        const size=sizeEstimate.bytes?(sizeEstimate.exact?"Ukuran sumber: ":"Perkiraan ukuran: ±")+formatDownloadSize(sizeEstimate.bytes)+". ":"";
        qualityHint.textContent="MP4 satu file asli "+height+"p, video dan audio sudah menyatu dari sumber. "+size+"File yang muat di memori diperiksa utuh lebih dulu; file besar diteruskan ke Chrome tanpa penggabungan.";
      };
      const speedLabel=make("label","label","KECEPATAN");
      speedLabel.style.marginTop="12px";
      const speedSelect=make("select","field");
      speedSelect.id="aryDownloadSpeed";
      [[0,"Otomatis · Wi-Fi / data seluler"],[1,"Hemat · 1 jalur"],[2,"Stabil · 2 jalur"],[3,"Normal · 3 jalur"],[4,"Cepat · 4 jalur"],[5,"Maksimal · 5 jalur"]].forEach(([value,label])=>{const option=make("option","",label);option.value=String(value);if(value===(Number(window.ARYANZZ_NETWORK_PROFILE)||0))option.selected=true;speedSelect.append(option)});
      speedLabel.hidden=!(isYouTube||hasProviderDownloadFormats);speedSelect.hidden=speedLabel.hidden;
      const audioHint = make("p","muted",directMedia?"Unduhan langsung memakai pengelola unduhan Chrome.":isYouTube?(progressiveHeights.length?"MP4 utuh yang sesuai batas perangkat diperiksa sebelum dikirim ke Chrome.":"Sebagian kualitas memerlukan penggabungan video dan audio. Hanya kualitas yang sesuai batas perangkat yang ditampilkan."):"Tautan platform memerlukan sumber publik yang mendukung unduhan.");
      audioHint.hidden=true;
      const tiktokOptions=isTikTokPlatform?make("details","ary-tiktok-download-options"):null;
      if(tiktokOptions)tiktokOptions.append(make("summary","","Kualitas, bitrate, dan nama file"));
      (tiktokOptions||box).append(formatLabel, mode, qualityLabel, quality, qualityHint, outputNameLabel, outputNameWrap, speedLabel, speedSelect);
      outputName.addEventListener("input",()=>{info.outputName=outputName.value.trim().slice(0,90);});
      info.outputName=outputName.value.trim();

      const progress = make("div", "progress-track is-idle");
      progress.setAttribute("role","progressbar");
      progress.setAttribute("aria-label",isYouTube?"Progres unduhan dan penggabungan":"Kesiapan tautan unduhan");
      progress.setAttribute("aria-valuemin","0");
      progress.setAttribute("aria-valuemax","100");
      progress.setAttribute("aria-valuenow","0");
      const bar = make("div", "progress-fill");
      bar.style.width = "0%";
      progress.append(bar);
      const progressText = make("p", "muted download-progress-text", "Siap. Tekan Unduh untuk memulai satu file hasil.");
      const progressMeta = make("small","download-progress-meta","Siap diunduh.");
      const audioFormat=make("select","field");
      audioFormat.id="aryAudioFormat";
      const sourceAudioChoices=info.serverMp3Available===true?[["mp3","MP3 · yt-dlp + FFmpeg"]]:(info.providerName==="Hybrid"||hasProviderDownloadFormats)?[...new Set((info.formats||[]).filter(item=>item.mode==="audio").map(item=>String(item.ext||"").toLowerCase()).filter(Boolean))].map(ext=>[ext,ext.toUpperCase()]):[["mp3","MP3"],["m4a","M4A"]];
      const canSaveOriginalAudio=!isYouTube&&!directMedia&&info.providerName!=="Self-hosted yt-dlp"&&
        (info.formats||[]).some(item=>item.mode==="audio"&&directMediaSourceAvailable(info,item));
      const audioChoices=!hasAudioSource?[]:!directMedia&&sourceAudioChoices.length
        ?[["mp3","MP3 · Konversi audio"],...sourceAudioChoices.filter(([ext])=>ext!=="mp3")]
        :sourceAudioChoices;
      if(canSaveOriginalAudio)audioChoices.push(["source-audio","Audio asli · tanpa konversi"]);
      audioChoices.forEach(([value,label])=>{const option=make("option","",label);option.value=value;audioFormat.append(option)});
      audioFormat.hidden=true;
      const audioLabel=make("label","label","FORMAT AUDIO");
      audioLabel.style.marginTop="12px";audioLabel.hidden=true;
      const bitrateLabel=make("label","label","BITRATE MP3 HASIL");
      bitrateLabel.title="Bitrate hasil konversi tidak menambah detail yang tidak ada pada audio sumber."
      bitrateLabel.style.marginTop="12px";bitrateLabel.hidden=true;
      const audioBitrate=make("select","field");
      audioBitrate.id="aryAudioBitrate";
      [["128","128 kbps"],["192","192 kbps · rekomendasi"],["256","256 kbps"],["320","320 kbps"]].forEach(([value,label])=>{const option=make("option","",label);option.value=value;if(value==="192")option.selected=true;audioBitrate.append(option)});
      audioBitrate.hidden=true;
      (tiktokOptions||box).append(audioLabel,audioFormat,bitrateLabel,audioBitrate);
      const actions = make("div", "feature-row");
      const start = make("button", "primary youtube-start", isYouTube&&!info.providerReady&&!serverMp4Heights.length?"MP4 belum tersedia":"⬇ Unduh MP4");
      start.type = "button";
      const cancel=make("button","tag youtube-cancel","Batalkan");cancel.type="button";cancel.hidden=true;
      const canStart=!isYouTube||(mode.value==="audio"?hasAudioSource:qualityFormats.length>0);
      start.disabled=!canStart;
      if(!canStart)start.title="Belum ada file MP4 atau MP3 terverifikasi dari sumber ini.";
      const fav = make("button", "tag youtube-favorite", "♡ Favorit");
      fav.type = "button";
      fav.addEventListener("click", () => favorite(url.href, info.title || url.href, fav));
      actions.append(start, cancel, fav);
      let offlineSave=null;
      if(hasProviderDownloadFormats&&!isYouTube&&!directMedia){
        offlineSave=make("button","tag","Simpan offline");offlineSave.type="button";
        const refreshOfflineSave=()=>{
          const offline=window.ARYANZZ_NETWORK_MODE==="offline";
          offlineSave.disabled=offline||!navigator.onLine;
          offlineSave.title=offline?"Aktifkan Mode Online untuk menyimpan file baru.":!navigator.onLine?"Koneksi internet diperlukan untuk menyimpan file offline.":"Simpan file media terverifikasi ke perangkat agar dapat diputar dan diunduh tanpa internet.";
        };
        offlineSave.addEventListener("click",async()=>{
          if(!window.ARYANZZOfflineMedia?.saveMedia){progressMeta.textContent="Modul penyimpanan offline belum siap. Muat ulang halaman.";return;}
          const selectedMode=mode.value==="audio"?"audio":"video";
          let candidates=(info.formats||[]).filter(item=>item?.mode===selectedMode&&item?.downloadUrl&&!item.videoOnly);
          if(selectedMode==="video")candidates=candidates.filter(item=>["mp4","m4v","webm"].includes(String(item.ext||"").toLowerCase()));
          else candidates=candidates.filter(item=>["mp3","m4a","aac","opus","ogg","wav","flac"].includes(String(item.ext||"").toLowerCase()));
          if(selectedMode==="audio"&&audioFormat.value)candidates.sort((a,b)=>(a.ext===audioFormat.value?-1:0)-(b.ext===audioFormat.value?-1:0));
          if(selectedMode==="video"&&Number(quality.value)>0)candidates.sort((a,b)=>Math.abs((Number(a.height)||0)-Number(quality.value))-Math.abs((Number(b.height)||0)-Number(quality.value)));
          const candidate=candidates[0];
          if(!candidate){progressMeta.textContent="Provider tidak menyediakan format yang dapat disimpan offline.";return;}
          offlineSave.disabled=true;offlineSave.textContent="Menyimpan…";
          try{
            const result=await window.ARYANZZOfflineMedia.saveMedia(candidate.downloadUrl,{title:info.title||"Media ARYANZZ",sourceUrl:url.href});
            offlineSave.textContent=result.alreadySaved?"Sudah tersimpan ✓":"Tersimpan offline ✓";
            progressMeta.textContent=(result.alreadySaved?"File ini sudah ada":"File berhasil disimpan di perangkat")+" · "+formatDownloadSize(result.size)+". Kini dapat diputar dan diunduh saat offline.";
          }catch(error){
            offlineSave.textContent="Simpan offline";
            progressMeta.textContent=String(error?.message||error).slice(0,260);
            refreshOfflineSave();
          }
        });
        window.addEventListener("aryanzz:network-mode-change",refreshOfflineSave);
        window.addEventListener("online",refreshOfflineSave);
        window.addEventListener("offline",refreshOfflineSave);
        refreshOfflineSave();
        actions.append(offlineSave);
      }
      const engineStatus=make("small","youtube-engine-status","");engineStatus.hidden=true;
      const clearEngineStatus=()=>{engineStatus.hidden=true;engineStatus.style.display="none";engineStatus.textContent="";};
      if(tiktokOptions){
        if(hasAudioSource&&hasVideoTransfer&&audioFormat.querySelector('option[value="mp3"]')){
          const quickAudio=make("button","tag","Unduh MP3");
          quickAudio.type="button";
          quickAudio.addEventListener("click",()=>startTikTokAudio(mode,audioFormat,start,cancel));
          actions.insertBefore(quickAudio,cancel);
        }
        box.append(actions,tiktokOptions,progress,progressText,progressMeta,engineStatus);
      }else box.append(progress, progressText, progressMeta, engineStatus, actions);
      if(showGalleryAfterAudio){box.append(imageGallery,imageGalleryNote,imageGalleryAction);}
      if(isAudioOnlyCatalog){
        addAudioDiscovery(box,info.title||"");
      }
      // YouTube MP4 uses verified provider streams plus a bounded server fallback,
      // with device-aware local muxing and final file validation.
      // Platform-specific native resolver remains independent of removed third-party bridges.
      cancel.addEventListener("click",()=>{
        if(activeDownloadController&&!activeDownloadController.signal.aborted)activeDownloadController.abort();
        if(activeDownloadFfmpeg){try{activeDownloadFfmpeg.terminate()}catch{}activeDownloadFfmpeg=null;aryanzzFfmpegPromise=null;publishDownloadState();}
        cancel.disabled=true;cancel.textContent="Membatalkan…";
      });
      mode.addEventListener("change", () => {
        quality.disabled = mode.value === "audio"||directMedia||!heights.length;
        qualityLabel.style.opacity = mode.value === "audio" ? ".45" : "1";
        audioFormat.hidden=mode.value!=="audio"||directMedia||audioChoices.length===0;
        audioLabel.hidden=audioFormat.hidden;
        audioBitrate.hidden=mode.value!=="audio"||!hasAudioSource||directMedia||audioFormat.value!=="mp3";
        bitrateLabel.hidden=audioBitrate.hidden;
        start.textContent=directMedia?"Unduh file asli":mode.value==="audio"?(audioFormat.value==="mp3"?"⬇ Unduh MP3":audioFormat.value==="source-audio"?"⬇ Unduh audio asli":"⬇ Unduh "+String(audioFormat.value||"audio").toUpperCase()):hasVideoTransfer?"⬇ Unduh MP4":"MP4 belum tersedia";
        start.disabled=mode.value==="video"&&!hasVideoTransfer||mode.value==="audio"&&!hasAudioSource;
        speedLabel.hidden=isYouTube||mode.value==="audio"||info.providerName==="Public API";speedSelect.hidden=speedLabel.hidden;
        updateQualityHint();
        progressMeta.textContent=mode.value==="audio"?(!hasAudioSource?"Sumber belum memberikan file audio yang bisa diunduh. Mengganti bitrate tidak akan membuat file tersedia.":"Target: 1 file audio · ukuran tergantung sumber."):isYouTube?"MP4 langsung atau digabung dari video dan audio yang cocok.":"Target: 1 file MP4 · ukuran tergantung sumber.";
      });
      quality.addEventListener("change",updateQualityHint);
      audioFormat.addEventListener("change",()=>mode.dispatchEvent(new Event("change")));
      mode.dispatchEvent(new Event("change"));
      start.addEventListener("click", async () => {
        // An explicit bitrate always uses the verified file + encoder path;
        // a one-click Original MP3 shortcut intentionally saves the source as-is.
        box.querySelectorAll("[data-ary-mp3-manual-save],[data-aryanzz-retry-download]").forEach(link=>link.remove());
        box.querySelector(".v851-complete-panel")?.remove();
        box.querySelector(".ary-youtube-source-help")?.remove();
        box.querySelector(".ary-video-result-details")?.remove();
        box.querySelector(".ary-video-result-filename")?.remove();
        box.dataset.downloadResultMode=mode.value;
        box.classList.remove("v851-download-complete");
        resetDownloadRate(progressMeta);
        clearEngineStatus();
        delete progressText.dataset.downloadHandoff;
        delete progress.dataset.exactPreparation;
        progress.hidden=false;
        const runController=new AbortController();activeDownloadController=runController;activeDownloadFfmpeg=null;publishDownloadState();
        cancel.hidden=false;cancel.disabled=false;cancel.textContent="Batalkan";
        start.disabled = true;
        mode.disabled = true;
        quality.disabled = true;
        audioFormat.disabled=true;audioBitrate.disabled=true;speedSelect.disabled=true;
        start.textContent = "Memproses…";
        progress.classList.remove("is-idle");
        progress.classList.add("is-indeterminate");
        progress.classList.remove("is-failed");
        bar.style.width="0%";
        progress.removeAttribute("aria-valuenow");
        progressText.textContent=mode.value==="audio"?"Memeriksa file audio sumber…":isYouTube?"Memeriksa MP4 dan pasangan audionya…":"Memeriksa tautan unduhan…";
        const speedName=({1:"Speed",3:"Max Speed",5:"Mega Speed"})[Number(speedSelect.value)]||"Max Speed";
        const effectivePlan=socialNetworkPlan(Number(speedSelect.value)||0);
        progressMeta.textContent=isYouTube&&mode.value==="video"
          ?"Memeriksa MP4 serta audio asli. Penggabungan hanya dinyatakan selesai setelah validasi file."
          :"Target: "+(mode.value==="audio"?"1 file audio":"1 file video (MP4/WebM)")+" · memeriksa file sumber sebelum memilih cara transfer.";
        try {
          const downloadInfo={...info,outputName:safeFilename(outputName.value||info.title||"aryanzz-media")};
          const selectedHeight=mode.value==="audio"?(Number(quality.value)||480):(Number(quality.value)||0);
          if(mode.value==="video"&&(!hasVideoTransfer||
            !directMedia&&!unknownOriginalVideo&&!heights.includes(selectedHeight)))
            throw new Error(videoUnavailableMessage);
          const serverOnlyQuality=isYouTube&&mode.value==="video"&&serverMp4Heights.includes(selectedHeight)&&
            !browserYoutubeFormats.some(item=>Number(item.height)===selectedHeight);
          const filename=serverOnlyQuality
            ?await downloadServerMp4(url.href,selectedHeight,bar,progressText,progressMeta,downloadInfo)
            :isYouTube&&downloadInfo.providerName!=="Public API"
              ?await downloadYouTube(url.href,mode.value,selectedHeight,bar,progressText,progressMeta,downloadInfo,audioFormat.value,Number(speedSelect.value)||3,undefined,Number(audioBitrate.value)||192)
              :await downloadFile(url.href,mode.value,selectedHeight,bar,progressText,downloadInfo,audioFormat.value,progressMeta,Number(audioBitrate.value)||192);
          start.textContent = "⬇ Unduh lagi";start.disabled=false;mode.disabled=directMedia;
          quality.disabled=mode.value==="audio"||directMedia||quality.options.length<=1;
          audioFormat.disabled=false;audioBitrate.disabled=false;speedSelect.disabled=false;
          // Keep the real byte stats and the final validation or handoff status.
          // A browser click is a request to save, not an OS completion signal.
          const label=progressText.dataset.downloadHandoff==="native"?"Diserahkan ke Chrome":"Permintaan simpan diserahkan ke Chrome";
          if(mode.value==="video"){
            const name=make("small","ary-video-result-filename",filename);
            box.insertBefore(name,actions);
          }else{
            const complete=make("div","v851-complete-panel");
            complete.append(make("div","v851-complete-copy",label),make("small","",filename));
            box.insertBefore(complete,actions);
          }
          cancel.hidden=true;
        } catch (error) {
          progress.classList.remove("is-indeterminate");progress.classList.add("is-failed");
          bar.style.width="0%";progress.setAttribute("aria-valuenow","0");
          const fullError=String(error?.message||error||"Unduhan gagal.");
          const cancelled=runController.signal.aborted||/dibatalkan/i.test(fullError);
          const deniedYoutube=isYouTube&&mode.value==="video"&&!cancelled&&/HTTP 403|HTTP 404|HTTP 410|HTTP 429|stream tidak tersedia atau ditolak|provider menolak stream|FFMPEG|memori|RAM|penggabungan video dan audio|MP4 instan|MP4 langsung|Merakit MP4|Menyiapkan MP4/i.test(fullError);
          const audioEncoderFailed=!cancelled&&mode.value==="audio"&&audioFormat.value==="mp3"&&
            (["FFMPEG_LOAD_FAILED","AUDIO_MP3_CONVERSION_FAILED"].includes(error?.code)||/FFmpeg|Encoder MP3/i.test(fullError));
          const deniedYoutubeAudio=isYouTube&&mode.value==="audio"&&!cancelled&&/HTTP 403|HTTP 404|HTTP 410|HTTP 429|stream tidak tersedia atau ditolak|provider menolak stream|expired|signature/i.test(fullError);
          const unavailableVideo=!cancelled&&mode.value==="video"&&error?.code==="VIDEO_SOURCE_UNAVAILABLE";
          status(progressText,unavailableVideo?"File video belum tersedia dari sumber ini.":cancelled?"Unduhan dibatalkan.":deniedYoutube?"MP4 "+(quality.value?quality.value+"p ":"")+"belum dapat disiapkan dari sumber yang tersedia.":deniedYoutubeAudio?"Audio sumber ditolak oleh provider. ARYANZZ sudah mencoba pembaruan sumber; tidak ada file MP3 yang dianggap selesai tanpa validasi.":fullError.slice(0,300),!cancelled);
          progressMeta.textContent=unavailableVideo?"":cancelled?"Proses dihentikan. Kamu bisa mulai lagi.":audioEncoderFailed
            ?(canSaveOriginalAudio?"Konversi tidak selesai. Pilih Audio asli untuk mengunduh format sumber tanpa mengubah bitrate.":"Konversi tidak selesai. Tidak ada file MP3 hasil yang dikirim.")
            :deniedYoutube?"Tidak ada MP4 valid pada kualitas ini. Pilih kualitas lain yang benar-benar terdeteksi atau gunakan pemutar resmi.":deniedYoutubeAudio?"Tidak ada file audio valid. Coba lagi nanti atau gunakan pemutar resmi YouTube.":(mode.value==="audio"?"Belum ada file audio hasil. Periksa apakah sumber menyediakan file; bitrate lain tidak membuka akses sumber.":"Tidak ada file siap. Coba kualitas lain.");
          start.disabled=false;mode.disabled=false;quality.disabled=mode.value==="audio"||directMedia;audioFormat.disabled=false;audioBitrate.disabled=false;speedSelect.disabled=false;start.textContent="Coba lagi";
          if(unavailableVideo){
            const detail=make("details","ary-video-result-details");
            detail.append(make("summary","","Lihat detail sumber"),make("code","",fullError.slice(0,800)));
            actions.after(detail);
          }
          if(deniedYoutube||deniedYoutubeAudio){
            const help=make("div","ary-youtube-source-help");
            help.style.cssText="display:flex;flex-wrap:wrap;gap:8px;margin:12px 0;align-items:center";
            const lower=deniedYoutube?[...quality.options].filter(option=>!option.disabled).map(option=>Number(option.value)).filter(value=>value>0&&value<Number(quality.value)).sort((a,b)=>b-a)[0]:0;
            if(lower){
              const retry=make("button","tag","Coba "+lower+"p");
              retry.type="button";
              retry.addEventListener("click",()=>{
                quality.value=String(lower);quality.dispatchEvent(new Event("change"));retry.disabled=true;start.click();
              },{once:true});
              help.append(retry);
            }
            const official=document.createElement("a");
            official.className="tag";official.href=url.href;official.rel="noopener noreferrer";official.target="_blank";official.textContent="Buka video di YouTube";
            help.append(official);
            const detail=document.createElement("details");
            detail.style.cssText="width:100%;font-size:12px;overflow-wrap:anywhere";
            const summary=document.createElement("summary");summary.textContent="Lihat detail error sumber";
            const code=document.createElement("code");code.textContent=fullError.slice(0,1200);
            detail.append(summary,code);help.append(detail);
            actions.after(help);
          }
        } finally {
          clearEngineStatus();
          if(activeDownloadController===runController)activeDownloadController=null;
          activeDownloadFfmpeg=null;publishDownloadState();cancel.hidden=true;cancel.disabled=false;cancel.textContent="Batalkan";
        }
      });
      // A direct chat download click can continue after real media format
      // validation. Never send a download when the source has no supported
      // file, or when a subsequent inspection superseded this request.
      if(chatDownloadMode&&runId===analysisRunId){
        mode.value=chatDownloadMode;
        if(chatDownloadMode==="audio"&&audioFormat.querySelector('option[value="mp3"]'))
          audioFormat.value="mp3";
        mode.dispatchEvent(new Event("change"));
        const supported=mode.value===chatDownloadMode&&
         !mode.selectedOptions[0]?.disabled&&!start.disabled;
        if(supported){
          setTimeout(()=>{
            if(runId===analysisRunId&&start.isConnected&&!start.disabled&&
              mode.value===chatDownloadMode)start.click();
          },0);
        }else{
          progressMeta.textContent=chatDownloadMode==="audio"?
           "MP3 belum tersedia untuk sumber ini. Tidak ada file palsu yang diunduh.":
           "MP4 belum tersedia dari sumber ini. Pilih tautan/kualitas lain.";
          progressMeta.classList.add("warning");
        }
      }
    } catch (error) {
      if(runId!==analysisRunId)return;
      mediaKinds?.report({info:{},photos:0,route:mediaKinds.routeHint?.(url.href)});
      showError(out,error,url.href);
      if(fast&&runId===analysisRunId){
        const retry=make("button","tag ary-fast-link-retry","Coba pemeriksaan lengkap");
        retry.type="button";
        retry.addEventListener("click",()=>checkLink(url,button,{deep:true}),{once:true});
        const note=make("p","muted","Pemeriksaan cepat belum mendapatkan hasil yang cukup. Kamu bisa mencoba jalur lengkap jika sumber publik merespons lambat.");
        out.append(note,retry);
      }
    } finally {
      if(runId===analysisRunId){
        button.disabled = false;
        button.textContent = oldText;
      }
    }
  }
  document.addEventListener("aryanzz:platform-change",()=>{
    analysisRunId++;
    stopYouTubeLiveMonitor();
    if(activeDownloadController&&!activeDownloadController.signal.aborted)activeDownloadController.abort();
    if(activeDownloadFfmpeg){try{activeDownloadFfmpeg.terminate()}catch{}activeDownloadFfmpeg=null;}
    const out=$("downloadResult");
    if(out){
      out.querySelectorAll("video,audio").forEach(player=>{
        try{player.pause();player.removeAttribute("src");player.load();}catch{}
      });
      out.querySelectorAll("iframe").forEach(frame=>{try{frame.removeAttribute("src")}catch{}});
      out.replaceChildren();out.hidden=true;
    }
    const button=$("analyze");
    if(button){button.disabled=false;button.textContent="Periksa ↗";}
  });
  async function refreshBackendStatus(){
    const node=$("backendStatus");
    if(!node)return;
    try{
      const healthResponse=await fetch("/api/health",{cache:"no-store"});
      const health=await healthResponse.json().catch(()=>({}));
      if(!healthResponse.ok){
        node.dataset.state="warn";
        node.textContent=healthResponse.status===503?"Layanan sedang dalam perbaikan. Unduhan publik belum tersedia.":"Status layanan belum dapat diverifikasi.";
        return;
      }
      if(health.mode==="cloudflare-worker-zero-server-hybrid"&&health.youtubeDownloader){
        const hybridResponse=await fetch("/api/youtube/status",{cache:"no-store"});
        const hybrid=await hybridResponse.json().catch(()=>({}));
        node.dataset.state=hybridResponse.ok&&hybrid.provider==="Piped + Invidious hybrid"?"ok":"warn";
        node.textContent="Gratis · YouTube + provider sosial publik · MP4/MP3 jika tersedia.";
        return;
      }
      if(!health.platformExtraction){
        node.dataset.state="warn";
        node.textContent="Mode gratis · file langsung dan provider komunitas tersedia sesuai dukungan platform.";
        return;
      }
      const response=await fetch("/api/platform/status",{cache:"no-store"});
      const data=await response.json().catch(()=>({}));
      if(response.ok&&data.ok){
        node.dataset.state="ok";
        node.textContent="Backend terkonfigurasi · "+(data.backend||"yt-dlp")+(data.engine?" · "+data.engine:"");
      }else{
        node.dataset.state="warn";
        node.textContent="Backend terpasang tetapi belum siap. "+(data.message||data.error||"Coba lagi sebentar.")+" File media langsung tetap tersedia.";
      }
    }catch{
      node.dataset.state="warn";
      node.textContent="Gratis · file langsung lewat Chrome · tautan sosial lewat platform.";
    }
  }

  function installMediaViewer(){
    if(document.getElementById("aryanzzMediaViewer"))return;
    const dialog=document.createElement("dialog");dialog.id="aryanzzMediaViewer";dialog.className="ary-media-viewer";
    dialog.innerHTML='<div class="ary-media-viewer-head"><strong class="ary-media-viewer-title">Pratinjau media</strong><button type="button" data-viewer-close aria-label="Tutup">✕</button></div><div class="ary-media-viewer-stage"><div class="ary-media-viewer-content"></div></div><div class="ary-media-viewer-tools"><button type="button" data-viewer-zoom="-">−</button><button type="button" data-viewer-zoom="fit">Sesuaikan</button><button type="button" data-viewer-zoom="+">＋</button><button type="button" data-viewer-rotate>↻ Putar</button><span class="ary-media-viewer-hint">Geser untuk mengatur posisi · cubit untuk zoom</span></div>';
    document.body.append(dialog);
    const stage=dialog.querySelector(".ary-media-viewer-stage"),content=dialog.querySelector(".ary-media-viewer-content"),title=dialog.querySelector(".ary-media-viewer-title");
    let scale=1,rotation=0,x=0,y=0,pointers=new Map(),start=null,pinch=0;
    const paint=()=>{content.style.transform="translate("+x+"px,"+y+"px) scale("+scale+") rotate("+rotation+"deg)";};
    const reset=()=>{scale=1;rotation=0;x=0;y=0;paint();};
    const close=()=>{const v=content.querySelector("video");if(v)v.pause();dialog.close();content.replaceChildren();reset();};
    dialog.querySelector("[data-viewer-close]").addEventListener("click",close);
    dialog.addEventListener("click",e=>{if(e.target===dialog)close();});
    dialog.querySelectorAll("[data-viewer-zoom]").forEach(b=>b.addEventListener("click",()=>{const z=b.dataset.viewerZoom;if(z==="fit")reset();else scale=Math.max(.5,Math.min(5,scale+(z==="+"?.25:-.25)));paint();}));
    dialog.querySelector("[data-viewer-rotate]").addEventListener("click",()=>{rotation=(rotation+90)%360;paint();});
    stage.addEventListener("wheel",e=>{e.preventDefault();scale=Math.max(.5,Math.min(5,scale+(e.deltaY<0?.15:-.15)));paint();},{passive:false});
    stage.addEventListener("pointerdown",e=>{if(e.target.closest("video"))return;stage.setPointerCapture(e.pointerId);pointers.set(e.pointerId,true);start={x:e.clientX,y:e.clientY,ox:x,oy:y};});
    stage.addEventListener("pointermove",e=>{if(!pointers.has(e.pointerId)||!start)return;x=start.ox+e.clientX-start.x;y=start.oy+e.clientY-start.y;paint();});
    const end=e=>{pointers.delete(e.pointerId);if(!pointers.size)start=null;};stage.addEventListener("pointerup",end);stage.addEventListener("pointercancel",end);
    stage.addEventListener("touchstart",e=>{if(e.touches.length===2)pinch=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);},{passive:true});
    stage.addEventListener("touchmove",e=>{if(e.touches.length===2){const d=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);if(pinch){scale=Math.max(.5,Math.min(5,scale*d/pinch));paint();}pinch=d;}},{passive:true});
    stage.addEventListener("touchend",()=>{pinch=0;},{passive:true});
    document.addEventListener("click",e=>{
      const media=e.target.closest("#downloadResult img,#downloadResult video,#downloadResult iframe,#waQuoteTools .waq-preview,#waQuoteTools .waq-preview-box img,.aryanzz-inline-image-open img,.v674-search-result img");
      if(!media||dialog.open)return;
      e.preventDefault();
      const clone=media.cloneNode(true);clone.removeAttribute("id");clone.removeAttribute("hidden");
      if(clone.tagName==="VIDEO"){clone.controls=true;clone.removeAttribute("controlslist");clone.controlsList="";clone.autoplay=false;clone.style.maxWidth="100%";clone.style.maxHeight="100%";}
      if(clone.tagName==="IFRAME"){clone.style.width="min(92vw,900px)";clone.style.height="min(76svh,700px)";clone.style.border="0";clone.allowFullscreen=true;}
      if(clone.tagName==="IMG"){clone.draggable=false;clone.alt=media.alt||"Pratinjau gambar";clone.style.maxWidth="100%";clone.style.maxHeight="100%";}
      content.replaceChildren(clone);title.textContent=media.alt||media.getAttribute("aria-label")||"Pratinjau media";reset();
      if(typeof dialog.showModal==="function")dialog.showModal();else dialog.setAttribute("open","");
    },true);
    dialog.addEventListener("cancel",e=>{e.preventDefault();close();});
  }
  installMediaViewer();
  function startTikTokAudio(mode,audioFormat,start,cancel){
    if(start.disabled||!cancel.hidden||mode.querySelector('option[value="audio"]')?.disabled)return;
    mode.value="audio";
    audioFormat.value="mp3";
    mode.dispatchEvent(new Event("change"));
    if(!start.disabled)start.click();
  }
  function init() {
    const button = $("analyze");
    const input = $("url");
    if (button && input) {
      input.placeholder="Tempel tautan video, foto, atau audio";
      input.setAttribute("aria-label","Tautan media");
      input.setAttribute("inputmode","url");
      input.setAttribute("autocapitalize","off");
      input.setAttribute("spellcheck","false");
      const linkControls=make("div","ary-link-controls");
      linkControls.style.cssText="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:8px;align-items:center";
      const linkStatus=make("span","muted","Tempel satu tautan publik.");
      linkStatus.setAttribute("role","status");
      linkStatus.setAttribute("aria-live","polite");
      linkStatus.style.cssText="flex:1 1 130px;font-size:.85em;overflow-wrap:anywhere";
      const clear=make("button","tag ary-clear-link","Hapus");
      clear.type="button";clear.style.minHeight="44px";
      let lastLinkValue=normalizeMediaInput(input.value)?.href||input.value.trim();
      const syncLink=()=>{const u=normalizeMediaInput(input.value);
        linkStatus.textContent=!input.value.trim()?"Tempel satu tautan publik.":!u?"Tautan belum valid.":platformEntryForUrl(u)||platformName(u)!=="Direct Media URL"?platformName(u)+" terdeteksi.":directMediaDescriptorForUrl(u)?"File media terdeteksi.":"Periksa dukungan tautan.";
        clear.disabled=!input.value||button.disabled||!!activeDownloadController||!!activeDownloadFfmpeg;
      };
      clear.addEventListener("click",()=>{if(button.disabled||activeDownloadController||activeDownloadFfmpeg)return;analysisRunId++;stopYouTubeLiveMonitor();input.value="";const out=$("downloadResult");if(out){out.replaceChildren();out.hidden=true;}input.dispatchEvent(new Event("input",{bubbles:true}));input.focus();});
      input.addEventListener("input",()=>{
        const next=normalizeMediaInput(input.value)?.href||input.value.trim();
        if(next!==lastLinkValue){
          if(activeDownloadController||activeDownloadFfmpeg){input.value=lastLinkValue;syncLink();return;}
          lastLinkValue=next;
          analysisRunId++;
          stopYouTubeLiveMonitor();
          const out=$("downloadResult");
          if(out){
            out.querySelectorAll("video,audio").forEach(player=>{try{player.pause();player.removeAttribute("src");player.load();}catch{}});
            out.querySelectorAll("iframe").forEach(frame=>{try{frame.removeAttribute("src")}catch{}});
            out.replaceChildren();out.hidden=true;
          }
          button.disabled=false;button.textContent="Periksa tautan";
        }
        syncLink();
      });
      input.addEventListener("paste",event=>{
        const raw=event.clipboardData?.getData("text");
        if(!raw)return;
        const link=normalizeMediaInput(raw);
        if(!link)return;
        event.preventDefault();input.value=link.href;input.dispatchEvent(new Event("input",{bubbles:true}));
      });
      linkControls.append(clear,linkStatus);input.parentElement.before(linkControls);syncLink();
      if(navigator.clipboard?.readText){
        const paste=make("button","tag ary-paste-link","Tempel");
        paste.type="button";
        paste.setAttribute("aria-label","Tempel tautan dari papan klip");
        paste.style.minHeight="44px";
        linkControls.prepend(paste);
        paste.addEventListener("click",async ()=>{
          input.focus();
          const previous=input.value;
          try{
            const copied=await navigator.clipboard.readText();
            const link=normalizeMediaInput(copied.trim());
            if(!link)throw new Error("Tidak ada tautan");
            if(input.value!==previous)return;
            input.value=link.href;
            input.dispatchEvent(new Event("input",{bubbles:true}));
          }catch{
            const hint=$("linkMediaKindHelp");
            if(hint)hint.textContent="Tekan lama kolom tautan lalu pilih Tempel.";
            linkStatus.textContent="Izin clipboard tidak tersedia. Tekan lama kolom lalu pilih Tempel.";
          }
        });
      }
      const analyze = raw => {
        if(button.disabled||activeDownloadController||activeDownloadFfmpeg)return;
        const url = normalizeMediaInput(raw.trim());
        if (!url) {
          const out = $("downloadResult");
          if (out) {
            out.hidden = false;
            out.replaceChildren(make("b", "", "URL tidak valid"), make("p", "warning", "Masukkan tautan HTTP atau HTTPS yang benar."));
          }
          return;
        }
        input.value=url.href;lastLinkValue=url.href;syncLink();
        button.textContent="Periksa tautan";
        clear.disabled=true;
        void checkLink(url,button).finally(syncLink).catch(()=>{});
      };
      const pending = button.aryanzzTakePendingAnalysis?.();
      delete button.aryanzzTakePendingAnalysis;
      button.addEventListener("click", event => {
        event.preventDefault();
        event.stopImmediatePropagation();
        analyze(input.value);
      }, true);
      input.addEventListener("keydown", event => {
        if (event.key === "Enter" && !event.isComposing) {
          event.preventDefault();
          event.stopImmediatePropagation();
          button.click();
        }
      }, true);
      if (pending) analyze(pending.value);
    }
    refreshBackendStatus();
  }
  if (document.readyState === "loading" && !$("downloadResult")) document.addEventListener("DOMContentLoaded", init, {once:true});
  else init();
})();