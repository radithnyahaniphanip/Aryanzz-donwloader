import { discoverOpenMedia } from "./open-media-discovery.js";
import { searchCuratedVideos, getCuratedVideoFile } from "./curated-open-video.js";
import { searchCuratedAudio, getCuratedAudioFile } from "./curated-open-audio.js";
const BUILD_VERSION = "__ARYANZZ_VERSION__";
import { PLATFORM_CATALOG, PLATFORM_DOMAINS, PLATFORM_CATALOG_BY_ID, platformForHost } from "./platform-catalog.js";
import { handleAuthRequest, moderationGate, publicAuthFailureClass } from "./auth.js";
import {ageGate,ageGateEnabled,ageNavigationExpiry} from "./age-gate.js";
import { handleAIStudio } from "./ai-studio.js";
import { AI_CHAT_BODY_LIMIT, AI_VISION_BODY_LIMIT } from "./ai-upload-validation.js";
import { handleAryanzzPublicAPI } from "./aryanzz-api-keys.js";
import { MembershipStore } from "./membership-store.js";
import { handleTranslationApi } from "./i18n-translate.js";
import { handleLyricSearch } from "./music-lyrics-search.js";
import { handleApkBuilderRequest } from "./apk-builder-proxy.js";
import { handleApifyStore } from "./apify-store.js";
import { playlistApi } from "./playlist-workspace.js";
import { searchYouTubePlaylists } from "./ai-playlist-search.js";
import { handleDonghuaApi } from "./donghua-catalog.js";
import { fetchTikwmData } from "./tikwm-client.js";
import {scraprBridgeConfigured,scraprBridgeStatus,scraprBridgeCatalog,scraprMethodCandidates,scraprBridgeResolve} from "./scrapr-bridge.js";
import {scraprYoutubeInfo,handleScraprYoutubeRoute} from "./scrapr-youtube.js";
const MEDIA_EXT = new Set(["mp4","webm","mov","m4v","mkv","avi","mpeg","mpg","m2ts","mts","ts","3gp","ogv","asf","wmv","mp3","m4a","aac","wav","ogg","oga","flac","opus","wma","aiff","aif","mka"]);
const MAX_BYTES = 100 * 1024 * 1024;
const MUSIC_RELEASE_MANIFEST_CACHE_PATH = "/__aryanzz-internal/music-release-manifest-v1";
const MUSIC_RELEASE_MANIFEST_CACHE_TTL = 60;
const DEFAULT_PUBLIC_ORIGIN = "https://aryanzz-donwloader.aryanz.workers.dev";
function getPublicOrigin(env) {
  const configured = String(env?.ARYANZZ_PUBLIC_ORIGIN || DEFAULT_PUBLIC_ORIGIN).trim();
  try {
    const parsed = new URL(configured);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.pathname !== "/" || parsed.search || parsed.hash) return DEFAULT_PUBLIC_ORIGIN;
    return parsed.origin;
  } catch {
    return DEFAULT_PUBLIC_ORIGIN;
  }
}
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}})}

// Provider billing/credential error codes are used only to choose the
// established fallback. Do not expose provider diagnostics or setup hints.
function auddCanFallback(data){
  const detail=data?.error;
  const code=Number(detail&&typeof detail==="object"?(detail.error_code??detail.code):(data?.error_code??data?.code));
  return Number.isInteger(code)&&code>=900&&code<=905;
}
function recognitionUnavailable(status=502,message="Pengenalan lagu sedang tidak tersedia. Coba lagi nanti."){
  return json({ok:false,code:"recognition_unavailable",error:message,retryable:false},status);
}

function parseMediaUrl(raw){
  let u;try{u=new URL(raw)}catch{throw new Error("URL tidak valid.")}
  if(!["http:","https:"].includes(u.protocol))throw new Error("Hanya URL HTTP/HTTPS yang diizinkan.");
  if(u.username||u.password)throw new Error("URL dengan kredensial tidak diizinkan.");
  const h=u.hostname.toLowerCase().replace(/^\[|\]$/g,"");
  if(h==="localhost"||h.endsWith(".localhost")||h.endsWith(".local")||h==="::1"||h==="::"||
    /^127\./.test(h)||/^10\./.test(h)||/^192\.168\./.test(h)||/^169\.254\./.test(h)||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h)||/^fc[0-9a-f]{2}:/i.test(h)||/^fd[0-9a-f]{2}:/i.test(h)||/^fe80:/i.test(h))
    throw new Error("Alamat jaringan lokal tidak diizinkan.");
  const ext=(u.pathname.split(".").pop()||"").toLowerCase();
  if(!MEDIA_EXT.has(ext))throw new Error("Gunakan tautan file langsung MP4, WebM, MP3, atau format media yang didukung.");
  return {url:u,ext};
}
function fileName(u,ext){let n;try{n=decodeURIComponent(u.pathname.split("/").pop()||"")}catch{n=""}n=(n||"aryanzz-media."+ext).replace(/[^a-zA-Z0-9._-]/g,"_").slice(0,100);if(!n.includes("."))n+="."+ext;return n}
async function getUpstream(parsed,method="HEAD",range=null){
  let current=parsed;
  for(let i=0;i<5;i++){
    const headers={"user-agent":"ARYANZZ/73.7 media fetch"};
    if(method==="GET"&&range&&/^bytes=\d*-\d*(?:,\d*-\d*)*$/.test(range))headers.range=range;
    let response=await fetchSocialHeaders(current.url.toString(),{method,redirect:"manual",headers},15000);
    if(method==="HEAD"&&[403,405,501].includes(response.status)){
      await response.body?.cancel().catch(()=>{});
      response=await fetchSocialHeaders(current.url.toString(),{method:"GET",redirect:"manual",headers:{"user-agent":"ARYANZZ/73.7 media fetch","range":"bytes=0-0"}},15000);
      if(response.body)response.body.cancel().catch(()=>{});
    }
    if(![301,302,303,307,308].includes(response.status))return {response,parsed:current};
    const loc=response.headers.get("location");if(!loc)return {response,parsed:current};
    await response.body?.cancel().catch(()=>{});
    const redirected=new URL(loc,current.url);
    try{current=parseMediaUrl(redirected.href);}
    catch(error){
      // A direct, typed URL can redirect to an opaque signed CDN path.
      // Only accept safe HTTPS public hostnames and require a media MIME at the final response.
      const safe=safePublicMediaUrl(redirected.href),host=redirected.hostname.toLowerCase();
      if(!safe||!host.includes(".")||/^(?:\d{1,3}\.){3}\d{1,3}$/.test(host)||host.includes(":")||/\.(?:internal|test|invalid|local|localhost)$/.test(host)||/\.[a-z0-9]{2,5}$/i.test(redirected.pathname))throw error;
      current={url:safe,ext:current.ext,filenameUrl:current.filenameUrl||current.url,redirectWithoutExtension:true};
    }
  }
  throw new Error("Terlalu banyak pengalihan URL.");
}
const PLATFORM_HOSTS=PLATFORM_DOMAINS;
function isPlatformLink(raw){
  try{const u=new URL(raw);const h=u.hostname.toLowerCase();return ["http:","https:"].includes(u.protocol)&&PLATFORM_HOSTS.some(d=>h===d||h.endsWith("."+d));}catch{return false;}
}
const FREE_MEDIA_API="https://btch-downloader-api-green.vercel.app";
function freePlatformKey(raw){
  try{return platformForHost(new URL(raw).hostname)?.providerKey||null}catch{return null}
}
const SOCIAL_RATE_BUCKETS=new Map();
function socialRateLimited(request){
  const ip=request.headers.get("cf-connecting-ip")||"unknown",now=Date.now();
  let bucket=SOCIAL_RATE_BUCKETS.get(ip);
  if(!bucket||now-bucket.started>=60000)bucket={started:now,count:0};
  bucket.count++;SOCIAL_RATE_BUCKETS.set(ip,bucket);
  if(SOCIAL_RATE_BUCKETS.size>1200)for(const [key,value] of SOCIAL_RATE_BUCKETS)if(now-value.started>=60000)SOCIAL_RATE_BUCKETS.delete(key);
  return bucket.count>30;
}
function safePublicMediaUrl(raw){
  try{
    const u=new URL(raw),h=u.hostname.toLowerCase().replace(/^\[|\]$/g,"");
    if(u.protocol!=="https:"||u.username||u.password||u.port)return null;
    if(h==="localhost"||h.endsWith(".localhost")||h.endsWith(".local")||h==="::"||h==="::1"||/^127\./.test(h)||/^10\./.test(h)||/^192\.168\./.test(h)||/^169\.254\./.test(h)||/^172\.(1[6-9]|2\d|3[01])\./.test(h)||/^fc[0-9a-f]{2}:/i.test(h)||/^fd[0-9a-f]{2}:/i.test(h)||/^fe80:/i.test(h))return null;
    return u;
  }catch{return null}
}
function freeProviderMediaInfo(data,rawUrl,requestUrl){
  const normalized=data?.normalized;
  const media=Array.isArray(normalized?.media)?normalized.media:[];
  const mediaItems=media.slice();
  const rawResult=data?.result||{};
  const rawVideoCandidates=[
    normalized?.video_url,normalized?.videoUrl,normalized?.video?.url,normalized?.video?.download_url,
    rawResult.video_url,rawResult.videoUrl,rawResult.video?.url,rawResult.video?.download_url,
    rawResult.download_url,rawResult.downloadUrl,rawResult.url,data?.video_url,data?.videoUrl,data?.download_url
  ];
  for(const candidate of rawVideoCandidates){
    const item=typeof candidate==="string"?{label:"Video",type:"video",url:candidate}:candidate&&typeof candidate==="object"&&typeof candidate.url==="string"?{label:"Video",type:"video",...candidate}:null;
    if(item?.url&&!mediaItems.some(existing=>existing?.url===item.url))mediaItems.push(item);
  }
  for(const candidate of [rawResult.audio_url,rawResult.audioUrl,rawResult.music?.audio_url,rawResult.music?.url,rawResult.music?.download_url,normalized?.audio_url,normalized?.audioUrl]){
    const item=typeof candidate==="string"?{label:"Audio MP3",type:"audio",url:candidate}:candidate&&typeof candidate==="object"&&typeof candidate.url==="string"?{label:"Audio",type:"audio",...candidate}:null;
    if(item?.url&&!mediaItems.some(existing=>existing?.url===item.url))mediaItems.push(item);
  }
  const title=String(normalized?.title||rawResult.title||rawResult.caption||"Media siap diunduh").slice(0,300);
  const mimeExtensions={
    "video/mp4":"mp4","video/webm":"webm","video/quicktime":"mov","video/x-msvideo":"avi",
    "audio/mpeg":"mp3","audio/mp4":"m4a","audio/aac":"aac","audio/ogg":"ogg","audio/wav":"wav","audio/flac":"flac"
  };
  const formats=mediaItems.map(item=>{
    const mediaUrl=safePublicMediaUrl(item?.url);if(!mediaUrl)return null;
    const label=String(item?.label||item?.type||"Media").slice(0,100);
    const kind=String(item?.type||item?.kind||label).toLowerCase();
    const mime=String(item?.mimeType||item?.mime_type||item?.mimetype||item?.contentType||item?.content_type||"").split(";")[0].trim().toLowerCase();
    const pathExt=(mediaUrl.pathname.match(/\.([a-z0-9]{2,5})$/i)?.[1]||"").toLowerCase();
    const declaredExt=String(item?.ext||item?.extension||item?.fileExtension||"").replace(/^\./,"").toLowerCase();
    const ext=mimeExtensions[mime]||(["mp4","webm","mov","m4v","avi","3gp","mp3","m4a","aac","opus","ogg","wav","flac"].includes(pathExt)?pathExt:"")||(["mp4","webm","mov","m4v","avi","3gp","mp3","m4a","aac","opus","ogg","wav","flac"].includes(declaredExt)?declaredExt:"")||(/mp3/i.test(label)?"mp3":/m4a/i.test(label)?"m4a":/webm/i.test(label)?"webm":/mp4|video/i.test(label+ " "+kind)?"mp4":"");
    const image=mime.startsWith("image/")||/image|photo|picture|thumbnail|cover/.test(kind+" "+label)||["jpg","jpeg","png","gif","webp","avif","bmp"].includes(pathExt)||["jpg","jpeg","png","gif","webp","avif","bmp"].includes(declaredExt);
    if(image)return null;
    const audio=mime.startsWith("audio/")||/audio|mp3|m4a|aac|opus|flac/.test(kind+" "+label)||["mp3","m4a","aac","opus","ogg","wav","flac"].includes(ext);
    const video=mime.startsWith("video/")||/video/.test(kind+" "+label)||["mp4","webm","mov","m4v","avi","3gp"].includes(ext);
    if(!audio&&!video)return null;
    const finalExt=ext||(audio?"mp3":"mp4");
    const rawQuality=item?.height??item?.quality??item?.resolution??item?.qualityLabel??label;
    const qualityMatch=String(rawQuality||"").match(/(?:^|\D)(144|180|240|360|480|540|576|720|900|960|1080|1440|2160|4320)\s*p?/i)||String(label).match(/(144|180|240|360|480|540|576|720|900|960|1080|1440|2160|4320)p/i);
    const height=Number(rawQuality)>0?Number(rawQuality):Number(qualityMatch?.[1]||0);
    const videoOnly=video&&(item?.videoOnly===true||item?.video_only===true||item?.hasAudio===false||item?.has_audio===false||item?.audio===false);
    const filenameBase=title.replace(/\.[a-z0-9]{2,5}$/i,"").replace(/[^a-zA-Z0-9._-]/g,"_").slice(0,90)||"aryanzz-media";
    const downloadUrl=new URL("/api/social-file",requestUrl);
    downloadUrl.searchParams.set("url",mediaUrl.href);
    downloadUrl.searchParams.set("source",rawUrl);
    downloadUrl.searchParams.set("filename",filenameBase);
    downloadUrl.searchParams.set("ext",finalExt);
    downloadUrl.searchParams.set("mode",audio?"audio":"video");
    const previewUrl=new URL(downloadUrl.href);previewUrl.searchParams.set("preview","1");
    return {mode:audio?"audio":"video",type:audio?"audio":"video",ext:finalExt,height:audio?0:height,videoOnly,hasAudio:video?!videoOnly:undefined,mimeType:mime||null,url:mediaUrl.href,downloadUrl:downloadUrl.href,previewUrl:previewUrl.href,label,filesize:Number(item?.sizeBytes||item?.size_bytes||item?.filesize||item?.size||0)||null};
  }).filter(Boolean);
  const thumbnail=safePublicMediaUrl(normalized?.thumbnail||rawResult.thumbnail||rawResult.cover)?.href||null;
  const uploader=String(normalized?.uploader||normalized?.author||normalized?.channel||rawResult.uploader||rawResult.author||rawResult.channel||rawResult.username||"").trim().slice(0,160)||null;
  const duration=Number(normalized?.duration||rawResult.duration||rawResult.video?.duration||0)||null;
  const width=Number(normalized?.width||normalized?.videoWidth||normalized?.video_width||normalized?.video?.width||rawResult.width||rawResult.video?.width||data?.width)||null;
  const height=Number(normalized?.height||normalized?.videoHeight||normalized?.video_height||normalized?.video?.height||rawResult.height||rawResult.video?.height||data?.height)||null;
  if(!formats.length)return null;
  formats.sort((a,b)=>a.mode===b.mode?(b.height-a.height):a.mode==="video"?-1:1);
  const platformKey=platformIdForUrl(rawUrl)||freePlatformKey(rawUrl);
  const mp4Formats=formats.filter(item=>item.mode==="video"&&!item.videoOnly&&["mp4","m4v"].includes(item.ext));
  return {ok:true,providerName:"Public API",providerReady:true,provider:"Free public provider",platform:platformKey,title,filename:title,uploader,duration,thumbnail,width,height,aspectRatio:width&&height?width/height:null,type:formats.some(x=>x.mode==="video")?"video":"audio",formats,capabilities:{linkAccepted:true,preview:formats.some(item=>item.mode==="video"||item.mode==="audio"),mp4:mp4Formats.length>0,audio:formats.some(item=>item.mode==="audio"),mp4Qualities:[...new Set(mp4Formats.map(item=>item.height).filter(Boolean))]}};
}

async function verifyTikTokPhotoVideoFormats(info,canonicalUrl){
  let photoRoute=false;
  try{photoRoute=/\/photo\//i.test(new URL(canonicalUrl).pathname)}catch{}
  if(!photoRoute||!info||!Array.isArray(info.formats))return info;
  const candidates=info.formats.filter(item=>item?.mode==="video"&&item?.downloadUrl).slice(0,6);
  const verified=[];
  for(const item of candidates){
    try{
      const probeUrl=new URL(item.downloadUrl);
      if(probeUrl.origin!==new URL(item.downloadUrl).origin||probeUrl.pathname!=="/api/social-file")continue;
      probeUrl.searchParams.set("probe","1");
      const response=await socialMediaFile(new Request(probeUrl.href));
      const data=await response.json().catch(()=>({}));
      if(response.ok&&data.valid===true&&String(data.mimeType||"").startsWith("video/")){
        verified.push({...item,ext:data.extension||item.ext,mimeType:data.mimeType,verified:true});
      }
    }catch{}
  }
  const verifiedUrls=new Set(verified.map(item=>item.downloadUrl));
  info.formats=[...verified,...info.formats.filter(item=>item?.mode!=="video"||verifiedUrls.has(item.downloadUrl))];
  if(!verified.length){
    info.directDownloadAvailable=false;
    info.downloadMessage="TikTok Photo Mode dapat dibuka melalui pemutar resmi, tetapi provider publik tidak memberikan stream video MP4 yang lolos pemeriksaan. ARYANZZ tidak akan mengganti gambar/audio menjadi MP4 palsu.";
    const photoItemId=extractTikTokItemId(canonicalUrl);
    if(photoItemId&&/^\d{8,}$/.test(photoItemId)){
      const player=new URL("https://www.tiktok.com/player/v1/"+photoItemId);
      for(const [key,value] of Object.entries({controls:"1",timestamp:"1",description:"1",music_info:"1",rel:"0"}))player.searchParams.set(key,value);
      info.embedUrl=player.href;
      info.embedId=photoItemId;
      info.providerName="TikTok Photo Mode · official embed";
    }else{
      try{
        const embed=await fetchTikTokOEmbed(canonicalUrl,6500);
        info.embedUrl=embed.embedUrl;
        info.embedId=embed.id;
        info.embedAuthor=embed.author||null;
        info.title=info.title||embed.title;
        info.thumbnail=info.thumbnail||embed.thumbnail||null;
        info.providerName="TikTok Photo Mode · official embed";
      }catch{}
    }
  }
  return info;
}

function extractGenericPublicMediaCandidates(html,pageUrl){
  const output=[],seen=new Set();
  const audioExts=new Set(["mp3","m4a","aac","opus","ogg","wav","flac"]);
  const videoExts=new Set(["mp4","webm","mov","m4v","avi","3gp"]);
  const mimeExtensions={"video/mp4":"mp4","video/webm":"webm","video/quicktime":"mov","video/x-msvideo":"avi","video/3gpp":"3gp","audio/mpeg":"mp3","audio/mp4":"m4a","audio/aac":"aac","audio/ogg":"ogg","audio/wav":"wav","audio/flac":"flac"};
  const decode=value=>String(value||"").replace(/&amp;/gi,"&").replace(/\\u0026/gi,"&").replace(/\\u003d/gi,"=").replace(/\\\//g,"/").trim();
  const add=(raw,kind="",mime="",label="")=>{
    const value=decode(raw);if(!value||/^(?:data|blob|javascript):/i.test(value))return;
    let safe;try{safe=safePublicMediaUrl(new URL(value,pageUrl).href)}catch{return}
    if(!safe)return;
    const ext=(safe.pathname.match(/\.([a-z0-9]{2,5})$/i)||[])[1]?.toLowerCase()||"";
    const contentType=String(mime||"").split(";")[0].trim().toLowerCase();
    const isAudio=contentType.startsWith("audio/")||audioExts.has(ext)||kind==="audio";
    const isVideo=contentType.startsWith("video/")||videoExts.has(ext)||kind==="video";
    if(!isAudio&&!isVideo)return;
    if(ext&&!audioExts.has(ext)&&!videoExts.has(ext))return;
    if(!ext&&!contentType)return;
    const mode=isAudio?"audio":"video";
    const finalExt=ext||mimeExtensions[contentType]|| (mode==="audio"?"mp3":"mp4");
    const finalMime=contentType||Object.keys(mimeExtensions).find(key=>mimeExtensions[key]===finalExt)||"";
    const key=safe.href+"|"+mode;if(seen.has(key))return;seen.add(key);
    output.push({url:safe.href,type:mode,mode,ext:finalExt,mimeType:finalMime,label:String(label||(mode==="audio"?"Audio":"Video")).slice(0,90)});
  };
  const readAttrs=tag=>{
    const attrs={};
    for(const match of String(tag||"").matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g))attrs[match[1].toLowerCase()]=match[2]??match[3]??match[4]??"";
    return attrs;
  };
  const meta={};
  for(const tag of html.match(/<meta\b[^>]*>/gi)||[]){
    // Keep Open Graph parsing independent from the broader HTML attribute parser.
    // Some public pages reorder attributes or use punctuation-heavy OG property names.
    const keyMatch=tag.match(/\b(?:property|name)\s*=\s*["']([^"']+)["']/i);
    const contentMatch=tag.match(/\bcontent\s*=\s*["']([^"']*)["']/i);
    const key=String(keyMatch?.[1]||"").toLowerCase();
    if(key&&contentMatch?.[1]){
      if(!meta[key])meta[key]=[];
      meta[key].push(contentMatch[1]);
    }
  }
  const metaValues=value=>Array.isArray(value)?value:(value?[value]:[]);
  const videoKeys=["og:video","og:video:url","og:video:secure_url","twitter:player:stream","twitter:player:stream:url"];
  const audioKeys=["og:audio","og:audio:url","og:audio:secure_url","twitter:audio:src"];
  const videoMime=metaValues(meta["og:video:type"])[0]||metaValues(meta["twitter:player:stream:content_type"])[0]||"";
  const audioMime=metaValues(meta["og:audio:type"])[0]||"";
  for(const key of videoKeys)for(const raw of metaValues(meta[key]))add(raw,"video",videoMime,"Video");
  for(const key of audioKeys)for(const raw of metaValues(meta[key]))add(raw,"audio",audioMime,"Audio");
  for(const tag of html.match(/<(?:video|audio|source)\b[^>]*>/gi)||[]){
    const attrs=readAttrs(tag),tagName=String(tag.match(/^<\s*(video|audio|source)/i)?.[1]||"").toLowerCase();
    const src=attrs.src||attrs["data-src"]||attrs["data-url"]||attrs["data-original"]||"";
    if(!src)continue;
    const mode=tagName==="audio"||String(attrs.type||"").toLowerCase().startsWith("audio/")?"audio":"video";
    add(src,mode,attrs.type||"",mode==="audio"?"Audio":"Video");
  }
  const walk=(value,parentType="",depth=0)=>{
    if(depth>10||value==null)return;
    if(Array.isArray(value)){for(const item of value.slice(0,80))walk(item,parentType,depth+1);return}
    if(typeof value!=="object")return;
    const type=[parentType,value["@type"],value.type].filter(Boolean).join(" ").toLowerCase();
    for(const [key,item] of Object.entries(value)){
      if(typeof item==="string"){
        if(/^(?:videoUrl|video_url|playUrl|play_url|downloadUrl|download_url|streamUrl|stream_url)$/i.test(key)||(key==="contentUrl"&&type.includes("video")))add(item,"video",value.encodingFormat||value.fileFormat||"","Video");
        if(/^(?:audioUrl|audio_url|audioDownloadUrl|audio_download_url|musicUrl|music_url|musicDownloadUrl|music_download_url|soundUrl|sound_url|originalAudioUrl|original_audio_url|playableUrl|playable_url)$/i.test(key)||(key==="contentUrl"&&type.includes("audio")))add(item,"audio",value.encodingFormat||value.fileFormat||value.mimeType||"","Audio / soundtrack");
      }else if(item&&typeof item==="object")walk(item,type,depth+1);
    }
  };
  const scripts=html.match(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi)||[];
  for(const script of scripts){
    const body=script.replace(/^<script\b[^>]*>/i,"").replace(/<\/script>$/i,"").trim();
    let parsed=null;try{parsed=JSON.parse(body)}catch{const first=body.indexOf("{"),last=body.lastIndexOf("}");if(first>=0&&last>first)try{parsed=JSON.parse(body.slice(first,last+1))}catch{}}
    if(parsed)walk(parsed);
  }
  const decoded=decode(html);
  const patterns=[
    {regex:/"(?:contentUrl|videoUrl|video_url|playUrl|play_url|downloadUrl|download_url|streamUrl|stream_url)"\s*:\s*"((?:\\.|[^"\\])+)"/gi,mode:"video"},
    {regex:/"(?:audioUrl|audio_url|audioDownloadUrl|audio_download_url|musicUrl|music_url|musicDownloadUrl|music_download_url|soundUrl|sound_url|originalAudioUrl|original_audio_url|playableUrl|playable_url)"\s*:\s*"((?:\\.|[^"\\])+)"/gi,mode:"audio"}
  ];
  for(const pattern of patterns)for(const match of decoded.matchAll(pattern.regex))add(match[1],pattern.mode,"",pattern.mode==="audio"?"Audio":"Video");
  return output.slice(0,20);
}
function extractThreadsVideoVersions(html){
  // Threads often exposes MP4 variants only in embedded hydration JSON, not OG tags.
  // Restrict extracted URLs to known Meta delivery domains rather than arbitrary links.
  const source=String(html||"").replace(/\\u0026/gi,"&").replace(/\\u003d/gi,"=").replace(/\\\//g,"/").replace(/&amp;/gi,"&");
  const results=[],seen=new Set();
  const add=(raw,width=0,height=0)=>{
    const safe=safePublicMediaUrl(String(raw||"").replace(/\\\//g,"/").replace(/&amp;/gi,"&"));
    if(!safe)return;
    const host=safe.hostname.toLowerCase();
    if(!/(^|\.)(?:cdninstagram\.com|fbcdn\.net|fbsbx\.com)$/.test(host)||seen.has(safe.href))return;
    if(/(?:profile_pic|video_default|cover_frame|thumbnail)/i.test(safe.pathname))return;
    seen.add(safe.href);
    const h=Number(height)||0,w=Number(width)||0;
    results.push({url:safe.href,type:"video",mode:"video",ext:"mp4",mimeType:"video/mp4",
      label:h>=100?h+"p MP4":"MP4",width:w,height:h});
  };
  for(const match of source.matchAll(/"video_versions"\s*:\s*\[([\s\S]{0,50000}?)\]/gi)){
    try{
      const versions=JSON.parse("["+match[1]+"]");
      for(const item of versions.slice(0,15))add(item?.url,item?.width,item?.height);
    }catch{
      for(const item of match[1].matchAll(/"url"\s*:\s*"((?:\\.|[^"\\])+)"/gi)){
        try{add(JSON.parse('"'+item[1]+'"'))}catch{add(item[1])}
      }
    }
  }
  for(const match of source.matchAll(/"(?:playback_url|video_dash_manifest_url|video_url)"\s*:\s*"((?:\\.|[^"\\])+)"/gi)){
    try{add(JSON.parse('"'+match[1]+'"'))}catch{add(match[1])}
  }
  return results.slice(0,12);
}
function detectPublicLiveState(pageUrl,html){
  let pathname="";
  try{pathname=new URL(pageUrl).pathname.toLowerCase()}catch{}
  const source=String(html||"");
  const explicitLive=/"(?:is_live|isLive|is_live_stream|isLiveStream|live_now|liveNow|isLiveBroadcast)"\s*:\s*(?:true|1|"true")/i.test(source)||
    /"(?:live_status|liveStatus)"\s*:\s*(?:1|2|"live")/i.test(source);
  const upcoming=/"(?:is_upcoming|isUpcoming|upcoming)"\s*:\s*(?:true|1|"true")/i.test(source);
  const archive=/"(?:is_live_archive|isLiveArchive|live_replay|isReplay)"\s*:\s*(?:true|1|"true")/i.test(source)||
    /"(?:live_status|liveStatus)"\s*:\s*(?:4|"replay"|"ended")/i.test(source);
  const liveRoute=/\/(?:live|stream|streaming|broadcast)\/?$/i.test(pathname);
  const active=explicitLive||(liveRoute&&!archive&&!upcoming&&/\b(live|stream|broadcast|siaran langsung)\b/i.test(source));
  return {isLive:!!active,isUpcoming:!!upcoming&&!active,isLiveArchive:!!archive&&!active};
}
function extractPublicVideoSlideCount(html){
  const source=String(html||"");
  const videoBlocks=[...source.matchAll(new RegExp("<video[^>]*>([^]*?)</video>","gi"))];
  const videoTags=videoBlocks.length?videoBlocks:[...source.matchAll(new RegExp("<video[^>]*>","gi"))];
  const hasSource=tag=>/(?:^|[^a-z])(src|data-src|data-url|data-video-id)[ \t\r\n]*=/i.test(tag)||tag.toLowerCase().includes("<source");
  const explicitSequenceSignal=/video.?carousel|clip.?carousel|video.?slide|multi.?clip|slideshow|video.?slides|clip.?list/i.test(source);
  const domCount=explicitSequenceSignal?videoTags.filter(match=>hasSource(match[0])).length:0;
  const sequenceKeys=/^(?:videoSlides|video_slides|videoCarousel|video_carousel|videoItems|video_items|videoList|video_list|carouselVideos|carousel_videos|clipList|clip_list|clips|slides)$/i;
  const videoUrlKeys=["videoUrl","video_url","playUrl","play_url","playAddr","play_addr","downloadUrl","download_url","contentUrl","content_url","streamUrl","stream_url","playbackUrl","playback_url"];
  const isVideoItem=item=>{
    if(!item||typeof item!=="object")return false;
    const type=String(item.type||item.kind||item.media_type||item.mediaType||item.mime_type||item.mimeType||"").toLowerCase();
    if(type==="image"||type==="photo"||type.startsWith("image/"))return false;
    if(type==="video"||type==="clip"||type.startsWith("video/"))return true;
    return videoUrlKeys.some(key=>typeof item[key]==="string"&&(item[key].startsWith("https://")||item[key].startsWith("http://")))||
      typeof item.url==="string"&&/\.(?:mp4|m4v|mov|webm|mkv)(?:[?#]|$)/i.test(item.url);
  };
  let jsonCount=0;
  const walk=(value,key="",depth=0)=>{
    if(depth>12||value==null)return;
    if(Array.isArray(value)){
      if(sequenceKeys.test(key)){
        const count=value.filter(isVideoItem).length;
        if(count>jsonCount)jsonCount=count;
      }
      for(const item of value.slice(0,100))walk(item,key,depth+1);
      return;
    }
    if(typeof value!=="object")return;
    for(const [childKey,child] of Object.entries(value))if(child&&typeof child==="object")walk(child,childKey,depth+1);
  };
  for(const match of source.matchAll(new RegExp("<script[^>]*>([^]*?)</script>","gi"))){
    const body=String(match[1]||"").trim();
    if(!body||body.length>2500000||!/(?:videoSlides|video_slides|videoCarousel|video_carousel|videoItems|video_items|videoList|video_list|carouselVideos|carousel_videos|clipList|clip_list|clips|slides)/i.test(body))continue;
    let parsed=null;
    try{parsed=JSON.parse(body)}catch{
      const first=body.indexOf("{"),last=body.lastIndexOf("}");
      if(first>=0&&last>first)try{parsed=JSON.parse(body.slice(first,last+1))}catch{}
    }
    if(parsed)walk(parsed);
  }
  return Math.min(35,Math.max(domCount,jsonCount));
}
function genericPostMediaKind({media=[],images=[],liveState={},videoSlideSignal=false,videoSlideCount=0,isPhotoMode=false}={}){
  const videoItems=media.filter(item=>String(item?.mode||item?.type||item?.kind||"").toLowerCase()==="video"||/^video\//i.test(String(item?.mime_type||item?.mime||"")));
  const hasVideo=videoItems.length>0;
  // Provider format URLs often repeat the same clip at 360p/720p/1080p.
  // Count actual video elements or explicit slide arrays, never quality variants.
  const videoCount=Math.max(Number(videoSlideCount)||0,hasVideo?1:0);
  const hasAudio=media.some(item=>String(item?.mode||item?.type||item?.kind||"").toLowerCase()==="audio"||/^audio\//i.test(String(item?.mime_type||item?.mime||"")));
  const hasPhotos=images.length>0;
  const carousel=hasPhotos&&(images.length>1||/carousel|sidecar|multi.?photo|carousel_media|edge_sidecar/i.test(String(images[0]?.source||"")));
  const videoSlide=videoCount>1&&(videoSlideSignal||Number(videoSlideCount)>1);
  const contentKind=liveState.isLive?"live":liveState.isUpcoming?"upcoming-live":liveState.isLiveArchive?"live-replay":videoSlide?"video-slide":hasVideo&&hasPhotos?"mixed-video-photo":hasVideo?"video":carousel?"photo-carousel":hasPhotos?"photo":hasAudio?"audio":"unknown";
  const mediaKinds=[hasVideo?"video":"",hasPhotos?"photo":"",hasAudio?"audio":"",liveState.isLive?"live":"",liveState.isLiveArchive?"live-replay":""].filter(Boolean);
  return {contentKind,mediaKinds,photoCount:images.length,isCarousel:!!carousel,videoCount,isVideoSlideshow:videoSlide,isPhotoMode:!!isPhotoMode};
}
async function genericPublicPageMediaInfo(rawUrl,requestUrl,platformEntry,timeoutMs=11000){
  try{
    const page=await fetchSocialPostHtml(rawUrl,timeoutMs);
    const titleMatch=page.html.match(/<meta\b[^>]*property=["']og:title["'][^>]*content=["']([^"']{1,300})["']/i)||page.html.match(/<title[^>]*>([^<]{1,300})<\/title>/i);
    const title=String(titleMatch?.[1]||platformEntry.name+" media").replace(/&amp;/gi,"&").slice(0,300);
    const imageCandidates=extractSocialImageCandidates(page.html,page.url,platformEntry.id);
    const thumbnail=imageCandidates[0]?.url||null;
    const media=extractGenericPublicMediaCandidates(page.html,page.url);
    if(platformEntry.id==="threads")for(const video of extractThreadsVideoVersions(page.html))if(!media.some(item=>item.url===video.url))media.push(video);
    const dimensions=extractSocialVideoDimensions(page.html);
    const liveState=detectPublicLiveState(page.url,page.html);
    const videoSlideCount=extractPublicVideoSlideCount(page.html);
    const videoSlideSignal=/video.?carousel|clip.?carousel|video.?slide|multi.?clip|slideshow|video.?slides|clip.?list/i.test(page.html)||videoSlideCount>1;
    const isPhotoMode=platformEntry.id==="tiktok"&&String(page.url||"").toLowerCase().includes("/photo/")||platformEntry.id==="tiktok"&&/photo.?mode|imagePostInfo|image_post_info|photomode-image/i.test(page.html);
    const postKind=genericPostMediaKind({media,images:imageCandidates,liveState,videoSlideSignal,videoSlideCount,isPhotoMode});
    const normalized=freeProviderMediaInfo({normalized:{title,thumbnail,media,...dimensions}},rawUrl,requestUrl);
    if(!normalized&&liveState.isLive){
      return json({ok:true,platform:platformEntry.id,title,thumbnail,formats:[],...dimensions,...liveState,...postKind,providerName:"Public live metadata",provider:"Generic public metadata",extractor:"Public live-state detection",fallbackUsed:true,experimental:true,directDownloadAvailable:false,error:"Siaran langsung sedang berlangsung. ARYANZZ mengenali halaman LIVE, tetapi tidak merekam atau mengunduh siaran aktif. Coba tautan arsip/replay setelah siaran selesai."},200);
    }
    if(!normalized)return json({ok:false,platform:platformEntry.id,title,thumbnail,...dimensions,...liveState,...postKind,providerName:"Public page metadata fallback",provider:"Generic public metadata",experimental:true,fallbackTried:true,directDownloadAvailable:false,error:platformEntry.name+" tidak mengekspos file video/audio langsung pada halaman publik. Postingan foto/galeri diperiksa melalui jalur gambar terpisah. Konten privat, DRM, atau player streaming memerlukan extractor yang kompatibel."},502);
    return json({...normalized,...dimensions,...liveState,...postKind,platform:platformEntry.id,providerName:"Public page metadata fallback",provider:"Generic public metadata",extractor:"Public page metadata",fallbackUsed:true,experimental:true,directDownloadAvailable:true,canonicalUrl:page.url},200);
  }catch(error){
    return json({ok:false,platform:platformEntry.id,providerName:"Public page metadata fallback",provider:"Generic public metadata",experimental:true,fallbackTried:true,directDownloadAvailable:false,error:platformEntry.name+" belum dapat dibaca melalui jalur metadata publik: "+String(error?.message||error).slice(0,180)},502);
  }
}
async function threadsDirectMediaInfo(request){
  const raw=String(new URL(request.url).searchParams.get("url")||"").trim();
  if(!raw||raw.length>3000)return json({ok:false,error:"Tautan Threads tidak valid."},400);
  let input;
  try{input=new URL(raw)}catch{return json({ok:false,error:"URL Threads tidak valid."},400)}
  if(!["http:","https:"].includes(input.protocol)||input.username||input.password||input.port||platformForHost(input.hostname)?.id!=="threads")return json({ok:false,error:"Endpoint khusus ini hanya menerima URL Threads resmi."},400);
  input.protocol="https:";
  let canonicalUrl=input.href;
  try{canonicalUrl=await resolveSocialShortLink(input.href,"threads",13000)}catch{}
  let canonical;
  try{canonical=new URL(canonicalUrl)}catch{return json({ok:false,error:"Alamat Threads hasil pengalihan tidak valid."},400)}
  if(platformForHost(canonical.hostname)?.id!=="threads")return json({ok:false,error:"Pengalihan Threads tidak mengarah ke postingan Threads."},400);
  const entry=platformForHost(canonical.hostname),sources=[canonical.href];
  if(/^\/(?:@[^/]+\/post|t)\/[A-Za-z0-9_-]+\/?$/i.test(canonical.pathname)){
    const embed=new URL(canonical.href);
    embed.pathname=canonical.pathname.replace(/\/$/,"")+"/embed/";embed.search="";embed.hash="";
    sources.push(embed.href);
  }
  // Independent of the community API: inspect the exact public post and its embed.
  // A successful HTTP 200 must contain a real video/audio format, not only metadata.
  const tried=await Promise.allSettled(sources.map(async source=>{
    const response=await genericPublicPageMediaInfo(source,request.url,entry,13000);
    const data=await response.json().catch(()=>({}));
    return {ok:response.ok&&data.ok!==false&&Array.isArray(data.formats)&&data.formats.some(x=>x?.mode==="video"||x?.mode==="audio"),data};
  }));
  const found=tried.find(t=>t.status==="fulfilled"&&t.value.ok);
  if(found)return json({...found.value.data,canonicalUrl:canonical.href,providerName:"Threads direct public media",provider:"Threads post/embed",fallbackUsed:true,directDownloadAvailable:true});
  const live=tried.find(t=>t.status==="fulfilled"&&t.value.data?.isLive);
  if(live)return json({...live.value.data,canonicalUrl:canonical.href,providerName:"Threads live-state detector",provider:"Threads post/embed",fallbackUsed:true,directDownloadAvailable:false});
  const errors=tried.map(t=>t.status==="fulfilled"?String(t.value.data?.error||"Tidak ada stream publik"):String(t.reason?.message||t.reason)).slice(0,2);
  return json({ok:false,platform:"threads",canonicalUrl:canonical.href,providerName:"Threads direct public media",error:"Video/audio langsung belum ditemukan pada halaman Threads publik. Jika postingan berupa foto, ARYANZZ akan memeriksa galeri secara terpisah.",diagnostics:errors},404);
}
async function spotifyEmbedInfo(rawUrl,requestUrl){
  let parsed;
  try{parsed=new URL(rawUrl)}catch{return json({ok:false,error:"Tautan Spotify tidak valid."},400)}
  const allowedHost=host=>host==="spotify.link"||host==="spotify.com"||host.endsWith(".spotify.com");
  if(!allowedHost(parsed.hostname.toLowerCase()))return json({ok:false,error:"Tautan harus berasal dari Spotify."},400);
  if(parsed.hostname.toLowerCase()==="spotify.link"){
    try{
      const response=await fetch(parsed.href,{redirect:"follow",headers:{accept:"text/html"},cache:"no-store",signal:AbortSignal.timeout(6500)});
      const resolved=new URL(response.url||parsed.href);
      await response.body?.cancel().catch(()=>{});
      if(!allowedHost(resolved.hostname.toLowerCase())||resolved.hostname.toLowerCase()==="spotify.link")throw new Error("Tautan pendek Spotify tidak mengarah ke halaman Spotify resmi.");
      parsed=resolved;
    }catch(error){
      return json({ok:false,platform:"spotify",error:"Tautan pendek Spotify belum dapat dibuka. Coba salin tautan langsung dari tombol Bagikan di Spotify. "+String(error?.message||error).slice(0,120)},502);
    }
  }
  const parts=parsed.pathname.split("/").filter(Boolean);
  const contentKinds=["track","album","playlist","episode","show"];
  const kindIndex=parts.findIndex(part=>contentKinds.includes(part.toLowerCase()));
  const kind=kindIndex>=0?parts[kindIndex].toLowerCase():"";
  const id=kindIndex>=0?String(parts[kindIndex+1]||""):"";
  if(!kind||! /^[A-Za-z0-9]{22}$/.test(id))return json({ok:false,platform:"spotify",error:"Tautan Spotify dikenali, tetapi jenis kontennya belum didukung. Gunakan tautan track, album, playlist, episode, atau show."},400);
  const externalUrl="https://open.spotify.com/"+kind+"/"+id;
  const embedUrl="https://open.spotify.com/embed/"+kind+"/"+id+"?utm_source=generator&theme=0";
  let title=kind==="track"?"Track Spotify":kind==="album"?"Album Spotify":kind==="playlist"?"Playlist Spotify":kind==="episode"?"Episode Spotify":"Podcast Spotify";
  let artist="",thumbnail=null;
  try{
    const endpoint=new URL("https://open.spotify.com/oembed");
    endpoint.searchParams.set("url",externalUrl);
    const response=await fetch(endpoint.href,{headers:{accept:"application/json"},cache:"no-store",signal:AbortSignal.timeout(5000)});
    if(response.ok){
      const data=await response.json().catch(()=>({}));
      title=String(data.title||title).slice(0,300);
      artist=String(data.author_name||"").slice(0,160);
      thumbnail=safePublicMediaUrl(data.thumbnail_url||"")?.href||null;
    }
  }catch{}
  return json({ok:true,platform:"spotify",type:"audio",mediaMode:"audio",title,artist,thumbnail,embedUrl,externalUrl,spotifyType:kind,spotifyId:id,providerName:"Spotify official embed",provider:"Spotify Embed Player",providerReady:true,directDownloadAvailable:false,formats:[],message:"Pemutar resmi Spotify siap. Login Spotify mungkin diperlukan; sebagian konten hanya menyediakan cuplikan sesuai kebijakan Spotify."});
}
async function scraprBridgeMediaInfo(rawUrl,requestUrl,platformEntry,env,{fast=false}={}) {
  if(!scraprBridgeConfigured(env)||!platformEntry)return null;
  // Bound the complete bridge attempt, including catalogue lookup. Never
  // retry against a bridge that has already rejected auth or rate-limited us.
  const deadline=Date.now()+(fast?12000:24000);
  const catalog=await scraprBridgeCatalog(env);
  if(!catalog.ok)return null;
  const candidates=scraprMethodCandidates(catalog.methods,platformEntry.id);
  if(!candidates.length)return null;
  for(const candidate of candidates){
    const remaining=deadline-Date.now();
    if(remaining<1000)break;
    const audioOnly=Array.isArray(platformEntry.mediaModes)&&platformEntry.mediaModes.includes("audio")&&!platformEntry.mediaModes.includes("video");
    const resolved=await scraprBridgeResolve(env,candidate.method,rawUrl,{format:audioOnly?"mp3":"mp4",timeoutMs:Math.min(remaining,fast?10000:16000)});
    if([401,403,429,503].includes(resolved.status))break;
    if(!resolved.ok||!resolved.data?.ok)continue;
    const data=resolved.data;
    const rawDownloads=Array.isArray(data.downloads)?data.downloads:[];
    const fallbackItems=Array.isArray(data.items)?data.items:[];
    const sourceItems=[...(rawDownloads.length?rawDownloads:fallbackItems)];
    if(data.url&&!sourceItems.some(item=>String(item?.url||"")===String(data.url))){
      sourceItems.push({url:data.url,type:data.type||"video",quality:"Original"});
    }
    const media=[];
    for(const item of sourceItems.slice(0,30)){
      const url=String(item?.url||"").trim();
      const safe=safePublicMediaUrl(url);if(!safe)continue;
      const ext=(safe.pathname.match(/\.([a-z0-9]{2,5})$/i)||[])[1]?.toLowerCase()||"";
      const kind=String(item?.type||item?.kind||"").toLowerCase();
      const label=String(item?.quality||item?.type||item?.title||ext.toUpperCase()||"Media").slice(0,90);
      const audio=["mp3","m4a","aac","opus","ogg","wav","flac"].includes(ext)||/audio|mp3|m4a|aac|opus|flac/.test(kind+" "+label);
      const video=["mp4","m4v","webm","mov","avi","3gp"].includes(ext)||/video|mp4|webm/.test(kind+" "+label);
      if(!audio&&!video)continue;
      media.push({url:safe.href,type:audio?"audio":"video",ext:ext||(audio?"mp3":"mp4"),label,
        height:Number(item?.height)||Number(String(label).match(/(144|180|240|360|480|540|576|720|900|960|1080|1440|2160|4320)p?/i)?.[1]||0)||undefined,
        sizeBytes:Number(item?.sizeBytes||item?.size||0)||undefined});
    }
    const normalized=freeProviderMediaInfo({normalized:{
      title:String(data.title||platformEntry.name+" media").slice(0,300),
      thumbnail:data.thumbnail||null,duration:Number(data.duration)||null,
      uploader:data.uploader||data.author||null,media
    }},rawUrl,requestUrl);
    if(!normalized?.formats?.length)continue;
    normalized.providerName="@coflyn/scrapr";
    normalized.provider="Scrapr Bridge";
    normalized.extractor=candidate.method;
    normalized.providerReady=true;
    normalized.scraprBridge=true;
    normalized.formats=normalized.formats.map(item=>({...item,verified:false,providerVerified:false}));
    normalized.message="Scrapr menemukan kandidat media publik. File MP4/MP3 tetap diperiksa melalui proxy ARYANZZ sebelum dinyatakan valid.";
    return json(normalized);
  }
  return null;
}

async function scraprBridgeStatusResponse(env){
  const [health,catalog]=await Promise.all([scraprBridgeStatus(env),scraprBridgeCatalog(env,{refresh:true})]);
  return json({ok:health.online===true&&catalog.ok===true,service:"ARYANZZ Scrapr Bridge",configured:health.configured,
    online:health.online,version:health.version||null,methodCount:health.methodCount||catalog.methods.length||0,
    catalogReady:catalog.ok,enabledMethodCount:catalog.methods.length,
    authConfigured:health.authConfigured===true,error:health.error||catalog.error||null});
}
async function scraprBridgeCatalogResponse(env){
  const catalog=await scraprBridgeCatalog(env,{refresh:true});
  return json({ok:catalog.ok,methods:catalog.methods,error:catalog.error||undefined},catalog.ok?200:503);
}
async function scraprBridgeResolveResponse(request,env){
  if(socialRateLimited(request))return json({ok:false,error:"Batas pemeriksaan provider tercapai. Tunggu satu menit lalu coba lagi."},429);
  const contentLength=Number(request.headers.get("content-length")||0);
  if(contentLength>12000)return json({ok:false,error:"Body terlalu besar."},413);
  let body;try{body=await request.json()}catch{return json({ok:false,error:"Body JSON tidak valid."},400)}
  if(!body||typeof body!=="object"||Array.isArray(body))return json({ok:false,error:"Body JSON tidak valid."},400);
  const raw=String(body.url||"").trim();
  let parsed;try{parsed=new URL(raw)}catch{return json({ok:false,error:"Tautan tidak valid."},400)}
  const platformEntry=platformForHost(parsed.hostname);
  if(!platformEntry||!isPlatformLink(parsed.href))return json({ok:false,error:"Domain platform tidak termasuk katalog ARYANZZ."},400);
  const result=await scraprBridgeMediaInfo(parsed.href,request.url,platformEntry,env);
  if(!result)return json({ok:false,error:"Scrapr belum menemukan file media publik yang dapat diverifikasi untuk tautan ini."},404);
  return result;
}

// Primary engine: one authenticated metadata resolver per request. Legacy
// integrations are intentionally inactive when this mode is enabled.
const FORCE_PRIMARY_MEDIA_ENGINE=false;
function primaryMediaEngine(env){return FORCE_PRIMARY_MEDIA_ENGINE||/^(?:1|true|on)$/i.test(String(env?.ARYANZZ_PRIMARY_MEDIA_ENGINE||""));}
const primaryMetadataCache=new Map(),primaryMetadataPending=new Map();
async function requestPrimaryMetadata(env,raw){
  let response=null;
  try{
    response=await fetch(platformBackendOrigin(env)+"/api/info",{method:"POST",headers:{"content-type":"application/json","authorization":"Bearer "+String(env.PLATFORM_API_TOKEN).trim()},body:JSON.stringify({url:raw}),redirect:"manual",signal:AbortSignal.timeout(20000)});
  }catch{}
  if(!response)return {status:502,data:{ok:false,code:"PRIMARY_ENGINE_TIMEOUT",error:"Mesin utama tidak merespons dalam 20 detik. Tidak ada percobaan provider berulang.",retryable:true}};
  if(!response.ok){
    await response.body?.cancel().catch(()=>{});
    const status=[401,403,404,429].includes(response.status)?response.status:502;
    return {status,data:{ok:false,code:"PRIMARY_SOURCE_UNAVAILABLE",error:"Sumber belum menyediakan file (HTTP "+response.status+"). Proses dihentikan tanpa provider alternatif.",retryable:status===429||status===502}};
  }
  const data=await response.json().catch(()=>null);
  if(!data||data.ok===false)return {status:422,data:{ok:false,code:"PRIMARY_SOURCE_UNAVAILABLE",error:"Sumber tidak menyediakan format unduhan yang tersedia."}};
  return {status:200,data};
}
async function primaryPlatformMetadata(raw,requestUrl,env){
  if(!platformBackendConfigured(env))return json({ok:false,code:"PRIMARY_ENGINE_UNAVAILABLE",error:"Mesin utama belum tersedia. File asli tetap dapat disimpan lewat tautan file langsung."},503);
  let source;
  try{source=new URL(raw);if(!["https:","http:"].includes(source.protocol)||source.username||source.password||source.port)throw Error("source");}catch{return json({ok:false,code:"PRIMARY_INVALID_SOURCE",error:"Tautan sumber tidak valid."},400)}
  // Public YouTube metadata only; no media bytes, signed source URLs or account data.
  // Coalesce duplicate requests and cache only validated successful metadata briefly.
  const key=isYouTubeVideoUrl(source.href)?youtubeVideoId(source.href):null;
  const cached=key&&primaryMetadataCache.get(key);
  let obtained,cacheHit=false;
  if(cached&&cached.expires>Date.now()){obtained={status:200,data:cached.data};cacheHit=true;}
  else{
    let work=key&&primaryMetadataPending.get(key);
    if(!work){
      work=requestPrimaryMetadata(env,source.href);
      if(key&&primaryMetadataPending.size<100){primaryMetadataPending.set(key,work);work.finally(()=>{if(primaryMetadataPending.get(key)===work)primaryMetadataPending.delete(key);});}
    }
    obtained=await work;
  }
  if(obtained.status!==200)return json(obtained.data,obtained.status);
  const d=obtained.data;
  const clean={ok:true,title:String(d.title||"Media").slice(0,300),extractor:String(d.extractor||"Media").slice(0,100),duration:Number(d.duration)||null,thumbnail:safePublicMediaUrl(d.thumbnail)?.href||null,
    audioAvailable:d.audioAvailable===true,formats:(Array.isArray(d.formats)?d.formats:[]).slice(0,40).map(x=>({mode:x?.mode,ext:x?.ext,height:Number(x?.height)||0}))};
  const result=selfHostedInfoDescriptors(clean,source.href,requestUrl);
  if(!result.formats.length)return json({ok:false,code:"PRIMARY_NO_FILE",error:"Tidak ditemukan format MP4 atau MP3 yang dapat disimpan dari sumber ini."},422);
  if(key&&!cacheHit){if(primaryMetadataCache.size>=100){for(const [k,v] of primaryMetadataCache)if(v.expires<=Date.now())primaryMetadataCache.delete(k);if(primaryMetadataCache.size>=100)primaryMetadataCache.delete(primaryMetadataCache.keys().next().value);}primaryMetadataCache.set(key,{data:clean,expires:Date.now()+60000});}
  return json({...result,ok:true,engine:"primary",providerReady:true,providerName:"ARYANZZ Primary Engine",cacheHit,message:"Sumber diproses satu kali. File ditandai selesai hanya setelah bytes diterima."});
}

async function platformMediaInfo(request,env){
  let body;try{body=await request.json()}catch{return json({error:"Body JSON tidak valid."},400)}
  const raw=String(body?.url||"").trim();
  if(raw.length>3000)return json({error:"Tautan terlalu panjang."},400);
  let parsed;try{parsed=new URL(raw)}catch{return json({error:"Tautan tidak valid."},400)}
  if(!["http:","https:"].includes(parsed.protocol)||parsed.username||parsed.password||parsed.port)return json({error:"Gunakan tautan publik HTTP/HTTPS yang valid."},400);
  const platformEntry=platformForHost(parsed.hostname);
  if(parsed.protocol==="http:"&&platformEntry)parsed.protocol="https:";
  if(!platformEntry)return json({ok:false,error:"GAGAL — domain tautan tidak dikenali sebagai platform yang didukung."},400);
  const key=platformEntry.providerKey;
  const expected=String(body?.expectedPlatform||"").toLowerCase();
  const expectedEntry=expected&&expected!=="all"?PLATFORM_CATALOG_BY_ID.get(expected):null;
  if(expected&&expected!=="all"&&!expectedEntry)
    return json({ok:false,error:"Platform pilihan tidak ditemukan di katalog ARYANZZ. Periksa ulang tautan atau pilih Semua Platform."},400);
  if(key==="aio"&&expectedEntry&&canonicalPlatformId(expectedEntry.id)!==canonicalPlatformId(platformEntry.id))
    return json({ok:false,error:"GAGAL — tautan "+platformEntry.name+" tidak sesuai dengan platform yang dipilih."},400);
  const normalizedExpected=expectedEntry?.providerKey||({x:"twitter",twitter:"twitter",instagramlite:"instagram",facebooklite:"facebook",tiktoklite:"tiktok"})[expected]||expected;
  if(expectedEntry&&canonicalPlatformId(expectedEntry.id)!==canonicalPlatformId(platformEntry.id))return json({ok:false,error:"GAGAL — tautan "+key+" ditolak karena endpoint ini khusus untuk "+normalizedExpected+"."},400);
  if(primaryMediaEngine(env)){
    if(key==="spotify")return spotifyEmbedInfo(parsed.href,request.url);
    return primaryPlatformMetadata(parsed.href,request.url,env);
  }
  if(key==="tiktok"&&body?.verifyTikTokAlternates===true){
    if(parsed.origin!=="https://www.tiktok.com"||!/^\/@[\w.-]+\/video\/\d{8,24}\/?$/.test(parsed.pathname))
      return json({ok:false,error:"Tautan pemulihan harus berupa video TikTok publik."},400);
    if(socialRateLimited(request))return json({ok:false,error:"Terlalu banyak pemeriksaan. Tunggu sebentar."},429);
    parsed.search="";parsed.hash="";
    try{
      const result=await tikwmFallbackMediaInfo(parsed.href,request.url,[],{fast:true,verifiedAlternates:true});
      return json({...result,canonicalUrl:parsed.href,verifiedAlternates:true});
    }catch{
      return json({ok:false,error:"Sumber alternatif belum mengirim file MP4 yang lolos pemeriksaan."},502);
    }
  }
  if(key==="spotify")return spotifyEmbedInfo(parsed.href,request.url);
  if(key==="aio"){
    const bridge=await scraprBridgeMediaInfo(parsed.href,request.url,platformEntry,env,{fast:body?.fast===true});
    if(bridge)return bridge;
    return await genericPublicPageMediaInfo(parsed.href,request.url,platformEntry,body?.fast===true?5200:11000);
  }
  if(platformBackendConfigured(env)){
    const response=await platformBackendRequest(env,"/api/info",{url:parsed.href},body?.fast===true?24000:60000);
    if(response&&response.ok){
      const data=await response.json().catch(()=>({}));
      const heights=[...new Set((Array.isArray(data.formats)?data.formats:[]).map(item=>Number(item?.height)).filter(height=>Number.isFinite(height)&&[144,180,240,360,480,720,1080,1440,2160,4320].includes(height)))].sort((a,b)=>a-b);
      const audioAvailable=data.audioAvailable===true||(Array.isArray(data.formats)&&data.formats.some(item=>item?.mode==="audio"));
      if(heights.length||audioAvailable){
        const makeDownloadUrl=(mode,height=0)=>{
          const target=new URL("/api/download",request.url);
          target.searchParams.set("url",parsed.href);target.searchParams.set("mode",mode);
          if(height)target.searchParams.set("quality",String(height));
          if(data.title)target.searchParams.set("title",String(data.title).slice(0,120));
          return target.href;
        };
        const formats=[
          ...heights.map(height=>({mode:"video",ext:"mp4",mimeType:"video/mp4",height,label:height+"p",videoOnly:false,verified:true,url:makeDownloadUrl("video",height),downloadUrl:makeDownloadUrl("video",height)})),
          ...(audioAvailable?[{mode:"audio",ext:"mp3",mimeType:"audio/mpeg",label:"MP3",verified:true,url:makeDownloadUrl("audio"),downloadUrl:makeDownloadUrl("audio")}]:[])
        ];
        return json({
          ok:true,title:String(data.title||"Media").slice(0,300),extractor:String(data.extractor||platformEntry.name).slice(0,100),
          duration:Number(data.duration)||null,thumbnail:typeof data.thumbnail==="string"?data.thumbnail:null,
          webpage_url:parsed.href,type:heights.length?"video":audioAvailable?"audio":"video",mediaMode:heights.length?"video":audioAvailable?"audio":"video",
          providerName:"Self-hosted yt-dlp",provider:"yt-dlp + FFmpeg",providerReady:true,
          serverMp4Heights:heights,serverMp3Available:audioAvailable,formats,
          message:"Metadata dan format diperoleh dari backend yt-dlp + FFmpeg. File hanya dinyatakan selesai setelah server menghasilkan MP4 atau MP3 yang nyata."
        });
      }
    }
    // If yt-dlp cannot handle a specific site or is temporarily unavailable,
    // continue into the public provider cascade instead of blocking downloads.
    if(key==="aio"){
      const bridge=await scraprBridgeMediaInfo(parsed.href,request.url,platformEntry,env,{fast:body?.fast===true});
      if(bridge)return bridge;
      return await genericPublicPageMediaInfo(parsed.href,request.url,platformEntry,body?.fast===true?5200:11000);
    }
  }
  if(key==="aio"){
    return await genericPublicPageMediaInfo(parsed.href,request.url,platformEntry,body?.fast===true?5200:11000);
  }

  // Threads share URLs are multi-hop; always use the proven full extraction cascade.
  // The quick path routinely exits before the public post/embedding fallbacks finish.
  const primary=await freePublicMediaInfo(parsed.href,request.url,{fast:body?.fast===true&&key!=="threads"});
  if(body?.fast===true&&key!=="threads")return primary;
  const primaryData=await primary.clone().json().catch(()=>({}));
  const primaryHasMedia=primary.ok&&primaryData?.ok!==false&&Array.isArray(primaryData?.formats)&&primaryData.formats.some(item=>item?.mode==="video"||item?.mode==="audio");
  if(primaryHasMedia||primaryData?.isLive||primaryData?.isUpcoming)return primary;
  // Explicit access restrictions are terminal, not reasons to try more extractors.
  if(primary.status===401||primary.status===403||primaryData?.code==="CREATOR_DOWNLOAD_DISABLED"||primaryData?.errorType==="login_required")return primary;
  // The full public cascade has already tried page extraction for these
  // sources. Do not repeat the identical HTML request before the bridge.
  const pageAlreadyChecked=primaryData?.fallbackTried===true&&key!=="facebook"&&key!=="snackvideo"&&key!=="youtube";
  if(!pageAlreadyChecked)try{
    const fallback=await genericPublicPageMediaInfo(parsed.href,request.url,platformEntry,9500);
    const fallbackData=await fallback.clone().json().catch(()=>({}));
    const fallbackHasMedia=fallback.ok&&fallbackData?.ok!==false&&Array.isArray(fallbackData?.formats)&&fallbackData.formats.some(item=>item?.mode==="video"||item?.mode==="audio");
    if(fallbackHasMedia)return json({...fallbackData,providerName:"Public page fallback",provider:"Public page metadata + direct media",fallbackUsed:true,primaryProviderError:String(primaryData?.error||"Provider utama belum mengirim stream.").slice(0,220)});
    if(fallbackData?.isLive||fallbackData?.isUpcoming)return fallback;
  }catch(error){
    console.warn("[ARYANZZ_MEDIA] generic_fallback_failed",key,error instanceof Error?error.name:"unknown");
  }
  const bridge=await scraprBridgeMediaInfo(parsed.href,request.url,platformEntry,env,{fast:body?.fast===true});
  if(bridge)return bridge;
  return primary;
}
async function snackVideoNativePageFallback(rawUrl,requestUrl,timeoutMs=8500){
  const response=await fetch(rawUrl,{
    redirect:"follow",cache:"no-store",signal:AbortSignal.timeout(timeoutMs),
    headers:{
      "user-agent":"Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36",
      "accept":"text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "accept-language":"id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7"
    }
  });
  if(!response.ok)throw new Error("Halaman SnackVideo menjawab HTTP "+response.status+".");
  const finalUrl=response.url||rawUrl;
  const finalHost=new URL(finalUrl).hostname.toLowerCase();
  if(!/(^|\.)(snackvideo\.com|kwai\.com|kuaishou\.com|kwai\.net)$/.test(finalHost))throw new Error("Redirect keluar dari domain SnackVideo/Kwai ditolak.");
  let html=await response.text();
  if(html.length>5000000)html=html.slice(0,5000000);
  const decoded=html.replaceAll("\\/","/").replaceAll("&amp;","&").replaceAll("\\u002F","/").replaceAll("\\u002f","/").replaceAll("\\u0026","&").replaceAll("\\u003D","=").replaceAll("\\u003d","=");
  const candidates=[];
  const add=value=>{
    if(typeof value!=="string"||!value.trim())return;
    let candidate=value.trim().replaceAll("\\/","/").replaceAll("&amp;","&").replaceAll("\\u0026","&");
    if(candidate.startsWith("//"))candidate="https:"+candidate;
    if(safePublicMediaUrl(candidate)&&/\.(?:mp4|m3u8)(?:[?#]|$)/i.test(candidate))candidates.push(candidate);
  };
  const keyPattern=/"(?:playUrl|play_url|videoUrl|video_url|mainMvUrl|main_mv_url|downloadUrl|download_url)"\s*:\s*"([^"]{12,2000})"/gi;
  for(const match of decoded.matchAll(keyPattern))add(match[1]);
  const mediaPattern=/https?:\/\/[^"'\\\s<>]{8,2500}?(?:kwai\.net|snackvideo|kwai-cdn)[^"'\\\s<>]{0,1500}?\.(?:mp4|m3u8)(?:\?[^"'\\\s<>]*)?/gi;
  for(const match of decoded.matchAll(mediaPattern))add(match[0]);
  const titleMatch=decoded.match(/<title[^>]*>([^<]{1,300})<\/title>/i);
  const ogTitle=decoded.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']{1,300})["']/i);
  const ogImage=decoded.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']{1,1200})["']/i);
  const canonical=decoded.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i);
  const title=String(ogTitle?.[1]||titleMatch?.[1]||"Video SnackVideo").replace(/\s*[-|]\s*SnackVideo.*$/i,"").slice(0,300);
  const thumbnail=String(ogImage?.[1]||"");
  const durationMatch=decoded.match(/"(?:duration|durationSeconds|duration_seconds|videoDuration|video_duration|durationMs|duration_ms)"\s*:\s*(\d+(?:\.\d+)?)/i)||decoded.match(/<meta[^>]+(?:property|name)=["']video:duration["'][^>]+content=["'](\d+(?:\.\d+)?)["']/i);
  let duration=Number(durationMatch?.[1]||0)||null;
  if(duration&&/(?:durationMs|duration_ms)/i.test(durationMatch?.[0]||""))duration/=1000;
  if(duration&&duration>86400)duration/=1000;
  const unique=[...new Set(candidates)];
  if(!unique.length)throw new Error("Halaman publik berhasil dibuka, tetapi URL stream MP4 tidak ditemukan pada HTML.");
  const media=unique.slice(0,12).map((url,index)=>({type:"video",kind:"video",label:"MP4"+(index?" alternatif "+(index+1):""),url}));
  const normalized=freeProviderMediaInfo({normalized:{title,thumbnail,duration,media}},rawUrl,requestUrl);
  if(!normalized)throw new Error("Stream dari halaman SnackVideo tidak lolos validasi media.");
  normalized.providerName="SnackVideo native page fallback";
  normalized.provider="Direct public page";
  normalized.fallbackUsed=true;
  normalized.canonicalUrl=canonical?.[1]||finalUrl;
  return json(normalized);
}
async function snackVideoFallbackMediaInfo(rawUrl,requestUrl){
  const tasks=[
    (async()=>{
      const endpoint=new URL("https://backend1.tioo.eu.org/api/downloader/snackvideo");
      endpoint.searchParams.set("url",rawUrl);
      const response=await fetch(endpoint.href,{headers:{accept:"application/json"},signal:AbortSignal.timeout(6500),cache:"no-store"});
      const data=await response.json().catch(()=>null);
      if(!response.ok||!data||data.status===false||data.success===false)throw new Error("Provider alternatif Tioo HTTP "+response.status+".");
      const root=data.result&&typeof data.result==="object"?data.result:data.data&&typeof data.data==="object"?data.data:data;
      const links=Array.isArray(root.links)?root.links:Array.isArray(root.downloads)?root.downloads:[];
      const candidates=[root.videoUrl,root.video_url,root.download_url,root.downloadUrl,root.result?.videoUrl,root.result?.video_url,root.result?.download_url,...links.map(item=>typeof item==="string"?item:item?.url||item?.videoUrl||item?.download_url)].filter(value=>typeof value==="string"&&value.trim());
      const videoUrl=candidates.find(value=>safePublicMediaUrl(value));
      if(!videoUrl)throw new Error("Provider Tioo tidak memberikan URL video publik.");
      const title=String(root.title||root.caption||root.description||"Video SnackVideo").slice(0,300);
      const thumbnail=String(root.thumbnail||root.cover||"");
      const duration=Number(root.duration||0)||null;
      const quality=String(root.quality||root.resolution||"MP4");
      const media=[{type:"video",kind:"video",label:quality+" MP4",url:videoUrl,height:Number(String(quality).match(/(144|180|240|360|480|540|576|720|900|960|1080|1440|2160)/)?.[1]||0)||undefined}];
      const normalized=freeProviderMediaInfo({normalized:{title,thumbnail,duration,media}},rawUrl,requestUrl);
      if(!normalized)throw new Error("Stream Tioo tidak lolos validasi media.");
      normalized.providerName="Tioo SnackVideo fallback";
      normalized.provider="Free public fallback";
      normalized.fallbackUsed=true;
      return normalized;
    })(),
    snackVideoNativePageFallback(rawUrl,requestUrl,8500).then(response=>response.json()).then(data=>{
      if(!data?.ok||!Array.isArray(data.formats)||!data.formats.length)throw new Error(data?.error||"Native page tidak menemukan MP4.");
      return data;
    })
  ];
  try{
    const fastest=await Promise.any(tasks);
    fastest.fallbackUsed=true;
    return json(fastest);
  }catch(error){
    const errors=(error?.errors||[]).map(item=>String(item?.message||item).slice(0,150));
    throw new Error(errors.join(" | ")||"Semua jalur publik SnackVideo gagal.");
  }
}

function extractSocialVideoDuration(html){
  const decoded=String(html||"").replaceAll("\\u0022",'"').replaceAll("\\u003A",":").replaceAll("\\u003a",":").replaceAll("\\u002F","/").replaceAll("\\/", "/").replaceAll("&quot;",'"');
  const candidates=[];
  const pattern=/"(durationMs|duration_ms|durationSeconds|duration_seconds|videoDuration|video_duration|lengthSeconds|length_seconds|duration)"\s*:\s*(\d+(?:\.\d+)?)/gi;
  for(const match of decoded.matchAll(pattern)){
    let seconds=Number(match[2]);
    if(/ms/i.test(match[1])||seconds>86400)seconds/=1000;
    if(seconds>0&&seconds<=86400)candidates.push(seconds);
  }
  const meta=decoded.match(/<meta[^>]+(?:property|name)=["']video:duration["'][^>]+content=["'](\d+(?:\.\d+)?)["']/i);
  if(meta){const seconds=Number(meta[1]);if(seconds>0&&seconds<=86400)candidates.push(seconds);}
  return candidates.find(seconds=>seconds>=1&&seconds<=3600)||candidates[0]||null;
}

function extractSocialVideoDimensions(html){
  const source=String(html||"").replaceAll("\\u0022",'"').replaceAll("\\u003A",":").replaceAll("\\u003a",":").replaceAll("\\u002F","/").replaceAll("\\/","/").replaceAll("&quot;",'"');
  const meta={};
  for(const tag of source.matchAll(/<meta\b[^>]*>/gi)){
    const attrs={};
    for(const match of tag[0].matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g))attrs[match[1].toLowerCase()]=match[2]??match[3]??match[4]??"";
    const key=String(attrs.property||attrs.name||"").toLowerCase();
    if(key&&attrs.content)meta[key]=attrs.content;
  }
  const number=value=>{const parsed=Number(String(value||"").match(/\d{2,5}/)?.[0]||0);return parsed>=100&&parsed<=20000?parsed:0};
  let width=number(meta["og:video:width"]||meta["video:width"]||meta["twitter:player:width"]);
  let height=number(meta["og:video:height"]||meta["video:height"]||meta["twitter:player:height"]);
  if(!width||!height){
    const directWidth=source.match(/"(?:videoWidth|video_width|video_width_px)"\s*:\s*["']?(\d{2,5})/i);
    const directHeight=source.match(/"(?:videoHeight|video_height|video_height_px)"\s*:\s*["']?(\d{2,5})/i);
    width=width||number(directWidth?.[1]);height=height||number(directHeight?.[1]);
  }
  if(!width||!height){
    const objects=[...source.matchAll(/"(?:video|videoInfo|video_info|videoData|video_data)"\s*:\s*\{([^{}]{0,12000})\}/gi)];
    for(const object of objects){
      const objectWidth=number(object[1].match(/"width"\s*:\s*["']?(\d{2,5})/i)?.[1]);
      const objectHeight=number(object[1].match(/"height"\s*:\s*["']?(\d{2,5})/i)?.[1]);
      if(objectWidth&&objectHeight){width=width||objectWidth;height=height||objectHeight;break;}
    }
  }
  return width&&height?{width,height,aspectRatio:width/height}:{};
}
async function enrichTikTokDuration(info,canonicalUrl){
  if(!info||Number(info.duration)>0)return info;
  try{
    const page=await fetchSocialPostHtml(canonicalUrl,9000);
    const duration=extractSocialVideoDuration(page.html);
    if(duration)info.duration=duration;
  }catch{}
  return info;
}

async function enrichInstagramDuration(info,canonicalUrl){
  if(!info||Number(info.duration)>0||info.imageOnly===true)return info;
  const hasVideo=String(info.type||"").toLowerCase()==="video"||(Array.isArray(info.formats)&&info.formats.some(item=>item?.mode==="video"));
  if(!hasVideo)return info;
  try{
    const page=await fetchSocialPostHtml(canonicalUrl,9000);
    const duration=extractSocialVideoDuration(page.html);
    if(duration)info.duration=duration;
  }catch{}
  return info;
}
function tikTokUrlCandidates(rawUrl,canonicalUrl){
  const candidates=[],seen=new Set();
  const add=value=>{
    const safe=safePublicMediaUrl(value);
    if(!safe||platformIdForUrl(safe.href)!=="tiktok"||seen.has(safe.href))return;
    seen.add(safe.href);candidates.push(safe.href);
  };
  const canonical=String(canonicalUrl||"");
  const photoMatch=canonical.match(/^https:\/\/www\.tiktok\.com\/@([^/]+)\/photo\/(\\d{8,})/i)||canonical.match(/^https:\/\/www\.tiktok\.com\/photo\/([0-9]{8,})/i);
  if(photoMatch){
    const username=photoMatch.length===3?photoMatch[1]:"";
    const itemId=photoMatch.length===3?photoMatch[2]:photoMatch[1];
    if(username)add("https://www.tiktok.com/@"+username+"/video/"+itemId);
    add("https://www.tiktok.com/video/"+itemId);
  }
  add(canonicalUrl);
  add(rawUrl);
  for(const value of candidates.slice()){
    let url;try{url=new URL(value)}catch{continue}
    const match=url.pathname.match(/^\/(?:@[^/]*\/)?(?:video|photo)\/(\d{8,})/i);
    if(match){
      add("https://www.tiktok.com/video/"+match[1]);
      add("https://www.tiktok.com/@/video/"+match[1]);
    }
  }
  return candidates;
}
async function freePublicMediaInfo(rawUrl,requestUrl,options={}){
  const fast=options.fast===true;
  const key=freePlatformKey(rawUrl);
  if(!key)return json({error:"Platform belum didukung oleh provider gratis."},400);
  const labels={tiktok:"TikTok",instagram:"Instagram",snackvideo:"SnackVideo",capcut:"CapCut",pinterest:"Pinterest",facebook:"Facebook",twitter:"X",reddit:"Reddit",vimeo:"Vimeo",threads:"Threads",soundcloud:"SoundCloud"};
  const label=platformForHost(new URL(rawUrl).hostname)?.name||labels[key]||key;
  const guidance={
    tiktok:"Jika video bisa diputar tanpa login, salin ulang tautan dari menu Bagikan. Video privat, LIVE, dibatasi umur/wilayah, atau memerlukan login tidak dapat diambil oleh provider publik.",
    instagram:"Pastikan Reels/postingan berupa video dan dapat dilihat publik. Akun privat, Story yang dibatasi, atau konten yang memerlukan login tidak dapat diekstrak.",
    snackvideo:"Gunakan tautan share video publik, bukan halaman profil atau halaman aplikasi.",
    capcut:"Gunakan tautan share hasil video yang dapat diputar publik. Draft pribadi dan template/proyek yang belum diekspor bukan file MP4 yang bisa diunduh.",
    pinterest:"Gunakan tautan Pin publik yang berisi video; Pin gambar tidak dapat diunduh sebagai MP4.",
    facebook:"Gunakan tautan postingan publik. Postingan foto diproses melalui ekstraksi gambar, sedangkan lagu hanya dapat diunduh jika halaman publik menyediakan stream audio langsung. Postingan privat, login-only, DRM, atau musik yang tidak diekspos sebagai file audio tidak dapat dipaksa diunduh.",
    twitter:"Gunakan tautan post X yang memuat video publik; post teks atau gambar tidak menghasilkan MP4.",
    reddit:"Gunakan post Reddit atau v.redd.it yang memuat video publik; beberapa video memakai audio terpisah.",
    vimeo:"Gunakan video Vimeo publik yang tidak dibatasi password atau pengaturan privasi.",
    threads:"Gunakan post Threads publik yang benar-benar memuat video.",
    soundcloud:"SoundCloud diproses sebagai audio (MP3/M4A jika tersedia), bukan video MP4."
  };
  let canonicalUrl=rawUrl,resolutionError="";
  try{canonicalUrl=await resolveSocialShortLink(rawUrl,key,fast?3200:(key==="tiktok"?8000:key==="facebook"?9500:11000))}
  catch(error){
    resolutionError=String(error?.message||error).slice(0,180);
    if(key==="facebook"&&resolutionError==="facebook_login_required")
      return json({ok:false,error:"Facebook meminta login untuk membaca postingan ini. ARYANZZ hanya dapat memproses tautan yang dapat diakses publik tanpa login.",errorType:"login_required",providerName:"Facebook public resolver",provider:"Public Reader",fallbackTried:true},403);
  }
  const isTikTokPhotoRoute=key==="tiktok"&&(()=>{try{return /\/photo\//i.test(new URL(canonicalUrl).pathname)}catch{return false}})();
  const providerUrls=key==="tiktok"?(isTikTokPhotoRoute?[canonicalUrl]:tikTokUrlCandidates(rawUrl,canonicalUrl)):[canonicalUrl];
  const tikTokFallbackPromise=key==="tiktok"&&!isTikTokPhotoRoute
    ?tikwmFallbackMediaInfo(canonicalUrl,requestUrl,providerUrls.filter(value=>value!==canonicalUrl),{fast,timeoutMs:fast?4800:9000}).then(value=>({ok:true,value})).catch(error=>({ok:false,error}))
    :null;
  const tikTokEmbedPromise=key==="tiktok"&&!isTikTokPhotoRoute&&fast
    ?Promise.any([...new Set([rawUrl,canonicalUrl])].map(target=>fetchTikTokOEmbed(target,2200))).then(value=>({ok:true,value})).catch(error=>({ok:false,error}))
    :null;
  if(key==="snackvideo"){
    try{return await snackVideoFallbackMediaInfo(canonicalUrl,requestUrl)}
    catch(error){return json({error:"SnackVideo belum dapat diproses melalui dua jalur publik yang diuji paralel: "+String(error?.message||error).slice(0,300)+". Pastikan tautan share video dapat dibuka tanpa login.",provider:"Concurrent public fallback cascade",fallbackTried:true},502)}
  }
  let primaryError=resolutionError;
  try{
    let response=null,data={},attempts=fast?1:(key==="instagram"?2:1);
    const primaryTargets=key==="tiktok"?providerUrls.slice(0,fast?1:4)
      :(key==="threads"||key==="twitter")?[...new Set([canonicalUrl,rawUrl])].slice(0,2):[canonicalUrl];
    const primaryResults=await Promise.allSettled(primaryTargets.map(async targetUrl=>{
      let candidateResponse=null,candidateData={};
      for(let attempt=0;attempt<attempts;attempt++){
        try{
          const endpoint=FREE_MEDIA_API+"/api/download/"+key+"?url="+encodeURIComponent(targetUrl);
          candidateResponse=await fetch(endpoint,{headers:{accept:"application/json","user-agent":"Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36",...(key==="instagram"?{referer:"https://www.instagram.com/"}:{})},signal:AbortSignal.timeout(fast?5500:(key==="snackvideo"?12000:key==="tiktok"?10000:14000)),cache:"no-store"});
          candidateData=await candidateResponse.json().catch(()=>({}));
          if(candidateResponse.ok||candidateResponse.status<500||attempt===attempts-1)break;
        }catch(error){
          if(attempt===attempts-1)throw error;
        }
        await new Promise(resolve=>setTimeout(resolve,650));
      }
      return {response:candidateResponse,data:candidateData,targetUrl};
    }));
    const fulfilled=primaryResults.filter(item=>item.status==="fulfilled").map(item=>item.value);
    // A 200 OK with no playable media is not a successful extraction. Prefer the
    // candidate that actually contains a normalized media format.
    const chosen=fulfilled.find(item=>item.response?.ok&&item.data?.success!==false&&freeProviderMediaInfo(item.data,canonicalUrl,requestUrl))
      ||fulfilled.find(item=>item.response?.ok)||fulfilled[0];
    if(chosen){response=chosen.response;data=chosen.data;}
    else if(primaryResults.length)primaryError=String(primaryResults[0].reason?.message||primaryResults[0].reason||"Provider utama gagal").slice(0,180);
    if(response?.ok&&data?.success!==false){
      const normalized=freeProviderMediaInfo(data,canonicalUrl,requestUrl);
      if(normalized){
        if(key==="instagram"&&!fast){
          try{
            const alternative=normalizeWeirdDlInstagramData(await fetchWeirdDlInstagramData(canonicalUrl,9000),canonicalUrl,requestUrl);
            if(alternative){
              await enrichInstagramDuration(alternative,canonicalUrl);
              return json({...alternative,canonicalUrl:canonicalUrl!==rawUrl?canonicalUrl:undefined});
            }
          }catch{}
          await enrichInstagramDuration(normalized,canonicalUrl);
        }
        // Photo Mode needs strict media signature checks even on the quick path;
        // video/photo spoofing must never be traded for speed.
        if(key==="tiktok"&&fast&&isTikTokPhotoRoute)await verifyTikTokPhotoVideoFormats(normalized,canonicalUrl);
        if(key==="tiktok"&&!isTikTokPhotoRoute){
          if(!fast&&tikTokFallbackPromise){
            const fallbackResult=await tikTokFallbackPromise;
            if(fallbackResult?.ok){
              const fallback=fallbackResult.value,seen=new Set(),combined=[];
              for(const item of [...(fallback.formats||[]),...(normalized.formats||[])]){
                const identity=String(item?.downloadUrl||item?.url||"")+"|"+String(item?.mode||"");
                if(!item?.downloadUrl||seen.has(identity))continue;
                seen.add(identity);combined.push(item);
              }
              if(combined.length)normalized.formats=combined;
              normalized.fallbackUsed=true;
              normalized.providerName=[fallback.providerName,normalized.providerName].filter(Boolean).join(" + ");
              normalized.title=normalized.title||fallback.title;
              normalized.duration=Number(normalized.duration)||Number(fallback.duration)||null;
            }else normalized.fallbackDiagnostic=String(fallbackResult?.error?.message||fallbackResult?.error||"Provider alternatif tidak mengembalikan hasil.").slice(0,180);
          }
          await verifyTikTokPhotoVideoFormats(normalized,canonicalUrl);
          if(!fast)await enrichTikTokDuration(normalized,canonicalUrl);
        }
        return json({...normalized,fastResponse:fast,canonicalUrl:canonicalUrl!==rawUrl?canonicalUrl:undefined});
      }
      primaryError="Provider utama tidak mengembalikan stream video/audio yang valid.";
    }else{
      const detail=data?.error?.message||data?.error||"HTTP "+(response?.status||502);
      primaryError=String(detail).slice(0,140);
    }
  }catch(error){primaryError=String(error?.message||error).slice(0,140)}
  if(key==="facebook"){
    try{
      const response=await facebookPublicReaderMediaInfo(canonicalUrl,requestUrl,8500);
      const fallback=await response.clone().json().catch(()=>({}));
      if(response.ok&&fallback.ok&&Array.isArray(fallback.formats)&&fallback.formats.length)
        return json({...fallback,providerName:"Facebook public-reader fallback",provider:"HTML media fallback",fallbackUsed:true,primaryProviderError:primaryError.slice(0,300)});
      if(response.status===403)return response;
      primaryError+="; Facebook public reader: "+String(fallback.error||"tidak menemukan stream video langsung").slice(0,220);
    }catch(error){primaryError+="; Facebook public reader: "+String(error?.message||error).slice(0,180)}
  }
  if(key==="tiktok"&&isTikTokPhotoRoute){
    const photoItemId=extractTikTokItemId(canonicalUrl);
    if(photoItemId){
      const player=new URL("https://www.tiktok.com/player/v1/"+photoItemId);
      for(const [name,value] of Object.entries({controls:"1",timestamp:"1",description:"1",music_info:"1",rel:"0"}))player.searchParams.set(name,value);
      return json({ok:true,platform:"tiktok",title:"TikTok Photo Mode",duration:null,formats:[],embedUrl:player.href,embedId:photoItemId,providerName:"TikTok Photo Mode · official embed",providerReady:true,directDownloadAvailable:false,downloadMessage:"Pemutar resmi TikTok tersedia. Provider publik belum memberikan foto asli atau stream MP4 yang lolos validasi.",canonicalUrl:canonicalUrl!==rawUrl?canonicalUrl:undefined,diagnostics:primaryError.slice(0,900)},200);
    }
  }
  if(key==="tiktok"&&!isTikTokPhotoRoute){
    const fallbackResult=await tikTokFallbackPromise;
    if(fallbackResult?.ok){
      const fallback=fallbackResult.value;
      await verifyTikTokPhotoVideoFormats(fallback,canonicalUrl);
      if(!fast)await enrichTikTokDuration(fallback,canonicalUrl);
      return json({...fallback,fastResponse:fast,canonicalUrl:canonicalUrl!==rawUrl?canonicalUrl:undefined});
    }
    primaryError+="; TikTok fallback: "+String(fallbackResult?.error?.message||fallbackResult?.error||"Provider alternatif tidak mengembalikan media.").slice(0,900);
  }
  if(key==="tiktok"&&!isTikTokPhotoRoute&&fast){
    const embedResult=await tikTokEmbedPromise;
    if(embedResult?.ok){
      const embed=embedResult.value;
      return json({
        ok:true,platform:"tiktok",title:embed.title||"Video TikTok",extractor:"TikTok Embed Player",
        thumbnail:embed.thumbnail||null,duration:null,formats:[],embedUrl:embed.embedUrl,embedId:embed.id,
        embedAuthor:embed.author||null,providerName:"TikTok Embed Player",providerReady:true,
        directDownloadAvailable:false,fastResponse:true,
        downloadMessage:"Player resmi TikTok tersedia, tetapi provider publik belum memberikan file MP4 langsung untuk tautan ini.",
        canonicalUrl:canonicalUrl!==rawUrl?canonicalUrl:undefined,
        diagnostics:primaryError.slice(0,900)
      },200);
    }
    primaryError+="; TikTok quick embed: "+String(embedResult?.error?.message||embedResult?.error||"oEmbed tidak merespons").slice(0,160);
    return json({
      ok:false,platform:"tiktok",
      error:"Link TikTok dikenali, tetapi TikTok atau provider publik belum mengirim stream dalam batas pemeriksaan cepat. Video mungkin dibatasi wilayah, umur, login, atau layanan sumber sedang gangguan. Gunakan pemeriksaan penuh untuk jalur yang lebih mendalam.",
      errorType:"source_unavailable_or_restricted",provider:"Quick fallback cascade",fallbackTried:true,
      fastResponse:true,diagnostics:primaryError.slice(0,1100),
      canonicalUrl:canonicalUrl!==rawUrl?canonicalUrl:undefined
    },502);
  }
  // Attempt TikTok's public item metadata and page extraction before generic scraping.
  // This path was implemented but not previously wired into the fallback cascade.
  if(key==="tiktok"&&!isTikTokPhotoRoute){
    try{
      const nativeData=await tikTokNativePageFallback(canonicalUrl,requestUrl,7000);
      if(nativeData?.ok!==false&&Array.isArray(nativeData.formats)&&nativeData.formats.some(item=>item?.downloadUrl||item?.url)){
        return json({...nativeData,providerName:"TikTok native public metadata fallback",fallbackUsed:true,canonicalUrl:canonicalUrl!==rawUrl?canonicalUrl:undefined});
      }
      primaryError+="; TikTok native: no verified direct media";
    }catch(error){primaryError+="; TikTok native: "+String(error?.message||error).slice(0,180)}
  }
  if(key==="tiktok"&&!isTikTokPhotoRoute){
    try{
      const entry=platformForHost(new URL(canonicalUrl).hostname)||platformForHost(new URL(rawUrl).hostname);
      const response=await genericPublicPageMediaInfo(canonicalUrl,requestUrl,entry,6500);
      const fallback=await response.json().catch(()=>({}));
      if(response.ok&&fallback.ok&&Array.isArray(fallback.formats)&&fallback.formats.length){
        return json({...fallback,providerName:"TikTok public-page fallback",provider:"HTML media fallback",fallbackUsed:true,primaryProviderError:primaryError.slice(0,300)});
      }
      primaryError+="; TikTok HTML fallback: "+String(fallback.error||"no direct media").slice(0,140);
    }catch(error){primaryError+="; TikTok HTML fallback: "+String(error?.message||error).slice(0,140)}
  }
  if(key==="tiktok"){
    const embedTargets=[...new Set([rawUrl,canonicalUrl,...providerUrls])].slice(0,3);
    const embedResults=await Promise.allSettled(embedTargets.map(target=>fetchTikTokOEmbed(target,6500)));
    const available=embedResults.find(item=>item.status==="fulfilled");
    if(available){
      const embed=available.value;
      return json({
        ok:true,platform:"tiktok",title:embed.title||"Video TikTok",extractor:"TikTok Embed Player",
        thumbnail:embed.thumbnail||null,duration:null,formats:[],embedUrl:embed.embedUrl,embedId:embed.id,
        embedAuthor:embed.author||null,providerName:"TikTok Embed Player",providerReady:true,
        directDownloadAvailable:false,
        downloadMessage:"Player resmi TikTok tersedia, tetapi provider publik belum memberikan file MP4 langsung untuk tautan ini.",
        canonicalUrl:canonicalUrl!==rawUrl?canonicalUrl:undefined,
        diagnostics:primaryError.slice(0,900)
      },200);
    }
    const embedErrors=embedResults.filter(item=>item.status==="rejected").map(item=>String(item.reason?.message||item.reason).slice(0,100));
    if(embedErrors.length)primaryError+="; TikTok oEmbed: "+embedErrors.join(" | ").slice(0,260);
  }
  if(key==="instagram"){
    try{
      const fallback=normalizeWeirdDlInstagramData(await fetchWeirdDlInstagramData(canonicalUrl,9000),canonicalUrl,requestUrl);
      if(fallback){
        await enrichInstagramDuration(fallback,canonicalUrl);
        return json({...fallback,canonicalUrl:canonicalUrl!==rawUrl?canonicalUrl:undefined});
      }
    }catch(error){primaryError+="; WeirdDL: "+String(error?.message||error).slice(0,120)}
  }
  if(key==="snackvideo"){
    try{return await snackVideoFallbackMediaInfo(canonicalUrl,requestUrl)}
    catch(error){
      try{
        const entry=platformForHost(new URL(canonicalUrl).hostname);
        const response=await genericPublicPageMediaInfo(canonicalUrl,requestUrl,entry,7500);
        const fallback=await response.json().catch(()=>({}));
        if(response.ok&&fallback.ok&&Array.isArray(fallback.formats)&&fallback.formats.length)return json({...fallback,providerName:"SnackVideo public-page fallback",provider:"HTML media fallback",fallbackUsed:true});
      }catch{}
      return json({error:"SnackVideo belum dapat diproses. Provider utama: "+(primaryError||"gagal")+"; provider alternatif: "+String(error?.message||error).slice(0,150)+". "+guidance[key],provider:"Fallback cascade",fallbackTried:true},502);
    }
  }
  if(key!=="youtube"&&key!=="tiktok"&&key!=="snackvideo"&&key!=="facebook"){
    try{
      const entry=platformForHost(new URL(canonicalUrl).hostname)||platformForHost(new URL(rawUrl).hostname);
      if(entry){
        const response=await genericPublicPageMediaInfo(canonicalUrl,requestUrl,entry,7500);
        const fallback=await response.json().catch(()=>({}));
        if(response.ok&&fallback.ok&&Array.isArray(fallback.formats)&&fallback.formats.length){
          return json({...fallback,providerName:"Public page metadata fallback",provider:"HTML media fallback",fallbackUsed:true,primaryProviderError:primaryError.slice(0,300)});
        }
        primaryError+="; HTML metadata fallback: "+String(fallback.error||"tidak menemukan file media langsung").slice(0,180);
      }
    }catch(error){primaryError+="; HTML metadata fallback: "+String(error?.message||error).slice(0,160)}
  }
  if(key==="threads"){
    // Threads' ordinary post page may return a JavaScript shell without media tags.
    // The public /embed/ representation is a distinct, lighter media source.
    try{
      const post=new URL(canonicalUrl);
      if(/^\/(?:@[^/]+\/post|t)\/[A-Za-z0-9_-]+\/?$/i.test(post.pathname)){
        const embed=new URL(post.href);
        embed.pathname=post.pathname.replace(/\/$/,"")+"/embed/";
        embed.search="";embed.hash="";
        const entry=platformForHost(post.hostname);
        const response=await genericPublicPageMediaInfo(embed.href,requestUrl,entry,9000);
        const fallback=await response.json().catch(()=>({}));
        if(response.ok&&fallback.ok!==false&&Array.isArray(fallback.formats)&&fallback.formats.some(item=>item?.mode==="video"||item?.mode==="audio")){
          return json({...fallback,providerName:"Threads public embed fallback",provider:"Threads public embed",fallbackUsed:true,canonicalUrl:post.href,primaryProviderError:primaryError.slice(0,300)});
        }
        primaryError+="; Threads embed: "+String(fallback.error||"tidak ada file video atau audio publik").slice(0,140);
      }
    }catch(error){primaryError+="; Threads embed: "+String(error?.message||error).slice(0,160)}
  }
  const restricted=key==="tiktok"&&/protected|age.?restricted|status\s*10216|login required|requires login|private|Native TikTok metadata/i.test(primaryError);
  const userMessage=restricted
    ? "TikTok tidak mengirim stream video publik untuk tautan ini. Provider juga gagal mengambil metadata; video mungkin dibatasi usia, privasi, wilayah, atau memerlukan login. Coba tautan video lain yang dapat diputar tanpa login."
    : label+" belum bisa diproses oleh provider gratis. "+(primaryError||"Provider tidak mengembalikan hasil.").slice(0,320)+" "+(guidance[key]||"Periksa kembali tautan publik.");
  return json({ok:false,error:userMessage,diagnostics:primaryError.slice(0,1100),errorType:restricted?"source_unavailable_or_restricted":"provider_unavailable",provider:"Fallback cascade",fallbackTried:true,canonicalUrl:canonicalUrl!==rawUrl?canonicalUrl:undefined},502);
}

function mediaAsciiAt(bytes,offset,value){
  if(offset<0||offset+value.length>bytes.length)return false;
  for(let i=0;i<value.length;i++)if(bytes[offset+i]!==value.charCodeAt(i))return false;
  return true;
}
function detectSocialMediaSignature(bytes,mode){
  const limit=Math.min(bytes.length,65536);
  for(let i=0;i<=limit-4;i++){
    if(mediaAsciiAt(bytes,i,"ftyp"))return mode==="audio"?{mime:"audio/mp4",ext:"m4a",mode:"audio"}:{mime:"video/mp4",ext:"mp4",mode:"video"};
  }
  if(bytes.length>=4&&bytes[0]===0x1a&&bytes[1]===0x45&&bytes[2]===0xdf&&bytes[3]===0xa3)return {mime:"video/webm",ext:"webm",mode:"video"};
  if(bytes.length>=12&&mediaAsciiAt(bytes,0,"RIFF")&&mediaAsciiAt(bytes,8,"AVI "))return {mime:"video/x-msvideo",ext:"avi",mode:"video"};
  if(bytes.length>=3&&mediaAsciiAt(bytes,0,"FLV"))return {mime:"video/x-flv",ext:"flv",mode:"video"};
  if(bytes.length>=4&&mediaAsciiAt(bytes,0,"OggS"))return mode==="audio"?{mime:"audio/ogg",ext:"ogg",mode:"audio"}:null;
  if(bytes.length>=4&&mediaAsciiAt(bytes,0,"fLaC"))return {mime:"audio/flac",ext:"flac",mode:"audio"};
  if(bytes.length>=12&&mediaAsciiAt(bytes,0,"RIFF")&&mediaAsciiAt(bytes,8,"WAVE"))return {mime:"audio/wav",ext:"wav",mode:"audio"};
  if(bytes.length>=3&&mediaAsciiAt(bytes,0,"ID3"))return {mime:"audio/mpeg",ext:"mp3",mode:"audio"};
  if(bytes.length>=2&&bytes[0]===0xff&&(bytes[1]&0xe0)===0xe0)return mode==="audio"?{mime:"audio/mpeg",ext:"mp3",mode:"audio"}:null;
  return null;
}
function socialFileName(value,ext){
  const base=String(value||"aryanzz-media").replace(/[\/:*?"<>|\u0000-\u001f]/g,"_").replace(/\s+/g," ").trim().slice(0,110).replace(/\.[a-z0-9]{2,5}$/i,"")||"aryanzz-media";
  return base+"."+ext;
}
async function fetchSocialHeaders(url,init,timeoutMs=25000){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(new Error("Waktu respons provider habis.")),timeoutMs);
  const parent=init?.signal,abortParent=()=>controller.abort(parent?.reason||new Error("Permintaan media dibatalkan."));
  if(parent?.aborted)abortParent();else parent?.addEventListener("abort",abortParent,{once:true});
  try{return await fetch(url,{...init,signal:controller.signal});}
  finally{clearTimeout(timer);parent?.removeEventListener("abort",abortParent);}
}
async function fetchSocialUpstream(mediaUrl,sourceUrl,rangeHeader,options={}){
  const sourceOrigin=new URL(sourceUrl).origin,mediaOrigin=mediaUrl.origin;
  const baseHeaders={"user-agent":"Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36","accept":"video/*,audio/*,application/octet-stream;q=0.9,*/*;q=0.8"};
  const fastProbe=options.fastProbe===true;
  const profiles=[
    {name:"source-referer",headers:{referer:sourceOrigin+"/",origin:sourceOrigin}},
    {name:"cdn-referer",headers:{referer:mediaOrigin+"/",origin:mediaOrigin}},
    {name:"no-referer",headers:{}}
  ];
  // A preflight only checks the first bytes. Bound retries so a slow CDN cannot hold the preview UI open.
  const uniqueProfiles=profiles.filter((profile,index,array)=>array.findIndex(item=>JSON.stringify(item.headers)===JSON.stringify(profile.headers))===index).slice(0,options.singlePrimary?1:fastProbe?2:3);
  const requestTimeout=fastProbe?5500:11000;
  const diagnostics=[];
  const attempt=async(profile,requestedRange,signal)=>{
    let current=mediaUrl;
    for(let hop=0;hop<6;hop++){
      const headers={...baseHeaders,...profile.headers};
      if(requestedRange)headers.range=requestedRange;
      const response=await fetchSocialHeaders(current.href,{method:"GET",headers,redirect:"manual",cache:"no-store",signal},requestTimeout);
      if([301,302,303,307,308].includes(response.status)){
        const location=response.headers.get("location");
        if(!location){await response.body?.cancel().catch(()=>{});throw new Error("CDN media mengirim pengalihan tanpa alamat tujuan.");}
        const next=safePublicMediaUrl(new URL(location,current).href);
        if(!next){await response.body?.cancel().catch(()=>{});throw new Error("Pengalihan CDN menuju alamat yang tidak aman.");}
        current=next;continue;
      }
      const contentType=String(response.headers.get("content-type")||"").split(";")[0].trim().toLowerCase();
      const contentRange=String(response.headers.get("content-range")||"");
      const validRange=response.status!==206||/^bytes\s+\d+-\d+\/\d+$/i.test(contentRange);
      const errorMime=/^(text\/|application\/(?:json|xml|x-mpegurl))/i.test(contentType);
      if([200,206].includes(response.status)&&response.body&&!errorMime&&validRange&&(response.status!==206||requestedRange))return response;
      diagnostics.push(profile.name+" HTTP "+response.status+(contentType?" "+contentType:"")+(response.status===206&&!validRange?" invalid Content-Range":""));
      await response.body?.cancel().catch(()=>{});
      return null;
    }
    throw new Error("Terlalu banyak pengalihan dari CDN media.");
  };
  const raceProfiles=async(requestedRange)=>{
    const controllers=uniqueProfiles.map(()=>new AbortController());
    let winner=null;
    const tasks=uniqueProfiles.map((profile,index)=>attempt(profile,requestedRange,controllers[index].signal).then(async response=>{
      if(!response)throw new Error(profile.name+" menolak permintaan.");
      if(winner){await response.body?.cancel().catch(()=>{});throw new Error("Profil provider lain lebih cepat.");}
      return {response,index};
    }).catch(error=>{
      if(error?.name!=="AbortError")diagnostics.push(profile.name+": "+String(error?.message||error).slice(0,100));
      throw error;
    }));
    try{
      winner=await Promise.any(tasks);
      controllers.forEach((controller,index)=>{if(index!==winner.index)controller.abort();});
      return winner.response;
    }catch{
      controllers.forEach(controller=>controller.abort());
      return null;
    }
  };
  let upstream=await raceProfiles(rangeHeader);
  if(!upstream&&rangeHeader&&options.allowFullFallback===true)upstream=await raceProfiles(null);
  if(upstream)return upstream;
  throw new Error("CDN menolak variasi permintaan media"+(diagnostics.length?": "+diagnostics.slice(0,6).join("; ").slice(0,420):"."));

}
async function readSocialChunk(reader,idleMs=60000){
  let timer;
  try{
    return await Promise.race([
      reader.read(),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error("Stream tidak mengirim data selama 60 detik. Unduhan dihentikan agar tidak menggantung.")),idleMs);})
    ]);
  }finally{if(timer)clearTimeout(timer);}
}
function socialMimeForExtension(ext,mode){
  const map={mp4:"video/mp4",webm:"video/webm",mov:"video/quicktime",m4v:"video/mp4",avi:"video/x-msvideo","3gp":"video/3gpp",mp3:"audio/mpeg",m4a:"audio/mp4",aac:"audio/aac",opus:"audio/ogg",ogg:"audio/ogg",wav:"audio/wav",flac:"audio/flac"};
  const mime=map[ext]||"";
  return mime&&mime.startsWith(mode==="audio"?"audio/":"video/")?{mime,ext,mode}:null;
}
async function socialMediaFile(request,env={}){
  const u=new URL(request.url),raw=u.searchParams.get("url")||"",source=u.searchParams.get("source")||"",mode=u.searchParams.get("mode")==="audio"?"audio":"video",requestedExt=String(u.searchParams.get("ext")||"mp4").toLowerCase(),filename=u.searchParams.get("filename")||"aryanzz-media",probeMode=String(u.searchParams.get("probe")||""),probe=probeMode==="1"||probeMode==="full",preview=u.searchParams.get("preview")==="1";
  const mediaUrl=safePublicMediaUrl(raw);
  if(!mediaUrl)return json({error:"Alamat media tidak valid atau tidak aman."},400);
  if(!isPlatformLink(source))return json({error:"Tautan sumber platform tidak valid."},400);
  if(!["mp4","webm","mov","m4v","avi","3gp","mp3","m4a","aac","opus","ogg","wav","flac"].includes(requestedExt))return json({error:"Ekstensi media tidak didukung."},400);
  const browserRange=request.headers.get("range");
  const rangeToRequest=browserRange||(probe&&probeMode!=="full"?"bytes=0-65535":null);
  const expectedHint=Math.floor(Number(u.searchParams.get("expected"))||0);
  if(expectedHint<0||expectedHint>500*1024*1024)return json({error:"Ukuran file yang diminta tidak valid."},400);
  let upstream=null,lastError="",lastStatus=0;
  try{upstream=await fetchSocialUpstream(mediaUrl,source,rangeToRequest,{allowFullFallback:!primaryMediaEngine(env)&&probe&&probeMode!=="full"&&probeMode!=="1",fastProbe:probeMode==="1",singlePrimary:primaryMediaEngine(env)});}catch(error){lastError=String(error?.message||error).slice(0,420);}
  if(!upstream||![200,206].includes(upstream.status)||!upstream.body){
    if(upstream?.body)await upstream.body.cancel().catch(()=>{});
    if(primaryMediaEngine(env))return json({error:"Sumber file utama tidak tersedia. Proses dihentikan tanpa provider alternatif.",code:"PRIMARY_SOURCE_UNAVAILABLE",diagnostics:{mediaHost:mediaUrl.hostname}},502);
    const fallback=new URL("/api/fetch-media",FREE_MEDIA_API);
    fallback.searchParams.set("url",mediaUrl.href);
    fallback.searchParams.set("filename",socialFileName(filename,requestedExt));
    const fallbackRanges=rangeToRequest&&probe&&probeMode!=="full"?[rangeToRequest,null]:[rangeToRequest];
    for(const fallbackRange of fallbackRanges){
      const fallbackHeaders={accept:"*/*","user-agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36"};
      if(fallbackRange)fallbackHeaders.range=fallbackRange;
      try{
        const response=await fetchSocialHeaders(fallback.href,{headers:fallbackHeaders,cache:"no-store"},probeMode==="1"?4000:7500);
        const contentType=String(response.headers.get("content-type")||"").split(";")[0].trim().toLowerCase();
        const validPartial=response.status!==206||!!String(response.headers.get("content-range")||"").match(/^bytes\s+\d+-\d+\/\d+$/i);
        if([200,206].includes(response.status)&&response.body&&!/^(text\/|application\/(?:json|xml|x-mpegurl))/i.test(contentType)&&validPartial&&(response.status!==206||fallbackRange)){
          upstream=response;break;
        }
        lastStatus=response.status;
        lastError="Jalur provider cadangan HTTP "+response.status+(contentType?" "+contentType:"");
        await response.body?.cancel().catch(()=>{});
      }catch(error){lastError=String(error?.message||error).slice(0,180);}
    }
  }
  if(!upstream||![200,206].includes(upstream.status)||!upstream.body){
    return json({error:"Provider tidak mengirim file media utuh (HTTP "+(lastStatus||upstream?.status||502)+").",diagnostics:{mediaHost:mediaUrl.hostname,detail:lastError||"Semua jalur CDN dan provider cadangan gagal."}},502);
  }
  if(upstream.status===206&&!rangeToRequest){await upstream.body.cancel().catch(()=>{});return json({error:"Provider hanya mengirim sebagian file tanpa permintaan rentang yang diminta."},502);}
  const rawType=String(upstream.headers.get("content-type")||"").split(";")[0].trim().toLowerCase();
  if(/^(text\/|application\/(json|xml)|application\/x-mpegurl)/i.test(rawType)){
    await upstream.body.cancel().catch(()=>{});
    return json({error:"Provider mengirim halaman error atau daftar putar, bukan file video/audio."},502);
  }
  const reader=upstream.body.getReader(),parts=[];
  let prefixLength=0,finished=false;
  try{
    while(prefixLength<65536){
      // A metadata/probe request must not wait the full download idle window.
      // Short preflight timeouts let the UI fall back to the official player promptly.
      const part=await readSocialChunk(reader,probe?9000:60000);
      if(part.done){finished=true;break;}
      parts.push(part.value);prefixLength+=part.value.byteLength;
    }
  }catch(error){await reader.cancel().catch(()=>{});return json({error:"Gagal membaca awal file media: "+String(error?.message||error).slice(0,160)},502)}
  const prefix=new Uint8Array(prefixLength);let offset=0;
  for(const part of parts){prefix.set(part,offset);offset+=part.byteLength;}
  const rangeHeader=upstream.headers.get("content-range")||"";
  const rangeMatch=rangeHeader.match(/^bytes\s+(\d+)-(\d+)\/(\d+)$/i);
  const rangeStart=rangeMatch?Number(rangeMatch[1]):0;
  const rangeEnd=rangeMatch?Number(rangeMatch[2]):0;
  const rangeTotal=rangeMatch?Number(rangeMatch[3])||0:0;
  const contentLength=Number(upstream.headers.get("content-length")||0)||0;
  const responseIsPartial=upstream.status===206;
  const expectedBytes=responseIsPartial?(contentLength||Math.max(0,rangeEnd-rangeStart+1)):(contentLength||expectedHint);
  const totalBytes=rangeTotal||(!responseIsPartial?expectedBytes:0)||expectedHint||0;
  let detected=null;
  if(preview){
    detected=socialMimeForExtension(requestedExt,mode);
    if(rangeStart===0&&prefixLength>=8){
      const signature=detectSocialMediaSignature(prefix,mode);
      detected=signature&&signature.mode===mode?signature:null;
    }
  }else if(rangeStart===0||!responseIsPartial)detected=detectSocialMediaSignature(prefix,mode);
  else if(responseIsPartial)detected=socialMimeForExtension(requestedExt,mode);
  if(!detected||detected.mode!==mode){
    const actual=detectSocialMediaSignature(prefix,"video")||detectSocialMediaSignature(prefix,"audio");
    const actualMime=actual?.mime||rawType||"signature media tidak dikenali";
    await reader.cancel().catch(()=>{});
    return json({error:"File ditolak: isi sumber terdeteksi sebagai "+actualMime+", bukan "+(mode==="audio"?"audio":"video")+" yang diminta. ARYANZZ tidak akan menyimpan file rusak dengan ekstensi palsu.",detectedMime:actual?.mime||rawType||null,requestedMode:mode},415);
  }
  if(responseIsPartial&&!rangeMatch){
    await reader.cancel().catch(()=>{});
    return json({error:"Provider mengirim respons rentang tanpa Content-Range yang valid."},502);
  }
  if(finished&&expectedBytes&&prefixLength!==expectedBytes){
    await reader.cancel().catch(()=>{});
    return json({error:"File media terpotong: provider menyatakan "+expectedBytes+" byte tetapi hanya mengirim "+prefixLength+" byte."},502);
  }
  const actualFilename=socialFileName(filename,detected.ext);
  if(probe){
    await reader.cancel().catch(()=>{});
    return json({ok:true,valid:true,mimeType:detected.mime,extension:detected.ext,bytes:totalBytes||null,rangeSupported:responseIsPartial,contentRange:rangeHeader||null,filename:actualFilename,signature:"valid"});
  }
  let received=prefixLength;
  const body=new ReadableStream({
    async pull(controller){
      if(prefixLength>=0){
        if(prefixLength!==-1){prefixLength=-1;if(prefix.length)controller.enqueue(prefix);return;}
      }
      if(finished){
        if(expectedBytes&&received!==expectedBytes){controller.error(new Error("Unduhan terputus: diterima "+received+" dari "+expectedBytes+" byte."));return;}
        controller.close();return;
      }
      try{
        const part=await readSocialChunk(reader);
        if(part.done){
          finished=true;
          if(expectedBytes&&received!==expectedBytes){controller.error(new Error("Unduhan terputus: diterima "+received+" dari "+expectedBytes+" byte."));return;}
          controller.close();return;
        }
        received+=part.value.byteLength;
        if(expectedBytes&&received>expectedBytes){controller.error(new Error("Provider mengirim data melebihi ukuran file yang dilaporkan."));return;}
        controller.enqueue(part.value);
      }catch(error){controller.error(error);await reader.cancel().catch(()=>{});}
    },
    async cancel(reason){await reader.cancel(reason).catch(()=>{});}
  });
  const headers=new Headers({
    "content-type":detected.mime,
    "content-disposition":(preview?"inline":"attachment")+"; filename*=UTF-8''"+encodeURIComponent(actualFilename),
    "cache-control":"no-store",
    "x-content-type-options":"nosniff",
    "x-aryanzz-media-validation":"signature-ok"
  });
  if(expectedBytes)headers.set("content-length",String(expectedBytes));
  if(upstream.headers.get("accept-ranges")||responseIsPartial)headers.set("accept-ranges","bytes");
  else headers.set("accept-ranges","none");
  if(responseIsPartial&&rangeHeader)headers.set("content-range",rangeHeader);
  return new Response(body,{status:responseIsPartial?206:200,headers});
}
function platformBackendOrigin(env){
  try{
    const parsed=new URL(String(env?.PLATFORM_API_ORIGIN||"").trim());
    if(parsed.protocol!=="https:"||parsed.username||parsed.password||parsed.pathname!=="/"||parsed.search||parsed.hash)return "";
    return parsed.origin;
  }catch{return ""}
}
function platformBackendConfigured(env){
  return !!(platformBackendOrigin(env)&&String(env?.PLATFORM_API_TOKEN||"").trim());
}
async function platformBackendRequest(env,path,body,timeout=300000){
  const origin=platformBackendOrigin(env),token=String(env?.PLATFORM_API_TOKEN||"").trim();
  if(!origin||!token)return null;
  try{
    return await fetch(origin+path,{method:"POST",headers:{"content-type":"application/json","authorization":"Bearer "+token},body:JSON.stringify(body),signal:AbortSignal.timeout(timeout)});
  }catch{return null}
}
function selfHostedInfoDescriptors(data,rawUrl,requestUrl,jobBridge=false){
  // Only called on a successful response from the configured authenticated
  // backend. Its source-specific format inventory is metadata, not file proof.
  const reported=Array.isArray(data?.formats)&&data?.ok!==false?data.formats:[];
  const heights=[...new Set(reported.filter(item=>item?.mode==="video"&&String(item.ext||"").toLowerCase()==="mp4")
    .map(item=>Number(item.height)).filter(height=>[144,180,240,360,480,720,1080,1440,2160,4320].includes(height)))].sort((a,b)=>a-b);
  // A bridge's audio health checks the service, not this source. Do not
  // advertise that job unless this source also has a confirmed format.
  const audioAvailable=data?.ok!==false&&(jobBridge?
    heights.length>0&&reported.some(item=>item?.mode==="audio"&&item.ext==="mp3"):
    data.audioAvailable===true||reported.some(item=>item?.mode==="audio"&&item.ext==="mp3"));
  const descriptor=(mode,height=0)=>{
    if(jobBridge){
      return {serverJobUrl:new URL(mode==="audio"?"/api/youtube/server/audio/jobs":"/api/youtube/server/mp4/jobs",requestUrl).href};
    }
    const target=new URL("/api/download",requestUrl);
    target.searchParams.set("url",rawUrl);target.searchParams.set("mode",mode);
    if(height)target.searchParams.set("quality",String(height));
    if(data.title)target.searchParams.set("title",String(data.title).slice(0,120));
    return {url:target.href,downloadUrl:target.href};
  };
  const formats=[
    ...heights.map(height=>({mode:"video",ext:"mp4",mimeType:"video/mp4",height,videoOnly:false,verified:false,...descriptor("video",height)})),
    ...(audioAvailable?[{mode:"audio",ext:"mp3",mimeType:"audio/mpeg",verified:false,...descriptor("audio")}]:[])
  ];
  return {...data,formats,serverMp4Heights:heights,serverMp3Available:audioAvailable,
    providerName:"Self-hosted yt-dlp",providerReady:heights.length>0||audioAvailable,
    backend:jobBridge?"railway-ytdlp-scrapr-bridge":"self-hosted-yt-dlp-ffmpeg"};
}
async function proxyPlatform(request,env,path){
  let body;try{body=await request.clone().json()}catch{return json({error:"Body JSON tidak valid."},400)}
  if(!isPlatformLink(body?.url))return null;
  try{parseMediaUrl(body.url);return null}catch{}
  if(path==="/api/info"&&primaryMediaEngine(env))return primaryPlatformMetadata(String(body.url),request.url,env);
  if(!platformBackendConfigured(env)){
    if(path==="/api/info"&&isYouTubeUrl(body.url)&&scraprBridgeConfigured(env)){
      const serverInfo=await scraprYoutubeInfo(body.url,env);
      if(serverInfo?.providerReady)return json(selfHostedInfoDescriptors(serverInfo,body.url,request.url,true));
    }
    if(path==="/api/download")return json({error:"Backend ekstraksi belum terhubung. File media langsung tetap bisa diunduh; tautan platform memerlukan provider publik yang berhasil atau backend yt-dlp aktif."},503);
    if(socialRateLimited(request))return json({error:"Batas unduhan gratis tercapai. Tunggu satu menit lalu coba lagi."},429);
    return freePublicMediaInfo(body.url,request.url);
  }
  const response=await platformBackendRequest(env,path,body,path==="/api/info"&&primaryMediaEngine(env)?12000:300000);
  if(!response)return json({error:"Backend ekstraksi sedang tidak dapat dijangkau."},502);
  if(path==="/api/info"&&response.ok){
    const data=await response.clone().json().catch(()=>null);
    if(data&&typeof data==="object")return json(selfHostedInfoDescriptors(data,body.url,request.url));
  }
  const headers=new Headers({"content-type":response.headers.get("content-type")||"application/json","cache-control":"no-store"});
  for(const name of ["content-disposition","content-length","accept-ranges","content-range","etag","last-modified"])if(response.headers.get(name))headers.set(name,response.headers.get(name));
  return new Response(response.body,{status:response.status,headers});
}
async function proxyPlatformDownload(request,env){
  const url=new URL(request.url),raw=String(url.searchParams.get("url")||"").trim();
  if(!isPlatformLink(raw))return null;
  try{parseMediaUrl(raw);return null}catch{}
  if(!platformBackendConfigured(env))return json({error:"Backend yt-dlp + FFmpeg belum terhubung. Unduhan tautan platform belum tersedia melalui jalur server."},503);
  const mode=url.searchParams.get("mode")==="audio"?"audio":"video";
  const quality=String(url.searchParams.get("quality")||"720");
  const title=String(url.searchParams.get("title")||"").slice(0,120);
  const requestedBitrate=Number(url.searchParams.get("bitrate"));
  const bitrate=String([128,192,256,320].includes(requestedBitrate)?requestedBitrate:192);
  const params=new URLSearchParams({url:raw,mode,quality});
  if(mode==="audio")params.set("bitrate",bitrate);
  if(title)params.set("title",title);
  const origin=platformBackendOrigin(env);
  try{
    const response=await fetch(origin+"/api/download?"+params.toString(),{
      method:"GET",headers:{authorization:"Bearer "+String(env.PLATFORM_API_TOKEN).trim()},
      signal:AbortSignal.timeout(300000),cache:"no-store"
    });
    const headers=new Headers({"cache-control":"no-store","x-content-type-options":"nosniff"});
    for(const name of ["content-type","content-disposition","content-length","accept-ranges","content-range","etag","last-modified"])if(response.headers.get(name))headers.set(name,response.headers.get(name));
    return new Response(response.body,{status:response.status,headers});
  }catch{return json({error:"Backend unduhan tidak dapat dijangkau. Coba lagi setelah layanan aktif."},502)}
}
async function platformStatus(env){
  const platforms=PLATFORM_CATALOG.map(platform=>{
    const searchModes=platformSearchModes(platform.id);
    return {
      id:platform.id,name:platform.name,domains:platform.domains,aliasOf:platform.aliasOf||null,
      pasteLink:platform.pasteLink,titleSearch:searchModes.length>0,inputModes:platform.inputModes,preview:platform.preview,mediaModes:platform.mediaModes,
      searchModes,supportsVideoSearch:searchModes.includes("video"),supportsImageSearch:searchModes.includes("image"),
      mp4:platform.mp4,providerKey:platform.providerKey,extractorStatus:platform.extractorStatus,
      searchEnabled:searchModes.length>0
    };
  });
  const dedicated=platforms.filter(platform=>platform.extractorStatus==="dedicated").length;
  const configured=platformBackendConfigured(env);
  const scraprConfigured=scraprBridgeConfigured(env);
  const scraprTokenConfigured=String(env?.SCRAPR_BRIDGE_TOKEN||"").trim().length>=24;
  const railwayYoutubeBackendConfigured=scraprConfigured&&scraprTokenConfigured;
  return json({
    ok:true,configured,backend:configured?"self-hosted-yt-dlp-ffmpeg":railwayYoutubeBackendConfigured?"railway-scrapr-ytdlp":"public-community-api",
    mode:configured?"hybrid":railwayYoutubeBackendConfigured?"railway-ytdlp-fallback":"zero-server",
    engine:configured?"yt-dlp + FFmpeg · backend eksternal melalui Cloudflare Worker":railwayYoutubeBackendConfigured?"Railway yt-dlp + FFmpeg melalui Scrapr Bridge · fallback YouTube":"Cloudflare Worker + public free community extractor",
    selfHostedDownloader:configured,platformBackendConfigured:configured,
    youtubeServerBackendConfigured:railwayYoutubeBackendConfigured,
    scraprBridge:{configured:scraprConfigured,tokenConfigured:scraprTokenConfigured,youtubeMp4:railwayYoutubeBackendConfigured,youtubeMp3:railwayYoutubeBackendConfigured},
    platformCount:PLATFORM_CATALOG.length,dedicatedCount:dedicated,
    experimentalCount:PLATFORM_CATALOG.length-dedicated,platforms,
    searchablePlatformCounts:{
      video:new Set(platforms.filter(platform=>platform.searchModes.includes("video")&&!platform.aliasOf).map(platform=>platform.id)).size,
      image:new Set(platforms.filter(platform=>platform.searchModes.includes("image")&&!platform.aliasOf).map(platform=>platform.id)).size
    },
    liveAvailability:"Katalog tetap memuat 200 pilihan untuk deteksi tautan. Menu Cari Judul hanya menampilkan platform dengan provider khusus untuk jenis media yang dipilih; setiap hasil video atau gambar masih harus lolos pemeriksaan file aktual sebelum ditampilkan.",
    message:"Jumlah 200 adalah jumlah pilihan katalog, bukan klaim bahwa semuanya mendukung semua jenis media. Platform eksperimental tetap dapat dicoba melalui tempel tautan, tetapi tidak dimasukkan ke hasil Cari Judul video/gambar sampai memiliki jalur provider yang dapat diverifikasi."
  });
}
function decodeSearchHtml(value){
  return String(value||"").replace(/<[^>]*>/g,"").replace(/&amp;/g,"&").replace(/&quot;/g,'"').replace(/&#39;|&#x27;/gi,"'").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&nbsp;/g," ").replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi,(_,n)=>String.fromCodePoint(parseInt(n,16))).replace(/\s+/g," ").trim();
}
function socialSearchDomains(platform){
  if(platform==="all")return PLATFORM_DOMAINS;
  return PLATFORM_CATALOG_BY_ID.get(platform)?.domains||[];
}
function platformIdForUrl(raw){
  try{return platformForHost(new URL(raw).hostname)?.id||null}catch{return null}
}
function canonicalPlatformId(id){
  const platform=PLATFORM_CATALOG_BY_ID.get(id);
  return platform?.aliasOf||id;
}
function platformSearchModes(id){
  const entry=PLATFORM_CATALOG_BY_ID.get(String(id||"").toLowerCase());
  const platform=entry?.aliasOf?PLATFORM_CATALOG_BY_ID.get(entry.aliasOf):entry;
  if(!platform)return [];
  // Use the catalogue's verified search capability, not its broader link-media
  // capability. Experimental AIO entries remain available for pasted-link
  // extraction but must not be advertised as title-search providers.
  return (platform.searchModes||[]).filter(mode=>["video","image","audio"].includes(mode));
}
function platformSupportsSearchMode(id,mode){
  return platformSearchModes(id).includes(String(mode||"").toLowerCase());
}
function socialSearchQueryVariants(query){
  const original=String(query||"").replace(/\s+/g," ").trim();
  const normalized=original.normalize("NFKC").replace(/[#_]+/g," ").replace(/\s+/g," ").trim();
  const variants=[original,normalized];
  const lower=normalized.toLowerCase();
  const green=/green\s*screen|greenscreen|layar\s*hijau|chroma\s*key/.test(lower);
  const meme=/\bmeme(s)?\b|memes|meme lucu/.test(lower);
  const cat=/meme\s+kucing|kucing\s+meme|meme\s+cat|cat\s+meme|kucing/.test(lower);
  const audio=/\b(audio|lagu|musik|music|song|sound|suara|remix|dj|instrumental|ost)\b/.test(lower);
  const image=/\b(gambar|foto|image|photo|wallpaper|png|sticker|stiker)\b/.test(lower);
  const add=(...terms)=>variants.push(...terms);
  if(green){
    add(normalized.replace(/greenscreen/ig,"green screen").replace(/layar\s*hijau/ig,"green screen"));
    if(meme)add("green screen meme","green screen meme template","chroma key meme","greenscreen meme template","green screen reaction meme");
    else add("green screen video","green screen template","chroma key video","green screen overlay","green background video");
    if(cat)add("green screen cat meme","green screen meme kucing","cat green screen meme");
  }
  if(meme){
    add(normalized+" meme template",normalized+" reaction meme",normalized+" funny meme");
    if(cat)add("cat meme","funny cat meme","meme kucing lucu","kucing meme video");
  }
  if(audio)add(normalized+" audio",normalized+" full song",normalized+" instrumental",normalized+" remix");
  if(image)add(normalized+" image",normalized+" photo",normalized+" wallpaper",normalized+" png");
  if(!green&&!meme&&!audio&&!image){
    add(normalized+" video",normalized+" clips",normalized+" shorts",normalized+" tutorial");
  }
  const seen=new Set();
  return variants.map(value=>value.replace(/\s+/g," ").trim()).filter(value=>value.length>=2&&!seen.has(value.toLowerCase())&&seen.add(value.toLowerCase())).slice(0,12);
}
function socialSearchUrl(platform,query){
  const domains=socialSearchDomains(platform);if(!domains.length)return null;
  const site=domains.map(domain=>"site:"+domain).join(" OR ");
  const url=new URL("https://html.duckduckgo.com/html/");
  url.searchParams.set("q",site+" "+query);
  return url;
}
function collectTikTokSearchItems(value,out,seen,depth=0,desiredMode="video"){
  if(depth>14||!value||typeof value!=="object")return;
  if(Array.isArray(value)){for(const item of value)collectTikTokSearchItems(item,out,seen,depth+1,desiredMode);return}
  const nestedVideo=value.video&&typeof value.video==="object"?value.video:{};
  const id=String(value.id||value.aweme_id||value.awemeId||nestedVideo.id||"");
  const desc=String(value.desc||nestedVideo.desc||value.title||"").trim();
  const author=value.author||value.authorInfo||nestedVideo.author||{};
  const username=String(author.uniqueId||author.unique_id||author.username||"").trim();
  const postType=String(value.postType||value.post_type||value.itemType||value.type||"").toLowerCase();
  const imagePost=!!(value.imagePost||value.imagePostInfo||value.image_post||value.photoPost||value.photo_post||nestedVideo.imagePost)||
    /photo|image/.test(postType)||(!nestedVideo.playAddr&&!nestedVideo.downloadAddr&&Array.isArray(value.images)&&value.images.length>1);
  const mode=imagePost?"image":"video";
  if(mode===desiredMode&&/^\d{8,}$/.test(id)&&username&&desc){
    const route=imagePost?"photo":"video";
    const url="https://www.tiktok.com/@"+encodeURIComponent(username)+"/"+route+"/"+id;
    if(!seen.has(url)){
      const cover=nestedVideo.originCover||nestedVideo.cover||nestedVideo.dynamicCover||value.cover;
      const rawCover=typeof cover==="string"?cover:Array.isArray(cover?.urlList)?cover.urlList[0]:Array.isArray(cover?.url_list)?cover.url_list[0]:"";
      const thumbnail=safePublicMediaUrl(rawCover)?.href||null;
      seen.add(url);
      out.push({title:desc.slice(0,230),url,snippet:desc.slice(0,260),thumbnail,
        platform:"tiktok",mediaMode:mode,searchProvider:"TikTok public search page",
        verified:false,downloadable:false,searchOnly:true});
    }
  }
  for(const [key,item] of Object.entries(value))if(item&&typeof item==="object"&&key!=="author"&&key!=="authorInfo")collectTikTokSearchItems(item,out,seen,depth+1,desiredMode);
}
async function searchTikTokPublicPage(query,desiredMode="video"){
  const route=desiredMode==="image"?"photo":"video";
  const url=new URL("https://www.tiktok.com/search/"+route);url.searchParams.set("q",query);
  try{
    const response=await fetch(url.href,{headers:{accept:"text/html,application/xhtml+xml","accept-language":"en-US,en;q=0.9,id;q=0.8","user-agent":"Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36","referer":"https://www.tiktok.com/"},signal:AbortSignal.timeout(9000),cache:"no-store"});
    const html=response.ok?await response.text():"";const items=[],seen=new Set();let universalDiagnostics={rootKeys:[],scopeKeys:[],searchScope:null,preview:""};
    for(const match of html.matchAll(/<script[^>]*id=["'](?:__UNIVERSAL_DATA_FOR_REHYDRATION__|SIGI_STATE)["'][^>]*>([\s\S]*?)<\/script>/gi)){
      try{
        const parsed=JSON.parse(match[1]);
        universalDiagnostics.rootKeys=Object.keys(parsed||{}).slice(0,30);
        const scope=parsed?.__DEFAULT_SCOPE__||{};universalDiagnostics.scopeKeys=Object.keys(scope).slice(0,60);
        const searchEntry=Object.entries(scope).find(([key])=>/search/i.test(key));
        if(searchEntry){universalDiagnostics.searchScope=searchEntry[0];universalDiagnostics.preview=JSON.stringify(searchEntry[1]).slice(0,2600)}
        collectTikTokSearchItems(parsed,items,seen,0,desiredMode);
      }catch{}
    }
    if(!items.length){
      const routePattern=desiredMode==="image"?"photo":"video";
      const pattern=new RegExp("https?:\\/\\/www\\.tiktok\\.com\\/@([A-Za-z0-9._-]+)\\/"+routePattern+"\\/([0-9]{8,})","g");
      for(const match of html.matchAll(pattern)){
        const url="https://www.tiktok.com/@"+match[1]+"/"+routePattern+"/"+match[2];if(seen.has(url))continue;seen.add(url);
        const at=Math.max(0,match.index-700),snippet=decodeSearchHtml(html.slice(at,match.index+500).replace(/<[^>]+>/g," ")).slice(0,260);
        items.push({title:snippet||(desiredMode==="image"?"Foto TikTok publik":"Video TikTok publik"),url,snippet,platform:"tiktok",mediaMode:desiredMode,searchProvider:"TikTok public page"});
      }
    }
    const scriptIds=[...html.matchAll(/<script[^>]*id=["']([^"']+)["']/gi)].map(match=>match[1]).slice(0,20);
    const videoLinks=[...html.matchAll(/https?:\/\/www\.tiktok\.com\/@[A-Za-z0-9._-]+\/video\/\d{8,}/g)].map(match=>match[0]).slice(0,5);
    const pageTitle=decodeSearchHtml(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]||"");
    return {items,status:response.status,bytes:html.length,pageTitle,scriptIds,videoLinks,hasUniversalData:html.includes("__UNIVERSAL_DATA_FOR_REHYDRATION__"),hasSigiState:html.includes("SIGI_STATE"),universalDiagnostics};
  }catch(error){return {items:[],status:0,bytes:0,error:String(error?.message||error).slice(0,100)}}
}
// Best-effort, optional real TikTok keyword index. This third-party public
// endpoint may rate-limit/deny Worker traffic; never treat a blocked request
// as zero videos on TikTok, and never present its media URL as verified MP4.
// Only canonical public posts with genuine creator and numeric video IDs are
// accepted. No proxying of arbitrary URLs or fabricated search cards.
async function searchTikWmPublicFeed(query){
  try{
    const response=await fetch("https://www.tikwm.com/api/feed/search",{
      method:"POST",
      headers:{"content-type":"application/x-www-form-urlencoded; charset=UTF-8",accept:"application/json","user-agent":"Mozilla/5.0"},
      body:new URLSearchParams({keywords:String(query).slice(0,120),count:"25",cursor:"0",web:"1",hd:"1"}).toString(),
      cache:"no-store",signal:AbortSignal.timeout(6500)
    });
    if(!response.ok)return [];
    const data=await response.json().catch(()=>({}));
    if(data.code!==0||!Array.isArray(data.data?.videos))return [];
    const out=[],seen=new Set();
    for(const entry of data.data.videos.slice(0,35)){
      if(!entry||typeof entry!=="object")continue;
      const id=String(entry.id||entry.aweme_id||"").trim();
      const author=String(entry.author?.unique_id||entry.author?.uniqueId||entry.author?.username||entry.author?.id||"").replace(/^@/,"").trim();
      if(!/^\d{8,25}$/.test(id)||!/^[-\w.]{2,40}$/.test(author))continue;
      const title=String(entry.title||entry.desc||"").replace(/\s+/g," ").trim().slice(0,230);
      if(!title||strictTitleIntentScore(query,title)<0.7)continue;
      const url="https://www.tiktok.com/@"+author+"/video/"+id;
      if(seen.has(url))continue;
      seen.add(url);
      out.push({url,title,platform:"tiktok",searchProvider:"TikWM public keyword index",snippet:title,
        verified:false,downloadable:false,searchOnly:true,
        thumbnail:safePublicMediaUrl(entry.cover||entry.origin_cover||"")?.href||null,
        duration:Number(entry.duration)||null});
    }
    return out;
  }catch{return []}
}
function decodeBingSocialResultUrl(raw){
  let link;try{link=new URL(decodeSearchHtml(raw),"https://www.bing.com")}catch{return null}
  if(link.hostname==="www.bing.com"||link.hostname==="bing.com"){
    const encoded=link.searchParams.get("u")||link.searchParams.get("url")||"";
    if(encoded.startsWith("a1")){
      try{let value=encoded.slice(2).replace(/-/g,"+").replace(/_/g,"/");while(value.length%4)value+="=";const target=new URL(atob(value));if(target.protocol==="https:")return target}catch{}
    }
  }
  return link;
}
function parseBingSocialVideoResults(html,platform,query,seen,desiredMode="video"){
  const domains=socialSearchDomains(platform),out=[];
  for(const match of String(html||"").matchAll(/<li\b[^>]*class=["'][^"']*\bb_algo\b[^"']*["'][^>]*>([\s\S]*?)<\/li>/gi)){
    const block=match[1]||"",anchor=block.match(/<h2[^>]*>\s*<a\b([^>]*)>([\s\S]*?)<\/a>/i);if(!anchor)continue;
    const href=anchor[1].match(/\bhref=["']([^"']+)["']/i)?.[1];if(!href)continue;
    const link=decodeBingSocialResultUrl(href);if(!link)continue;
    if(link.protocol!=="https:"||!domains.some(domain=>link.hostname===domain||link.hostname.endsWith("."+domain)))continue;
    const key=freePlatformKey(link.href);if(!key)continue;
    if(key==="tiktok"&&!(desiredMode==="image"?/\/photo\//i.test(link.pathname):/\/video\//i.test(link.pathname)))continue;
    if(key==="instagram"&&!(desiredMode==="image"?/\/(?:p|share)\//i.test(link.pathname):/\/(?:p|reel|tv|share)\//i.test(link.pathname)))continue;
    if(key==="pinterest"&&!/\/pin\//i.test(link.pathname))continue;
    const url=link.href.split("#")[0];if(seen.has(url))continue;
    const title=decodeSearchHtml(anchor[2]);if(!title)continue;
    const snippet=decodeSearchHtml(block.match(/<p[^>]*>([\s\S]*?)<\/p>/i)?.[1]||"");
    if(publicSearchRelevance(query,title+" "+snippet)<0.25)continue;
    seen.add(url);out.push({title,url,snippet,platform:key,searchProvider:"Bing Web"});
  }
  // Fallback parser for Bing layouts that expose social permalinks outside legacy b_algo list markup.
  for(const match of String(html||"").matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)){
    const attrs=match[1]||"",href=attrs.match(/\bhref=["']([^"']+)["']/i)?.[1];if(!href)continue;
    const link=decodeBingSocialResultUrl(href);if(!link||link.protocol!=="https:"||!domains.some(domain=>link.hostname===domain||link.hostname.endsWith("."+domain)))continue;
    const key=freePlatformKey(link.href);if(!key)continue;
    if(key==="tiktok"&&!(desiredMode==="image"?/\/photo\//i.test(link.pathname):/\/video\//i.test(link.pathname)))continue;
    if(key==="instagram"&&!(desiredMode==="image"?/\/(?:p|share)\//i.test(link.pathname):/\/(?:p|reel|tv|share)\//i.test(link.pathname)))continue;
    if(key==="pinterest"&&!/\/pin\//i.test(link.pathname))continue;
    const url=link.href.split("#")[0];if(seen.has(url))continue;
    const rawTitle=decodeSearchHtml((match[2]||"").replace(/<[^>]+>/g," ")).replace(/\s+/g," ").trim();
    const title=rawTitle||decodeSearchHtml(attrs.match(/\btitle=["']([^"']+)["']/i)?.[1]||"")||((key==="tiktok"?(desiredMode==="image"?"Foto TikTok ":"Video TikTok "):"Konten ")+query);
    const context=String(html||"").slice(Math.max(0,match.index-350),Math.min(String(html||"").length,match.index+1300));
    const snippet=decodeSearchHtml(context.replace(/<[^>]+>/g," ").replace(/\s+/g," ")).slice(0,500);
    if(publicSearchRelevance(query,title+" "+snippet)<0.18)continue;
    seen.add(url);out.push({title,url,snippet,platform:key,searchProvider:"Bing Web"});
  }
  return out;
}
/* Secondary RSS search path. XML is parsed as inert text, links are validated
 * against the selected platform and media route, and no result is fabricated.
 * This is useful when Bing/DDG HTML changes or blocks Worker visitors. */
function parseBingRssSocialResults(xml,platform,query,seen,desiredMode="video"){
 const out=[],domains=socialSearchDomains(platform);
 for(const match of String(xml||"").matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)){
  const block=match[1];
  const field=tag=>decodeSearchHtml((block.match(new RegExp("<"+tag+"\\b[^>]*>([\\s\\S]*?)<\\/"+tag+">","i"))?.[1]||"")
   .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi,"$1").replace(/<[^>]+>/g," ")).trim();
  const href=field("link"),title=field("title"),snippet=field("description");
  if(!href||!title)continue;
  let link;try{link=new URL(href)}catch{continue}
  if(link.protocol!=="https:"||!domains.some(domain=>link.hostname===domain||link.hostname.endsWith("."+domain)))continue;
  const key=freePlatformKey(link.href);if(!key)continue;
  if(key==="tiktok"&&!(desiredMode==="image"?/\/photo\//i.test(link.pathname):/\/video\//i.test(link.pathname)))continue;
  if(key==="instagram"&&!(desiredMode==="image"?/\/(?:p|share)\//i.test(link.pathname):/\/(?:p|reel|tv|share)\//i.test(link.pathname)))continue;
  if(key==="pinterest"&&!/\/pin\//i.test(link.pathname))continue;
  if(publicSearchRelevance(query,title+" "+snippet)<0.17)continue;
  const url=link.href.split("#")[0];if(seen.has(url))continue;
  seen.add(url);out.push({title,url,snippet,platform:key,searchProvider:"Bing RSS"});
  if(out.length>=35)break;
 }
 return out;
}
async function verifyYouTubeSearchResult(result,requestUrl,desiredMode="video"){
  const searchOnly=()=>({...result,platform:"youtube",verified:false,downloadable:false,searchOnly:true,mediaMode:desiredMode,channel:"YouTube · stream belum diverifikasi"});
  const videoId=youtubeVideoId(result.url);
  if(!videoId)return searchOnly();
  let info=null,instance="";
  const provider=String(result.provider||"").toLowerCase();
  try{
    const parsed=new URL(String(result.instance||""));
    if(parsed.protocol==="https:"&&!parsed.username&&!parsed.password&&!parsed.port&&parsed.pathname==="/"&&!parsed.search&&!parsed.hash)instance=parsed.origin;
  }catch{}
  if(instance&&provider==="piped"&&hybridIsPipedApiInstance(instance)){
    try{
      const data=await hybridFetchJson(instance+"/streams/"+encodeURIComponent(videoId));
      info=hybridFromPiped(data,instance);
    }catch{}
  }else if(instance&&provider==="invidious"){
    try{
      const known=(await currentHybridInvidiousInstances()).some(value=>{try{return new URL(value).origin===instance}catch{return false}});
      if(known){
        const data=await hybridFetchJson(instance+"/api/v1/videos/"+encodeURIComponent(videoId)+"?local=true");
        info=hybridFromInvidious(data,instance);
      }
    }catch{}
  }
  const hasPlayable=()=>Array.isArray(info?.formats)&&info.formats.some(format=>desiredMode==="audio"
    ?format?.mode==="audio"&&["m4a","mp3","aac","opus","ogg","wav","flac"].includes(String(format.ext||"").toLowerCase())
    :format?.mode==="video"&&["mp4","webm"].includes(String(format.ext||"").toLowerCase())&&format.videoOnly!==true);
  if(!hasPlayable()){
    try{
      const infoUrl=new URL("/api/youtube/hybrid/info",requestUrl);
      infoUrl.searchParams.set("url",result.url);
      const response=await hybridYoutubeInfo(new Request(infoUrl.href));
      const data=await response.json().catch(()=>null);
      if(response.ok&&data?.providerReady===true)info=data;
    }catch{}
  }
  if(!hasPlayable())return searchOnly();
  const formats=Array.isArray(info.formats)?info.formats:[];
  const playable=desiredMode==="audio"
    ?formats.find(format=>format?.mode==="audio"&&["m4a","mp3","aac","opus","ogg","wav","flac"].includes(String(format.ext||"").toLowerCase()))
    :formats.find(format=>format?.mode==="video"&&["mp4","webm"].includes(String(format.ext||"").toLowerCase())&&format.videoOnly!==true);
  if(!playable?.url)return searchOnly();
  const ext=String(playable.ext||"").toLowerCase();
  const probeUrl=new URL("/api/youtube/hybrid/file",requestUrl);
  probeUrl.searchParams.set("url",playable.url);
  probeUrl.searchParams.set("instance",playable.instance||info.instance||instance);
  probeUrl.searchParams.set("ext",ext);
  probeUrl.searchParams.set("title",info.title||result.title||"ARYANZZ search");
  probeUrl.searchParams.set("probe","1");
  const probeResponse=await hybridYoutubeFile(new Request(probeUrl.href));
  const probe=await probeResponse.json().catch(()=>({}));
  if(!probeResponse.ok||probe?.ok!==true||probe.signatureValid!==true)return searchOnly();
  return {...result,platform:"youtube",title:info.title||result.title,channel:info.uploader||result.channel||"YouTube",thumbnail:info.thumbnail||result.thumbnail||null,duration:Number(info.duration)||result.duration||null,verified:true,downloadable:true,mediaMode:desiredMode,extension:ext,mediaType:probe.contentType||playable.mimeType||null,provider:info.provider||result.provider||"YouTube Hybrid"};
}
async function verifySocialSearchResult(result,requestUrl,desiredMode="video"){
  const key=freePlatformKey(result.url),platformId=platformIdForUrl(result.url);
  const searchOnly=()=>({...result,platform:platformId||result.platform||"unknown",verified:false,downloadable:false,searchOnly:true,mediaMode:desiredMode,channel:"Hasil publik · unduhan belum diverifikasi"});
  if(platformId==="youtube"||key==="youtube")return {...result,platform:"youtube",verified:false,downloadable:false,searchOnly:true,mediaMode:desiredMode,channel:result.channel||"YouTube · periksa saat dipilih"};
  if(!key||!platformSupportsSearchMode(platformId,desiredMode))return searchOnly();
  const endpoint=FREE_MEDIA_API+"/api/download/"+key+"?url="+encodeURIComponent(result.url);
  try{
    const response=await fetch(endpoint,{headers:{accept:"application/json"},signal:AbortSignal.timeout(9000),cache:"no-store"});
    if(!response.ok)return searchOnly();
    const data=await response.json().catch(()=>({}));
    if(data?.success===false)return searchOnly();
    const info=freeProviderMediaInfo(data,result.url,requestUrl);
    const playableFormats=(info?.formats||[]).filter(item=>item.previewUrl&&item.downloadUrl&&!item.videoOnly);
    const mode=desiredMode;
    const playable=mode==="audio"
      ?playableFormats.find(item=>item.mode==="audio"&&["mp3","m4a","aac","opus","ogg","wav","flac"].includes(item.ext))
      :mode==="video"
        ?playableFormats.find(item=>item.mode==="video"&&["mp4","m4v"].includes(item.ext))
        :key==="soundcloud"
          ?playableFormats.find(item=>item.mode==="audio"&&["mp3","m4a","aac","opus","ogg","wav","flac"].includes(item.ext))
          :playableFormats.find(item=>item.mode==="video"&&["mp4","m4v"].includes(item.ext))||playableFormats.find(item=>item.mode==="audio"&&["mp3","m4a"].includes(item.ext));
    if(!playable)return searchOnly();
    const probeUrl=new URL(playable.downloadUrl);probeUrl.searchParams.set("probe","1");
    const mediaCheck=await socialMediaFile(new Request(probeUrl.href));
    const mediaData=await mediaCheck.json().catch(()=>({}));
    if(!mediaCheck.ok||!mediaData.valid)return searchOnly();
    return {...result,platform:platformId||key,title:result.title||info.title,mediaTitle:info.title||"",thumbnail:info.thumbnail||null,duration:info.duration||null,verified:true,downloadable:true,mediaMode:playable.mode,previewUrl:playable.mode==="audio"?playable.previewUrl:null,downloadUrl:playable.mode==="audio"?playable.downloadUrl:null,extension:mediaData.extension,mediaType:mediaData.mimeType};
  }catch{return searchOnly()}
}
function extractSocialSearchThumbnail(html,pageUrl){
  for(const tag of String(html||"").matchAll(/<meta\b[^>]*>/gi)){
    const attrs={};
    for(const match of tag[0].matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g))attrs[match[1].toLowerCase()]=match[2]??match[3]??match[4]??"";
    const key=String(attrs.property||attrs.name||"").toLowerCase();
    if(!["og:image","og:image:secure_url","twitter:image","twitter:image:src","image","og:video:thumbnail"].includes(key)||!attrs.content)continue;
    try{
      const candidate=safePublicMediaUrl(new URL(decodeSearchHtml(attrs.content),pageUrl).href);
      if(candidate&&!/\.(?:svg|ico)(?:[?#]|$)/i.test(candidate.href)&&!/(?:avatar|profile|favicon|logo|emoji|sprite|icon)(?:[._/-]|$)/i.test(candidate.href))return candidate.href;
    }catch{}
  }
  return null;
}
function youtubeSearchThumbnail(rawUrl){
  try{
    const url=new URL(rawUrl),host=url.hostname.toLowerCase().replace(/^www\./,"");
    if(host==="youtu.be"||host==="youtube.com"||host.endsWith(".youtube.com")){
      const id=host==="youtu.be"?url.pathname.split("/").filter(Boolean)[0]:url.searchParams.get("v")||url.pathname.match(/^\/(?:shorts|embed|live)\/([^/?]+)/)?.[1];
      if(id&&/^[A-Za-z0-9_-]{6,20}$/.test(id))return "https://i.ytimg.com/vi/"+id+"/hqdefault.jpg";
    }
  }catch{}
  return null;
}
async function enrichSocialSearchThumbnails(items,limit=12){
  const output=items.slice(),queue=[];
  for(let index=0;index<Math.min(output.length,limit);index++){
    const current=output[index],existing=safePublicMediaUrl(current?.thumbnail||"");
    if(existing){output[index]={...current,thumbnail:existing.href};continue;}
    const youtube=youtubeSearchThumbnail(current?.url||"");
    if(youtube){output[index]={...current,thumbnail:youtube};continue;}
    if(current?.url)queue.push(index);
  }
  let cursor=0;
  const worker=async()=>{
    while(cursor<queue.length){
      const index=queue[cursor++],item=output[index];
      try{
        const page=await fetchSocialPostHtml(item.url,4500);
        const thumbnail=extractSocialSearchThumbnail(page.html,page.url);
        if(thumbnail)output[index]={...item,thumbnail};
      }catch{}
    }
  };
  await Promise.all(Array.from({length:Math.min(6,queue.length)},()=>worker()));
  return output;
}
function parseGoogleSocialVideoResults(html,platform,query,seen,desiredMode="video"){
  const domains=socialSearchDomains(platform),out=[];
  for(const match of String(html||"").matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)){
    const attrs=match[1]||"",raw=attrs.match(/\bhref=["']([^"']+)["']/i)?.[1];
    if(!raw)continue;
    let link;try{link=new URL(decodeSearchHtml(raw),"https://www.google.com")}catch{continue}
    if(link.hostname==="www.google.com"||link.hostname==="google.com"){
      if(!/^\/(?:url|imgres)\/?$/.test(link.pathname))continue;
      const target=desiredMode==="image"
        ?link.searchParams.get("imgrefurl")||link.searchParams.get("q")||link.searchParams.get("url")||""
        :link.searchParams.get("q")||link.searchParams.get("url")||link.searchParams.get("adurl")||"";
      if(!target)continue;
      try{link=new URL(target)}catch{continue}
    }
    if(link.protocol!=="https:"||!domains.some(domain=>link.hostname===domain||link.hostname.endsWith("."+domain)))continue;
    const key=freePlatformKey(link.href);if(!key)continue;
    if(key==="tiktok"&&!(desiredMode==="image"?/\/photo\//i.test(link.pathname):/\/video\//i.test(link.pathname)))continue;
    if(key==="instagram"&&!(desiredMode==="image"?/\/(?:p|share)\//i.test(link.pathname):/\/(?:p|reel|tv|share)\//i.test(link.pathname)))continue;
    if(key==="pinterest"&&!/\/pin\//i.test(link.pathname))continue;
    const href=link.href.split("#")[0];if(seen.has(href))continue;
    const title=decodeSearchHtml((match[2].match(/<h3\b[^>]*>([\s\S]*?)<\/h3>/i)?.[1]||match[2]).replace(/<[^>]+>/g," "));
    if(!title)continue;
    const snippet=decodeSearchHtml(match[2].replace(/<[^>]+>/g," ")).slice(0,300);
    if(publicSearchRelevance(query,title+" "+snippet)<0.16)continue;
    seen.add(href);out.push({title,url:href,snippet,platform:key,searchProvider:"Google Video/Web"});
    if(out.length>=100)break;
  }
  return out;
}
const YOUTUBE_DATA_SEARCH_CACHE=new Map();
const YOUTUBE_DATA_SEARCH_IP_LIMITS=new Map();
function allowYoutubeDataApiSearch(request){
  const ip=String(request?.headers?.get("cf-connecting-ip")||request?.headers?.get("x-forwarded-for")||"worker-global").split(",")[0].trim().slice(0,80)||"worker-global";
  const now=Date.now();
  const recent=(YOUTUBE_DATA_SEARCH_IP_LIMITS.get(ip)||[]).filter(timestamp=>now-timestamp<300000);
  const limit=ip==="worker-global"?10:4;
  if(recent.length>=limit)return false;
  recent.push(now);
  YOUTUBE_DATA_SEARCH_IP_LIMITS.set(ip,recent);
  if(YOUTUBE_DATA_SEARCH_IP_LIMITS.size>500){for(const [key,value] of YOUTUBE_DATA_SEARCH_IP_LIMITS)if(!value.some(timestamp=>now-timestamp<300000))YOUTUBE_DATA_SEARCH_IP_LIMITS.delete(key);}
  return true;
}
async function youtubeDataApiSearch(query,env={},request=null,timeoutMs=8500){
  const apiKey=String(env?.YOUTUBE_API_KEY||env?.YOUTUBE_DATA_API_KEY||"").trim();
  if(!apiKey)return [];
  const normalized=String(query||"").replace(/\s+/g," ").trim().slice(0,120);
  if(normalized.length<2)return [];
  const cacheKey=normalized.toLocaleLowerCase("id-ID");
  const now=Date.now();
  const cached=YOUTUBE_DATA_SEARCH_CACHE.get(cacheKey);
  if(cached&&cached.expires>now)return cached.results.map(item=>({...item}));
  if(!allowYoutubeDataApiSearch(request))return [];
  if(YOUTUBE_DATA_SEARCH_CACHE.size>400){
    for(const [key,value] of YOUTUBE_DATA_SEARCH_CACHE)if(value.expires<=now)YOUTUBE_DATA_SEARCH_CACHE.delete(key);
  }
  const endpoint=new URL("https://www.googleapis.com/youtube/v3/search");
  for(const [name,value] of Object.entries({
    part:"snippet",type:"video",maxResults:"20",q:normalized,
    regionCode:"ID",relevanceLanguage:"id",safeSearch:"moderate",videoEmbeddable:"true"
  }))endpoint.searchParams.set(name,value);
  try{
    const response=await fetch(endpoint.href,{
      headers:{accept:"application/json","x-goog-api-key":apiKey},cache:"no-store",
      signal:AbortSignal.timeout(Math.max(1000,Math.min(12000,Number(timeoutMs)||8500)))
    });
    if(!response.ok)return [];
    const data=await response.json().catch(()=>({}));
    const results=(Array.isArray(data?.items)?data.items:[]).map(row=>{
      const videoId=String(row?.id?.videoId||"").trim();
      const snippet=row?.snippet||{};
      const title=decodeSearchHtml(String(snippet.title||"")).trim().slice(0,220);
      const url=videoId?"https://www.youtube.com/watch?v="+videoId:"";
      if(!title||!/^[A-Za-z0-9_-]{11}$/.test(videoId))return null;
      const thumbnailCandidates=snippet.thumbnails||{};
      const rawThumbnail=String(thumbnailCandidates.high?.url||thumbnailCandidates.medium?.url||thumbnailCandidates.default?.url||"");
      let thumbnail="";
      try{
        const parsed=new URL(rawThumbnail);
        if(parsed.protocol==="https:"&&/(^|\.)ytimg\.com$/i.test(parsed.hostname))thumbnail=parsed.href;
      }catch{}
      return {
        title,url,thumbnail,channel:String(snippet.channelTitle||"").slice(0,120),
        snippet:String(snippet.description||"").slice(0,500),
        publishedAt:String(snippet.publishedAt||"").slice(0,40),
        platform:"youtube",mediaMode:"video",verified:false,downloadable:false,
        searchOnly:true,searchProvider:"YouTube Data API"
      };
    }).filter(Boolean);
    YOUTUBE_DATA_SEARCH_CACHE.set(cacheKey,{expires:now+300000,results});
    return results.map(item=>({...item}));
  }catch{return []}
}

async function searchSocial(request,env={}){
  let body;try{body=await request.json()}catch{return json({error:"Body JSON tidak valid."},400)}
  const platform=String(body?.platform||"").toLowerCase(),query=String(body?.query||"").replace(/\s+/g," ").trim();
  const requestedMode=String(body?.mediaType||"").toLowerCase();
  const canonicalPlatform=platform==="all"?"all":canonicalPlatformId(platform);
  const supportedModes=platform==="all"?[]:platformSearchModes(canonicalPlatform);
  // Audio-only providers such as SoundCloud should default to their sole
  // supported search mode when older clients omit mediaType. Explicit modes
  // still take precedence, and multi-mode platforms keep video as the default.
  const desiredMode=["audio","image","video"].includes(requestedMode)
    ?requestedMode
    :supportedModes.includes("video")?"video"
      :supportedModes.includes("audio")?"audio"
        :supportedModes.includes("image")?"image":"video";
  const domains=socialSearchDomains(platform);
  // Spotify catalog pages often title a track with the song name while the
  // artist/album/genre appears in the public search snippet. For Spotify audio
  // only, score the complete public result instead of requiring every query
  // token to appear in the track title itself.
  const spotifyAudioSearch=canonicalPlatform==="spotify"&&desiredMode==="audio";
  const selectedResultScore=item=>spotifyAudioSearch
    ?publicSearchRelevance(query,(String(item?.title||"")+" "+String(item?.snippet||"")).replace(/\blo[\s-]+fi\b/gi,"lofi"))
    :strictTitleIntentScore(query,item?.title||"",item?.snippet||"");
  const selectedResultThreshold=spotifyAudioSearch?(/(?:playlist|album)/i.test(query)?0.6:0.72):0.7;
  if(!domains.length)return json({ok:false,error:"Platform pencarian belum didukung."},400);
  if(platform!=="all"&&!platformSupportsSearchMode(canonicalPlatform,desiredMode)){
    const name=PLATFORM_CATALOG_BY_ID.get(canonicalPlatform)?.name||platform;
    return json({ok:false,error:name+" belum memiliki provider "+desiredMode+" terverifikasi untuk Cari Judul. Gunakan Tempel Tautan untuk pemeriksaan manual jika sumbernya publik."},400);
  }
  if(query.length<2||query.length>120)return json({error:"Masukkan judul antara 2 sampai 120 karakter."},400);
  if(socialRateLimited(request))return json({error:"Batas pencarian gratis tercapai. Tunggu satu menit lalu coba lagi."},429);
  if(primaryMediaEngine(env)&&canonicalPlatform==="youtube"&&desiredMode!=="image"){
    const items=await youtubeDataApiSearch(query,env,request,6500);
    const results=items.filter(item=>selectedResultScore(item)>=selectedResultThreshold).map(item=>({...item,mediaMode:desiredMode,verified:false,downloadable:false,searchOnly:true}));
    return json({ok:true,platform,query,mediaType:desiredMode,results,provider:"YouTube Data API",engine:"primary",searchOnlyCount:results.length,message:results.length?"Hasil judul dari API resmi; periksa file sebelum mengunduh.":"Tidak ada hasil dari sumber utama. Tidak ada provider alternatif yang dicoba."});
  }
  if(primaryMediaEngine(env)&&desiredMode!=="image"){
    const targetDomains=platform==="all"?PLATFORM_CATALOG.filter(p=>!p.aliasOf&&platformSupportsSearchMode(p.id,desiredMode)).map(p=>p.domains[0]):domains;
    const scope=targetDomains.filter(Boolean).map(domain=>"site:"+domain).join(" OR ");
    const endpoint=new URL("https://www.bing.com/search");
    endpoint.searchParams.set("q","("+scope+") "+query);
    endpoint.searchParams.set("format","rss");
    try{
      const response=await fetch(endpoint.href,{headers:{accept:"application/rss+xml,application/xml,text/xml"},signal:AbortSignal.timeout(5500),redirect:"manual"});
      if(!response.ok){await response.body?.cancel().catch(()=>{});return json({ok:false,platform,query,mediaType:desiredMode,results:[],engine:"primary",error:"Indeks judul utama belum tersedia (HTTP "+response.status+"). Tidak ada percobaan alternatif."},response.status===429?429:502);}
      const candidates=parseBingRssSocialResults(await response.text(),platform,query,new Set(),desiredMode);
      const results=candidates.filter(item=>{const p=platformIdForUrl(item.url);return p&&platformSupportsSearchMode(p,desiredMode)&&selectedResultScore(item)>=selectedResultThreshold;}).slice(0,24)
        .map(item=>({...item,platform:platformIdForUrl(item.url),mediaMode:desiredMode,searchOnly:true,verified:false,downloadable:false}));
      return json({ok:true,platform,query,mediaType:desiredMode,results,engine:"primary",provider:"Public title index",searchOnlyCount:results.length,message:"Hasil pencarian adalah metadata. Periksa tautan sebelum mengunduh file."});
    }catch{return json({ok:false,platform,query,mediaType:desiredMode,results:[],engine:"primary",error:"Indeks utama tidak merespons. Pencarian dihentikan tanpa provider alternatif."},502);}
  }
  const site=domains.map(domain=>"site:"+domain).join(" OR ");
  const searchTargets=platform==="all"
    ?PLATFORM_CATALOG.filter(item=>!item.aliasOf&&platformSupportsSearchMode(item.id,desiredMode))
    :[PLATFORM_CATALOG_BY_ID.get(canonicalPlatform)].filter(Boolean);
  // In All Platforms mode, issue one bounded primary-domain query to every
  // provider that has an explicit video/image search capability. The 200-link
  // catalogue is not fanned out wholesale, and AIO-only entries are excluded.
  const searchSites=platform==="all"
    ?searchTargets.map(item=>"site:"+item.domains[0])
    :canonicalPlatform==="spotify"
      ?["site:open.spotify.com/track","site:open.spotify.com/playlist","site:open.spotify.com/album"]
      :domains.map(domain=>"site:"+domain);
  async function boundedLookup(inputs,task,parallel=6){
    const out=new Array(inputs.length);let cursor=0;
    await Promise.all(Array.from({length:Math.min(parallel,inputs.length)},async()=>{
      while(cursor<inputs.length){const index=cursor++;try{out[index]=await task(inputs[index])}catch{out[index]=""}}
    }));
    return out;
  }
  try{
    const queryVariants=socialSearchQueryVariants(desiredMode==="image"?query+" photo":desiredMode==="audio"?query+" audio":query);
    const variants=(desiredMode==="audio"
      ? [query,query+" audio",query+" song",query+" soundtrack",query+" instrumental",...queryVariants]
      : desiredMode==="image"
        ? [query,query+" photo",query+" image",query+" picture",...queryVariants]
        : [query,query+" video",query+" clip",query+" shorts",query+" DJ remix",query+" official video",...queryVariants]).filter((value,index,array)=>array.indexOf(value)===index).slice(0,platform==="all"?3:12);
    // V1 title discovery worked well with the underlying track title.
    // Restore that narrower query as an additional *TikTok-only* lookup
    // ("DJ tabola bale" -> "tabola bale"), without expanding into other
    // platforms or inventing videos when public indexes are blocked.
    const strippedTikTokQuery=(canonicalPlatform==="tiktok"&&desiredMode==="video")
      ?query.replace(/^(?:dj|remix|video|lagu|musik)\s+/i,"").trim()
      :"";
    const searchTerms=platform==="all"?[query]
      :[query,...(strippedTikTokQuery.length>=3&&strippedTikTokQuery.toLowerCase()!==query.toLowerCase()?[strippedTikTokQuery]:[]),...variants]
        .filter((value,index,array)=>array.findIndex(item=>item.toLowerCase()===value.toLowerCase())===index).slice(0,4);
    // Launch genuine TikTok public search-page reads immediately, in parallel
    // with the independent search engines. This is public HTML, NOT an
    // unauthenticated official TikTok Research API or fabricated video list.
    const nativeTikTokTerms=(canonicalPlatform==="tiktok"&&desiredMode==="video")
      ?[query,strippedTikTokQuery,query+" video",...variants].filter((term,index,array)=>
        term.length>=3&&array.findIndex(item=>item.toLowerCase()===term.toLowerCase())===index).slice(0,4)
      :[];
    const nativeTikTokPromise=nativeTikTokTerms.length
      ?Promise.all([
        Promise.all(nativeTikTokTerms.map(term=>searchTikTokPublicPage(term,desiredMode))),
        Promise.all([...new Set([query,strippedTikTokQuery].filter(term=>term.length>=3))]
          .map(term=>searchTikWmPublicFeed(term))).then(groups=>groups.flat())
      ])
      :null;
    const pages=await boundedLookup(searchTerms.flatMap(term=>searchSites.map(searchSite=>({term,searchSite}))),async ({term,searchSite})=>{
      const url=new URL("https://html.duckduckgo.com/html/");url.searchParams.set("q",(searchSite?searchSite+" ":"")+term);
      const response=await fetch(url.href,{headers:{accept:"text/html","user-agent":"Mozilla/5.0 (compatible; ARYANZZ/86.2; +https://aryanzz-donwloader.aryanz.workers.dev)"},signal:AbortSignal.timeout(4600),cache:"no-store"});
      return response.ok?await response.text():"";
    });
    const candidates=[],seen=new Set(),candidateBuckets=new Map();
    for(const html of pages){
      const anchors=/<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
      for(const match of html.matchAll(anchors)){
        const attrs=match[1]||"";
        if(!/\bclass=["'][^"']*\bresult__a\b[^"']*["']/i.test(attrs))continue;
        const hrefMatch=attrs.match(/\bhref=["']([^"']+)["']/i);if(!hrefMatch)continue;
        let link;try{link=new URL(decodeSearchHtml(hrefMatch[1]),"https://html.duckduckgo.com")}catch{continue}
        if(link.hostname.endsWith("duckduckgo.com")){const target=link.searchParams.get("uddg");if(target){try{link=new URL(target)}catch{continue}}}
        if(link.protocol!=="https:"||!domains.some(domain=>link.hostname===domain||link.hostname.endsWith("."+domain)))continue;
        if(canonicalPlatform==="instagram"&&!(desiredMode==="image"?/\/(?:p|share)\//i.test(link.pathname):/\/(?:p|reel|tv|share)\//i.test(link.pathname)))continue;
        if(canonicalPlatform==="tiktok"&&!(desiredMode==="image"?/\/photo\//i.test(link.pathname):/\/video\//i.test(link.pathname)))continue;
        if(canonicalPlatform==="pinterest"&&!/\/pin\//i.test(link.pathname))continue;
        const href=link.href.split("#")[0];if(seen.has(href))continue;seen.add(href);
        const title=decodeSearchHtml(match[2].replace(/<[^>]+>/g," "));if(!title)continue;
        const snippetMatch=html.slice(match.index,match.index+1800).match(/class=["']result__snippet["'][^>]*>([\s\S]*?)<\/[^>]+>/i);
        const candidate={title,url:href,snippet:decodeSearchHtml((snippetMatch?.[1]||"").replace(/<[^>]+>/g," "))};
        const key=platformIdForUrl(href)||"other";
        if(!candidateBuckets.has(key))candidateBuckets.set(key,[]);
        candidateBuckets.get(key).push(candidate);
      }
    }
    if(platform==="all"){
      for(let round=0;round<40&&candidates.length<500;round++){
        for(const list of candidateBuckets.values())if(list[round]&&candidates.length<500)candidates.push(list[round]);
      }
    }else{
      for(const list of candidateBuckets.values())candidates.push(...list.slice(0,100));
      candidates.splice(100);
    }
    const ddgCandidateCount=candidates.length;
    const discoveredProviderCount=new Set(candidates.map(item=>canonicalPlatformId(platformIdForUrl(item.url)||""))).size;
    const enoughFirstPass=(platform==="all"?(candidates.length>=6&&discoveredProviderCount>=2):candidates.length>=4);
    const bingQueries=enoughFirstPass?[]:platform==="all"
      ?searchTargets.filter(item=>!candidateBuckets.has(item.id)).slice(0,5).map(item=>({term:query,searchSite:"site:"+item.domains[0]}))
      :searchTerms.flatMap(term=>searchSites.map(searchSite=>({term,searchSite})));
    const bingPages=await boundedLookup(bingQueries,async ({term,searchSite})=>{
      const url=new URL("https://www.bing.com/search");url.searchParams.set("q",(searchSite?searchSite+" ":"")+term);url.searchParams.set("form","QBLH");
      const response=await fetch(url.href,{headers:{accept:"text/html,application/xhtml+xml","user-agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36"},signal:AbortSignal.timeout(4600),cache:"no-store"});
      return response.ok?await response.text():"";
    });
    let bingCandidateCount=0;
    for(const page of bingPages){const parsed=parseBingSocialVideoResults(page,platform,query,seen,desiredMode);bingCandidateCount+=parsed.length;candidates.push(...parsed)}
    const enoughSecondPass=platform==="all"?(candidates.length>=6&&new Set(candidates.map(item=>canonicalPlatformId(platformIdForUrl(item.url)||""))).size>=2):candidates.length>=4;
    const googleQueries=enoughSecondPass?[]:platform==="all"
      ?searchTargets.filter(item=>!candidates.some(candidate=>canonicalPlatformId(platformIdForUrl(candidate.url))===item.id)).slice(0,3).map(item=>({term:query,searchSite:"site:"+item.domains[0]}))
      :variants.slice(0,2).map(term=>({term,searchSite:site}));
    const googlePages=await boundedLookup(googleQueries,async ({term,searchSite})=>{
      const url=new URL("https://www.google.com/search");url.searchParams.set("q",(searchSite?searchSite+" ":"")+term);url.searchParams.set("tbm",desiredMode==="image"?"isch":"vid");url.searchParams.set("num","30");url.searchParams.set("filter","0");
      const response=await fetch(url.href,{headers:{accept:"text/html,application/xhtml+xml","user-agent":"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36","accept-language":"id-ID,id;q=0.9,en-US;q=0.8"},signal:AbortSignal.timeout(4600),cache:"no-store"});
      return response.ok?await response.text():"";
    });
    let googleCandidateCount=0;
    for(const page of googlePages){const parsed=parseGoogleSocialVideoResults(page,platform,query,seen,desiredMode);googleCandidateCount+=parsed.length;candidates.push(...parsed)}
    // Independent Bing RSS index when visual search engines return no strong
    // results. Extend to other dedicated social platforms rather than silently
    // reporting no content. Every result is scoped to the requested domain.
    let rssCandidateCount=0,rssRequested=false,rssPages=0,rssNonEmpty=0,rssQueryCount=0;
    const rssEligible=desiredMode==="video"||desiredMode==="audio";
    const selectedPlatformHasRelevantCandidate=platform==="all"
      ?candidates.length>=8&&new Set(candidates.map(item=>canonicalPlatformId(platformIdForUrl(item.url)||""))).size>=2
      :candidates.some(item=>
        canonicalPlatformId(platformIdForUrl(item.url)||"")===canonicalPlatform&&
        selectedResultScore(item)>=(spotifyAudioSearch?0.42:0.6));
    if(rssEligible&&!selectedPlatformHasRelevantCandidate){
      rssRequested=true;
      const trimmed=query.replace(/^(?:dj|remix|official|video|lagu|musik)\s+/i,"").trim();
      const rssTerms=[...new Set([query,trimmed!==query&&trimmed.length>=3?trimmed:query+" video"])];
      const rssTargets=platform==="all"
        ?searchTargets.filter(item=>Array.isArray(item.domains)&&item.domains[0]&&
          !candidates.some(candidate=>canonicalPlatformId(platformIdForUrl(candidate.url)||"")===item.id)).slice(0,1)
        :searchTargets.filter(item=>Array.isArray(item.domains)&&item.domains[0]).slice(0,1);
      const rssInputs=platform==="all"
        ?rssTargets.map(item=>({site:"site:"+item.domains[0],term:query}))
        :rssTerms.map(term=>({site:"site:"+rssTargets[0]?.domains[0],term})).filter(item=>item.site!=="site:undefined");
      rssQueryCount=rssInputs.length;
      const rssResults=await boundedLookup(rssInputs,async ({site,term})=>{
        const url=new URL("https://www.bing.com/search");
        url.searchParams.set("q",site+" "+term);
        url.searchParams.set("format","rss");
        const response=await fetch(url.href,{headers:{accept:"application/rss+xml,application/xml,text/xml","user-agent":"Mozilla/5.0 (compatible; ARYANZZ/2.0; media title indexing)"},signal:AbortSignal.timeout(5500),cache:"no-store"});
        return response.ok?await response.text():"";
      },4);
      rssPages=rssResults.length;
      rssNonEmpty=rssResults.filter(Boolean).length;
      for(const xml of rssResults){
        const indexed=parseBingRssSocialResults(xml,platform,query,seen,desiredMode);
        rssCandidateCount+=indexed.length;candidates.push(...indexed);
      }
    }
    let tiktokPageDiagnostics={status:null,bytes:0,count:0,queries:[]};
    if((platform==="tiktok"||platform==="tiktoklite")||(platform==="all"&&!candidates.some(item=>platformIdForUrl(item.url)==="tiktok"))){
      const shouldUseKeywordIndex=desiredMode==="video"&&(platform==="tiktok"||platform==="tiktoklite")&&
        !candidates.some(item=>canonicalPlatformId(platformIdForUrl(item.url)||"")==="tiktok"&&strictTitleIntentScore(query,item.title,item.snippet||"")>=0.7);
      const tiktokDirectTerms=platform==="all"?[query]
        :[query,...(strippedTikTokQuery.length>=3&&strippedTikTokQuery.toLowerCase()!==query.toLowerCase()?[strippedTikTokQuery]:[]),...variants]
          .filter((value,index,array)=>array.findIndex(item=>item.toLowerCase()===value.toLowerCase())===index).slice(0,3);
      const [directPages,keywordResults]=nativeTikTokPromise
        ?await nativeTikTokPromise
        :await Promise.all([
          Promise.all(tiktokDirectTerms.map(term=>searchTikTokPublicPage(term,desiredMode))),
          shouldUseKeywordIndex?searchTikWmPublicFeed(query):Promise.resolve([])
        ]);
      for(const item of keywordResults){if(!seen.has(item.url)){seen.add(item.url);candidates.push(item)}}
      tiktokPageDiagnostics.keywordIndexAttempted=shouldUseKeywordIndex;
      tiktokPageDiagnostics.keywordIndexCount=keywordResults.length;
      for(let index=0;index<directPages.length;index++){
        const direct=directPages[index];
        tiktokPageDiagnostics.queries.push({query:(nativeTikTokPromise?nativeTikTokTerms:tiktokDirectTerms)[index],status:direct.status,bytes:direct.bytes,count:direct.items.length});
        if(index===0)tiktokPageDiagnostics={...tiktokPageDiagnostics,status:direct.status,bytes:direct.bytes,count:direct.items.length,pageTitle:direct.pageTitle,scriptIds:direct.scriptIds,videoLinks:direct.videoLinks,hasUniversalData:direct.hasUniversalData,hasSigiState:direct.hasSigiState};
        for(const item of direct.items){if(!seen.has(item.url)){seen.add(item.url);candidates.push(item)}}
      }
    }
    const hasRelevantYoutubeCandidate=candidates.some(item=>platformIdForUrl(item.url)==="youtube"&&strictTitleIntentScore(query,item.title,item.snippet||"")>=0.7);
    const hasRelevantSelectedCandidate=platform==="all"||platform==="youtube"
      ?hasRelevantYoutubeCandidate
      :candidates.some(item=>{
        const itemPlatform=platformIdForUrl(item.url);
        return !!itemPlatform&&canonicalPlatformId(itemPlatform)===canonicalPlatform&&platformSupportsSearchMode(itemPlatform,desiredMode)&&selectedResultScore(item)>=selectedResultThreshold;
      });
    const shouldRunYoutubeFallback=(platform==="all"||platform==="youtube")&&desiredMode!=="image"&&!hasRelevantSelectedCandidate;
    let youtubeFallbackAttempted=false,youtubeFallbackCandidateCount=0,youtubeFallbackCandidates=[];
    if(shouldRunYoutubeFallback){
      youtubeFallbackAttempted=true;
      // If the selected social provider has no relevant public title result,
      // search YouTube as an explicitly labelled alternative rather than
      // returning unrelated content or pretending it came from that provider.
      const youtubeTerms=(desiredMode==="audio"
        ?[query,query+" official audio",query+" song",query+" lagu",query+" DJ remix",...variants]
        :[query,query+" official video",query+" video",query+" lagu",query+" song",query+" DJ remix",...variants])
        .map(value=>String(value||"").replace(/\s+/g," ").trim())
        .filter((value,index,array)=>value.length>=2&&array.indexOf(value)===index).slice(0,platform==="all"?4:6);
      const [hybridPages,directYoutube,youtubeDataApi]=await Promise.all([
        Promise.all(youtubeTerms.slice(0,2).map(term=>hybridYouTubeSearch(term))),
        freeYouTubeSearchItems(query,youtubeTerms.slice(0,platform==="all"?3:4),platform==="all"?7600:8500),
        youtubeDataApiSearch(query,env,request,8500)
      ]);
      const rawFallback=[];
      for(const page of hybridPages)for(const item of page?.results||[]){
        if(item?.url&&!seen.has(item.url)){seen.add(item.url);rawFallback.push({...item,platform:"youtube",snippet:item.channel||"YouTube video",searchProvider:item.provider||"YouTube public search"});}
      }
      for(const item of directYoutube){
        if(item?.url&&!seen.has(item.url)){seen.add(item.url);rawFallback.push({...item,platform:"youtube",snippet:item.channel||"YouTube video",searchProvider:item.searchProvider||"YouTube public search"});}
      }
      for(const item of youtubeDataApi){
        if(item?.url&&!seen.has(item.url)){seen.add(item.url);rawFallback.push({...item,platform:"youtube",searchProvider:"YouTube Data API"});}
      }
      youtubeFallbackCandidates=rawFallback.filter(item=>strictTitleIntentScore(query,item.title,item.snippet||"")>=0.7);
      youtubeFallbackCandidateCount=youtubeFallbackCandidates.length;
    }
    const platformScopedCandidates=platform==="all"
      ?candidates.filter(item=>platformSupportsSearchMode(platformIdForUrl(item.url),desiredMode))
      :candidates.filter(item=>{
        const itemPlatform=platformIdForUrl(item.url);
        return !!itemPlatform&&canonicalPlatformId(itemPlatform)===canonicalPlatform&&platformSupportsSearchMode(itemPlatform,desiredMode);
      });
    const relevantCandidates=platformScopedCandidates.filter(item=>{
      const score=selectedResultScore(item);
      return score>=selectedResultThreshold;
    });
    const orderedCandidates=platform==="all"?(()=>{const buckets=new Map();for(const item of relevantCandidates){const key=canonicalPlatformId(platformIdForUrl(item.url)||"other");if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(item)}const out=[];for(let round=0;round<12;round++)for(const list of buckets.values())if(list[round])out.push(list[round]);return out})():relevantCandidates;
    // Keep title discovery bounded: do not fan out one extraction request per candidate.
    // Every result remains explicitly unverified here; the selected URL is checked by the existing download flow.
    const verificationLimit=0;
    const verificationCandidates=orderedCandidates.slice(0,verificationLimit);
    const checked=await Promise.all(verificationCandidates.map(item=>verifySocialSearchResult(item,request.url,desiredMode)));
    const verifiedResults=checked.filter(item=>item?.verified===true&&item?.downloadable===true&&item.mediaMode===desiredMode);
    // Cross-provider results are appended only as explicit YouTube fallbacks
    // after the selected provider has no relevant title result.
    const verifiedUrls=new Set(verifiedResults.map(item=>item.url));
    const resultLimit=desiredMode==="audio"?50:100;
    const searchOnlyCandidates=orderedCandidates
      .filter(item=>item?.url&&!verifiedUrls.has(item.url))
      .slice(0,resultLimit)
      .map(item=>({...item,platform:platformIdForUrl(item.url)||item.platform||"unknown",mediaMode:desiredMode,verified:false,downloadable:false,searchOnly:true,channel:item.channel||item.searchProvider||"Hasil publik"}));
    const fallbackSearchOnly=youtubeFallbackCandidates
      .filter(item=>item?.url&&!verifiedUrls.has(item.url))
      .map(item=>({...item,platform:"youtube",mediaMode:desiredMode,verified:false,downloadable:false,searchOnly:true,channel:item.channel||item.searchProvider||"YouTube"}));
    const resultSeen=new Set(),results=[];
    for(const item of [...verifiedResults,...searchOnlyCandidates,...fallbackSearchOnly]){
      if(!item?.url||resultSeen.has(item.url))continue;
      resultSeen.add(item.url);results.push(item);
      if(results.length>=resultLimit)break;
    }
    const fallbackUsed=platform==="all"&&(fallbackSearchOnly.length>0||verifiedResults.some(item=>item.platform==="youtube")||(youtubeFallbackAttempted&&youtubeFallbackCandidateCount>0));
    const resultsWithThumbnails=results; // Kandidat tanpa gambar tidak menunggu pengambilan thumbnail eksternal.
    const searchOnlyCount=resultsWithThumbnails.filter(item=>item.searchOnly===true).length;
    const verifiedCount=resultsWithThumbnails.filter(item=>item.verified===true&&item.downloadable===true).length;
    const verificationFailedCount=Math.max(0,checked.length-verifiedResults.length);
    const unsupportedCandidateCount=Math.max(0,candidates.length-platformScopedCandidates.length);
    return json({ok:true,platform,query,mediaType:desiredMode,results:resultsWithThumbnails,candidateCount:candidates.length+youtubeFallbackCandidateCount,ddgCandidateCount,bingCandidateCount,relevantCount:relevantCandidates.length,thumbnailCount:resultsWithThumbnails.filter(item=>item.thumbnail).length,verifiedCount,searchOnlyCount,unavailableCount:Math.max(0,relevantCandidates.length+youtubeFallbackCandidateCount-resultsWithThumbnails.length),unsupportedCandidateCount,verificationFailedCount,fallbackUsed,youtubeFallbackAttempted,youtubeFallbackCandidateCount,youtubeDataApiCandidateCount:youtubeFallbackCandidates.filter(item=>item.searchProvider==="YouTube Data API").length,platformSearchTargetCount:searchTargets.length,searchEngineQueryCount:searchTerms.length*searchSites.length+bingQueries.length+googleQueries.length,candidateSamples:candidates.slice(0,5).map(item=>({title:item.title,url:item.url,score:publicSearchRelevance(query,item.title+" "+item.snippet)})),providerDiagnostics:{rssRequested,rssQueryCount,rssPages,rssNonEmpty,rssCandidateCount,youtubeDataApiCandidateCount:youtubeFallbackCandidates.filter(item=>item.searchProvider==="YouTube Data API").length,ddgPages:pages.length,ddgNonEmpty:pages.filter(Boolean).length,bingPages:bingPages.length,bingNonEmpty:bingPages.filter(Boolean).length,googlePages:googlePages.length,googleNonEmpty:googlePages.filter(Boolean).length,googleCandidateCount,ddgResultLinkCount:pages.reduce((sum,page)=>sum+[...page.matchAll(/class=["'][^"']*\bresult__a\b/gi)].length,0),bingCandidateCount,tiktokPublicPage:tiktokPageDiagnostics,youtubeFallbackAttempted,youtubeFallbackCandidateCount,platformSearchTargetCount:searchTargets.length,searchEngineQueryCount:searchTerms.length*searchSites.length+bingQueries.length+googleQueries.length},searchVariants:variants,verification:"download-verified-on-search-or-selection",verificationLimit,searchScope:fallbackUsed?"selected-platform-with-youtube-fallback":platform==="all"?"per-platform-public-search":"selected-provider-platform",returnedPublicResults:resultsWithThumbnails.length,verifiedChecks:checked.length});  }catch(error){return json({error:"Pencarian publik gagal dijangkau. Coba lagi nanti. "+String(error?.message||error).slice(0,100)},502)}
}

function imageSafeFilename(title,index,ext){
  const base=String(title||"aryanzz-image").replace(/[\/:*?"<>|\u0000-\u001f]/g," ").replace(/\s+/g," ").trim().slice(0,72)||"aryanzz-image";
  return base+"-"+String(index+1)+"."+ext;
}
function imageProxyLinks(imageUrl,sourceUrl,requestUrl,title,index){
  const imageParsed=new URL(imageUrl);
  const ext=(imageParsed.pathname.match(/\.(jpe?g|png|webp|gif|avif|bmp)$/i)||[])[1]||String(imageParsed.searchParams.get("format")||"jpg").replace(/[^a-z]/gi,"").slice(0,5)||"jpg";
  const filename=imageSafeFilename(title,index,ext.toLowerCase());
  const make=(preview)=>{
    const u=new URL("/api/image/file",requestUrl);
    u.searchParams.set("url",imageUrl);
    if(sourceUrl)u.searchParams.set("source",sourceUrl);
    u.searchParams.set("filename",filename);
    if(preview)u.searchParams.set("preview","1");
    return u.href;
  };
  return {url:imageUrl,previewUrl:make(true),downloadUrl:make(false),filename};
}
function imageTagAttributes(tag){
  const attrs={};
  for(const match of String(tag||"").matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)){
    attrs[String(match[1]).toLowerCase()]=decodeSearchHtml(match[2]??match[3]??match[4]??"");
  }
  return attrs;
}
function extractPublicImageUrls(html,baseUrl){
  const found=[],seen=new Set();
  const add=(raw)=>{
    if(!raw)return;
    let url;try{url=new URL(decodeSearchHtml(raw).replace(/\\u0026/g,"&"),baseUrl)}catch{return}
    const safe=safePublicMediaUrl(url.href);
    if(!safe)return;
    if(seen.has(safe.href))return;seen.add(safe.href);found.push(safe.href);
  };
  for(const tag of String(html||"").matchAll(/<meta\b[^>]*>/gi)){
    const attrs=imageTagAttributes(tag[0]);
    const key=String(attrs.property||attrs.name||attrs.itemprop||"").toLowerCase();
    if(["og:image","og:image:url","og:image:secure_url","twitter:image","twitter:image:src","image"].includes(key))add(attrs.content||attrs.href);
  }
  for(const tag of String(html||"").matchAll(/<img\b[^>]*>/gi)){
    if(found.length>=12)break;
    const attrs=imageTagAttributes(tag[0]);
    add(attrs["data-src"]||attrs["data-lazy-src"]||attrs.src);
  }
  return found.slice(0,12);
}
// A static public Flickr JPG is already a file, not a post page. Only
// the official static CDN path qualifies; ordinary flickr.com posts keep
// their existing metadata pipeline and original-image validation.
function officialStaticImageFile(input){
  return input?.protocol==="https:"&&/^(?:live|farm[0-9]+)\.staticflickr\.com$/i.test(input.hostname)&&
    /^\/[0-9]+\/[0-9]+_[0-9a-f]+(?:_[a-z0-9]+)?\.(?:jpg|jpeg|png|webp)$/i.test(input.pathname);
}
async function imagePostMetadata(rawUrl,requestUrl){
  const input=safePublicMediaUrl(rawUrl);
  if(!input)return {ok:false,error:"Tautan harus HTTPS dan berasal dari alamat publik yang aman."};
  if(officialStaticImageFile(input)||!isPlatformLink(input.href)){
    let title=input.pathname.split("/").pop()||"Gambar";try{title=decodeURIComponent(title)}catch{}
    return {ok:true,title,platform:"Direct image",images:[{...imageProxyLinks(input.href,"",requestUrl,title,0),title,platform:"Direct image",sourceUrl:""}]};
  }
  try{
    const response=await fetch(input.href,{headers:{accept:"text/html,application/xhtml+xml","user-agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36"},redirect:"follow",cache:"no-store",signal:AbortSignal.timeout(12000)});
    if(!response.ok)return {ok:false,error:"Postingan tidak dapat dibuka secara publik (HTTP "+response.status+")."};
    const finalUrl=safePublicMediaUrl(response.url||input.href);
    if(!finalUrl||!isPlatformLink(finalUrl.href))return {ok:false,error:"Tautan dialihkan ke alamat yang tidak diizinkan."};
    const html=(await response.text()).slice(0,2500000);
    const titleTag=html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
    const titleMatch=html.match(/<meta\b[^>]*(?:property|name)=["'](?:og:title|twitter:title)["'][^>]*>/i);
    const titleAttrs=titleMatch?imageTagAttributes(titleMatch[0]):{};
    const title=String(titleAttrs.content||decodeSearchHtml(titleTag?.[1]||"Postingan gambar")).slice(0,180);
    const imageUrls=extractPublicImageUrls(html,finalUrl.href);
    const platform=freePlatformKey(finalUrl.href)||"social";
    const images=imageUrls.map((url,index)=>({...imageProxyLinks(url,finalUrl.href,requestUrl,title,index),title,platform,sourceUrl:finalUrl.href}));
    return {ok:true,title,platform,sourceUrl:finalUrl.href,images};
  }catch(error){return {ok:false,error:"Platform tidak mengizinkan pembacaan otomatis atau sedang membatasi akses. "+String(error?.message||error).slice(0,100)}}
}
function socialImageProviderFailure(diagnostics,sourceUrl){
  if(diagnostics?.creatorDownloadDisabled===true)return json({ok:false,code:"CREATOR_DOWNLOAD_DISABLED",retryable:false,error:"Kreator tidak mengizinkan penyimpanan foto ini di TikTok.",sourceUrl:sourceUrl||null},403);
  const details=diagnostics||null;
  const serialized=JSON.stringify(details||{});
  const retryable=/HTTP\s*429|Free Api Limit|quota|timed.?out|timeout|aborted|HTTP\s*5\d\d|upstream_timeout/i.test(serialized);
  const error=retryable
    ?"Layanan pembaca publik sedang membatasi permintaan atau tidak merespons. Tautan sumber belum bisa diproses sekarang; coba lagi nanti."
    :"Foto asli belum dapat diverifikasi dari tautan ini. Tidak ada file foto yang ditawarkan untuk diunduh.";
  return json({ok:false,code:retryable?"PROVIDER_TEMPORARILY_UNAVAILABLE":"PUBLIC_IMAGES_NOT_FOUND",retryable,error,sourceUrl:sourceUrl||null,diagnostics:details},retryable?503:404);
}
async function imageExtractV81(request){
  const raw=new URL(request.url).searchParams.get("url")||"";
  const parsedInput=(()=>{try{const u=new URL(raw);if(u.protocol==="http:"&&isPlatformLink(u.href))u.protocol="https:";return safePublicMediaUrl(u.href)}catch{return null}})();
  const input=parsedInput;
  if(!input)return json({ok:false,error:"Tautan harus HTTPS dan berasal dari alamat publik yang aman."},400);
  if(officialStaticImageFile(input)||!isPlatformLink(input.href)){
    const direct=await imagePostMetadata(input.href,request.url);
    return direct.ok?json(direct):json(direct,502);
  }
  const diagnostics={};
  const post=await resolveSocialImagePost(input.href,request.url,{diagnostics});
  if(!post)return socialImageProviderFailure(diagnostics.value||null,input.href);
  const canonicalSourceUrl=post.url||input.href;
  const images=post.images.map(image=>({...image,sourceUrl:canonicalSourceUrl,platform:post.platform,title:post.title}));
  return json({ok:true,title:post.title,platform:post.platform,sourceUrl:canonicalSourceUrl,images});
}
async function imageExtract(request){
  const raw=new URL(request.url).searchParams.get("url")||"";
  const result=await imagePostMetadata(raw,request.url);
  return result.ok?json(result):json(result,502);
}
async function imageFile(request){
  const u=new URL(request.url),raw=u.searchParams.get("url")||"",source=u.searchParams.get("source")||"",filename=String(u.searchParams.get("filename")||"aryanzz-image.jpg").replace(/[\/:*?"<>|\u0000-\u001f]/g,"_").slice(0,120),preview=u.searchParams.get("preview")==="1";
  let current=safePublicMediaUrl(raw);
  if(!current)return json({error:"URL gambar tidak valid atau bukan HTTPS publik."},400);
  if(source&&!isPlatformLink(source))return json({error:"Tautan sumber postingan tidak valid."},400);
  let upstream=null;
  try{
    for(let hop=0;hop<4;hop++){
      upstream=await fetch(current.href,{headers:{accept:"image/avif,image/webp,image/png,image/jpeg,image/gif,*/*;q=0.7",...(source?{referer:source}: {})},redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(18000)});
      if([301,302,303,307,308].includes(upstream.status)){
        const location=upstream.headers.get("location");await upstream.body?.cancel().catch(()=>{});
        if(!location) return json({error:"Alamat gambar mengalihkan tanpa tujuan."},502);
        const redirectTarget=new URL(location,current.href);if(redirectTarget.protocol==="http:")redirectTarget.protocol="https:";const next=safePublicMediaUrl(redirectTarget.href);
        if(!next)return json({error:"Pengalihan gambar menuju alamat yang tidak aman."},400);
        current=next;continue;
      }
      break;
    }
  }catch(error){return json({error:"Gagal mengambil gambar dari sumber: "+String(error?.message||error).slice(0,120)},502)}
  if(!upstream||!upstream.ok||!upstream.body)return json({error:"File gambar tidak tersedia (HTTP "+(upstream?.status||502)+")."},502);
  const mime=String(upstream.headers.get("content-type")||"").split(";")[0].toLowerCase();
  if(!["image/jpeg","image/png","image/webp","image/gif","image/avif","image/bmp"].includes(mime)){await upstream.body.cancel().catch(()=>{});return json({error:"Sumber tidak mengirim file gambar yang didukung."},415)}
  const size=Number(upstream.headers.get("content-length")||0);
  if(size>25*1024*1024){await upstream.body.cancel().catch(()=>{});return json({error:"Gambar melebihi batas 25 MB."},413)}
  const extension=({"image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif","image/avif":"avif","image/bmp":"bmp"})[mime]||"jpg";
  const cleanBase=filename.replace(/\.[^.]+$/,"");
  const finalFilename=cleanBase+"."+extension;
  const headers=new Headers({"content-type":mime,"content-disposition":(preview?"inline":"attachment")+"; filename*=UTF-8''"+encodeURIComponent(finalFilename),"cache-control":"no-store","x-content-type-options":"nosniff","accept-ranges":"none"});
  if(size)headers.set("content-length",String(size));
  const maxImageBytes=25*1024*1024;
  let streamedBytes=0;
  const limitedBody=upstream.body.pipeThrough(new TransformStream({
    transform(chunk,controller){
      streamedBytes+=chunk.byteLength;
      if(streamedBytes>maxImageBytes){controller.error(new Error("Gambar melebihi batas 25 MB."));return;}
      controller.enqueue(chunk);
    }
  }));
  return new Response(limitedBody,{status:200,headers});
}
async function searchSocialImages(request){return socialImageSearch(request);}

const SOCIAL_IMAGE_EXTENSIONS=new Set(["jpg","jpeg","png","webp","gif","avif","bmp"]);
const SOCIAL_IMAGE_PROXY_BUCKETS=new Map();
function socialImageProxyRateLimited(request){
  const ip=request.headers.get("cf-connecting-ip")||"unknown",now=Date.now();let bucket=SOCIAL_IMAGE_PROXY_BUCKETS.get(ip);
  if(!bucket||now-bucket.started>=60000)bucket={started:now,count:0};bucket.count++;SOCIAL_IMAGE_PROXY_BUCKETS.set(ip,bucket);
  if(SOCIAL_IMAGE_PROXY_BUCKETS.size>1200)for(const [key,value] of SOCIAL_IMAGE_PROXY_BUCKETS)if(now-value.started>=60000)SOCIAL_IMAGE_PROXY_BUCKETS.delete(key);
  return bucket.count>80;
}
function imageExtensionFromUrl(raw){
  try{const ext=(new URL(raw).pathname.match(/\.([a-z0-9]{2,5})$/i)||[])[1]?.toLowerCase()||"";return SOCIAL_IMAGE_EXTENSIONS.has(ext)?(ext==="jpeg"?"jpg":ext):""}catch{return ""}
}
function socialImageProxyUrl(raw,requestUrl,filename,download=false,sourceUrl=""){
  const safe=safePublicMediaUrl(raw);if(!safe)return null;
  const out=new URL("/api/social-image-file",requestUrl);out.searchParams.set("url",safe.href);
  out.searchParams.set("filename",String(filename||"aryanzz-image").slice(0,100));
  const source=safePublicMediaUrl(sourceUrl);if(source)out.searchParams.set("source",source.href);
  if(download)out.searchParams.set("download","1");
  return out.href;
}
function collectImageUrls(value,output,depth=0,forceImage=false){
  if(depth>12||value==null)return;
  if(typeof value==="string"){
    const candidate=value.replace(/\\u0026/g,"&").replace(/\\u003d/g,"=").replace(/\\\//g,"/");
    if(/^https?:\/\//i.test(candidate)&&(forceImage||/\.(?:jpe?g|png|webp|gif|avif|bmp)(?:[?#]|$)/i.test(candidate)||/image|photo|picture/i.test(candidate)))output.push(candidate);
    return;
  }
  if(Array.isArray(value)){for(const item of value.slice(0,80))collectImageUrls(item,output,depth+1,forceImage);return}
  if(typeof value==="object"){
    for(const key of ["url","urlList","url_list","contentUrl","image","images","photo","photos","picture","pictures","src","displayImage","display_image","displayImages","display_images","imageURL","image_urls","display_url","download_url","image_url","original","large","thumbnail_src","thumbnail_url","thumbnail_resources","media_url","media_url_https","originCover","origin_cover","cover","imagePost","image_post","imagePostInfo","image_post_info","photoPost","photo_post","photoList","photo_list","imageList","image_list","imageUrls","image_urls","carouselImages","carousel_images","galleryItems","gallery_items","imageData","image_data","imageInfo","image_info","image_versions2","image_versions","image_candidates","display_resources","displayResources","candidates","carousel","carousel_media","edge_sidecar_to_children","edges","node","gallery","resources","items","media","mediaList","media_list","mediaItems","media_items","attachments","attachment","itemInfo","item_info","itemStruct","item_struct","itemModule","item_module","itemList","item_list","data","props","pageProps","result","results","post","postInfo","post_info","shortcode_media","graphql","webapp.video-detail","aweme_detail","awemeDetail","videoDetail","video_detail","__DEFAULT_SCOPE__"]){
      const normalizedKey=key.toLowerCase();
      if(value[key]!==undefined)collectImageUrls(value[key],output,depth+1,["image","images","photo","photos","picture","pictures","image_url","displayimage","display_image","displayimages","display_images","imageurl","image_urls","urllist","url_list","origincover","origin_cover","imagepost","image_post","imagepostinfo","image_post_info","photopost","photo_post","image_versions2","image_versions","image_candidates","display_resources","carousel","carousel_media","edge_sidecar_to_children","thumbnail_resources","candidates","gallery"].includes(normalizedKey)||forceImage);
    }
  }
}
function extractSocialImageCandidates(html,pageUrl,platform){
  const found=[],seen=new Set(),jsonImages=[];
  const add=(raw,source="metadata")=>{
    const value=String(raw||"").replace(/&amp;/g,"&").replace(/\\u0026/g,"&").replace(/\\\//g,"/").trim();
    const safe=safePublicMediaUrl(value);if(!safe)return;
    if(!imageExtensionFromUrl(safe.href)&&source==="html-image"&&!/image|photo|picture|media/i.test(safe.hostname+safe.pathname))return;
    if(/\.(?:svg|ico)(?:[?#]|$)/i.test(safe.href))return;
    if(/(?:avatar|profile|favicon|logo|emoji|sprite|icon)(?:[._/-]|$)/i.test(safe.href))return;
    // CDNs often expose the same photograph as several width/quality URLs.
    // Collapse transformation variants while preserving real media IDs/URLs.
    const assetKey=(()=>{
      const asset=new URL(safe.href);
      asset.pathname=asset.pathname.replace(/:(?:small|medium|large|orig|thumb)$/i,"");
      for(const key of [...asset.searchParams.keys()]){
        if(/^(?:w|h|width|height|quality|q|format|auto|fit|crop|resize|stp|efg|x-expires|x-signature|x-tos-[a-z0-9-]+|x-amz-[a-z0-9-]+|x-oss-process|_nc_[a-z0-9_]+|ccb|oh|oe)$/i.test(key))asset.searchParams.delete(key);
      }
      asset.searchParams.sort();
      return asset.origin+asset.pathname+(asset.search?"?"+asset.searchParams.toString():"");
    })();
    if(seen.has(assetKey))return;
    seen.add(assetKey);found.push({url:safe.href,source});
  };
  const metaTags=html.match(/<meta\b[^>]*>/gi)||[];
  const meta={};
  for(const tag of metaTags){
    const attrs={};for(const m of tag.matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g))attrs[m[1].toLowerCase()]=m[2]??m[3]??m[4]??"";
    const key=String(attrs.property||attrs.name||"").toLowerCase(),content=attrs.content||"";
    if(key&&content)meta[key]=content;
    if(["og:image","og:image:secure_url","twitter:image","twitter:image:src","image"].includes(key))add(content,"metadata");
  }
  const linkTags=html.match(/<link\b[^>]*>/gi)||[];
  for(const tag of linkTags){
    if(!/rel\s*=\s*["'][^"']*image_src/i.test(tag))continue;
    const m=tag.match(/href\s*=\s*(?:"([^"]*)"|'([^']*)')/i);if(m)add(m[1]||m[2],"metadata");
  }
  const scripts=html.match(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi)||[];
  for(const script of scripts){
    const body=script.replace(/^<script\b[^>]*>/i,"").replace(/<\/script>$/i,"").replace(/&quot;/g,'"').trim();
    try{const parsed=JSON.parse(body);collectImageUrls(parsed,jsonImages)}catch{}
  }
  // TikTok Photo Mode and other JS-rendered galleries can expose image arrays in hydration JSON.
  for(const match of String(html||"").matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
    const attrs=match[1]||"",body=String(match[2]||"").trim();
    if(!body||body.length>2500000)continue;
    const id=attrs.match(/\bid=["']([^"']+)["']/i)?.[1]||"";
    if(!/__UNIVERSAL_DATA_FOR_REHYDRATION__|SIGI_STATE|__NEXT_DATA__|__FRONTITY_CONNECT_STATE__/i.test(id)&&!/"(?:imagePost|imagePostInfo|displayImages|display_images|photoPost|image_post|photo_post|imageURL|urlList|display_url|image_versions2|carousel_media|edge_sidecar_to_children|shortcode_media|thumbnail_resources)"/i.test(body))continue;
    let parsed=null;
    try{parsed=JSON.parse(body)}catch{
      const first=body.indexOf("{"),last=body.lastIndexOf("}");
      if(first>=0&&last>first){try{parsed=JSON.parse(body.slice(first,last+1))}catch{}}
    }
    if(parsed)collectImageUrls(parsed,jsonImages);
  }
  for(const raw of jsonImages)add(raw,"jsonld");
  const hasVideoMeta=!!(meta["og:video"]||meta["og:video:url"]||meta["twitter:player"]||meta["og:type"]==="video.other"||meta["og:type"]==="video")||
    /<video(?:[ >])/i.test(String(html||""))||/"(?:playAddr|play_addr|downloadAddr|download_addr|videoUrl|video_url|video_versions|videoVersions|video_url_list)"[ \t\r\n]*:/i.test(String(html||""));
  const isTikTokPhotoRoute=platform==="tiktok"&&((()=>{try{return /\/photo\//i.test(new URL(pageUrl).pathname)}catch{return false}})()||/imagePostInfo|image_post_info|photomode-image/i.test(String(html||"")));
  if(isTikTokPhotoRoute)for(const image of extractTikTokPhotoProxyImages(html))add(image.url,"jsonld");
  const imageTags=html.match(/<img\b[^>]*>/gi)||[];
  for(const tag of imageTags){
    const attrs={};for(const m of tag.matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g))attrs[m[1].toLowerCase()]=m[2]??m[3]??m[4]??"";
    const w=Number(attrs.width||0),h=Number(attrs.height||0),src=attrs.src||attrs["data-src"]||attrs["data-original"]||"";
    if(src&&(w>=180&&h>=180||imageExtensionFromUrl(src)))try{add(new URL(src,pageUrl).href,"html-image")}catch{}
    const srcset=attrs.srcset||"";for(const part of srcset.split(",")){const url=part.trim().split(/\s+/)[0];if(url)try{add(new URL(url,pageUrl).href,"html-image")}catch{}}
  }
  if(hasVideoMeta&&!isTikTokPhotoRoute){
    const explicitPhoto=/photo.?mode|image.?post|carousel|multi.?photo|gallery|photo_mode|image_post|display_url|displayImages|display_images|imageList|image_list|image_versions2|carousel_media|edge_sidecar_to_children|shortcode_media|photoList|photo_list|imagePostInfo|image_post_info|photos[ \t\r\n]*[:=]|slides[ \t\r\n]*[:=]/i.test(html);
    if(!explicitPhoto)return [];
  }
  return found.slice(0,35);
}
async function fetchSocialPostHtml(pageUrl,timeoutMs=18000){
  let current=safePublicMediaUrl(pageUrl);if(!current)throw new Error("Tautan postingan harus HTTPS dan tidak boleh mengarah ke jaringan lokal.");
  for(let hop=0;hop<6;hop++){
    const isTikTokHost=current.hostname==="tiktok.com"||current.hostname.endsWith(".tiktok.com");
    const isThreadsHost=platformForHost(current.hostname)?.id==="threads";
    const baseHeaders={
      accept:"text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "accept-language":"en-US,en;q=0.9,id;q=0.8"
    };
    const headerVariants=isTikTokHost?[
      {...baseHeaders,"user-agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",referer:"https://www.tiktok.com/"},
      {...baseHeaders,"user-agent":"Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36",referer:"https://www.tiktok.com/",origin:"https://www.tiktok.com"}
    ]:isThreadsHost?[
      {...baseHeaders,"user-agent":"facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",referer:"https://www.threads.com/"},
      {...baseHeaders,"user-agent":"Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36"}
    ]:[{...baseHeaders,"user-agent":"Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36"}];
    let response=null,lastResponseError="";
    for(const requestHeaders of headerVariants){
      response=await fetchSocialHeaders(current.href,{headers:requestHeaders,redirect:"manual",cache:"no-store"},timeoutMs);
      if((isTikTokHost||isThreadsHost)&&[403,429,500,502,503,504].includes(response.status)&&headerVariants.length>1){
        lastResponseError="HTTP "+response.status;
        await response.body?.cancel().catch(()=>{});
        continue;
      }
      break;
    }
    if(!response)throw new Error(lastResponseError||"Halaman sumber tidak dapat dibaca.");
    if([301,302,303,307,308].includes(response.status)){
      const location=response.headers.get("location");if(!location)throw new Error("Pengalihan postingan tidak memiliki alamat tujuan.");
      const redirectUrl=new URL(location,current.href);
      if(redirectUrl.protocol==="http:"&&isPlatformLink(redirectUrl.href))redirectUrl.protocol="https:";
      const next=safePublicMediaUrl(redirectUrl.href);
      if(!next)throw new Error("Pengalihan postingan menuju alamat yang tidak aman atau HTTPS tidak tersedia.");
      if(isThreadsHost&&platformForHost(next.hostname)?.id!=="threads")throw new Error("Tautan Threads mengalihkan ke domain di luar Threads.");
      current=next;continue;
    }
    if(!response.ok)throw new Error("Halaman sumber menjawab HTTP "+response.status+".");
    const contentType=String(response.headers.get("content-type")||"").toLowerCase();
    if(contentType&&!contentType.includes("text/html")&&!contentType.includes("application/xhtml"))throw new Error("Sumber bukan halaman postingan HTML.");
    const length=Number(response.headers.get("content-length")||0);
    if(length>5*1024*1024){await response.body?.cancel().catch(()=>{});throw new Error("Halaman sumber terlalu besar untuk diproses.");}
    if(!response.body)return {html:"",url:current.href,status:response.status};
    const reader=response.body.getReader(),chunks=[];let total=0;
    try{
      while(total<5*1024*1024){
        const {done,value}=await reader.read();if(done)break;
        total+=value.byteLength;if(total>5*1024*1024){await reader.cancel();break;}
        chunks.push(value);
      }
    }finally{reader.releaseLock?.()}
    const bytes=new Uint8Array(Math.min(total,5*1024*1024));let offset=0;
    for(const chunk of chunks){const part=chunk.subarray(0,Math.max(0,bytes.length-offset));bytes.set(part,offset);offset+=part.byteLength;if(offset>=bytes.length)break}
    return {html:new TextDecoder().decode(bytes),url:current.href,status:response.status};
  }
  throw new Error("Terlalu banyak pengalihan dari halaman postingan.");
}
function canonicalSocialPostUrl(rawUrl,key){
  try{
    const u=new URL(rawUrl);
    if(key==="facebook")return canonicalFacebookPostUrl(u.href);
    if(key==="instagram"){
      const match=u.pathname.match(/^\/(p|reel|reels|tv)\/([^/]+)/i);
      if(match){
        const canonical="https://www.instagram.com/"+match[1].toLowerCase()+"/"+match[2]+"/";
        const shareToken=u.searchParams.get("xtok")||u.searchParams.get("igsh");
        return shareToken?canonical+"?"+(u.searchParams.has("xtok")?"xtok":"igsh")+"="+encodeURIComponent(shareToken):canonical;
      }
    }
    return u.href;
  }catch{return rawUrl}
}
function decodeTikTokPageValue(value){
  return String(value||"").replace(/\\u002f/gi,"/").replace(/\\u0026/gi,"&").replace(/\\u003d/gi,"=").replace(/\\\//g,"/").replace(/&amp;/gi,"&").replace(/&#x2f;/gi,"/").replace(/&quot;/gi,'"').trim();
}
function tikTokTagAttributes(tag){
  const attrs={};
  for(const match of String(tag||"").matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:]*)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/g)){
    attrs[match[1].toLowerCase()]=match[3]??match[4]??match[5]??"";
  }
  return attrs;
}
function extractTikTokCanonicalUrl(html,pageUrl){
  const source=decodeTikTokPageValue(html),candidates=[];
  const add=raw=>{
    let url;try{url=new URL(decodeTikTokPageValue(raw).replace(/^["']|["']$/g,""),pageUrl)}catch{return}
    if(url.protocol!=="https:"||platformIdForUrl(url.href)!=="tiktok"||/^(?:vt|vm)\.tiktok\.com$/i.test(url.hostname))return;
    const emptyUsername=url.pathname.match(/^\/@\/video\/(\d{8,})/i);
    if(emptyUsername){url.pathname="/video/"+emptyUsername[1];url.search="";}
    if(!(/^\/@[^/]+\/video\/\d{8,}/i.test(url.pathname)||/^\/video\/\d{8,}/i.test(url.pathname)||/^\/t\/[^/]+/i.test(url.pathname)))return;
    url.hash="";
    if(/^\/@[^/]+\/video\/\d+/i.test(url.pathname))url.search="";
    if(!candidates.includes(url.href))candidates.push(url.href);
  };
  for(const match of source.matchAll(/<(?:link|meta)\b[^>]*>/gi)){
    const attrs=tikTokTagAttributes(match[0]);
    if(match[0].slice(0,5).toLowerCase()==="<link"&&String(attrs.rel||"").toLowerCase().split(/\s+/).includes("canonical"))add(attrs.href);
    if(match[0].slice(0,5).toLowerCase()==="<meta"&&["og:url","twitter:url","al:ios:url"].includes(String(attrs.property||attrs.name||"").toLowerCase()))add(attrs.content);
  }
  for(const match of source.matchAll(/"(?:canonicalUrl|webVideoUrl|web_video_url|shareUrl|share_url)"\s*:\s*"([^"]{12,1200})"/gi))add(match[1]);
  add(pageUrl);
  return candidates[0]||null;
}
function collectTikTokUrlValues(value,output=[],depth=0){
  if(depth>7||value==null)return output;
  if(typeof value==="string"){
    const text=decodeTikTokPageValue(value).trim();
    if(/^https?:\/\//i.test(text)||text.startsWith("//"))output.push(text);
    else if((text.startsWith("[")||text.startsWith("{"))&&text.length<120000){
      try{collectTikTokUrlValues(JSON.parse(text),output,depth+1)}catch{}
    }
    return output;
  }
  if(Array.isArray(value)){for(const item of value.slice(0,50))collectTikTokUrlValues(item,output,depth+1);return output;}
  if(typeof value==="object"){
    for(const key of ["UrlList","urlList","url_list","urls","url","uri","src","imageURL","imageUrl","displayImage","display_image","originImage","origin_image","downloadUrl","download_url","image","images","thumbnail","thumbnailUrl","thumbnail_url","cover","dynamicCover","dynamic_cover"])if(value[key]!==undefined)collectTikTokUrlValues(value[key],output,depth+1);
  }
  return output;
}
function extractTikTokPublicPageInfo(html,pageUrl,rawUrl,requestUrl){
  const source=decodeTikTokPageValue(html),records=[],media=[],seen=new Set();
  const walk=(value,depth=0)=>{
    if(depth>18||!value||typeof value!=="object"||records.length>40)return;
    if(Array.isArray(value)){for(const item of value)walk(item,depth+1);return;}
    const video=value.video&&typeof value.video==="object"?value.video:null;
    const directFields=["playAddr","downloadAddr","play_addr","download_addr","playUrl","downloadUrl","videoUrl","video_url","bitrateInfo","bitrate_info"];
    const videoSignals=["downloadAddr","download_addr","bitrateInfo","bitrate_info","originCover","origin_cover","dynamicCover","dynamic_cover","cover","ratio","videoQuality","video_quality","width","height"];
    if(video&&directFields.some(key=>video[key]!==undefined))records.push({item:value,video});
    else if(!video&&videoSignals.some(key=>value[key]!==undefined)&&directFields.some(key=>value[key]!==undefined))records.push({item:value,video:value});
    for(const child of Object.values(value))if(child&&typeof child==="object")walk(child,depth+1);
  };
  for(const match of source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
    const attrs=tikTokTagAttributes("<script "+(match[1]||"")+">");
    const body=String(match[2]||"").trim();
    if(!body||body.length>3000000)continue;
    if(!/__UNIVERSAL_DATA_FOR_REHYDRATION__|SIGI_STATE/i.test(attrs.id||"")&&!/"(?:playAddr|downloadAddr|play_addr|download_addr|bitrateInfo|bitrate_info)"/i.test(body))continue;
    let parsed=null;
    try{parsed=JSON.parse(body)}catch{
      const first=body.indexOf("{"),last=body.lastIndexOf("}");
      if(first>=0&&last>first){try{parsed=JSON.parse(body.slice(first,last+1))}catch{}}
    }
    if(parsed)walk(parsed);
  }
  const add=(raw,label,height=0)=>{
    for(const candidate of collectTikTokUrlValues(raw)){
      const value=decodeTikTokPageValue(candidate);
      const safe=safePublicMediaUrl(value);if(!safe||seen.has(safe.href))continue;
      seen.add(safe.href);
      const pathExt=(safe.pathname.match(/\.(mp4|webm|mov|m4v)$/i)||[])[1]?.toLowerCase()||"mp4";
      const ext=pathExt==="m4v"?"mp4":pathExt;
      const mime=ext==="webm"?"video/webm":ext==="mov"?"video/quicktime":"video/mp4";
      media.push({type:"video",kind:"video",label:"TikTok "+label,url:safe.href,ext,mimeType:mime,height:Number(height)||0});
    }
  };
  let title="",thumbnail=null,duration=0,author=null;
  for(const record of records){
    const item=record.item||{},video=record.video||{};
    title=title||String(item.desc||item.description||item.shareInfo?.shareTitle||item.share_info?.share_title||video.desc||"").trim();
    author=author||item.author?.uniqueId||item.author?.unique_id||item.author?.nickname||null;
    duration=duration||Number(video.duration)||Number(video.durationMs||video.duration_ms)/1000||0;
    if(!thumbnail){
      for(const field of ["originCover","origin_cover","cover","dynamicCover","dynamic_cover","thumbnail"]){
        const candidate=collectTikTokUrlValues(video[field])[0];
        const safe=safePublicMediaUrl(decodeTikTokPageValue(candidate||""));
        if(safe){thumbnail=safe.href;break;}
      }
    }
    const variants=video.bitrateInfo||video.bitrate_info||[];
    if(Array.isArray(variants))for(const variant of variants.slice().sort((a,b)=>Number(b?.Bitrate||b?.bitrate||0)-Number(a?.Bitrate||a?.bitrate||0))){
      const quality=String(variant?.GearName||variant?.gear_name||variant?.quality||variant?.QualityType||"");
      const height=Number(quality.match(/(144|180|240|360|480|540|576|720|900|960|1080|1440|2160)/)?.[1]||variant?.height||0);
      add(variant?.PlayAddr||variant?.playAddr||variant?.play_addr||variant?.UrlList||variant?.url_list,"stream "+(quality||"variant"),height);
    }
    add(video.downloadAddr||video.download_addr,"download");
    add(video.playAddr||video.play_addr,"stream");
    add(video.playUrl||video.play_url||video.videoUrl||video.video_url,"video");
  }
  const meta={};
  for(const match of source.matchAll(/<meta\b[^>]*>/gi)){
    const attrs=tikTokTagAttributes(match[0]);
    const key=String(attrs.property||attrs.name||"").toLowerCase();
    if(key&&attrs.content)meta[key]=attrs.content;
  }
  for(const key of ["og:video","og:video:url","og:video:secure_url","twitter:player:stream"])if(meta[key])add(meta[key],"public video");
  title=title||decodeTikTokPageValue(meta["og:title"]||"")||"Video TikTok";
  if(!thumbnail&&meta["og:image"]){const safe=safePublicMediaUrl(decodeTikTokPageValue(meta["og:image"]));if(safe)thumbnail=safe.href;}
  duration=duration||extractSocialVideoDuration(source)||0;
  if(!media.length)throw new Error("Halaman TikTok tidak menyediakan URL stream video publik. Video mungkin privat, dibatasi umur/wilayah, memerlukan login, atau halaman TikTok tidak mengirim metadata media.");
  const normalized=freeProviderMediaInfo({normalized:{kind:"media",title,thumbnail,duration:duration||null,media}},rawUrl,requestUrl);
  if(!normalized)throw new Error("Metadata TikTok ditemukan, tetapi stream tidak lolos normalisasi media.");
  normalized.providerName="TikTok public page fallback";
  normalized.provider="TikTok public page";
  normalized.fallbackUsed=true;
  normalized.author=author;
  normalized.canonicalUrl=extractTikTokCanonicalUrl(source,pageUrl)||pageUrl;
  return normalized;
}
async function fetchTikTokOEmbed(rawUrl,timeoutMs=6500){
  const endpoint=new URL("https://www.tiktok.com/oembed");
  endpoint.searchParams.set("url",rawUrl);
  const response=await fetch(endpoint.href,{headers:{accept:"application/json","user-agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36"},signal:AbortSignal.timeout(timeoutMs),cache:"no-store"});
  const payload=await response.json().catch(()=>null);
  if(!response.ok||!payload||!["video","rich"].includes(String(payload.type||"").toLowerCase()))throw new Error("TikTok oEmbed HTTP "+response.status+": "+String(payload?.error||payload?.message||"metadata embed tidak tersedia").slice(0,100));
  const html=String(payload.html||"");
  const id=String(payload.embed_product_id||html.match(/\/player\/v1\/(\d{8,})/i)?.[1]||html.match(/data-video-id=[\"'](\d{8,})[\"']/i)?.[1]||"");
  if(!/^\d{8,}$/.test(id))throw new Error("TikTok oEmbed tidak mengembalikan ID player yang valid.");
  const player=new URL("https://www.tiktok.com/player/v1/"+id);
  for(const [key,value] of Object.entries({controls:"1",timestamp:"1",description:"1",music_info:"1",rel:"0"}))player.searchParams.set(key,value);
  let thumbnail=null;
  try{const safe=safePublicMediaUrl(payload.thumbnail_url);if(safe)thumbnail=safe.href}catch{}
  return {id,title:String(payload.title||"Video TikTok").slice(0,240),author:String(payload.author_name||"").slice(0,120),thumbnail,embedUrl:player.href};
}
function extractTikTokVideoId(value){
  try{
    const url=new URL(value);
    const path=url.pathname.match(/\/(?:@[^/]*\/)?video\/(\d{8,})/i);
    return path?.[1]||url.searchParams.get("itemId")||url.searchParams.get("item_id")||url.searchParams.get("share_item_id")||null;
  }catch{return null}
}
function extractTikTokItemId(value){
  try{
    const url=new URL(value);
    const path=url.pathname.match(/\/(?:@[^/]*\/)?(?:video|photo)\/(\d{8,})/i);
    return path?.[1]||url.searchParams.get("itemId")||url.searchParams.get("item_id")||url.searchParams.get("share_item_id")||null;
  }catch{return null}
}
async function fetchTikTokPhotoImageData(rawUrl,timeoutMs=9000){
  const itemId=extractTikTokItemId(rawUrl);
  if(!itemId)throw new Error("ID postingan foto TikTok tidak ditemukan.");
  const webHeaders={accept:"application/json,text/plain,*/*","accept-language":"en-US,en;q=0.9","user-agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",referer:"https://www.tiktok.com/"};
  const appHeaders={accept:"application/json,text/plain,*/*","accept-language":"en-US,en;q=0.9","user-agent":"com.zhiliaoapp.musically/350202 (Linux; U; Android 14; en_US; Pixel 7; Build/UP1A.231005.007; Cronet/TTNetVersion:6.0.0.0)",referer:"https://www.tiktok.com/"};
  const variants=[
    {name:"item-detail",url:new URL("https://www.tiktok.com/api/item/detail/"),params:{itemId,aid:"1988",app_name:"tiktok_web",device_platform:"web_pc"},headers:webHeaders},
    {name:"post-item-list",url:new URL("https://www.tiktok.com/api/post/item_list/"),params:{itemId,aid:"1988",app_name:"tiktok_web",device_platform:"web_pc",count:"1",cursor:"0"},headers:webHeaders},
    {name:"tiktokv-aweme-detail-web-us",url:new URL("https://api16-normal-c-useast1a.tiktokv.com/aweme/v1/aweme/detail/"),params:{aweme_id:itemId,aid:"1988",app_name:"tiktok_web",device_platform:"webapp",version_code:"230400"},headers:webHeaders},
    {name:"tiktokv-aweme-detail-web-alisg",url:new URL("https://api16-normal-c-alisg.tiktokv.com/aweme/v1/aweme/detail/"),params:{aweme_id:itemId,aid:"1988",app_name:"tiktok_web",device_platform:"webapp",version_code:"230400"},headers:webHeaders},
    {name:"tiktokv-aweme-detail-app-us",url:new URL("https://api16-normal-c-useast1a.tiktokv.com/aweme/v1/aweme/detail/"),params:{aweme_id:itemId,aid:"1988",app_name:"musical_ly",device_platform:"android",version_code:"350202",channel:"googleplay",os_version:"14",device_type:"Pixel 7"},headers:appHeaders},
    {name:"tiktokv-aweme-detail-app-alisg",url:new URL("https://api16-normal-c-alisg.tiktokv.com/aweme/v1/aweme/detail/"),params:{aweme_id:itemId,aid:"1988",app_name:"musical_ly",device_platform:"android",version_code:"350202",channel:"googleplay",os_version:"14",device_type:"Pixel 7"},headers:appHeaders}
  ];
  let lastDiagnostic="";
  for(let index=0;index<variants.length;index++){
    const variant=variants[index];
    for(const [key,value] of Object.entries(variant.params))variant.url.searchParams.set(key,value);
    const perAttempt=Math.max(2500,Math.floor(timeoutMs/variants.length));
    let response,payload;
    try{
      response=await fetch(variant.url.href,{headers:variant.headers||webHeaders,signal:AbortSignal.timeout(perAttempt),cache:"no-store"});
      payload=await response.json().catch(()=>null);
    }catch(error){
      lastDiagnostic=variant.name+": "+String(error?.message||error).slice(0,100);
      continue;
    }
    const root=payload?.data&&typeof payload.data==="object"?payload.data:payload;
    const list=Array.isArray(root?.itemList)?root.itemList:Array.isArray(root?.item_list)?root.item_list:Array.isArray(root?.items)?root.items:Array.isArray(root?.aweme_list)?root.aweme_list:[];
    const item=payload?.itemInfo?.itemStruct||payload?.item_info?.item_struct||root?.itemInfo?.itemStruct||root?.item_info?.item_struct||root?.itemStruct||root?.item_struct||root?.aweme_detail||root?.awemeDetail||root?.item||list.find(entry=>entry&&typeof entry==="object")||null;
    const imagePost=item?.imagePost||item?.image_post||item?.photoPost||item?.photo_post||item?.images||item?.imageList||null;
    const sourceImages=Array.isArray(imagePost)?imagePost:Array.isArray(imagePost?.images)?imagePost.images:Array.isArray(imagePost?.imageList)?imagePost.imageList:Array.isArray(imagePost?.image_list)?imagePost.image_list:Array.isArray(item?.image_post_info?.images)?item.image_post_info.images:Array.isArray(item?.imagePostInfo?.images)?item.imagePostInfo.images:Array.isArray(item?.image_post_info?.display_images)?item.image_post_info.display_images:Array.isArray(item?.imagePostInfo?.displayImages)?item.imagePostInfo.displayImages:Array.isArray(imagePost?.image_post_info?.images)?imagePost.image_post_info.images:[];
    if(response.ok&&item&&sourceImages.length){
      const seen=new Set(),images=[];
      for(const entry of sourceImages.slice(0,35)){
        const candidates=[
          ...collectTikTokUrlValues(entry?.imageURL||entry?.imageUrl||entry?.displayImage||entry?.display_image||entry?.originImage||entry?.origin_image||entry?.urlList||entry),
          ...collectTikTokUrlValues(entry?.thumbnail)
        ];
        for(const candidate of candidates){
          const safe=safePublicMediaUrl(decodeTikTokPageValue(candidate));
          if(!safe||seen.has(safe.href))continue;
          seen.add(safe.href);
          images.push({url:safe.href,type:"image",ext:imageExtensionFromUrl(safe.href)||"jpg",source:"TikTok "+variant.name});
          break;
        }
      }
      if(images.length)return {title:String(item.desc||item.description||"TikTok Photo Mode").slice(0,240),author:String(item.author?.nickname||item.author?.uniqueId||"").slice(0,100),images,source:variant.name};
      lastDiagnostic=variant.name+": imagePost tidak berisi URL foto publik yang aman.";
      continue;
    }
    const statusCode=payload?.statusCode??payload?.status_code??"unknown";
    const statusMessage=String(payload?.statusMsg||payload?.status_msg||payload?.message||payload?.error||"").slice(0,90);
    const keys=Object.keys(payload||{}).slice(0,9).join(",");
    const itemKeys=Object.keys(item||{}).slice(0,10).join(",");
    lastDiagnostic=variant.name+" HTTP "+response.status+" status "+statusCode+(statusMessage?" "+statusMessage:"")+" keys="+keys+(itemKeys?" item="+itemKeys:"");
  }
  throw new Error("TikTok tidak mengembalikan galeri foto publik. "+lastDiagnostic.slice(0,170));
}
function extractTikTokPhotoProxyImages(text){
  const normalized=decodeTikTokPageValue(String(text||"")).replace(/&amp;/gi,"&").replace(/\\u0026/gi,"&").replace(/\\u003d/gi,"=").replace(/\\\//g,"/");
  const urls=[...normalized.matchAll(/https?:\/\/[^\s"'<>\\)]+/g)].map(match=>match[0].replace(/[),.;\]}]+$/g,""));
  const seen=new Set(),images=[];
  for(const raw of urls){
    const safe=safePublicMediaUrl(raw);if(!safe||seen.has(safe.href))continue;
    if(!/(?:tiktokcdn|byteoversea|ibytedtos|muscdn|tiktokv)/i.test(safe.hostname))continue;
    const ext=imageExtensionFromUrl(safe.href);
    if(!SOCIAL_IMAGE_EXTENSIONS.has(ext)&&!/photomode-image/i.test(safe.pathname))continue;
    seen.add(safe.href);
    images.push({url:safe.href,type:"image",ext:ext||"jpg",source:"TikTok official embed proxy"});
    if(images.length>=35)break;
  }
  return images;
}
async function fetchTikTokPhotoEmbedProxy(canonicalUrl,timeoutMs=22000){
  const itemId=extractTikTokItemId(canonicalUrl);
  if(!itemId)throw new Error("ID Photo Mode tidak tersedia untuk jalur proxy.");
  const target="https://www.tiktok.com/embed/v2/"+itemId;
  const encoded=encodeURIComponent(target);
  const headers={"accept":"text/plain, text/markdown, */*","user-agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36"};
  const readerHttps="https://r.jina.ai/https://www.tiktok.com/embed/v2/"+itemId;
  const readerHttp="https://r.jina.ai/http://www.tiktok.com/embed/v2/"+itemId;
  const corsDevReader="https://proxy.cors.dev/"+readerHttps;
  const corsToolsReader="https://cors.tools/read?url="+encodeURIComponent(target)+"&render=true&format=markdown";
  const jina=[
    // The direct HTTPS Jina embed reader has returned valid Photo Mode image URLs
    // in production diagnostics. Try it first so slower relays cannot consume
    // the shared deadline before the known-good path is reached.
    {name:"Jina Reader Markdown HTTPS",url:readerHttps,headers,timeoutMs:5000},
    // Keep independent public relays as bounded fallbacks when direct Jina is
    // rate-limited from a particular Worker egress region.
    {name:"cors.dev → Jina Reader Markdown HTTPS",url:corsDevReader,headers,timeoutMs:5500},
    {name:"cors.tools Rendered TikTok Embed Markdown",url:corsToolsReader,headers,timeoutMs:5500},
    {name:"AllOrigins → Jina Reader Markdown HTTPS",url:"https://api.allorigins.win/raw?url="+encodeURIComponent(readerHttps),headers,timeoutMs:4500},
    {name:"Jina Reader Markdown HTTP",url:readerHttp,headers,timeoutMs:3000},
    {name:"AllOrigins → Jina Reader Markdown HTTP",url:"https://api.allorigins.win/raw?url="+encodeURIComponent(readerHttp),headers,timeoutMs:2000}
  ];
  const fallbacks=[
    {name:"AllOrigins",url:"https://api.allorigins.win/raw?url="+encoded,headers:{accept:"text/html,*/*"}},
    {name:"CodeTabs",url:"https://api.codetabs.com/v1/proxy?quest="+encoded,headers:{accept:"text/html,*/*"}},
    {name:"CorsProxy",url:"https://corsproxy.io/?url="+encoded,headers:{accept:"text/html,*/*"}}
  ];
  const deadline=Date.now()+Math.max(5000,timeoutMs);
  const readEndpoint=async endpoint=>{
    const remaining=deadline-Date.now();
    if(remaining<=0)throw new Error("Batas waktu provider habis.");
    const response=await fetch(endpoint.url,{headers:endpoint.headers,redirect:"follow",cache:"no-store",signal:AbortSignal.timeout(Math.min(remaining,Number(endpoint.timeoutMs)||9000))});
    if(!response.ok){await response.body?.cancel().catch(()=>{});throw new Error(endpoint.name+" HTTP "+response.status);}
    const body=(await response.text()).slice(0,5000000);
    const parsed=extractSocialImageCandidates(body,target,"tiktok").filter(item=>{try{return /photomode/i.test(new URL(item.url).pathname)}catch{return false}});
    const discovered=extractTikTokPhotoProxyImages(body);
    const seen=new Set(),images=[];
    for(const item of [...parsed,...discovered]){
      const safe=safePublicMediaUrl(item.url);if(!safe||seen.has(safe.href))continue;
      seen.add(safe.href);images.push({...item,url:safe.href,type:"image"});
      if(images.length>=35)break;
    }
    if(!images.length)throw new Error(endpoint.name+" tidak menemukan URL galeri Photo Mode.");
    return {title:"TikTok Photo Mode",images,source:endpoint.name};
  };
  const errors=[];
  // The direct Jina HTTPS reader is attempted first, followed by independent relays.
  for(const endpoint of jina){
    try{return await readEndpoint(endpoint)}
    catch(error){
      // Do not hammer a rate-limited reader with immediate duplicate requests.
      // Move to the next independent relay instead.
      errors.push(String(error?.message||error).slice(0,110));
    }
  }
  const remaining=deadline-Date.now();
  if(remaining>500){
    const attempts=fallbacks.map(readEndpoint);
    try{return await Promise.any(attempts)}
    catch(error){
      const details=Array.isArray(error?.errors)?error.errors.map(item=>String(item?.message||item).slice(0,90)).join(" | "):String(error?.message||error);
      errors.push(details);
    }
  }
  throw new Error("Galeri foto TikTok belum bisa diambil dari provider publik. "+errors.join(" | ").slice(0,260));
}
async function tikTokItemDetailFallback(rawUrl,requestUrl,timeoutMs=8000){
  const videoId=extractTikTokItemId(rawUrl);
  if(!videoId)throw new Error("ID video belum tersedia untuk endpoint metadata TikTok.");
  const endpoint=new URL("https://www.tiktok.com/api/item/detail/");
  endpoint.searchParams.set("itemId",videoId);
  endpoint.searchParams.set("aid","1988");
  endpoint.searchParams.set("app_name","tiktok_web");
  endpoint.searchParams.set("device_platform","web_pc");
  const response=await fetch(endpoint.href,{headers:{accept:"application/json,text/plain,*/*","accept-language":"en-US,en;q=0.9","user-agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",referer:"https://www.tiktok.com/video/"+videoId},signal:AbortSignal.timeout(timeoutMs),cache:"no-store"});
  const payload=await response.json().catch(()=>null);
  const item=payload?.itemInfo?.itemStruct||payload?.item_info?.item_struct||payload?.itemStruct||payload?.item||null;
  const statusCode=Number(payload?.statusCode??payload?.status_code??0);
  if(!response.ok||!item?.video||statusCode!==0)throw new Error("TikTok item detail HTTP "+response.status+" (status "+(Number.isFinite(statusCode)?statusCode:"unknown")+") tanpa metadata video publik.");
  const html='<script id="SIGI_STATE" type="application/json">'+JSON.stringify(payload)+'</script>';
  return extractTikTokPublicPageInfo(html,rawUrl,rawUrl,requestUrl);
}
async function tikTokNativePageFallback(rawUrl,requestUrl,timeoutMs=9000){
  let apiError="";
  try{return await tikTokItemDetailFallback(rawUrl,requestUrl,Math.min(timeoutMs,8000))}
  catch(error){apiError=String(error?.message||error).slice(0,180)}
  try{
    const page=await fetchSocialPostHtml(rawUrl,timeoutMs);
    const canonical=extractTikTokCanonicalUrl(page.html,page.url)||page.url;
    const info=extractTikTokPublicPageInfo(page.html,canonical,rawUrl,requestUrl);
    info.fallbackDiagnostic=apiError||null;
    return info;
  }catch(error){
    throw new Error("Item detail: "+(apiError||"tidak tersedia")+"; public page: "+String(error?.message||error).slice(0,180));
  }
}
function decodeFacebookReaderValue(value){
  return String(value||"").replace(/\\([_?&#=])/g,"$1").replace(/\\\//g,"/").replace(/&amp;/gi,"&").replace(/&quot;/gi,'"').trim();
}
function canonicalFacebookPostUrl(rawUrl){
  let u;try{u=new URL(rawUrl)}catch{return rawUrl}
  if(platformIdForUrl(u.href)!=="facebook")return u.href;
  if(u.pathname==="/story.php"){
    const story=u.searchParams.get("story_fbid")||u.searchParams.get("fbid");
    const owner=u.searchParams.get("id");
    if(story&&owner)return "https://www.facebook.com/permalink.php?story_fbid="+encodeURIComponent(story)+"&id="+encodeURIComponent(owner);
  }
  const group=u.pathname.match(/^\/groups\/(\d+)\/(?:permalink|posts)\/(\d+)\/?/i);
  if(group)return "https://www.facebook.com/groups/"+group[1]+"/posts/"+group[2]+"/";
  u.hash="";
  return u.href;
}
function facebookMobilePageUrl(rawUrl){
  const parsed=safePublicMediaUrl(rawUrl);
  if(!parsed||platformIdForUrl(parsed.href)!=="facebook")return rawUrl;
  if(parsed.hostname==="www.facebook.com"||parsed.hostname==="facebook.com")parsed.hostname="m.facebook.com";
  return parsed.href;
}
function extractFacebookEmbeddedMediaCandidates(html,pageUrl){
  const source=String(html||"").replace(/\\u0026/gi,"&").replace(/\\u003d/gi,"=").replace(/\\u003a/gi,":").replace(/\\\//g,"/");
  const output=[],seen=new Set();
  const add=(raw,height=0,label="Facebook video")=>{
    const value=decodeFacebookReaderValue(raw);
    let safe;try{safe=safePublicMediaUrl(new URL(value,pageUrl).href)}catch{return}
    if(!safe||seen.has(safe.href))return;
    const ext=(safe.pathname.match(/\.(mp4|m4v|webm)(?:$)/i)||[])[1]?.toLowerCase()||"mp4";
    seen.add(safe.href);
    output.push({url:safe.href,type:"video",kind:"video",mode:"video",ext,mimeType:ext==="webm"?"video/webm":"video/mp4",height:Number(height)||0,label});
  };
  const videoKeys=new Set(["playable_url","playable_url_quality_hd","playable_url_quality_sd","browser_native_hd_url","browser_native_sd_url","hd_src","sd_src","progressive_url","video_src","video_url","videourl","playurl","play_addr","playaddr","download_addr","downloadaddr"]);
  const walk=(value,depth=0)=>{
    if(depth>12||!value||typeof value!=="object")return;
    if(Array.isArray(value)){for(const item of value.slice(0,100))walk(item,depth+1);return}
    const height=Number(value.height||value.video_height||value.videoHeight)||0;
    for(const [key,item] of Object.entries(value)){
      if(typeof item==="string"&&videoKeys.has(key.toLowerCase())&&/^https?:\/\//i.test(decodeFacebookReaderValue(item)))add(item,height,key.toLowerCase().includes("hd")?"Facebook HD video":"Facebook video");
      else if(item&&typeof item==="object")walk(item,depth+1);
    }
  };
  for(const match of source.matchAll(/<(?:script)\b[^>]*>([\s\S]*?)<\/script>/gi)){
    const body=String(match[1]||"").trim();if(!body||body.length>3000000)continue;
    let parsed=null;try{parsed=JSON.parse(body)}catch{
      const first=body.indexOf("{"),last=body.lastIndexOf("}");
      if(first>=0&&last>first)try{parsed=JSON.parse(body.slice(first,last+1))}catch{}
    }
    if(parsed)walk(parsed);
    for(const entry of body.matchAll(/"(?:playable_url|playable_url_quality_hd|playable_url_quality_sd|browser_native_hd_url|browser_native_sd_url|hd_src|sd_src|progressive_url|video_src|video_url|videoUrl|playUrl|play_addr|download_addr)"\s*:\s*"((?:\\.|[^"\\])+)"/gi))add(entry[1]);
  }
  return output.slice(0,16);
}

async function fetchFacebookPublicReader(rawUrl,timeoutMs=9000){
  const parsed=safePublicMediaUrl(rawUrl);
  if(!parsed||platformIdForUrl(parsed.href)!=="facebook")throw new Error("Tautan Facebook publik tidak valid.");
  const mobileUrl=facebookMobilePageUrl(parsed.href);
  const candidates=[mobileUrl,canonicalFacebookPostUrl(parsed.href)].filter((value,index,array)=>array.indexOf(value)===index);
  const errors=[];let sawLogin=false;
  for(const candidate of candidates){
    try{
      const page=await fetchSocialPostHtml(candidate,timeoutMs);
      const finalSafe=safePublicMediaUrl(page.url||candidate);
      const finalUrl=finalSafe?.href||candidate;
      const html=String(page.html||"").slice(0,5000000);
      const titleMatch=html.match(/<meta\b[^>]*property=["']og:title["'][^>]*content=["']([^"']{1,300})["']/i)||html.match(/<title[^>]*>([^<]{1,300})<\/title>/i);
      const title=String(titleMatch?.[1]||"Facebook media").replace(/&amp;/gi,"&").replace(/\s+/g," ").trim().slice(0,300);
      const images=extractSocialImageCandidates(html,finalUrl,"facebook");
      const media=[...extractGenericPublicMediaCandidates(html,finalUrl),...extractFacebookEmbeddedMediaCandidates(html,finalUrl)].filter(item=>item.mode==="video"||item.type==="video");
      const loginRedirect=/\/login(?:\.php)?(?:[/?#]|$)/i.test(new URL(finalUrl).pathname);
      const hasPostContent=!!(images.length||media.length||/<meta\b[^>]*(?:og:title|og:video|og:image)/i.test(html)||/Shared with Public|All reactions:|comments?/i.test(html));
      const loginPage=loginRedirect||(/Log into Facebook|Email or mobile number|Log in to Facebook/i.test(html)&&!hasPostContent);
      if(loginPage&&!hasPostContent)throw new Error("facebook_login_required");
      return {body:html,html,finalUrl,hasPostContent,images,media,title,source:"Facebook mobile public page"};
    }catch(error){
      const message=String(error?.message||error);
      if(message==="facebook_login_required"){sawLogin=true;continue;}
      errors.push(message.slice(0,120));
    }
  }
  // Last resort: a text reader can sometimes expose public posts when Facebook's
  // own mobile page is temporarily unavailable to the Worker.
  try{
    const readerUrl="https://r.jina.ai/http://"+parsed.hostname+parsed.pathname+parsed.search;
    const response=await fetch(readerUrl,{
      headers:{accept:"text/plain","user-agent":"Mozilla/5.0 (compatible; ARYANZZ Public Link Resolver/1.0)"},
      signal:AbortSignal.timeout(timeoutMs),cache:"no-store"
    });
    if(!response.ok)throw new Error("Facebook public reader HTTP "+response.status+".");
    const body=(await response.text()).slice(0,1500000);
    const finalMatch=body.match(/^Final URL:\s*(https?:\/\/[^\s]+)/mi);
    const finalUrl=finalMatch?decodeFacebookReaderValue(finalMatch[1]):null;
    const hasPostContent=/Markdown Content:\s*[\s\S]*?(?:##\s*\[|Shared with Public|All reactions:|comments?)/i.test(body);
    const loginRedirect=!!finalUrl&&/\/login(?:\.php)?(?:[/?#]|$)/i.test(finalUrl);
    if((loginRedirect||(/Log into Facebook|Email or mobile number/i.test(body)&&!hasPostContent))&&!hasPostContent)throw new Error("facebook_login_required");
    return {body,finalUrl,hasPostContent,images:[],media:[],title:(body.match(/^Title:\s*(.{1,300}?)(?:\s*\|\s*Facebook)?$/mi)||[])[1]||"Facebook media",source:"Facebook text reader"};
  }catch(error){
    if(String(error?.message||error)==="facebook_login_required")sawLogin=true;
    else errors.push(String(error?.message||error).slice(0,120));
  }
  if(sawLogin)throw new Error("facebook_login_required");
  throw new Error(errors.join(" | ")||"Facebook public page unavailable.");
}
async function resolveFacebookShareLink(rawUrl,timeoutMs=10000){
  const parsed=safePublicMediaUrl(rawUrl);
  if(!parsed||platformIdForUrl(parsed.href)!=="facebook")return rawUrl;
  // Keep short share URLs intact for the primary provider. The public-reader
  // fallback resolves them once, avoiding two sequential requests on weak networks.
  return canonicalFacebookPostUrl(parsed.href);
}
async function facebookPublicReaderMediaInfo(rawUrl,requestUrl,timeoutMs=9000){
  let page;
  try{page=await fetchFacebookPublicReader(rawUrl,timeoutMs)}
  catch(error){
    const detail=String(error?.message||error);
    const login=detail==="facebook_login_required";
    const accessLimited=/HTTP\s*(?:400|403|406|429)|rate.?limit|temporarily blocked/i.test(detail);
    const message=login
      ?"Facebook meminta login untuk membaca postingan ini. ARYANZZ hanya memproses postingan yang memang dapat diakses publik tanpa login."
      :accessLimited
        ?"Facebook sedang membatasi pembacaan otomatis dari server ARYANZZ. Pastikan postingan benar-benar publik dan dapat dibuka tanpa login. Jika Facebook tidak menyediakan stream video publik, file MP4 tidak dapat diambil."
        :"Facebook belum dapat dibaca melalui jalur metadata publik. Pastikan tautan benar dan coba lagi saat layanan Facebook stabil.";
    return json({
      ok:false,error:message,
      errorType:login?"login_required":accessLimited?"public_access_limited":"public_reader_unavailable",
      providerName:"Facebook mobile/public reader fallback",provider:"Facebook public page",
      fallbackTried:true,diagnostics:{detail:detail.slice(0,180)}
    },login?403:502);
  }
  const body=String(page.body||"");
  const titleMatch=body.match(/^Title:\s*(.{1,300}?)(?:\s*\|\s*Facebook)?$/mi);
  const title=String(page.title||titleMatch?.[1]||"Facebook media").replace(/\s+/g," ").trim().slice(0,300);
  const candidates=[],seen=new Set();
  const add=(value,declared={})=>{
    const decoded=decodeFacebookReaderValue(String(typeof value==="string"?value:declared.url||"").replace(/[),\]]+$/,""));
    const safe=safePublicMediaUrl(decoded);
    if(!safe||seen.has(safe.href))return;
    const ext=String(declared.ext||declared.extension||(safe.pathname.match(/\.(mp4|m4v|webm)$/i)||[])[1]||"").replace(/^\./,"").toLowerCase();
    const mime=String(declared.mimeType||declared.mime_type||"").split(";")[0].toLowerCase();
    if(!mime.startsWith("video/")&&!["mp4","m4v","webm"].includes(ext)&&!/\.(?:mp4|m4v|webm)(?:[?#]|$)/i.test(safe.href))return;
    seen.add(safe.href);
    candidates.push({type:"video",kind:"video",mode:"video",label:declared.label||"Video Facebook",url:safe.href,ext:ext||"mp4",mimeType:mime||"video/"+(ext||"mp4"),height:Number(declared.height)||0});
  };
  for(const item of Array.isArray(page.media)?page.media:[])add(item.url,item);
  for(const match of body.matchAll(/https?:\/\/[^\s"'<>()[\]]{8,3000}\.(?:mp4|m4v|webm)(?:\?[^\s"'<>()[\]]*)?/gi))add(match[0]);
  for(const match of body.matchAll(/(?:video|media)\s*(?:url|src)\s*[:=]\s*["']?(https?:\/\/[^\s"'<>]{8,3000})/gi))add(match[1]);
  const canonicalUrl=page.finalUrl?canonicalFacebookPostUrl(page.finalUrl):canonicalFacebookPostUrl(rawUrl);
  const normalized=freeProviderMediaInfo({normalized:{title,thumbnail:page.images?.[0]?.url||null,media:candidates}},canonicalUrl,requestUrl);
  if(normalized)return json({...normalized,providerName:"Facebook mobile/public-page fallback",provider:"Facebook public page · direct media metadata",extractor:"Facebook mobile page",fallbackUsed:true,canonicalUrl,diagnostics:{source:page.source||"Facebook public page",imagesFound:Number(page.images?.length)||0}});
  const imageCount=Number(page.images?.length)||0;
  return json({
    ok:false,platform:"facebook",title,canonicalUrl,
    error:imageCount
      ?"Postingan Facebook ini terbaca sebagai postingan bergambar, bukan video yang menyediakan stream MP4 langsung. Gunakan mode gambar untuk mengambil foto yang tersedia."
      :"Postingan Facebook dapat dibaca, tetapi halaman publik tidak mengekspos URL stream video langsung. Pastikan tautan menuju video/Reels publik, bukan postingan teks atau konten yang memerlukan login.",
    errorType:imageCount?"image_only_post":"no_public_video_stream",
    providerName:"Facebook mobile/public-page fallback",provider:"Facebook public page",fallbackTried:true,directDownloadAvailable:false,
    diagnostics:{source:page.source||"Facebook public page",imagesFound:imageCount}
  },502);
}
// Resolve only the official short-link redirect metadata. A canonical post
// URL is not evidence of download eligibility or accessible audio/video.
async function resolveTikTokShortLinkHead(rawUrl,timeoutMs=1800){
  let current=safePublicMediaUrl(rawUrl);
  if(!current||current.protocol!=="https:"||!/^(?:vt|vm)\.tiktok\.com$/i.test(current.hostname))throw new Error("Bukan tautan pendek TikTok.");
  const signal=AbortSignal.timeout(Math.max(100,Math.min(2200,Number(timeoutMs)||1800)));
  for(let hop=0;hop<3;hop++){
    const response=await fetch(current.href,{method:"HEAD",redirect:"manual",signal,cache:"no-store",headers:{accept:"text/html","user-agent":"Mozilla/5.0 (compatible; ARYANZZ/1.0)"}});
    if(![301,302,303,307,308].includes(response.status))break;
    const location=response.headers.get("location");
    if(!location)break;
    let target;try{target=safePublicMediaUrl(new URL(location,current.href).href)}catch{break}
    if(!target||target.protocol!=="https:"||target.username||target.password||target.port)break;
    const host=target.hostname.toLowerCase();
    // Canonical video/photo redirect is metadata; never request the media.
    if(host==="www.tiktok.com"&&/^\/(?:@[^/]+\/)?(?:video|photo)\/\d{8,24}\/?$/i.test(target.pathname)){
      target.search="";target.hash="";
      return target.href;
    }
    if(!/^(?:vt|vm)\.tiktok\.com$/.test(host))break;
    current=target;
  }
  throw new Error("Redirect resmi belum mencapai URL postingan.");
}
async function resolveTikTokShortLinkViaReader(rawUrl,timeoutMs=4500){
  const input=safePublicMediaUrl(rawUrl);
  if(!input||!/^(?:vt|vm)\.tiktok\.com$/i.test(input.hostname))throw new Error("Bukan tautan pendek TikTok.");
  const readerUrl="https://r.jina.ai/http://"+input.host+input.pathname+input.search;
  const response=await fetch(readerUrl,{headers:{accept:"text/plain, text/markdown;q=0.9","user-agent":"Mozilla/5.0 (compatible; ARYANZZ/1.0; +https://aryanzz-donwloader.aryanz.workers.dev)"},signal:AbortSignal.timeout(timeoutMs),cache:"no-store"});
  const text=await response.text();
  if(!response.ok)throw new Error("TikTok redirect reader HTTP "+response.status);
  const sourceMatch=text.match(/^\s*URL Source:\s*(https:\/\/[^\s]+)/im);
  const candidates=[];
  if(sourceMatch?.[1])candidates.push(sourceMatch[1].replace(/&amp;/g,"&"));
  const extracted=extractTikTokCanonicalUrl(text,sourceMatch?.[1]||rawUrl);
  if(extracted)candidates.unshift(extracted);
  for(const candidate of candidates){
    const target=safePublicMediaUrl(candidate);
    if(!target||platformIdForUrl(target.href)!=="tiktok")continue;
    if(/^(?:vt|vm)\.tiktok\.com$/i.test(target.hostname))continue;
    if(!extractTikTokVideoId(target.href)&&!/^\/(?:@[^/]+\/)?photo\/\d{8,}/i.test(target.pathname))continue;
    target.search="";target.hash="";
    return target.href;
  }
  throw new Error("Reader tidak menemukan URL postingan TikTok canonical.");
}
function threadsCanonicalPostUrl(page,sharedUrl){
  // Extract a specific Threads post URL. Never mistake a login page, profile,
  // unrelated recommended post, or a share-wrapper URL for a playable post.
  const candidates=[String(page?.url||"")],html=String(page?.html||"");
  const decode=value=>String(value||"").replace(/&amp;/gi,"&").replace(/\\u002f/gi,"/").replace(/\\u0026/gi,"&").replace(/\\\//g,"/").replace(/&quot;/gi,'"');
  for(const tag of html.match(/<(?:meta|link)\b[^>]*>/gi)||[]){
    const attrs={};
    for(const match of tag.matchAll(/([A-Za-z_:][-A-Za-z0-9_:]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g))attrs[match[1].toLowerCase()]=match[2]??match[3]??"";
    const kind=String(attrs.property||attrs.name||attrs.rel||"").toLowerCase();
    if(["canonical","og:url","twitter:url","al:ios:url"].includes(kind))candidates.push(attrs.href||attrs.content||"");
  }
  // Do not infer the destination from unrelated recommended links in the HTML.
  // Only redirects and explicit canonical/og:url metadata identify the post.
  for(const raw of candidates){
    let url;
    try{url=new URL(decode(raw),sharedUrl)}catch{continue}
    if(platformForHost(url.hostname)?.id!=="threads"||!/^\/@[^/]+\/post\/[A-Za-z0-9_-]{6,40}\/?$/i.test(url.pathname))continue;
    url.protocol="https:";url.hostname="www.threads.com";url.search="";url.hash="";
    return url.href;
  }
  return null;
}

async function resolveSocialShortLink(rawUrl,key,timeoutMs=11000){
  const canonical=canonicalSocialPostUrl(rawUrl,key);
  if(key==="facebook")return resolveFacebookShareLink(canonical,timeoutMs);
  // /share/ is a wrapper. Only use post URLs proven by an official redirect,
  // canonical metadata or post URL embedded in the SAME public Threads page.
  if(key==="threads"){
    let shared;try{shared=new URL(canonical)}catch{return canonical}
    const match=shared.pathname.match(/^\/share\/([A-Za-z0-9_-]{4,64})\/?$/i);
    if(match){
      const code=match[1];
      const alternatives=[shared.href,"https://www.threads.com/share/"+encodeURIComponent(code),"https://www.threads.net/share/"+encodeURIComponent(code)];
      const unique=[...new Set(alternatives)];
      const results=await Promise.allSettled(unique.slice(0,3).map(async candidate=>{
        const page=await fetchSocialPostHtml(candidate,Math.min(timeoutMs,11000));
        return threadsCanonicalPostUrl(page,shared.href);
      }));
      for(const result of results){
        if(result.status==="fulfilled"&&result.value)return result.value;
      }
      return canonical;
    }
  }
  let input;try{input=new URL(canonical)}catch{return canonical}
  const host=input.hostname.toLowerCase();
  const shortLink=(key==="tiktok"&&/^(?:vt|vm)\.tiktok\.com$/.test(host))
    ||(key==="instagram"&&host==="instagr.am")
    ||(key==="pinterest"&&host==="pin.it");
  if(!shortLink)return canonical;
  if(key==="tiktok"){
    // The ordinary HEAD redirect often identifies the post immediately. It
    // avoids an unnecessary HTML/reader request and does not access media.
    const started=Date.now();
    try{return await resolveTikTokShortLinkHead(canonical,Math.min(1800,Math.max(100,timeoutMs/3)));}
    catch{}
    const remaining=Math.max(100,timeoutMs-(Date.now()-started));
    const direct=async()=>{
      const page=await fetchSocialPostHtml(canonical,remaining);
      const target=extractTikTokCanonicalUrl(page.html,page.url)||canonicalSocialPostUrl(page.url,key);
      const parsed=safePublicMediaUrl(target);
      if(!parsed||platformIdForUrl(parsed.href)!=="tiktok"||/^(?:vt|vm)\.tiktok\.com$/i.test(parsed.hostname))throw new Error("Redirect TikTok belum mencapai halaman postingan.");
      if(!extractTikTokVideoId(parsed.href)&&!/^\/(?:@[^/]+\/)?photo\/\d{8,}/i.test(parsed.pathname))throw new Error("Halaman TikTok tidak memuat ID postingan.");
      parsed.search="";parsed.hash="";
      return parsed.href;
    };
    try{
      return await Promise.any([direct(),resolveTikTokShortLinkViaReader(canonical,Math.min(remaining,5200))]);
    }catch{return canonical;}
  }
  try{
    const page=await fetchSocialPostHtml(canonical,timeoutMs);
    const finalUrl=canonicalSocialPostUrl(page.url,key);
    if(platformIdForUrl(finalUrl)===key)return finalUrl;
  }catch{}
  return canonical;
}
function normalizeTikTokFallbackPayload(data,rawUrl,requestUrl,providerName){
  const media=[],seen=new Set();
  const imageExts=new Set(["jpg","jpeg","png","gif","webp","avif","bmp"]);
  const videoExts=new Set(["mp4","m4v","mov","webm","mkv","3gp"]);
  const audioExts=new Set(["mp3","m4a","aac","opus","ogg","wav","flac"]);
  const add=(url,label,type,ext,mimeType,height=0,descriptor={})=>{
    if(typeof url!=="string"||!url.trim()||seen.has(url))return;
    const safe=safePublicMediaUrl(url);if(!safe)return;
    const mime=String(mimeType||descriptor?.mime_type||descriptor?.mime||descriptor?.content_type||descriptor?.contentType||"").split(";")[0].trim().toLowerCase();
    const pathExt=(safe.pathname.match(/\.([a-z0-9]{2,5})$/i)?.[1]||"").toLowerCase();
    const declaredExt=String(ext||descriptor?.ext||descriptor?.extension||"").replace(/^\./,"").toLowerCase();
    const actualExt=pathExt||declaredExt;
    const descriptorType=String([type,descriptor?.type,descriptor?.kind,descriptor?.media_type,descriptor?.label].filter(Boolean).join(" ")).toLowerCase();
    const image=/image|photo|picture|thumbnail|cover/.test(descriptorType)||mime.startsWith("image/")||imageExts.has(actualExt);
    if(image)return;
    const audio=type==="audio"||mime.startsWith("audio/")||audioExts.has(actualExt)||/\baudio\b/.test(descriptorType);
    const video=type==="video"||mime.startsWith("video/")||videoExts.has(actualExt)||/\bvideo\b/.test(descriptorType);
    if(!audio&&!video)return;
    const finalExt=audio?(audioExts.has(actualExt)?actualExt:(ext||"mp3")):(videoExts.has(actualExt)?actualExt:(ext||"mp4"));
    const identity=safe.href+"|"+(audio?"audio":"video");if(seen.has(identity))return;seen.add(identity);
    media.push({type:audio?"audio":"video",kind:audio?"audio":"video",label:String(label||type||finalExt).slice(0,100),url:safe.href,ext:finalExt,mimeType:mime||(audio?"audio/mpeg":"video/mp4"),height:Number(height)||0});
  };
  const downloads=Array.isArray(data?.downloads)?data.downloads:[];
  const mediaGroups=Array.isArray(data?.media)?data.media:[];
  for(const group of mediaGroups){
    const groupType=String(group?.type||group?.kind||group?.media_type||"").toLowerCase();
    for(const variant of (Array.isArray(group?.variants)?group.variants:[])){
      const variantType=String(variant?.type||variant?.kind||variant?.media_type||groupType).toLowerCase();
      const mime=String(variant?.mime_type||variant?.mime||variant?.content_type||variant?.contentType||"").toLowerCase();
      const ext=String(variant?.ext||variant?.extension||variant?.container||"").toLowerCase();
      if(/image|photo|picture/.test(groupType+" "+variantType)||mime.startsWith("image/")||imageExts.has(ext))continue;
      const audio=groupType==="audio"||variantType==="audio"||mime.startsWith("audio/")||audioExts.has(ext)||ext==="mp3";
      const video=groupType==="video"||variantType==="video"||mime.startsWith("video/")||videoExts.has(ext)||(!audio&&!/image|photo|picture/.test(groupType+" "+variantType));
      if(!audio&&!video)continue;
      const quality=String(variant?.quality||variant?.label||variant?.container||"MP4");
      add(variant?.url||variant?.download_url||variant?.downloadUrl,quality,audio?"audio":"video",ext||(audio?"mp3":"mp4"),mime||(audio?"audio/mpeg":"video/mp4"),Number(variant?.height)||Number(quality.match(/(144|180|240|360|480|540|576|720|900|960|1080|1440|2160)p?/i)?.[1]||0),variant);
    }
  }
  for(const item of downloads){
    const type=String(item?.type||item?.kind||item?.media_type||"").toLowerCase();
    const mime=String(item?.mime_type||item?.mime||item?.content_type||item?.contentType||"").toLowerCase();
    const ext=String(item?.ext||item?.extension||item?.container||"").toLowerCase();
    if(/image|photo|picture/.test(type)||mime.startsWith("image/")||imageExts.has(ext))continue;
    const audio=ext==="mp3"||audioExts.has(ext)||mime.startsWith("audio/")||/mp3|audio/.test(type);
    const quality=String(item?.quality||item?.label||type||ext||"MP4");
    const height=Number(quality.match(/(144|180|240|360|480|540|576|720|900|960|1080|1440|2160)p?/i)?.[1]||0);
    add(item?.url||item?.download_url||item?.downloadUrl,quality,audio?"audio":"video",ext||(audio?"mp3":"mp4"),mime||(audio?"audio/mpeg":"video/mp4"),height,item);
  }
  add(data?.hdplay,"MP4 HD tanpa watermark","video","mp4","video/mp4");
  add(data?.play,"MP4 tanpa watermark","video","mp4","video/mp4");
  add(data?.wmplay,"MP4 dengan watermark","video","mp4","video/mp4");
  add(data?.download_url||data?.video_url||data?.videoUrl,"MP4 tanpa watermark","video","mp4","video/mp4");
  add(data?.author?.audio_url||data?.audio_url||data?.music_url||data?.music,"Audio MP3","audio","mp3","audio/mpeg");
  if(!media.some(item=>item.type==="video"))throw new Error(providerName+" tidak memberikan stream video MP4 yang valid.");
  const groupDurationMs=mediaGroups.find(group=>Number(group?.durationMs)>0)?.durationMs;
  const durationSeconds=Number(data.duration||data.author?.duration||(Number(groupDurationMs)>0?Number(groupDurationMs)/1000:0))||0;
  const normalized=freeProviderMediaInfo({normalized:{title:data.title||data.text||data.desc||"Video TikTok",thumbnail:data.thumbnail||data.cover||data.origin_cover,duration:durationSeconds,media}},rawUrl,requestUrl);
  if(!normalized)throw new Error("Stream "+providerName+" tidak lolos normalisasi media.");
  normalized.providerName=providerName+" fallback";
  normalized.provider=providerName+" public API";
  normalized.fallbackUsed=true;
  normalized.author=data.author?.nickname||data.author?.username||data.author?.unique_id||data.author||null;
  return normalized;
}
async function tikwmFallbackMediaInfo(rawUrl,requestUrl,alternateUrls=[],options={}){
  const fast=options.fast===true;
  const providerTimeout=fast?Math.max(1200,Math.min(5000,Number(options.timeoutMs)||4800)):9000;
  const urls=[...new Set([rawUrl,...alternateUrls].filter(value=>typeof value==="string"&&value.trim()))];
  const targets=fast?urls.slice(0,2):urls;
  const errors=[];
  const providersFor=targetUrl=>[
    {name:"DrummerDuck",run:async()=>{
      const endpoint=new URL("https://download-tktk-video.drummerduck.com/api/extract");
      endpoint.searchParams.set("url",targetUrl);
      const response=await fetch(endpoint.href,{headers:{accept:"application/json"},signal:AbortSignal.timeout(providerTimeout),cache:"no-store"});
      const payload=await response.json().catch(()=>null);
      if(!response.ok||payload?.ok!==true||!payload.data)throw new Error("DrummerDuck HTTP "+response.status+": "+String(payload?.error?.message||payload?.error||"no media data").slice(0,90));
      return payload.data;
    }},
    {name:"Seekubo",run:async()=>{
      const response=await fetch("https://tk.seekubo.com/api/v2/parse",{method:"POST",headers:{"content-type":"application/json",accept:"application/json"},body:JSON.stringify({url:targetUrl}),signal:AbortSignal.timeout(providerTimeout),cache:"no-store"});
      const payload=await response.json().catch(()=>null);
      if(!response.ok||!payload?.success||!payload.data)throw new Error("Seekubo HTTP "+response.status+": "+String(payload?.error?.message||payload?.error?.code||"no data").slice(0,90));
      return payload.data;
    }},
    {name:"TDownV4",run:async()=>{
      const endpoint=new URL("https://tdownv4.sl-bjs.workers.dev/");
      endpoint.searchParams.set("down",targetUrl);
      const response=await fetch(endpoint.href,{headers:{accept:"application/json"},signal:AbortSignal.timeout(providerTimeout),cache:"no-store"});
      const payload=await response.json().catch(()=>null);
      if(!response.ok||!payload||payload.content_type!=="video"||!payload.download_url)throw new Error("TDownV4 HTTP "+response.status+": "+String(payload?.error||"no video URL").slice(0,90));
      return payload;
    }},
    {name:"TikWM",run:()=>fetchTikwmData(targetUrl,providerTimeout)}
  ];
  const tasks=targets.flatMap(targetUrl=>providersFor(targetUrl)
    .filter(provider=>!options.verifiedAlternates||provider.name!=="DrummerDuck").map(provider=>({targetUrl,...provider})));
  if(fast){
    const attempts=tasks.map(task=>task.run().then(async value=>{
      const normalized=normalizeTikTokFallbackPayload(value,task.targetUrl,requestUrl,task.name);
      if(!normalized?.formats?.some(item=>item?.mode==="video"&&item?.downloadUrl))throw new Error(task.name+" tidak memberikan stream video.");
      if(options.verifiedAlternates){
        const candidates=normalized.formats.filter(i=>i.mode==="video"&&i.ext==="mp4"&&i.downloadUrl).slice(0,2);
        const audio=normalized.formats.find(i=>i.mode==="audio"&&i.downloadUrl);
        if(audio)candidates.push(audio);
        const checked=await Promise.all(candidates.map(async item=>{
          try{
            const probe=new URL(item.downloadUrl);
            if(probe.origin!==new URL(requestUrl).origin||probe.pathname!=="/api/social-file")return null;
            probe.searchParams.set("probe","1");
            const response=await socialMediaFile(new Request(probe.href));
            const proof=await response.json();
            return response.ok&&proof.valid===true&&proof.signature==="valid"&&
              (item.mode==="video"?proof.mimeType==="video/mp4":proof.mimeType?.startsWith("audio/"))
              ?{...item,verified:true,mimeType:proof.mimeType,ext:proof.extension||item.ext}:null;
          }catch{return null;}
        }));
        normalized.formats=checked.filter(Boolean);
        if(!normalized.formats.some(item=>item.mode==="video"))throw new Error(task.name+" tidak mengirim MP4 yang dapat dibaca.");
      }
      return normalized;
    }).catch(error=>{
      errors.push(task.name+" ("+new URL(task.targetUrl).hostname+"): "+String(error?.message||error).slice(0,100));
      throw error;
    }));
    try{return await Promise.any(attempts)}
    catch{throw new Error("Quick fallback: "+errors.slice(0,6).join("; ").slice(0,480)||"Semua provider TikTok alternatif tidak merespons.");}
  }
  const results=await Promise.allSettled(tasks.map(task=>task.run()));
  for(let i=0;i<results.length;i++){
    const result=results[i],task=tasks[i];
    if(result.status!=="fulfilled"){errors.push(task.name+" ("+new URL(task.targetUrl).hostname+"): "+String(result.reason?.message||result.reason).slice(0,95));continue;}
    try{return normalizeTikTokFallbackPayload(result.value,task.targetUrl,requestUrl,task.name)}
    catch(error){errors.push(task.name+": "+String(error?.message||error).slice(0,95));}
  }
  const nativeErrors=[];
  const nativeResults=await Promise.allSettled(targets.slice(0,2).map(targetUrl=>tikTokNativePageFallback(targetUrl,requestUrl,8000)));
  for(let index=0;index<nativeResults.length;index++){
    const result=nativeResults[index],targetUrl=targets[index];
    if(result.status==="fulfilled"){await verifyTikTokPhotoVideoFormats(result.value,targetUrl);return result.value;}
    nativeErrors.push(new URL(targetUrl).hostname+": "+String(result.reason?.message||result.reason).slice(0,180));
  }
  const providerSummary=errors.slice(0,8).join("; ").slice(0,260);
  const nativeSummary=nativeErrors.join("; ").slice(0,300);
  throw new Error((providerSummary?"Providers: "+providerSummary+"; ":"")+"Native TikTok metadata: "+(nativeSummary||"no public metadata response"));
}
function providerImageCandidates(data){
  const output=[],n=data?.normalized||{},r=data?.result||{};
  const add=(list,assumeImage)=>{
    if(!Array.isArray(list))return;
    for(const item of list.slice(0,80)){
      if(typeof item==="string"){if(assumeImage)output.push({url:item,type:"image"});continue}
      if(!item||typeof item!=="object")continue;
      let url=item.url||item.image_url||item.download_url||item.src||item.display_url||item.media_url||item.media_url_https;
      if(!url&&assumeImage){
        const nested=[];collectImageUrls(item,nested,0,true);
        for(const candidate of nested)output.push({...item,url:candidate,type:"image"});
        continue;
      }
      const ext=String(item.ext||item.extension||imageExtensionFromUrl(url||"")).toLowerCase();
      const mime=String(item.mime_type||item.mime||item.content_type||"").toLowerCase();
      const explicit=String(item.type||item.kind||item.media_type||"").toLowerCase();
      const isVideo=explicit==="video"||explicit==="audio"||mime.startsWith("video/")||mime.startsWith("audio/")||/\.(?:mp4|m4v|mov|webm|mkv|mp3|m4a|aac|opus)(?:[?#]|$)/i.test(String(url||""));
      const inferred=!isVideo&&(assumeImage||explicit==="image"||explicit==="photo"||explicit==="picture"||mime.startsWith("image/")||SOCIAL_IMAGE_EXTENSIONS.has(ext));
      output.push({...item,url,type:isVideo?"video":inferred?"image":explicit});
    }
  };
  for(const list of [n.images,n.photos,n.pictures,n.gallery,n.image_urls,n.photo_images,r.images,r.photos,r.pictures,r.gallery,r.image_urls,r.photo_images,n.carousel,r.carousel,n.imagePost?.images,r.imagePost?.images,n.photoPost?.images,r.photoPost?.images])add(list,true);
  for(const list of [n.media,r.media])add(list,false);
  for(const item of [n.image,n.image_url,n.imageUrl,n.photo,n.photo_url,r.image,r.image_url,r.imageUrl,r.photo,r.photo_url]){
    if(typeof item==="string")output.push({url:item,type:"image"});
    else if(item&&typeof item==="object")output.push({...item,url:item.url||item.image_url||item.src,type:"image"});
  }
  return output;
}
async function publicPlatformImageApiCandidates(rawUrl,key,timeoutMs=7500){
  const input=safePublicMediaUrl(rawUrl);if(!input)return null;
  const readJson=async endpoint=>{
    const safe=safePublicMediaUrl(endpoint);if(!safe)return null;
    const response=await fetch(safe.href,{headers:{accept:"application/json","user-agent":"Mozilla/5.0 (compatible; ARYANZZPublicMedia/1.0)"},signal:AbortSignal.timeout(timeoutMs),cache:"no-store",redirect:"manual"});
    if(!response.ok)return null;
    return response.json().catch(()=>null);
  };
  const makeImage=(url,extra={})=>{
    const safe=safePublicMediaUrl(String(url||"").replace(/&amp;/g,"&"));if(!safe)return null;
    const ext=imageExtensionFromUrl(safe.href)||String(extra.ext||extra.extension||"").toLowerCase();
    const mime=String(extra.mime_type||extra.mimeType||extra.content_type||"").toLowerCase();
    if(ext&&!SOCIAL_IMAGE_EXTENSIONS.has(ext))return null;
    if(mime&&!mime.startsWith("image/"))return null;
    return {url:safe.href,type:"image",ext:ext||"jpg",mime_type:mime||null,
      width:Number(extra.width||extra.w||extra.meta?.original?.width)||null,
      height:Number(extra.height||extra.h||extra.meta?.original?.height)||null,source:"public-platform-api"};
  };
  if(key==="reddit"){
    const postId=input.pathname.match(/\/(?:comments|gallery)\/([a-z0-9]{4,12})(?:\/|$)/i)?.[1];
    if(!postId)return null;
    const payload=await readJson("https://www.reddit.com/comments/"+postId+".json?raw_json=1");
    const post=payload?.[0]?.data?.children?.[0]?.data||null;
    if(!post)return null;
    const images=[];
    const metadata=post.media_metadata&&typeof post.media_metadata==="object"?post.media_metadata:{};
    const gallery=Array.isArray(post.gallery_data?.items)?post.gallery_data.items:[];
    for(const item of gallery){
      const media=metadata[item.media_id];if(!media)continue;
      const original=media.s||{};
      const candidate=makeImage(original.u||original.gif||original.mp4, {width:original.x,height:original.y,mime_type:media.m});
      if(candidate)images.push(candidate);
    }
    const hasImageEvidence=String(post.post_hint||"").toLowerCase()==="image"||gallery.length>0||
      Object.values(metadata).some(media=>String(media?.m||"").toLowerCase().startsWith("image/")||String(media?.e||"").toLowerCase()==="image");
    if(hasImageEvidence)for(const item of post.preview?.images||[]){
      const source=item?.source;
      const candidate=makeImage(source?.url,{width:source?.width,height:source?.height});
      if(candidate)images.push(candidate);
    }
    if(!images.length){
      const fallbackUrl=String(post.url_overridden_by_dest||post.url||"");
      const imageHint=String(post.post_hint||"").toLowerCase()==="image";
      // Never convert a Reddit video URL or its poster into a fake photo.
      const candidate=(imageExtensionFromUrl(fallbackUrl)||imageHint)?makeImage(fallbackUrl):null;
      if(candidate)images.push(candidate);
    }
    return images.length?{title:String(post.title||"Reddit post").slice(0,240),images}:null;
  }
  if(key==="mastodon"||key==="pixelfed"){
    const segments=input.pathname.split("/").filter(Boolean);
    const atIndex=segments.findIndex(segment=>segment.startsWith("@"));
    const statusesIndex=segments.indexOf("statuses");
    const pixelfedIndex=segments.indexOf("p");
    const statusId=statusesIndex>=0?segments[statusesIndex+1]||"":pixelfedIndex>=0?segments[pixelfedIndex+2]||"":atIndex>=0?segments[atIndex+1]||"":"";
    if(statusId.length<5||statusId.length>30||[...statusId].some(character=>character<"0"||character>"9"))return null;
    if(!statusId)return null;
    const payload=await readJson(new URL("/api/v1/statuses/"+statusId,input.origin).href);
    const images=[];
    for(const item of Array.isArray(payload?.media_attachments)?payload.media_attachments:[]){
      if(String(item?.type||"").toLowerCase()!=="image"&&!String(item?.mime_type||"").toLowerCase().startsWith("image/"))continue;
      const candidate=makeImage(item.url||item.remote_url||item.preview_url,item);
      if(candidate)images.push(candidate);
    }
    return images.length?{title:String(payload.spoiler_text||payload.content||"Foto "+key).replace(/<[^>]+>/g," ").slice(0,240),images}:null;
  }
  if(key==="bluesky"){
    const match=input.pathname.match(/^\/profile\/([^/]+)\/post\/([^/]+)\/?$/i);
    if(!match)return null;
    const profile=decodeURIComponent(match[1]),rkey=decodeURIComponent(match[2]);
    let did=profile;
    if(!did.startsWith("did:")){
      const resolved=await readJson("https://public.api.bsky.app/xrpc/com.atproto.identity.resolveHandle?handle="+encodeURIComponent(profile));
      did=String(resolved?.did||"");
    }
    if(!/^did:[a-z0-9]+:[a-z0-9._:%-]+$/i.test(did))return null;
    const uri="at://"+did+"/app.bsky.feed.post/"+rkey;
    const thread=await readJson("https://public.api.bsky.app/xrpc/app.bsky.feed.getPostThread?uri="+encodeURIComponent(uri)+"&depth=0");
    const post=thread?.thread?.post;
    if(!post)return null;
    const images=[],seen=new Set();
    const addImages=embed=>{
      const list=Array.isArray(embed?.images)?embed.images:[];
      for(const item of list){
        const candidate=makeImage(item.fullsize||item.fullSize||item.thumb||item.url,{width:item.width,height:item.height});
        if(candidate&&!seen.has(candidate.url)){seen.add(candidate.url);images.push(candidate)}
      }
    };
    const embed=post.embed||{};
    addImages(embed);addImages(embed.media);
    if(embed.recordWithMedia)addImages(embed.recordWithMedia.media);
    if(embed.record_with_media)addImages(embed.record_with_media.media);
    return images.length?{title:String(post.record?.text||"Bluesky post").slice(0,240),images}:null;
  }
  if(key==="lemmy"){
    const postId=input.pathname.match(/\/(?:post|posts)\/(\d+)(?:\/|$)/i)?.[1];
    if(!postId)return null;
    const payload=await readJson(new URL("/api/v3/post?id="+encodeURIComponent(postId),input.origin).href);
    const post=payload?.post_view?.post||payload?.post;
    const imageUrl=String(post?.url||"");
    // Lemmy thumbnail_url may only be a video cover; use the post URL only
    // when its source identifies an actual image file.
    const candidate=imageExtensionFromUrl(imageUrl)?makeImage(imageUrl):null;
    return candidate?{title:String(post?.name||"Lemmy post").slice(0,240),images:[candidate]}:null;
  }
  return null;
}
async function fetchWeirdDlInstagramData(rawUrl,timeoutMs=9000){
  const endpoint=new URL("https://weirddl.sbs/api/info");
  endpoint.searchParams.set("url",rawUrl);
  const response=await fetch(endpoint.href,{headers:{accept:"application/json","user-agent":"Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36"},signal:AbortSignal.timeout(timeoutMs),cache:"no-store"});
  const data=await response.json().catch(()=>null);
  if(!response.ok||data?.ok!==true||!Array.isArray(data.media))throw new Error("WeirdDL Instagram HTTP "+response.status+": "+String(data?.error||data?.message||"metadata tidak tersedia").slice(0,100));
  return data;
}
function normalizeWeirdDlInstagramData(data,rawUrl,requestUrl){
  const media=Array.isArray(data?.media)?data.media:[];
  const videos=media.filter(item=>String(item?.type||item?.kind||"").toLowerCase()==="video"||String(item?.mime_type||item?.mime||"").toLowerCase().startsWith("video/"));
  const images=media.filter(item=>String(item?.type||item?.kind||"").toLowerCase()==="image"||String(item?.mime_type||item?.mime||"").toLowerCase().startsWith("image/")||["jpg","jpeg","png","webp","avif","gif"].includes(String(item?.ext||item?.extension||"").toLowerCase()));
  const durationValue=data?.durationMs??data?.duration_ms??data?.durationSeconds??data?.duration_seconds??data?.videoDuration??data?.video_duration??data?.duration??data?.video?.duration??data?.result?.duration??data?.normalized?.duration;
  const rawDuration=Number(durationValue);
  const duration=Number.isFinite(rawDuration)&&rawDuration>0?(data?.durationMs!=null||data?.duration_ms!=null||rawDuration>86400?rawDuration/1000:rawDuration):null;
  if(videos.length){
    const normalized=freeProviderMediaInfo({normalized:{title:data.title||"Instagram video",thumbnail:data.thumbnail,duration,media:videos}},rawUrl,requestUrl);
    if(normalized){normalized.providerName="WeirdDL Instagram fallback";normalized.provider="Public Instagram media API";normalized.fallbackUsed=true;return normalized;}
  }
  if(images.length&&!videos.length){
    return {ok:true,providerReady:true,providerName:"WeirdDL Instagram photo resolver",provider:"Public Instagram image post",platform:"instagram",title:String(data.title||"Foto Instagram").slice(0,300),filename:String(data.title||"Instagram-photo").slice(0,300),duration:null,thumbnail:safePublicMediaUrl(data.thumbnail||"")?.href||null,type:"image",formats:[],imageOnly:true,capabilities:{linkAccepted:true,preview:true,mp4:false,audio:false,mp4Qualities:[]}};
  }
  return null;
}
async function readTikTokOfficialPhotoGallery(canonicalUrl,requestUrl){
  const source=new URL(canonicalUrl);
  const id=source.pathname.match(/^\/(?:@[\w.-]+\/)?photo\/(\d{8,24})\/?$/)?.[1];
  if(source.origin!=="https://www.tiktok.com"||!id)return null;
  source.search="";source.hash="";
  const response=await fetch(source.href,{headers:{accept:"text/html"},cache:"no-store",redirect:"manual",signal:AbortSignal.timeout(4200)});
  const limit=2_500_000;
  if(!response.ok||!response.body||!response.headers.get("content-type")?.includes("text/html")||Number(response.headers.get("content-length"))>limit){
    await response.body?.cancel().catch(()=>{});return null;
  }
  const reader=response.body.getReader(),decoder=new TextDecoder();let html="",bytes=0;
  try{while(true){const part=await reader.read();if(part.done)break;
    bytes+=part.value.byteLength;if(bytes>limit){await reader.cancel();return null;}
    html+=decoder.decode(part.value,{stream:true});
  }}finally{reader.releaseLock();}
  html+=decoder.decode();
  const script=html.match(/<script\b[^>]*\bid=["']__UNIVERSAL_DATA_FOR_REHYDRATION__["'][^>]*>([\s\S]*?)<\/script>/i);
  if(!script)return null;
  const scoped=JSON.parse(script[1])?.__DEFAULT_SCOPE__?.["webapp.video-detail"];
  const item=scoped?.itemInfo?.itemStruct;
  if(String(item?.id)!==id||Number(scoped?.statusCode||0)!==0||item.privateItem===true||item.secret===true||item.forFriend===true)return null;
  const control=item.videoControl||{};
  if(control.allowDownload===false)return {downloadDisallowed:true};
  // A public preview alone is not evidence of permission to download.
  if(control.allowDownload!==true||!Array.isArray(item.imagePost?.images))return null;
  const images=[],seen=new Set(),title=String(item.desc||"TikTok Photo Mode").slice(0,240);
  for(const slide of item.imagePost.images.slice(0,35)){
    for(const raw of collectTikTokUrlValues(slide?.imageURL||slide?.imageUrl||slide?.displayImage||slide?.originImage)){
      const safe=safePublicMediaUrl(raw);
      if(!safe||!/(?:^|\.)(?:tiktokcdn\.com|tiktokcdn-us\.com|tiktokcdn-eu\.com)$/.test(safe.hostname)||!/photomode/i.test(safe.pathname))continue;
      const identity=safe.origin+safe.pathname;if(seen.has(identity))break;
      const ext=imageExtensionFromUrl(safe.href)||"jpg";
      if(!SOCIAL_IMAGE_EXTENSIONS.has(ext))continue;
      seen.add(identity);
      const filename="aryanzz-"+(images.length+1)+"."+ext;
      images.push({title,url:safe.href,ext,filename,sourceUrl:source.href,
        previewUrl:socialImageProxyUrl(safe.href,requestUrl,filename,false,source.href),
        downloadUrl:socialImageProxyUrl(safe.href,requestUrl,filename,true,source.href)});
      break;
    }
  }
  // Do not substitute a cover or a partial gallery for all of the slides.
  if(!images.length||images.length!==Math.min(35,item.imagePost.images.length))return null;
  return {title,url:source.href,platform:"tiktok",provider:"tiktok-public-post",verified:true,images};
}
async function resolveSocialImagePost(rawUrl,requestUrl,options={}){
  const providerKey=freePlatformKey(rawUrl);
  const key=platformIdForUrl(rawUrl)||providerKey;
  if(!key)return null;
  const canonicalUrl=await resolveSocialShortLink(rawUrl,key);
  let providerTitle="",providerImages=[],publicApiImages=[],tikwmImages=[],tikwmDiagnostic=null;
  const isTikTokPhotoRoute=key==="tiktok"&&(()=>{try{return /\/photo\//i.test(new URL(canonicalUrl).pathname)}catch{return false}})();
  if(isTikTokPhotoRoute){
    const official=await readTikTokOfficialPhotoGallery(canonicalUrl,requestUrl).catch(()=>null);
    if(official?.downloadDisallowed){
      if(options.diagnostics)options.diagnostics.value={source:"TikTok public post",creatorDownloadDisabled:true};
      return null;
    }
    if(official)return official;
  }
  const providerUrl=FREE_MEDIA_API+"/api/download/"+(providerKey||key)+"?url="+encodeURIComponent(canonicalUrl);
  // Experimental catalogue entries still get safe public-page metadata extraction;
  // only established provider keys are sent to the community extractor API.
  const includeProvider=options.includeProvider!==false&&providerKey!=="aio"&&!isTikTokPhotoRoute;
  let oembedImage=null,weirdDlImages=[];
  const tasks=[
    includeProvider?fetch(providerUrl,{headers:{accept:"application/json"},signal:AbortSignal.timeout(Number(options.providerTimeoutMs)||12000),cache:"no-store"}).then(async response=>{
      if(!response.ok)throw new Error("Provider gambar HTTP "+response.status);
      const data=await response.json().catch(()=>({}));
      if(data?.success===false)throw new Error("Provider tidak mendukung konten gambar ini.");
      providerTitle=String(data?.normalized?.title||data?.result?.title||data?.result?.caption||"").slice(0,240);
      providerImages=providerImageCandidates(data);
    }).catch(()=>{}):Promise.resolve(),
    (async()=>{
      if(isTikTokPhotoRoute){
        let page=null;
        try{
          const proxyData=await fetchTikTokPhotoEmbedProxy(canonicalUrl,Number(options.proxyTimeoutMs)||22000);
          providerTitle=providerTitle||proxyData.title;
          page={url:canonicalUrl,html:"",title:proxyData.title,images:proxyData.images};
          if(options.diagnostics)options.diagnostics.value={source:"TikTok Photo Mode",proxy:{ok:true,source:proxyData.source,imageCount:proxyData.images.length}};
        }catch(error){
          if(options.diagnostics)options.diagnostics.value={source:"TikTok Photo Mode",proxy:{ok:false,error:String(error?.message||error).slice(0,200)}};
          try{
            const photoData=await fetchTikTokPhotoImageData(canonicalUrl,Number(options.photoTimeoutMs)||7500);
            providerTitle=providerTitle||photoData.title;
            page={url:canonicalUrl,html:"",title:photoData.title,images:photoData.images.map(item=>({...item,type:"image",source:"TikTok item detail"}))};
            if(options.diagnostics)options.diagnostics.value={...(options.diagnostics.value||{}),itemDetail:{ok:true,imageCount:page.images.length,author:photoData.author||null}};
          }catch(detailError){
            if(options.diagnostics)options.diagnostics.value={...(options.diagnostics.value||{}),itemDetail:{ok:false,error:String(detailError?.message||detailError).slice(0,180)}};
          }
        }
        return page;
      }
      const pageRequestUrl=key==="facebook"?facebookMobilePageUrl(canonicalUrl):canonicalUrl;
      let page=await fetchSocialPostHtml(pageRequestUrl,Number(options.timeoutMs)||12000).then(result=>{
        const images=extractSocialImageCandidates(result.html,result.url,key);
        if(options.diagnostics)options.diagnostics.value={source:"public-page",status:result.status,bytes:result.html.length,imageCount:images.length};
        if(key==="tiktok"&&options.diagnostics){
          const excerpt=pattern=>{const index=result.html.search(pattern);return index<0?null:result.html.slice(Math.max(0,index-180),Math.min(result.html.length,index+520)).replace(/\s+/g," ").slice(0,700)};
          options.diagnostics.value={source:"official-embed-v2",status:result.status,bytes:result.html.length,imageCount:images.length,hasImagePost:/imagePost|image_post|photoPost|photo_post/i.test(result.html),hasImageURL:/imageURL|imageUrl|urlList/i.test(result.html),hasCaptcha:/captcha|verify to continue|access denied/i.test(result.html),imageURLExcerpt:excerpt(/imageURL|imageUrl|urlList/i)};
        }
        return {...result,images};
      }).catch(error=>{
        if(options.diagnostics)options.diagnostics.value={source:key==="tiktok"?"official-embed-v2":"public-page",error:String(error?.message||error).slice(0,180)};
        return null;
      });
      const tikTokPhotoSignals=key==="tiktok"&&(/photo.?mode|imagePost|image_post|photoPost|photo_post|imageURL|imageUrl|multi.?photo|carousel|image_post_info/i.test(page?.html||"")||isTikTokPhotoRoute);
      if((!page||!page.images?.length)&&tikTokPhotoSignals){
        try{
          const photoData=await fetchTikTokPhotoImageData(canonicalUrl,Number(options.photoTimeoutMs)||7500);
          providerTitle=providerTitle||photoData.title;
          const images=photoData.images.map(item=>({...item,type:"image",source:"TikTok item detail"}));
          page={...(page||{url:canonicalUrl,html:""}),title:photoData.title,images};
          if(options.diagnostics)options.diagnostics.value={...(options.diagnostics.value||{}),itemDetail:{ok:true,imageCount:images.length,author:photoData.author||null}};
        }catch(error){
          if(options.diagnostics)options.diagnostics.value={...(options.diagnostics.value||{}),itemDetail:{ok:false,error:String(error?.message||error).slice(0,180)}};
        }
      }
      if((!page||!page.images?.length)&&key==="instagram"){
        const postMatch=canonicalUrl.match(/\/(p|reel|reels|tv)\/([^/]+)/i);
        if(postMatch){
          const shareQuery=new URL(canonicalUrl).search;
          const postBase="https://www.instagram.com/"+postMatch[1].toLowerCase()+"/"+postMatch[2]+"/";
          const variants=[postBase+"embed/captioned/"+shareQuery,postBase+"embed/"+shareQuery];
          const fallbacks=await Promise.all(variants.map(url=>fetchSocialPostHtml(url,8500).then(result=>({...result,images:extractSocialImageCandidates(result.html,result.url,key)})).catch(()=>null)));
          const best=fallbacks.filter(Boolean).sort((a,b)=>(b.images?.length||0)-(a.images?.length||0))[0];
          if(best&&(!page||(best.images?.length||0)>(page.images?.length||0)))page=best;
        }
      }
      if((!page||!page.images?.length)&&key==="threads"){
        try{
          const source=new URL(canonicalUrl);
          if(/^\/(?:@[^/]+\/post|t)\/[A-Za-z0-9_-]+\/?$/i.test(source.pathname)){
            const embed=new URL(source.href);
            embed.pathname=source.pathname.replace(/\/$/,"")+"/embed/";
            embed.search="";embed.hash="";
            const result=await fetchSocialPostHtml(embed.href,8500);
            if(platformIdForUrl(result.url)==="threads"){
              const photos=extractSocialImageCandidates(result.html,result.url,key);
              if(photos.length)page={...result,images:photos};
            }
          }
        }catch{}
      }
      return page;
    })(),
    key==="tiktok"?fetchTikwmData(canonicalUrl,isTikTokPhotoRoute?7000:9000).then(data=>{
      providerTitle=providerTitle||String(data.title||data.text||data.desc||"").slice(0,240);
      tikwmImages=providerImageCandidates({normalized:data}).filter(item=>item.type==="image").map(item=>({...item,source:"TikWM"}));
      if(isTikTokPhotoRoute)tikwmDiagnostic={ok:tikwmImages.length>0,imageCount:tikwmImages.length};
    }).catch(error=>{
      if(isTikTokPhotoRoute)tikwmDiagnostic={ok:false,error:String(error?.message||error).slice(0,140)};
    }):Promise.resolve(),
    Promise.resolve(),
    key==="instagram"?(async()=>{
      try{
        const endpoint=new URL("https://www.instagram.com/api/v1/oembed/");
        endpoint.searchParams.set("url",canonicalUrl);
        const response=await fetch(endpoint.href,{headers:{accept:"application/json","user-agent":"Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36"},signal:AbortSignal.timeout(9000),cache:"no-store"});
        const data=await response.json().catch(()=>null);
        const safe=safePublicMediaUrl(data?.thumbnail_url||"");
        if(response.ok&&safe){
          oembedImage={url:safe.href,type:"image",width:Number(data.thumbnail_width)||0,height:Number(data.thumbnail_height)||0,source:"instagram-oembed"};
          providerTitle=providerTitle||String(data.title||"").slice(0,240);
        }
      }catch{}
    })():Promise.resolve(),
    key==="instagram"?(async()=>{
      try{
        const data=await fetchWeirdDlInstagramData(canonicalUrl,9000);
        providerTitle=providerTitle||String(data.title||"").slice(0,240);
        const images=(Array.isArray(data.media)?data.media:[]).filter(item=>String(item?.type||item?.kind||"").toLowerCase()==="image"||["jpg","jpeg","png","webp","avif","gif"].includes(String(item?.ext||item?.extension||"").toLowerCase()));
        weirdDlImages=providerImageCandidates({normalized:{title:data.title,media:images}}).filter(item=>item.type==="image").map(item=>({...item,source:"WeirdDL"}));
      }catch{}
    })():Promise.resolve(),
    (async()=>{
      try{
        const data=await publicPlatformImageApiCandidates(canonicalUrl,key,Number(options.apiTimeoutMs)||7500);
        if(data){providerTitle=providerTitle||data.title||"";publicApiImages=Array.isArray(data.images)?data.images:[];}
      }catch{}
    })()
  ];
  const page=await tasks[1];
  await Promise.all([tasks[0],tasks[2],tasks[3],tasks[4],tasks[5],tasks[6]]);
  if(options.diagnostics&&isTikTokPhotoRoute)options.diagnostics.value={...(options.diagnostics.value||{}),tikwm:tikwmDiagnostic||{ok:false,error:"TikWM image fallback returned no gallery."}};
  const rawCandidates=[...(page?.images||[]).map(item=>({...item,type:"image",source:item.source||"post-page"})),...publicApiImages,...providerImages.map(item=>({...item,url:item.url,source:"provider",type:item.type||item.kind||item.media_type||"image",mime_type:item.mime_type||item.mime||item.content_type||"",width:item.width||item.w||0,height:item.height||item.h||0,ext:item.ext||item.extension||""})),...(oembedImage?[oembedImage]:[]),...weirdDlImages,...tikwmImages.map(item=>({...item,url:item.url,source:"TikWM",type:"image"}))];
  const seen=new Set(),images=[];
  for(const item of rawCandidates){
    const safe=safePublicMediaUrl(item.url);if(!safe||seen.has(safe.href))continue;
    const ext=String(item.ext||item.extension||imageExtensionFromUrl(safe.href)||"").toLowerCase();
    const type=String(item.type||item.kind||item.media_type||"").toLowerCase();
    const mime=String(item.mime_type||item.mime||item.content_type||"").toLowerCase();
    if(["video","audio"].includes(type)||mime.startsWith("video/")||mime.startsWith("audio/"))continue;
    if(ext&&!SOCIAL_IMAGE_EXTENSIONS.has(ext))continue;
    if(!SOCIAL_IMAGE_EXTENSIONS.has(ext)&&!["image","photo","picture"].includes(type))continue;
    seen.add(safe.href);
    const finalExt=ext==="jpeg"?"jpg":(ext||"jpg");
    const filename="aryanzz-"+(images.length+1)+"."+finalExt;
    images.push({
      title:providerTitle||"Gambar postingan",url:safe.href,
      width:Number(item.width)||null,height:Number(item.height)||null,
      ext:finalExt,filename,
      previewUrl:socialImageProxyUrl(safe.href,requestUrl,filename,false,rawUrl),
      downloadUrl:socialImageProxyUrl(safe.href,requestUrl,filename,true,rawUrl)
    });
    if(images.length>=35)break;
  }
  if(!images.length)return null;
  const title=providerTitle||decodeSearchHtml((page?.html||"").match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]||"Postingan gambar").slice(0,240);
  const canonicalSourceUrl=key==="tiktok"?canonicalUrl:(page?.url||canonicalUrl);
  for(const image of images){image.sourceUrl=canonicalSourceUrl;image.previewUrl=socialImageProxyUrl(image.url,requestUrl,image.filename,false,canonicalSourceUrl);image.downloadUrl=socialImageProxyUrl(image.url,requestUrl,image.filename,true,canonicalSourceUrl)}
  return {title,url:canonicalSourceUrl,platform:key,provider:providerKey==="aio"?"public-page-metadata":"provider-and-public-page",verified:true,images};
}
async function socialImageInfo(request){
  let body;try{body=await request.json()}catch{return json({error:"Body JSON tidak valid."},400)}
  const raw=String(body?.url||"").trim();
  if(!isPlatformLink(raw)||!freePlatformKey(raw))return json({error:"Tempel tautan postingan publik dari platform yang didukung."},400);
  if(socialRateLimited(request))return json({error:"Batas permintaan gambar gratis tercapai. Tunggu satu menit lalu coba lagi."},429);
  try{
    const diagnostics={};
    const post=await resolveSocialImagePost(raw,request.url,{diagnostics});
    if(!post)return socialImageProviderFailure(diagnostics.value||null,raw);
    return json({ok:true,...post});
  }catch(error){return json({error:"Gagal mengambil gambar postingan: "+String(error?.message||error).slice(0,150)},502)}
}
function socialImagePlatformKey(raw,fallback){const id=platformIdForUrl(raw);const key=id?canonicalPlatformId(id):(freePlatformKey(raw)||fallback);return key==="twitter"?"x":key;}
function socialImageSearchDomainsMatch(raw,platform){
  const safe=safePublicMediaUrl(raw);if(!safe)return null;
  const domains=socialSearchDomains(platform);
  return domains.some(domain=>safe.hostname===domain||safe.hostname.endsWith("."+domain))?safe:null;
}
function canonicalPublicSearchQuery(value){
  return String(value||"").toLowerCase().replace(/green\s*screen/gi,"green screen").replace(/greenscreen/gi,"green screen").replace(/layar\s*hijau/gi,"green screen").replace(/\bkucing\b/gi,"cat").replace(/\banjing\b/gi,"dog").replace(/\blucu\b/gi,"funny").replace(/\bgambar\b/gi,"image").replace(/\bfoto\b/gi,"photo").replace(/\bmusik\b/gi,"music").replace(/\blagu\b/gi,"song").replace(/\s+/g," ").trim();
}
function publicSearchRelevance(query,text){
  const q=canonicalPublicSearchQuery(query),tokens=q.normalize("NFD").replace(/[\u0300-\u036f]/g,"").split(/[^a-z0-9]+/).filter(token=>token.length>1&&!["the","and","for","with","from"].includes(token));
  if(!tokens.length)return 0;
  const hay=" "+canonicalPublicSearchQuery(text).normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g," ")+" ";
  let hits=0;for(const token of tokens)if(hay.includes(" "+token+" "))hits++;
  const coverage=hits/tokens.length,phrase=hay.includes(" "+q+" ")?0.2:0;
  let score=Math.min(1,coverage*.8+phrase);
  if(/green\s*screen|greenscreen|layar\s*hijau/i.test(String(query||""))&&/green\s*screen|greenscreen|chroma\s*key|layar\s*hijau|green\s*background/i.test(String(text||"")))score=Math.max(score,0.42);
  if(/meme\s+kucing|kucing\s+meme|cat\s+meme/i.test(String(query||""))&&/cat|kucing|kitten|meow/i.test(String(text||"")))score=Math.max(score,0.38);
  return score;
}
function strictTitleIntentScore(query,title,snippet=""){
  const stop=new Set(["dj","remix","official","video","audio","music","lagu","song","full","hd","viral","the","and","for","with","from"]);
  const normalize=value=>String(value||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[^a-z0-9]+/g," ").trim();
  const tokens=[...new Set(normalize(query).split(" ").filter(token=>token.length>1&&!stop.has(token)))];
  if(!tokens.length)return publicSearchRelevance(query,title+" "+snippet);
  const titleWords=new Set(normalize(title).split(" "));
  const snippetWords=new Set(normalize(snippet).split(" "));
  const titleMatches=tokens.filter(token=>titleWords.has(token)).length;
  // Snippets often contain recommendations for unrelated tracks. Require the actual title
  // to match all distinctive words; a matching description alone is not an exact title match.
  if(titleMatches===tokens.length)return 1;
  // Hashtags often join distinct words: #TabolaBale and #DJTabolaBale
  // should match "tabola bale", but unrelated individual words in a
  // description must not qualify as an exact title match.
  if(tokens.length>=2&&tokens.join("").length>=6&&normalize(title).replace(/\s+/g,"").includes(tokens.join("")))return 0.85;
  return 0;
}
function parseBingSocialImageResults(html,platform,requestUrl,query,allowWeb=false){
  const results=[],seen=new Set(),domains=socialSearchDomains(platform);
  const tags=String(html||"").matchAll(/<a\b[^>]*class=["'][^"']*\biusc\b[^"']*["'][^>]*>/gi);
  for(const match of tags){
    const attrs=match[0],metaMatch=attrs.match(/\bm\s*=\s*'([^']*)'/i)||attrs.match(/\bm\s*=\s*"((?:&quot;|[^"])*)"/i);if(!metaMatch)continue;
    let meta;try{meta=JSON.parse(decodeSearchHtml(metaMatch[1]).replace(/\\u0026/g,"&"))}catch{continue}
    const source=allowWeb?safePublicMediaUrl(meta.purl||meta.surl||meta.url||""):socialImageSearchDomainsMatch(meta.purl||meta.surl||meta.url||"",platform);
    const image=safePublicMediaUrl(String(meta.murl||meta.mediaUrl||meta.turl||"").replace(/&amp;/g,"&"));
    if(!source||!image)continue;
    const resultPlatform=socialImagePlatformKey(source.href,allowWeb?"web":platform);
    if(resultPlatform==="pinterest"&&!/\/pin\//i.test(source.pathname))continue;
    if(resultPlatform==="tiktok"&&!/\/photo\//i.test(source.pathname))continue;
    if(resultPlatform==="instagram"&&!/(?:\/p\/|\/reel\/|\/tv\/|\/share\/)/i.test(source.pathname))continue;
    if(/\.(?:svg|ico)(?:[?#]|$)/i.test(image.href)||/(?:avatar|profile|favicon|logo|emoji|sprite|icon)(?:[._/-]|$)/i.test(image.href))continue;
    if(seen.has(image.href))continue;seen.add(image.href);
    const title=decodeSearchHtml(meta.desc||meta.t||meta.title||query)||query;
    if(publicSearchRelevance(query,title)<0.12)continue;
    const index=results.length,ext=imageExtensionFromUrl(image.href)||"jpg";
    const filename=imageSafeFilename(title,index,ext);
    results.push({
      title,platform:resultPlatform,sourceUrl:source.href,url:image.href,
      previewUrl:socialImageProxyUrl(image.href,requestUrl,filename,false,source.href),
      downloadUrl:socialImageProxyUrl(image.href,requestUrl,filename,true,source.href),
      filename,width:Number(meta.w||meta.width)||null,height:Number(meta.h||meta.height)||null,
      verified:true,searchProvider:"Bing Images"
    });
    if(results.length>=100)break;
  }
  return results;
}
function parseSocialImageSearchLinks(html,platform,seen,limit=18){
  if(limit<=0)return [];
  const domains=socialSearchDomains(platform),out=[];
  for(const match of String(html||"").matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)){
    const attrs=match[1]||"";if(!/\bclass=["'][^"']*\bresult__a\b[^"']*["']/i.test(attrs))continue;
    const hrefMatch=attrs.match(/\bhref=["']([^"']+)["']/i);if(!hrefMatch)continue;
    let link;try{link=new URL(decodeSearchHtml(hrefMatch[1]),"https://html.duckduckgo.com")}catch{continue}
    if(link.hostname.endsWith("duckduckgo.com")){const target=link.searchParams.get("uddg");if(target){try{link=new URL(target)}catch{continue}}}
    if(link.protocol!=="https:"||!domains.some(domain=>link.hostname===domain||link.hostname.endsWith("."+domain)))continue;
    const resultPlatform=socialImagePlatformKey(link.href,platform);
    if(resultPlatform==="pinterest"&&!/\/pin\//i.test(link.pathname))continue;
    if(resultPlatform==="tiktok"&&!/\/photo\//i.test(link.pathname))continue;
    if(resultPlatform==="instagram"&&!/(?:\/p\/|\/reel\/|\/tv\/|\/share\/)/i.test(link.pathname))continue;
    const href=link.href.split("#")[0];if(seen.has(href))continue;seen.add(href);
    const title=decodeSearchHtml(match[2]);if(!title)continue;
    out.push({title,url:href,platform:socialImagePlatformKey(href,platform)});if(out.length>=limit)break;
  }
  return out;
}
async function verifySocialImageSearchResult(item,requestUrl){
  const sourceUrl=String(item?.sourceUrl||"");
  const safeSource=safePublicMediaUrl(sourceUrl);
  if(!safeSource)return null;
  const platformId=platformIdForUrl(safeSource.href);
  // "web" is reserved for a public HTTPS page discovered by the global image
  // search. Provider-backed platforms still require their own image capability.
  const isPublicWeb=String(item?.platform||"")==="web"&&!platformId;
  if(!isPublicWeb&&!platformSupportsSearchMode(platformId,"image"))return null;
  let preview;
  try{preview=new URL(item.previewUrl,requestUrl)}catch{return null}
  if(preview.origin!==new URL(requestUrl).origin||preview.pathname!=="/api/social-image-file")return null;
  try{
    preview.searchParams.set("probe","1");
    const response=await socialImageFile(new Request(preview.href));
    const data=await response.json().catch(()=>({}));
    const mime=String(data.mimeType||"").split(";")[0].toLowerCase();
    if(!response.ok||data.valid!==true||!/^image\/(?:jpeg|png|webp|gif|avif|bmp)$/.test(mime))return null;
    return {...item,platform:isPublicWeb?"web":canonicalPlatformId(platformId),verified:true,mediaVerified:true,mimeType:mime,imageSignature:data.signature||null};
  }catch{return null}
}
async function socialImageSearch(request,env={}){
  let body;try{body=await request.json()}catch{return json({error:"Body JSON tidak valid."},400)}
  const platform=String(body?.platform||"").toLowerCase(),query=String(body?.query||"").replace(/\s+/g," ").trim();
  const domains=socialSearchDomains(platform);
  const canonicalPlatform=platform==="all"?"all":canonicalPlatformId(platform);
  if(!domains.length)return json({ok:false,error:"Platform pencarian gambar belum didukung."},400);
  if(platform!=="all"&&!platformSupportsSearchMode(canonicalPlatform,"image")){
    const name=PLATFORM_CATALOG_BY_ID.get(canonicalPlatform)?.name||platform;
    return json({ok:false,error:name+" belum memiliki provider gambar terverifikasi untuk Cari Judul. Gunakan Tempel Tautan untuk pemeriksaan manual jika sumbernya publik."},400);
  }
  if(query.length<2||query.length>120)return json({error:"Masukkan kata kunci antara 2 sampai 120 karakter."},400);
  if(socialRateLimited(request))return json({error:"Batas pencarian gambar gratis tercapai. Tunggu satu menit lalu coba lagi."},429);
  try{
    // Build result buckets from the full live catalogue. AIO/experimental platforms
    // must keep their real platform IDs instead of collapsing into the generic "aio" provider key.
    const imageSearchPlatforms=[...new Set(PLATFORM_CATALOG
      .filter(item=>platformSearchModes(item.id).includes("image"))
      .map(item=>canonicalPlatformId(item.id)))];
    // Only query platforms with a provider-backed image route; AIO-only entries stay in link mode.
    const targetedAllPlatforms=imageSearchPlatforms.filter((key,index,array)=>array.indexOf(key)===index);
    const fetchBing=async(searchTerm,scope,allowWeb=false,first=1)=>{
      const url=new URL("https://www.bing.com/images/search");
      url.searchParams.set("q",canonicalPublicSearchQuery(searchTerm));url.searchParams.set("form","HDRSC3");url.searchParams.set("count","50");url.searchParams.set("first",String(first));
      try{
        const response=await fetch(url.href,{headers:{accept:"text/html,application/xhtml+xml","user-agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36"},signal:AbortSignal.timeout(5000),cache:"no-store"});
        return response.ok?parseBingSocialImageResults(await response.text(),scope,request.url,query,allowWeb):[];
      }catch{return []}
    };
    // Keep public-web discoveries in their own bucket: they are verified by
    // HTTPS safety + real image signatures, not by a social-platform catalogue ID.
    const buckets=[...imageSearchPlatforms.map(key=>({platform:key,results:[]})),{platform:"web",results:[]}];
    if(platform==="all"){
      const general=await fetchBing(query,"all",true);
      for(const item of general){
        const key=canonicalPlatformId(item.platform||"");
        const isPublicWeb=key==="web"&&!platformIdForUrl(item.sourceUrl);
        if(!isPublicWeb&&!platformSupportsSearchMode(key,"image"))continue;
        const bucket=buckets.find(entry=>entry.platform===(isPublicWeb?"web":key));
        if(bucket&&!bucket.results.some(existing=>existing.url===item.url))bucket.results.push({...item,platform:isPublicWeb?"web":key});
      }
      // The global Bing Images query already covers every catalogued domain.
      // Probe only a small supplementary batch so a 124-provider catalogue cannot
      // exceed Cloudflare Worker subrequest/time limits on one search request.
      const pending=primaryMediaEngine(env)?[]:targetedAllPlatforms.filter(key=>(buckets.find(entry=>entry.platform===key)?.results.length||0)<4).slice(0,10);
      const additional=await Promise.all(pending.map(async key=>{
        const site=socialSearchDomains(key).map(domain=>"site:"+domain).join(" OR ");
        return {platform:key,results:await fetchBing(site+" "+query,key)};
      }));
      for(const entry of additional){
        const bucket=buckets.find(item=>item.platform===entry.platform);
        for(const item of entry.results||[])if(bucket&&!bucket.results.some(existing=>existing.url===item.url))bucket.results.push(item);
      }
    }else{
      const site=domains.map(domain=>"site:"+domain).join(" OR ");
      const selectedBucket=buckets.find(entry=>entry.platform===canonicalPlatform);
      if(selectedBucket){
        const normalizedQuery=query.replace(/greenscreen/ig,"green screen");
        const terms=[query,normalizedQuery,query+" image",query+" photo",query+" meme",query+" wallpaper",normalizedQuery+" background",normalizedQuery+" template",normalizedQuery+" overlay","chroma key "+normalizedQuery,"meme template "+normalizedQuery,normalizedQuery+" png"];
        const focusedTerms=primaryMediaEngine(env)?[query]:[...new Set([query,normalizedQuery,query+" image",query+" photo",normalizedQuery+" background"])].slice(0,4);
        const batches=await Promise.all(focusedTerms.map(term=>fetchBing(site+" "+term,platform,false,1)));
        const seenItems=new Set();for(const batch of batches)for(const item of batch){if(!seenItems.has(item.url)){seenItems.add(item.url);selectedBucket.results.push(item)}if(selectedBucket.results.length>=100)break;}
      }
    }
    const results=[],seenImages=new Set(),platformCounts={};
    const maxPerPlatform=platform==="all"?3:24;
    const maxResults=24;
    if(platform==="all"){
      for(let round=0;results.length<maxResults;round++){
        let added=false;
        for(const bucket of buckets){
          const item=bucket.results[round];if(!item)continue;
          const key=item.platform||bucket.platform;
          if((platformCounts[key]||0)>=maxPerPlatform||seenImages.has(item.url))continue;
          seenImages.add(item.url);results.push(item);platformCounts[key]=(platformCounts[key]||0)+1;added=true;
          if(results.length>=maxResults)break;
        }
        if(!added)break;
      }
    }else{
      for(const item of (buckets.find(entry=>entry.platform===canonicalPlatform)?.results||[])){
        if(seenImages.has(item.url))continue;
        seenImages.add(item.url);results.push(item);platformCounts[item.platform||platform]=(platformCounts[item.platform||platform]||0)+1;
        if(results.length>=maxResults)break;
      }
    }
    let candidates=[];
    const distinctPlatforms=Object.keys(platformCounts).length;
    const distinctSocialPlatforms=Object.keys(platformCounts).filter(key=>key!=="web").length;
    const needsFallback=!primaryMediaEngine(env)&&(results.length<4||(platform==="all"&&distinctSocialPlatforms<2));
    if(needsFallback){
      const allDomains=socialSearchDomains(platform),site=allDomains.map(domain=>"site:"+domain).join(" OR ");
      const searchTerm=platform==="all"?"("+site+") "+query:site+" "+query;
      const ddgQueries=[searchTerm,searchTerm+" (image OR photo OR meme OR gambar OR foto OR pin)"];
      const pages=await Promise.all(ddgQueries.map(async term=>{
        const url=new URL("https://html.duckduckgo.com/html/");url.searchParams.set("q",term);
        try{const response=await fetch(url.href,{headers:{accept:"text/html","user-agent":"Mozilla/5.0 (compatible; ARYANZZ/81.4)"},signal:AbortSignal.timeout(5000),cache:"no-store"});return response.ok?await response.text():""}catch{return ""}
      }));
      const seenPosts=new Set();
      for(const page of pages)candidates.push(...parseSocialImageSearchLinks(page,platform,seenPosts,50-candidates.length).filter(item=>publicSearchRelevance(query,item.title)>=0.12));
      const eligibleCandidates=candidates.filter(item=>platformSupportsSearchMode(platformIdForUrl(item.url),"image"));
      const posts=await Promise.all(eligibleCandidates.slice(0,platform==="all"?4:6).map(item=>resolveSocialImagePost(item.url,request.url,{timeoutMs:5000,providerTimeoutMs:5500}).then(post=>post?{item,post}:null).catch(()=>null)));
      for(const entry of posts.filter(Boolean)){
        for(const image of entry.post.images||[]){
          if(results.length>=100)break;
          const imageUrl=String(image.url||""),key=socialImagePlatformKey(entry.post.url||entry.item.url,entry.post.platform||entry.item.platform||platform);
          if(seenImages.has(imageUrl)||(platform==="all"&&(platformCounts[key]||0)>=maxPerPlatform))continue;
          seenImages.add(imageUrl);
          results.push({...image,title:entry.post.title==="Postingan gambar"?entry.item.title:entry.post.title,platform:key,sourceUrl:entry.post.url||entry.item.url,verified:true,searchProvider:"Public post metadata"});
          platformCounts[key]=(platformCounts[key]||0)+1;
        }
        if(results.length>=100)break;
      }
    }
    const verificationLimit=platform==="all"?12:24;
    const verificationCandidates=results.slice(0,verificationLimit).filter(item=>{
      const sourcePlatform=platformIdForUrl(item.sourceUrl);
      const isPublicWeb=item.platform==="web"&&!sourcePlatform;
      return isPublicWeb||platformSupportsSearchMode(sourcePlatform,"image");
    });
    // Probe the true MIME/signature concurrently; do not mark unchecked images as verified.
    const verifiedImages=(await Promise.all(verificationCandidates.map(item=>verifySocialImageSearchResult(item,request.url)))).filter(Boolean);
    const grouped=verifiedImages.map(item=>({title:item.title||query,sourceUrl:item.sourceUrl,platform:item.platform||platform,verified:true,images:[item]}));
    const counts=grouped.reduce((out,item)=>{const key=socialImagePlatformKey(item.sourceUrl,item.platform||"other");out[key]=(out[key]||0)+1;return out},{});
    return json({ok:true,platform,query,results:grouped,imageCount:grouped.length,verifiedCount:grouped.length,platformCounts:counts,searchablePlatformCount:imageSearchPlatforms.length,unsupportedCandidateCount:Math.max(0,results.length-verificationCandidates.length),failedImageChecks:Math.max(0,verificationCandidates.length-grouped.length),unavailableCount:Math.max(0,candidates.length-grouped.length),searchProvider:primaryMediaEngine(env)?"Bing Images primary + live image MIME verification":"Bing Images + provider-backed source filtering + live image MIME verification"});
  }catch(error){return json({error:"Pencarian gambar gagal dijangkau. "+String(error?.message||error).slice(0,120)},502)}
}
function imageSignatureMatches(bytes,mime){
  const b=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes||[]);
  if(mime==="image/jpeg")return b.length>=3&&b[0]===0xff&&b[1]===0xd8&&b[2]===0xff;
  if(mime==="image/png")return b.length>=8&&b[0]===0x89&&b[1]===0x50&&b[2]===0x4e&&b[3]===0x47&&b[4]===0x0d&&b[5]===0x0a&&b[6]===0x1a&&b[7]===0x0a;
  if(mime==="image/gif")return b.length>=6&&String.fromCharCode(...b.slice(0,6)).match(/^GIF8[79]a$/)!==null;
  if(mime==="image/webp")return b.length>=12&&String.fromCharCode(...b.slice(0,4))==="RIFF"&&String.fromCharCode(...b.slice(8,12))==="WEBP";
  if(mime==="image/avif")return b.length>=12&&String.fromCharCode(...b.slice(4,8))==="ftyp"&&/^(?:avif|avis)$/.test(String.fromCharCode(...b.slice(8,12)));
  if(mime==="image/bmp")return b.length>=2&&b[0]===0x42&&b[1]===0x4d;
  return false;
}
async function socialImageFile(request){
  const u=new URL(request.url),raw=u.searchParams.get("url")||"",source=safePublicMediaUrl(raw),sourcePageRaw=u.searchParams.get("source")||"",sourcePage=safePublicMediaUrl(sourcePageRaw);
  if(!source)return json({error:"Alamat gambar tidak valid atau tidak aman."},400);
  if(socialImageProxyRateLimited(request))return json({error:"Batas unduhan gambar gratis tercapai. Tunggu sebentar."},429);
  try{
    let current=source,upstream=null;
    for(let hop=0;hop<6;hop++){
      upstream=await fetchSocialHeaders(current.href,{headers:{
        accept:"image/avif,image/webp,image/apng,image/*;q=0.9,*/*;q=0.5",
        "user-agent":"Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36",
        referer:sourcePage?sourcePage.href:current.origin+"/"
      },redirect:"manual",cache:"no-store"},22000);
      if([301,302,303,307,308].includes(upstream.status)){
        const location=upstream.headers.get("location");if(!location)throw new Error("CDN gambar mengirim pengalihan tanpa alamat tujuan.");
        const redirectTarget=new URL(location,current.href);if(redirectTarget.protocol==="http:")redirectTarget.protocol="https:";const next=safePublicMediaUrl(redirectTarget.href);
        if(!next)throw new Error("Pengalihan CDN gambar menuju alamat yang tidak aman.");
        current=next;continue;
      }
      break;
    }
    if(!upstream||![200,206].includes(upstream.status)||!upstream.body)return json({error:"CDN gambar tidak dapat memberikan file (HTTP "+(upstream?.status||0)+")."},502);
    const finalUrl=current;
    if(!finalUrl){await upstream.body.cancel().catch(()=>{});return json({error:"Pengalihan gambar tidak aman."},400)}
    const mime=String(upstream.headers.get("content-type")||"").split(";")[0].toLowerCase();
    if(!/^image\/(jpeg|png|webp|gif|avif|bmp)$/.test(mime)){await upstream.body.cancel().catch(()=>{});return json({error:"Sumber tidak mengembalikan file gambar yang didukung ("+(mime||"tipe tidak diketahui")+")."},415)}
    const maxBytes=25*1024*1024,length=Number(upstream.headers.get("content-length")||0);
    if(length>maxBytes){await upstream.body.cancel().catch(()=>{});return json({error:"Gambar melebihi batas 25 MB."},413)}
    if(u.searchParams.get("probe")==="1"){
      const reader=upstream.body.getReader(),parts=[];let total=0,done=false;
      try{
        while(total<16&&!done){
          const part=await reader.read();done=!!part.done;
          if(part.value){parts.push(part.value);total+=part.value.byteLength;}
        }
      }finally{await reader.cancel().catch(()=>{});}
      const sample=new Uint8Array(Math.min(total,32));let offset=0;
      for(const part of parts){const take=Math.min(part.byteLength,sample.length-offset);if(take<=0)break;sample.set(part.subarray(0,take),offset);offset+=take;}
      const valid=imageSignatureMatches(sample,mime);
      if(!valid)return json({valid:false,mimeType:mime,error:"Isi file tidak cocok dengan signature gambar yang didukung."},415);
      const extension=({"image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif","image/avif":"avif","image/bmp":"bmp"})[mime]||"";
      return json({valid:true,mimeType:mime,extension,signature:mime.slice(6)},200);
    }
    const reader=upstream.body.getReader();let transferred=0;
    const limited=new ReadableStream({
      async pull(controller){
        try{
          const part=await reader.read();if(part.done){controller.close();return}
          transferred+=part.value.byteLength;
          if(transferred>maxBytes){await reader.cancel();controller.error(new Error("Gambar melebihi batas 25 MB."));return}
          controller.enqueue(part.value);
        }catch(error){controller.error(error)}
      },
      cancel(reason){return reader.cancel(reason)}
    });
    const ext=({ "image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif","image/avif":"avif","image/bmp":"bmp"})[mime]||"jpg";
    const base=String(u.searchParams.get("filename")||"aryanzz-image").replace(/[\/:*?"<>|\u0000-\u001f]/g,"_").replace(/\s+/g," ").slice(0,90)||"aryanzz-image";
    const filename=base.replace(/\.[a-z0-9]{2,5}$/i,"")+"."+ext;
    const disposition=u.searchParams.get("download")==="1"?"attachment":"inline";
    return new Response(limited,{status:200,headers:{
      "content-type":mime,"content-disposition":disposition+'; filename="'+filename+'"',
      "cache-control":"public, max-age=300","x-content-type-options":"nosniff",
      "access-control-allow-origin":u.origin
    }});
  }catch(error){return json({error:"Gagal mengambil file gambar: "+String(error?.message||error).slice(0,120)},502)}
}


async function info(request){
  let body;try{body=await request.json()}catch{return json({error:"Body JSON tidak valid."},400)}
  let parsed;try{parsed=parseMediaUrl(body?.url)}catch(e){return json({error:e.message},400)}
  try{
    const {response,parsed:final}=await getUpstream(parsed,"HEAD");
    if(!response.ok)return json({error:"Server sumber menjawab HTTP "+response.status+"."},502);
    const mediaType=String(response.headers.get("content-type")||"").split(";")[0].trim().toLowerCase();
    if((final.redirectWithoutExtension&&!/^(audio|video)\//i.test(mediaType))||/^(?:text\/|application\/(?:json|xml|xhtml\+xml|(?:vnd\.apple\.)?x?-?mpegurl))/i.test(mediaType))return json({error:"Tautan tidak mengembalikan file media yang dapat diunduh."},415);
    const contentRange=String(response.headers.get("content-range")||"");
    const totalMatch=contentRange.match(/\/(\d+)$/);
    const size=Number(totalMatch?.[1]||response.headers.get("content-length")||0);
    if(size>MAX_BYTES)return json({error:"File melebihi batas 100 MB."},413);
    return json({ok:true,title:fileName(final.filenameUrl||final.url,final.ext),filename:fileName(final.filenameUrl||final.url,final.ext),extension:final.ext,type:["mp3","m4a","aac","wav","ogg","oga","flac","opus","wma","aiff","aif"].includes(final.ext)?"audio":"video",size:size||null,mime:response.headers.get("content-type")||null,source:final.url.hostname});
  }catch(e){return json({error:e.message||"Gagal memeriksa file."},502)}
}
async function download(request){
  let body;
  if(request.method==="GET")body={url:new URL(request.url).searchParams.get("url")||""};
  else{try{body=await request.json()}catch{return json({error:"Body JSON tidak valid."},400)}}
  let parsed;try{parsed=parseMediaUrl(body?.url)}catch(e){return json({error:e.message},400)}
  const range=request.headers.get("range");
  if(range&&!/^bytes=(?:\d+-\d*|-\d+)$/.test(range))return json({error:"Rentang unduhan tidak valid."},416);
  const inline=request.method==="GET"&&new URL(request.url).searchParams.get("preview")==="1";
  // Inline previews are media only: never serve arbitrary HTML or SVG as an
  // active same-origin document. Keep ordinary downloads as attachments.
  const inlineMime={mp4:["video/mp4"],m4v:["video/mp4","video/x-m4v"],webm:["video/webm","audio/webm"],
    mp3:["audio/mpeg","audio/mp3"],m4a:["audio/mp4","audio/x-m4a"],aac:["audio/aac"],wav:["audio/wav","audio/x-wav"],
    ogg:["audio/ogg","video/ogg"],oga:["audio/ogg"],opus:["audio/ogg","audio/opus"],flac:["audio/flac","audio/x-flac"],
    mov:["video/quicktime"]};
  if(inline&&!inlineMime[parsed.ext])return json({error:"Format pratinjau tidak didukung."},415);
  let upstream;
  try{const result=await getUpstream(parsed,"GET",range);upstream=result.response;parsed=result.parsed}
  catch(e){return json({error:e.message||"Tidak dapat menghubungi server sumber."},502)}
  if(upstream.status===416){
    const headers=new Headers();
    for(const name of ["content-range","accept-ranges","etag","last-modified"])if(upstream.headers.get(name))headers.set(name,upstream.headers.get(name));
    await upstream.body?.cancel().catch(()=>{});
    return new Response(null,{status:416,headers});
  }
  if(![200,206].includes(upstream.status)||!upstream.body)return json({error:"Server sumber tidak menyediakan file (HTTP "+upstream.status+")."},502);
  const previewType=String(upstream.headers.get("content-type")||"").split(";")[0].trim().toLowerCase();
  if((parsed.redirectWithoutExtension&&!/^(audio|video)\//i.test(previewType))||/^(?:text\/|application\/(?:json|xml|xhtml\+xml|(?:vnd\.apple\.)?x?-?mpegurl))/i.test(previewType)){
    await upstream.body.cancel().catch(()=>{});return json({error:"Sumber mengirim halaman atau playlist, bukan file media."},415);
  }
  if(inline&&!inlineMime[parsed.ext]?.includes(previewType)){
    await upstream.body.cancel();return json({error:"Sumber tidak mengirim tipe media yang dapat diputar."},415);
  }
  const size=Number(upstream.headers.get("content-length")||0);
  const contentRange=String(upstream.headers.get("content-range")||"");
  const totalMatch=contentRange.match(/\/(\d+)$/);
  const totalSize=Number(totalMatch?.[1]||size);
  const partial=upstream.status===206;
  const parsedRange=contentRange.match(/^bytes (\d+)-(\d+)\/(\d+)$/i);
  const requestedRange=range?.match(/^bytes=(\d*)-(\d*)$/);
  const rangeTotal=Number(parsedRange?.[3]||0);
  const requestedStart=requestedRange?.[1]?Number(requestedRange[1]):Math.max(0,rangeTotal-Number(requestedRange?.[2]||0));
  const requestedEnd=requestedRange?.[1]&&requestedRange?.[2]?Math.min(rangeTotal-1,Number(requestedRange[2])):rangeTotal-1;
  if(partial&&(!range||!parsedRange||Number(parsedRange[1])!==requestedStart||Number(parsedRange[2])>requestedEnd||Number(parsedRange[1])>Number(parsedRange[2])||Number(parsedRange[2])>=rangeTotal||(size&&size!==Number(parsedRange[2])-Number(parsedRange[1])+1))){
    await upstream.body.cancel().catch(()=>{});return json({error:"Respons rentang sumber tidak valid; unduhan dihentikan agar file tidak rusak."},502);
  }
  if(totalSize>MAX_BYTES){await upstream.body.cancel();return json({error:"Ukuran file melebihi batas 100 MB."},413)}
  let received=0;
  const expected=partial?Number(parsedRange[2])-Number(parsedRange[1])+1:size;
  const reader=upstream.body.getReader();
  const limited=new ReadableStream({
    async pull(controller){
      try{
        const part=await readSocialChunk(reader);
        if(part.done){if(expected&&received!==expected)throw Error("Unduhan terputus sebelum seluruh file diterima.");controller.close();return;}
        received+=part.value.byteLength;
        if(received>MAX_BYTES||(expected&&received>expected))throw Error("Ukuran unduhan tidak sesuai dengan ukuran sumber.");
        controller.enqueue(part.value);
      }catch(error){controller.error(error);await reader.cancel().catch(()=>{});}
    },
    async cancel(reason){await reader.cancel(reason).catch(()=>{});}
  });
  const headers=new Headers({
    "content-type":upstream.headers.get("content-type")||"application/octet-stream",
    "content-disposition":(inline?'inline':'attachment')+'; filename="'+fileName(parsed.filenameUrl||parsed.url,parsed.ext)+'"',
    "cache-control":"no-store",
    "x-content-type-options":"nosniff"
  });
  if(inline){headers.set("Content-Security-Policy","sandbox; default-src 'none'");headers.set("Cross-Origin-Resource-Policy","same-origin");}
  for(const name of ["content-length","content-range","accept-ranges","etag","last-modified"])if(upstream.headers.get(name))headers.set(name,upstream.headers.get(name));
  if(!headers.has("accept-ranges"))headers.set("accept-ranges","none");
  return new Response(limited,{status:upstream.status,headers});
}

const AUDD_MAX_BYTES=10*1024*1024;
const MAX_YOUTUBE_BYTES=500*1024*1024;
const MUSIC_RATE_BUCKETS=new Map();
function isYouTubeUrl(raw){
  try{const u=new URL(raw),h=u.hostname.toLowerCase();return ["http:","https:"].includes(u.protocol)&&["youtube.com","www.youtube.com","m.youtube.com","music.youtube.com","youtu.be","www.youtu.be","youtube-nocookie.com","www.youtube-nocookie.com"].includes(h);}catch{return false;}
}
const PIPED_PUBLIC_INSTANCES=[
"https://pipedapi.ducks.party","https://pipedapi.kavin.rocks","https://pipedapi.leptons.xyz","https://pipedapi.nosebs.ru",
"https://pipedapi-libre.kavin.rocks","https://piped-api.privacy.com.de","https://pipedapi.adminforge.de",
"https://api.piped.yt","https://pipedapi.drgns.space","https://pipedapi.owo.si",
"https://pipedapi.ducks.party","https://piped-api.codespace.cz","https://pipedapi.reallyaweso.me",
"https://api.piped.private.coffee","https://pipedapi.darkness.services","https://pipedapi.orangenet.cc"
];
const INVIDIOUS_PUBLIC_INSTANCES=["https://inv.nadeko.net","https://invidious.nerdvpn.de","https://invidious.tiekoetter.com"];
const HYBRID_MEDIA_ROOTS=["kavin.rocks","leptons.xyz","nosebs.ru","privacy.com.de","adminforge.de","piped.yt","drgns.space","owo.si","ducks.party","codespace.cz","reallyaweso.me","private.coffee","darkness.services","orangenet.cc"];
function youtubeVideoId(raw){
  try{
    const u=new URL(raw),host=u.hostname.toLowerCase();
    if(host==="youtu.be"||host==="www.youtu.be")return u.pathname.split("/").filter(Boolean)[0]||null;
    const queryId=u.searchParams.get("v");
    if(queryId)return queryId;
    const pathMatch=u.pathname.match(/^\/(?:shorts|embed|live|v)\/([A-Za-z0-9_-]{6,20})(?:\/|$)/);
    return pathMatch?.[1]||null;
  }catch{return null;}
}
function isYouTubeVideoUrl(raw){
  if(!isYouTubeUrl(raw))return false;
  const id=youtubeVideoId(raw);
  return Boolean(id&&/^[A-Za-z0-9_-]{11}$/.test(id));
}
function hybridProviderRoot(host){
  const labels=String(host||"").toLowerCase().split(".").filter(Boolean);
  if(labels.length<2)return labels.join(".");
  const lastTwo=labels.slice(-2).join(".");
  const compound=new Set(["com.de","co.uk","org.uk","com.au","net.au","co.nz","com.br","co.jp","com.sg"]);
  return compound.has(lastTwo)&&labels.length>=3?labels.slice(-3).join("."):lastTwo;
}
function hybridIsPipedApiInstance(raw){
  try{const u=new URL(raw);return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&(/^(?:pipedapi(?:-libre)?|piped-api)\.[a-z0-9.-]+$/i.test(u.hostname)||/^api\.piped\.[a-z0-9.-]+$/i.test(u.hostname));}catch{return false;}
}
function hybridMediaUrl(raw,trustedOrigin){
  try{
    const u=new URL(raw,trustedOrigin||undefined);
    if(u.protocol!=="https:"||u.username||u.password)return null;
    const h=u.hostname.toLowerCase();
    if(h==="googlevideo.com"||h.endsWith(".googlevideo.com"))return u;
    if(HYBRID_MEDIA_ROOTS.some(root=>h===root||h.endsWith("."+root)))return u;
    if(trustedOrigin){
      const trusted=new URL(trustedOrigin);
      if(u.origin===trusted.origin)return u;
      const root=hybridProviderRoot(trusted.hostname);
      if(root&&(h===root||h.endsWith("."+root)))return u;
    }
    return null;
  }catch{return null;}
}
function hybridVideoHeight(item,url){
  const direct=Number(item?.height);if(Number.isFinite(direct)&&direct>=100&&direct<=4320)return direct;
  for(const label of [item?.qualityLabel,item?.quality,item?.resolution,item?.size,item?.label].filter(Boolean).map(String)){
    const dimensions=label.match(/\d{2,4}\s*[x×]\s*(\d{2,4})/i);if(dimensions)return Number(dimensions[1]);
    const p=label.match(/(?:^|\D)(\d{3,4})\s*p(?:\D|$)/i);if(p)return Number(p[1]);
  }
  const itag=Number(url?.searchParams?.get("itag")||item?.itag);
  return ({18:360,22:720,37:1080,59:480,78:480,82:360,83:480,84:720,85:1080,133:240,134:360,135:480,136:720,137:1080,160:144,264:1440,266:2160,271:1440,272:2160,298:720,299:1080,308:1440,313:2160,315:2160,337:2160,401:2160,402:4320,571:4320})[itag]||0;
}
function hybridFormatSizeBytes(item){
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
function hybridVideoFormat(item,instance,progressiveSource=false,adaptiveSource=false){
  const mime=String(item?.mimeType||item?.type||item?.mime_type||item?.mime||"").toLowerCase(),container=String(item?.format||item?.container||item?.ext||"").toLowerCase();
  const url=hybridMediaUrl(item?.url||item?.urlTemplate||"",instance),height=hybridVideoHeight(item,url);
  const itag=Number(url?.searchParams?.get("itag")||item?.itag),declaredExt=String(item?.ext||"").toLowerCase();
  const mp4=mime.includes("video/mp4")||mime.includes("video/x-m4v")||container.includes("mpeg_4")||container==="mp4"||container==="m4v"||declaredExt==="mp4"||String(url?.searchParams?.get("mime")||"").toLowerCase().includes("video/mp4")||(/\.mp4(?:$|[?#])/i.test(url?.pathname||""))||(progressiveSource&&[18,22,37,59,78,82,83,84,85,264,266,401,402].includes(itag));
  const webm=mime.includes("video/webm")||container==="webm"||declaredExt==="webm"||(/\.webm(?:$|[?#])/i.test(url?.pathname||""))||(progressiveSource&&[337,571].includes(itag));
  const ext=mp4?"mp4":webm?"webm":"";
  const videoOnly=adaptiveSource||item?.videoOnly===true||item?.isVideoOnly===true||item?.video_only===true||item?.hasAudio===false||item?.has_audio===false;
  if(!url||![144,180,240,360,480,720,1080,1440,2160,4320].includes(height)||!ext)return null;
  return {mode:"video",height,quality:height+"p",ext,mimeType:ext==="webm"?"video/webm":"video/mp4",url:url.toString(),bitrate:Number(item.bitrate)||0,sizeBytes:hybridFormatSizeBytes(item),videoOnly};
}
function hybridAudioFormat(item,instance){
  const mime=String(item?.mimeType||item?.type||"").toLowerCase(),container=String(item?.format||item?.container||"").toLowerCase(),url=hybridMediaUrl(item?.url||"",instance);
  if(!url||!(mime.startsWith("audio/")||["m4a","mp3","webm","opus","ogg"].includes(container)))return null;
  let ext=container==="mpeg"?"mp3":container==="mp4"?"m4a":container;
  if(!["m4a","mp3","webm","opus","ogg","wav","flac"].includes(ext)){if(mime.includes("audio/mp4"))ext="m4a";else if(mime.includes("audio/mpeg"))ext="mp3";else if(mime.includes("audio/webm"))ext="webm";else return null;}
  return {mode:"audio",height:0,quality:String(item.quality||item.audioQuality||item.bitrate||"Audio"),ext,mimeType:mime.split(";")[0],url:url.toString(),bitrate:Number(item.bitrate)||0,sizeBytes:hybridFormatSizeBytes(item)};
}
function dedupeHybridFormats(formats){
  // Googlevideo signed URLs can share the same /videoplayback path while carrying
  // different client signatures, expiry values and CDN tokens. Deduplicate only
  // identical URLs; stripping the query string silently discarded failover URLs.
  const seen=new Set();return formats.filter(f=>{const key=f.mode+":"+f.height+":"+f.ext+":"+(f.videoOnly?"video-only":"muxed")+":"+(f.instance||"")+":"+String(f.url||"");if(seen.has(key))return false;seen.add(key);return true;}).sort((a,b)=>a.mode===b.mode?(a.mode==="video"?a.height-b.height:b.bitrate-a.bitrate):a.mode==="video"?-1:1);
}
async function hybridFetchJson(url,parentSignal,homeFetch=null){
  let lastError=null;
  for(let attempt=0;attempt<(homeFetch?1:2);attempt++){
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),attempt?3000:5000);
    const abort=()=>controller.abort();
    if(parentSignal){if(parentSignal.aborted)controller.abort();else parentSignal.addEventListener("abort",abort,{once:true});}
    try{
      const response=await (homeFetch||fetch)(url,{headers:{accept:"application/json","user-agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"},signal:controller.signal,cache:"no-store"});
      if(!response.ok){
        const status=response.status;await response.body?.cancel().catch(()=>{});
        if(!homeFetch&&attempt===0&&[500,502,503,504].includes(status)){await new Promise(resolve=>setTimeout(resolve,300));continue;}
        throw new Error("HTTP "+status);
      }
      if(!(response.headers.get("content-type")||"").toLowerCase().includes("json")){if(homeFetch)await response.body?.cancel().catch(()=>{});throw new Error("Respons bukan JSON");}
      return await response.json();
    }catch(error){
      lastError=error;
      if(homeFetch||parentSignal?.aborted||attempt>0||/HTTP (?:403|404|429)/.test(String(error?.message||error)))throw error;
      await new Promise(resolve=>setTimeout(resolve,250));
    }finally{clearTimeout(timer);parentSignal?.removeEventListener("abort",abort);}
  }
  throw lastError||new Error("Provider tidak merespons.");
}
let hybridPipedRegistryCache=null,hybridPipedRegistryAt=0;
let hybridInvidiousRegistryCache=null,hybridInvidiousRegistryAt=0;
async function currentHybridPipedInstances(homeFetch=null){
  if(hybridPipedRegistryCache&&Date.now()-hybridPipedRegistryAt<300000)return hybridPipedRegistryCache.slice();
  const fallback=PIPED_PUBLIC_INSTANCES.slice();
  try{
    const response=await (homeFetch||fetch)("https://raw.githubusercontent.com/TeamPiped/documentation/main/content/docs/public-instances/index.md",{headers:{accept:"text/plain"},signal:AbortSignal.timeout(2500),cache:"no-store"});
    if(!response.ok){if(homeFetch)await response.body?.cancel().catch(()=>{});throw new Error("Piped directory HTTP "+response.status);}
    const markdown=await response.text();
    const found=[...markdown.matchAll(/https:\/\/(?:pipedapi(?:-libre)?|piped-api|api\.piped)\.[a-z0-9.-]+/gi)].map(match=>match[0].replace(/\/$/,""));
    const safe=found.filter(origin=>{try{const u=new URL(origin);return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&hybridIsPipedApiInstance(origin);}catch{return false;}});
    hybridPipedRegistryCache=[...new Set([...fallback,...safe])].slice(0,24);
  }catch{hybridPipedRegistryCache=fallback;}
  hybridPipedRegistryAt=Date.now();
  return hybridPipedRegistryCache.slice();
}
async function currentHybridInvidiousInstances(){
  if(hybridInvidiousRegistryCache&&Date.now()-hybridInvidiousRegistryAt<300000)return hybridInvidiousRegistryCache.slice();
  const fallback=INVIDIOUS_PUBLIC_INSTANCES.slice();
  try{
    const response=await fetch("https://api.invidious.io/instances.json?sort_by=type,health",{headers:{accept:"application/json"},signal:AbortSignal.timeout(2500),cache:"no-store"});
    if(!response.ok)throw new Error("Invidious directory HTTP "+response.status);
    const rows=await response.json();if(!Array.isArray(rows))throw new Error("Invidious directory response invalid");
    const discovered=rows.map(row=>{
      const meta=Array.isArray(row)?row[1]:row;
      const raw=Array.isArray(row)?(meta?.uri||row[0]):row?.uri;
      try{const normalized=/^https:\/\//i.test(String(raw||""))?String(raw):"https://"+String(raw||"");const u=new URL(normalized);const unhealthy=u.hostname.toLowerCase()==="yt.chocolatemoo53.com";return !unhealthy&&u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&meta?.api===true&&meta?.cors===true&&!u.hostname.endsWith(".onion")?u.origin:null;}catch{return null;}
    }).filter(Boolean);
    hybridInvidiousRegistryCache=[...new Set([...discovered,...fallback])].slice(0,20);
  }catch{hybridInvidiousRegistryCache=fallback;}
  hybridInvidiousRegistryAt=Date.now();
  return hybridInvidiousRegistryCache.slice();
}

// Search-only directory: some healthy public Invidious instances expose a
// working server-side search API but are intentionally excluded from stream
// probing. Keep discovery separate so they never become media-download origins.
const INVIDIOUS_SEARCH_FALLBACK_INSTANCES=["https://yt.chocolatemoo53.com"];
let hybridInvidiousSearchRegistryCache=null,hybridInvidiousSearchRegistryAt=0;
async function currentHybridInvidiousSearchInstances(homeFetch=null){
  if(hybridInvidiousSearchRegistryCache&&Date.now()-hybridInvidiousSearchRegistryAt<300000)return hybridInvidiousSearchRegistryCache.slice();
  const fallback=INVIDIOUS_SEARCH_FALLBACK_INSTANCES.slice();
  try{
    const response=await (homeFetch||fetch)("https://api.invidious.io/instances.json?sort_by=type,health",{headers:{accept:"application/json"},signal:AbortSignal.timeout(3500),cache:"no-store"});
    if(!response.ok){if(homeFetch)await response.body?.cancel().catch(()=>{});throw new Error("Invidious search directory HTTP "+response.status);}
    const rows=await response.json();if(!Array.isArray(rows))throw new Error("Invidious search directory response invalid");
    const discovered=rows.map(row=>{
      const meta=Array.isArray(row)?row[1]:row;
      const raw=Array.isArray(row)?(meta?.uri||row[0]):row?.uri;
      try{
        const normalized=/^https:\/\//i.test(String(raw||""))?String(raw):"https://"+String(raw||"");
        const u=new URL(normalized);
        const safe=u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&u.pathname==="/"&&!u.search&&!u.hash&&!u.hostname.endsWith(".onion");
        const healthy=meta?.api===true&&meta?.monitor?.down!==true&&(!meta?.monitor?.last_status||Number(meta.monitor.last_status)===200);
        return safe&&healthy?u.origin:null;
      }catch{return null;}
    }).filter(Boolean);
    hybridInvidiousSearchRegistryCache=[...new Set([...fallback,...discovered,...INVIDIOUS_PUBLIC_INSTANCES])].slice(0,24);
  }catch{
    hybridInvidiousSearchRegistryCache=[...new Set([...fallback,...INVIDIOUS_PUBLIC_INSTANCES])];
  }
  hybridInvidiousSearchRegistryAt=Date.now();
  return hybridInvidiousSearchRegistryCache.slice();
}
const HYBRID_PROVIDER_HEALTH=new Map();
async function hybridProbeGroup(instances,pathFor,parser){
  const provider=parser===hybridFromPiped?"Piped":"Invidious",now=Date.now();
  const ordered=instances.slice().sort((a,b)=>{
    const ah=HYBRID_PROVIDER_HEALTH.get(a)||{},bh=HYBRID_PROVIDER_HEALTH.get(b)||{};
    const ac=Number(ah.cooldownUntil)||0,bc=Number(bh.cooldownUntil)||0;
    if((ac>now)!==(bc>now))return ac>now?1:-1;
    return (Number(bh.lastSuccess)||0)-(Number(ah.lastSuccess)||0);
  });
  const ready=ordered.filter(instance=>(Number(HYBRID_PROVIDER_HEALTH.get(instance)?.cooldownUntil)||0)<=now);
  const candidates=ready.length?ready:ordered;
  const settled=await Promise.all(candidates.map(async instance=>{
    try{
      const data=await hybridFetchJson(instance+pathFor);
      const result=parser(data,instance);
      if(!result)throw new Error("Metadata tidak memuat stream MP4 yang didukung.");
      HYBRID_PROVIDER_HEALTH.set(instance,{lastSuccess:Date.now(),cooldownUntil:0,failures:0});
      return {ok:true,result};
    }catch(error){
      const message=String(error?.message||"permintaan gagal").slice(0,150);
      const status=Number(message.match(/HTTP (\d{3})/i)?.[1])||0;
      const previous=HYBRID_PROVIDER_HEALTH.get(instance)||{};
      const failures=Math.min(5,(Number(previous.failures)||0)+1);
      const cooldown=status===429?120000:status===403?180000:status>=500?45000:/timeout|abort|network|fetch/i.test(message)?60000:30000;
      HYBRID_PROVIDER_HEALTH.set(instance,{lastSuccess:Number(previous.lastSuccess)||0,cooldownUntil:Date.now()+Math.min(300000,cooldown*Math.min(2,failures)),failures});
      return {ok:false,diagnostic:{provider,instance,error:message}};
    }
  }));
  return {results:settled.filter(item=>item.ok).map(item=>item.result),diagnostics:settled.filter(item=>!item.ok).map(item=>item.diagnostic)};
}
function hybridFromPiped(data,instance){
  const formats=dedupeHybridFormats([...(Array.isArray(data.videoStreams)?data.videoStreams.map(item=>hybridVideoFormat(item,instance)).filter(Boolean):[]),...(Array.isArray(data.audioStreams)?data.audioStreams.map(item=>hybridAudioFormat(item,instance)).filter(Boolean):[])]);
  const hasUsableVideo=formats.some(item=>item.mode==="video"&&["mp4","webm"].includes(item.ext)&&(!item.videoOnly||formats.some(audio=>audio.mode==="audio"&&(item.ext==="webm"?["webm","opus"].includes(audio.ext):audio.ext==="m4a"))));
  const isLive=Boolean(data.isLive||data.isLiveStream||data.is_live||data.is_live_stream||data.liveStream||data.livestream);
  const isUpcoming=Boolean(data.isUpcoming||data.is_upcoming);
  if((!hasUsableVideo&&!isLive&&!isUpcoming)||!data.title)return null;
  return {ok:true,providerReady:true,providerName:"Hybrid",provider:"Piped",instance,title:String(data.title).slice(0,300),thumbnail:typeof data.thumbnailUrl==="string"?data.thumbnailUrl:null,duration:Number(data.duration)||null,uploader:String(data.uploader||"").slice(0,160),isLive,isUpcoming,formats:formats.map((f,i)=>({...f,id:"f"+i})),message:isLive?"Siaran langsung terdeteksi.":"Stream tersedia dari instance komunitas."};
}
function hybridFromInvidious(data,instance){
  const adaptive=Array.isArray(data.adaptiveFormats)?data.adaptiveFormats:Array.isArray(data.adaptive_formats)?data.adaptive_formats:[];
  const formats=dedupeHybridFormats([...((Array.isArray(data.formatStreams)?data.formatStreams:Array.isArray(data.format_streams)?data.format_streams:[]).map(item=>hybridVideoFormat(item,instance,true)).filter(Boolean)),...adaptive.map(item=>String(item?.type||item?.mimeType||"").toLowerCase().startsWith("video/")?hybridVideoFormat(item,instance,true,true):hybridAudioFormat(item,instance)).filter(Boolean)]);
  const hasUsableVideo=formats.some(item=>item.mode==="video"&&["mp4","webm"].includes(item.ext)&&(!item.videoOnly||formats.some(audio=>audio.mode==="audio"&&(item.ext==="webm"?["webm","opus"].includes(audio.ext):audio.ext==="m4a"))));
  const isLive=Boolean(data.liveNow||data.isLive||data.is_live||data.liveStream);
  const isUpcoming=Boolean(data.isUpcoming||data.is_upcoming);
  if((!hasUsableVideo&&!isLive&&!isUpcoming)||!data.title)return null;const thumb=Array.isArray(data.videoThumbnails)?data.videoThumbnails.find(x=>x.quality==="maxresdefault")||data.videoThumbnails[0]:null;
  return {ok:true,providerReady:true,providerName:"Hybrid",provider:"Invidious",instance,title:String(data.title).slice(0,300),thumbnail:typeof thumb?.url==="string"?thumb.url:null,duration:Number(data.lengthSeconds)||null,uploader:String(data.author||"").slice(0,160),isLive,isUpcoming,formats:formats.map((f,i)=>({...f,id:"f"+i})),message:isLive?"Siaran langsung terdeteksi.":"Stream tersedia dari instance komunitas."};
}
const HYBRID_INNERTUBE_CLIENTS=[
  {name:"ANDROID",version:"20.10.38",header:"3",context:{clientName:"ANDROID",clientVersion:"20.10.38",androidSdkVersion:34,hl:"en",gl:"US"},ua:"com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip"},
  {name:"IOS",version:"20.10.4",header:"5",context:{clientName:"IOS",clientVersion:"20.10.4",deviceModel:"iPhone16,2",osName:"iPhone",osVersion:"18.0.1",hl:"en",gl:"US"},ua:"com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_0_1 like Mac OS X)"},
  {name:"TVHTML5",version:"7.20250612.16.00",header:"7",context:{clientName:"TVHTML5",clientVersion:"7.20250612.16.00",clientScreen:"TV",hl:"en",gl:"US"},ua:"Mozilla/5.0 (SMART-TV; LINUX; Tizen 8.0) AppleWebKit/537.36"}
];
function hybridYouTubeLiveState(details={},liveDetails={},streaming={},playability=""){
  const flag=value=>value===true||value===1||/^(?:true|1|yes)$/i.test(String(value??"").trim());
  const duration=Number(details.lengthSeconds)||0;
  const startValue=liveDetails.startTimestamp||liveDetails.startTime||liveDetails.start_time||"";
  const startMs=Date.parse(startValue);
  const hasEnd=Boolean(liveDetails.endTimestamp||liveDetails.endTime||liveDetails.end_time);
  const hasManifest=Boolean(streaming.hlsManifestUrl||streaming.dashManifestUrl);
  const liveContent=flag(details.isLiveContent)||flag(details.is_live_content)||flag(details.isLive);
  const isUpcoming=flag(liveDetails.isUpcoming)||flag(liveDetails.is_upcoming)||(Number.isFinite(startMs)&&startMs>Date.now()&&!hasEnd)||(playability==="LIVE_STREAM_OFFLINE"&&Number.isFinite(startMs)&&startMs>Date.now()&&!hasEnd);
  // YouTube can expose an elapsed lengthSeconds while a broadcast is still live.
  // An active HLS/DASH manifest plus live-content metadata is stronger evidence
  // than duration alone; do not misclassify that stream as a finished archive.
  const isLive=!isUpcoming&&!hasEnd&&(flag(liveDetails.isLiveNow)||flag(liveDetails.is_live_now)||flag(details.isLive)||(liveContent&&hasManifest&&(playability==="OK"||!playability))||(liveContent&&duration<=0&&(playability==="OK"||Boolean(startValue))));
  const isLiveArchive=liveContent&&!isLive&&!isUpcoming&&(duration>0||hasEnd||playability==="LIVE_STREAM_OFFLINE");
  return {isLive,isUpcoming,isLiveArchive};
}
async function hybridInnerTubePlayer(videoId,client){
  const response=await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false",{
    method:"POST",
    headers:{"content-type":"application/json","accept":"application/json","origin":"https://www.youtube.com","referer":"https://www.youtube.com/","user-agent":client.ua,"x-youtube-client-name":client.header,"x-youtube-client-version":client.version},
    body:JSON.stringify({context:{client:client.context},videoId,contentCheckOk:true,racyCheckOk:true}),
    signal:AbortSignal.timeout(6500),cache:"no-store"
  });
  const data=await response.json().catch(()=>null);
  if(!response.ok||!data)throw new Error("YouTube InnerTube "+client.name+" HTTP "+response.status);
  const details=data.videoDetails||{},micro=data.microformat?.playerMicroformatRenderer||{},liveDetails=micro.liveBroadcastDetails||{},streaming=data.streamingData||{};
  const playability=String(data.playabilityStatus?.status||"");
  const {isLive,isUpcoming,isLiveArchive}=hybridYouTubeLiveState(details,liveDetails,streaming,playability);
  if(playability&&playability!=="OK"&&!(playability==="LIVE_STREAM_OFFLINE"&&(isUpcoming||isLiveArchive)))throw new Error("YouTube "+client.name+": "+playability+" "+String(data.playabilityStatus?.reason||"").slice(0,90));
  const progressive=(Array.isArray(streaming.formats)?streaming.formats:[])
    .map(item=>hybridVideoFormat(item,"https://www.youtube.com",true,false)).filter(Boolean);
  const adaptive=(Array.isArray(streaming.adaptiveFormats)?streaming.adaptiveFormats:[])
    .map(item=>String(item?.mimeType||item?.type||"").toLowerCase().startsWith("video/")
      ?hybridVideoFormat(item,"https://www.youtube.com",false,true)
      :hybridAudioFormat(item,"https://www.youtube.com")).filter(Boolean);
  const formats=dedupeHybridFormats([...progressive,...adaptive]);
  const usable=formats.some(item=>item.mode==="video"&&["mp4","webm"].includes(item.ext)&&(!item.videoOnly||formats.some(audio=>audio.mode==="audio"&&(item.ext==="webm"?["webm","opus","ogg"].includes(audio.ext):["m4a","aac","mp3"].includes(audio.ext)))));
  if(!usable&&!isLive&&!isUpcoming&&!isLiveArchive)throw new Error("YouTube "+client.name+" tidak mengembalikan URL MP4/WebM langsung yang dapat dipakai.");
  const thumbs=Array.isArray(details.thumbnail?.thumbnails)?details.thumbnail.thumbnails:[];
  const thumbnail=thumbs.slice().sort((a,b)=>(Number(b.width)||0)-(Number(a.width)||0))[0]?.url||null;
  const liveManifest=hybridMediaUrl(streaming.hlsManifestUrl||"","https://www.youtube.com");
  return {ok:true,providerReady:true,providerName:"Hybrid",provider:"YouTube InnerTube",instance:"https://www.youtube.com",videoId,title:String(details.title||"Video YouTube").slice(0,300),thumbnail,duration:Number(details.lengthSeconds)||null,uploader:String(details.author||"").slice(0,160),isLive,isUpcoming,isLiveArchive,liveStatus:isLive?"LIVE":isUpcoming?"UPCOMING":isLiveArchive?"ARCHIVE":null,liveManifestUrl:liveManifest?.href||null,liveManifestAvailable:Boolean(liveManifest||streaming.dashManifestUrl),liveEmbedUrl:"https://www.youtube-nocookie.com/embed/"+videoId,formats:formats.map((item,index)=>({...item,id:"f"+index,instance:"https://www.youtube.com",provider:"YouTube InnerTube"})),message:isLive?"Siaran langsung YouTube terdeteksi.":isUpcoming?"Siaran YouTube akan dimulai.":isLiveArchive?"Arsip siaran YouTube terdeteksi.":"Stream YouTube tersedia melalui jalur cadangan."};
}
function youtubeIsoDurationSeconds(value) {
  const match = String(value || "").match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!match) return 0;
  return (Number(match[1] || 0) * 3600) + (Number(match[2] || 0) * 60) + Number(match[3] || 0);
}

async function youtubePublicMetadata(request, env) {
  const requestUrl = new URL(request.url);
  const ids = [...new Set(String(requestUrl.searchParams.get("ids") || "")
    .split(",").map(value => value.trim()).filter(value => /^[A-Za-z0-9_-]{11}$/.test(value)))].slice(0, 15);
  if (!ids.length) return json({ ok: false, error: "Masukkan satu atau lebih ID video YouTube yang valid." }, 400);

  const metadata = new Map();
  const apiKey = String(env?.YOUTUBE_API_KEY || env?.YOUTUBE_DATA_API_KEY || "").trim();
  if (apiKey) {
    try {
      const endpoint = new URL("https://www.googleapis.com/youtube/v3/videos");
      endpoint.searchParams.set("part", "contentDetails");
      endpoint.searchParams.set("id", ids.join(","));
      endpoint.searchParams.set("key", apiKey);
      const response = await fetch(endpoint.href, {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(6500),
        cache: "no-store"
      });
      const data = await response.json().catch(() => null);
      if (response.ok && Array.isArray(data?.items)) {
        for (const item of data.items) {
          const id = String(item?.id || "");
          const seconds = youtubeIsoDurationSeconds(item?.contentDetails?.duration);
          if (ids.includes(id) && seconds > 0 && seconds <= 86400) metadata.set(id, seconds);
        }
      }
    } catch {}
  }

  const missing = ids.filter(id => !metadata.has(id));
  const clients = [HYBRID_INNERTUBE_CLIENTS[0], HYBRID_INNERTUBE_CLIENTS[2]].filter(Boolean);
  const queue = missing.slice();
  const workers = Array.from({ length: Math.min(4, queue.length) }, async () => {
    while (queue.length) {
      const id = queue.shift();
      for (const client of clients) {
        try {
          const response = await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "accept": "application/json",
              "origin": "https://www.youtube.com",
              "referer": "https://www.youtube.com/",
              "user-agent": client.ua,
              "x-youtube-client-name": client.header,
              "x-youtube-client-version": client.version
            },
            body: JSON.stringify({ context: { client: client.context }, videoId: id }),
            signal: AbortSignal.timeout(5500),
            cache: "no-store"
          });
          const data = await response.json().catch(() => null);
          const seconds = Number(data?.videoDetails?.lengthSeconds || 0);
          if (response.ok && seconds > 0 && seconds <= 86400) {
            metadata.set(id, Math.floor(seconds));
            break;
          }
        } catch {}
      }
    }
  });
  await Promise.all(workers);
  return json({
    ok: true,
    items: ids.map(id => ({ id, durationSeconds: metadata.get(id) || 0 }))
  });
}

async function hybridInnerTubeGroup(videoId){
  const settled=await Promise.all(HYBRID_INNERTUBE_CLIENTS.map(async client=>{
    try{return {ok:true,result:await hybridInnerTubePlayer(videoId,client)}}
    catch(error){return {ok:false,diagnostic:{provider:"YouTube InnerTube "+client.name,error:String(error?.message||error).slice(0,150)}}}
  }));
  return {results:settled.filter(item=>item.ok).map(item=>item.result),diagnostics:settled.filter(item=>!item.ok).map(item=>item.diagnostic)};
}
async function hybridYoutubeInfo(request){
  const raw=new URL(request.url).searchParams.get("url")||"";
  if(!isYouTubeUrl(raw))return json({error:"URL YouTube tidak valid."},400);
  const id=youtubeVideoId(raw);
  if(!id||!/^[A-Za-z0-9_-]{6,20}$/.test(id))return json({error:"ID video YouTube tidak valid."},400);
  // Start the official YouTube player probe immediately. Public Piped/Invidious
  // directories can be slow or unavailable; they must not block Live detection.
  const [piped,inv,innerTube]=await Promise.all([
    currentHybridPipedInstances(),
    currentHybridInvidiousInstances(),
    hybridInnerTubeGroup(id)
  ]);
  const innerTubeLive=innerTube.results.find(item=>item.isLive||item.isUpcoming);
  if(innerTubeLive){
    const formats=dedupeHybridFormats(innerTube.results.flatMap(result=>(result.formats||[]).map(format=>({...format,instance:format.instance||result.instance,provider:format.provider||result.provider}))));
    const liveSource=innerTube.results.find(item=>item.isLive&&item.liveManifestUrl);
    const liveManifestUrl=liveSource?.liveManifestUrl||innerTubeLive.liveManifestUrl||null;
    return json({...innerTubeLive,videoId:id,isLive:Boolean(innerTubeLive.isLive),isUpcoming:Boolean(innerTubeLive.isUpcoming),isLiveArchive:false,liveStatus:innerTubeLive.isLive?"LIVE":"UPCOMING",liveManifestUrl,liveManifestAvailable:Boolean(liveManifestUrl||innerTube.results.some(item=>item.liveManifestAvailable)),liveEmbedUrl:"https://www.youtube-nocookie.com/embed/"+id,providerReady:true,formats:formats.map((format,index)=>({...format,id:"f"+index})),providers:innerTube.results.map(item=>({provider:item.provider,instance:item.instance,formatCount:item.formats?.length||0})),diagnostics:innerTube.diagnostics.slice(0,20)});
  }
  const [pipedProbe,invProbe]=await Promise.all([
    hybridProbeGroup(piped.slice(0,10),"/streams/"+encodeURIComponent(id),hybridFromPiped),
    hybridProbeGroup(inv.slice(0,6),"/api/v1/videos/"+encodeURIComponent(id)+"?local=true",hybridFromInvidious)
  ]);
  const available=[...innerTube.results,...pipedProbe.results,...invProbe.results];
  const diagnostics=[...innerTube.diagnostics,...pipedProbe.diagnostics,...invProbe.diagnostics];
  if(available.length){
    const liveStateSource=available.find(item=>item.isLive||item.isUpcoming||item.isLiveArchive);
    const innerTubeState=available.find(item=>item.provider==="YouTube InnerTube"&&(item.isLive||item.isUpcoming||item.isLiveArchive))||available.find(item=>item.provider==="YouTube InnerTube");
    const stateSource=liveStateSource||innerTubeState||available[0];
    const isLive=Boolean(stateSource?.isLive);
    const isUpcoming=Boolean(stateSource?.isUpcoming);
    const isLiveArchive=Boolean(stateSource?.isLiveArchive);
    const primary=liveStateSource||innerTubeState||available.find(item=>(item.formats||[]).some(format=>format.mode==="video"&&!format.videoOnly))||available[0];
    const formats=dedupeHybridFormats(available.flatMap(result=>(result.formats||[]).map(format=>({...format,instance:format.instance||result.instance,provider:format.provider||result.provider}))));
    const liveSource=available.find(item=>item.isLive&&item.liveManifestUrl);
    const liveManifestUrl=liveSource?.liveManifestUrl||primary.liveManifestUrl||null;
    return json({...primary,videoId:id,isLive,isUpcoming,isLiveArchive,liveStatus:isLive?"LIVE":isUpcoming?"UPCOMING":isLiveArchive?"ARCHIVE":null,liveManifestUrl,liveManifestAvailable:Boolean(liveManifestUrl||available.some(item=>item.liveManifestAvailable)),liveEmbedUrl:"https://www.youtube-nocookie.com/embed/"+id,providerReady:true,formats:formats.map((format,index)=>({...format,id:"f"+index})),providers:available.map(item=>({provider:item.provider,instance:item.instance,formatCount:item.formats?.length||0})),diagnostics:diagnostics.slice(0,20)});
  }
  let preview={};
  try{const u=new URL("https://www.youtube.com/oembed");u.searchParams.set("url",raw);u.searchParams.set("format","json");const res=await fetch(u.toString(),{headers:{accept:"application/json"},signal:AbortSignal.timeout(5000)});if(res.ok)preview=await res.json();}catch{}
  return json({ok:true,providerReady:false,providerName:"Hybrid",provider:"Unavailable",videoId:id,liveEmbedUrl:"https://www.youtube-nocookie.com/embed/"+id,title:String(preview.title||"Video YouTube").slice(0,300),thumbnail:typeof preview.thumbnail_url==="string"?preview.thumbnail_url:null,formats:[],providerMessage:"YouTube mengenali ID video, tetapi provider publik belum mengembalikan stream yang bisa diunduh. Tautan tetap dikenali; coba ulangi atau tunggu arsip LIVE selesai diproses.",diagnostics:diagnostics.slice(0,20)});
}
function hybridFilename(title,ext){
  const clean=String(title||"aryanzz-youtube").replace(/[\/:*?"<>|\u0000-\u001f]/g," ").replace(/\s+/g," ").trim().slice(0,90)||"aryanzz-youtube";
  return clean.toLowerCase().endsWith("."+ext)?clean:clean+"."+ext;
}
async function hybridYoutubeValidate(request){
  const u=new URL(request.url),rawStream=u.searchParams.get("url")||"",instance=u.searchParams.get("instance")||"";
  let instanceOrigin=null;
  try{
    const candidate=new URL(instance);
    if(candidate.protocol==="https:"&&!candidate.username&&!candidate.password&&!candidate.port&&candidate.pathname==="/"&&!candidate.search&&!candidate.hash)instanceOrigin=candidate.origin;
  }catch{}
  let trustedInstance;
  if(instanceOrigin){
    const staticInstances=[...PIPED_PUBLIC_INSTANCES,...INVIDIOUS_PUBLIC_INSTANCES];
    let known=staticInstances.some(candidate=>{try{return new URL(candidate).origin===instanceOrigin}catch{return false}});
    if(!known){
      const [pipedInstances,invidiousInstances]=await Promise.all([currentHybridPipedInstances(),currentHybridInvidiousInstances()]);
      known=[...pipedInstances,...invidiousInstances].some(candidate=>{try{return new URL(candidate).origin===instanceOrigin}catch{return false}});
    }
    if(known)trustedInstance=instanceOrigin;
  }
  const stream=hybridMediaUrl(rawStream,trustedInstance),ext=String(u.searchParams.get("ext")||"mp4").toLowerCase();
  if(!stream)return json({error:"URL stream tidak berasal dari host media yang diizinkan atau instance komunitas tidak dikenal."},400);
  if(!["mp4","m4a","mp3","webm","opus","ogg","wav","flac"].includes(ext))return json({error:"Format file tidak didukung."},400);
  const title=hybridFilename(u.searchParams.get("title"),ext);
  return json({ok:true,url:stream.toString(),ext,title,instance:trustedInstance||null});
}
function hybridMediaSignatureMatches(bytes,ext){
  const data=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes||[]);
  const ascii=(start,end)=>String.fromCharCode(...data.slice(start,end));
  if(ext==="mp4"||ext==="m4a")return data.length>=8&&ascii(4,8)==="ftyp";
  if(ext==="webm")return data.length>=4&&data[0]===0x1a&&data[1]===0x45&&data[2]===0xdf&&data[3]===0xa3;
  if(ext==="mp3")return data.length>=3&&(ascii(0,3)==="ID3"||(data[0]===0xff&&(data[1]&0xe0)===0xe0));
  if(ext==="ogg"||ext==="opus")return data.length>=4&&ascii(0,4)==="OggS";
  if(ext==="wav")return data.length>=12&&ascii(0,4)==="RIFF"&&ascii(8,12)==="WAVE";
  if(ext==="flac")return data.length>=4&&ascii(0,4)==="fLaC";
  return false;
}
async function hybridTrustedInstanceOrigin(raw){
  let instanceOrigin=null;
  try{
    const candidate=new URL(raw);
    if(candidate.protocol==="https:"&&!candidate.username&&!candidate.password&&!candidate.port&&candidate.pathname==="/"&&!candidate.search&&!candidate.hash)instanceOrigin=candidate.origin;
  }catch{}
  if(!instanceOrigin)return null;
  const staticInstances=[...PIPED_PUBLIC_INSTANCES,...INVIDIOUS_PUBLIC_INSTANCES];
  let known=staticInstances.some(candidate=>{try{return new URL(candidate).origin===instanceOrigin}catch{return false}});
  if(!known){
    const [pipedInstances,invidiousInstances]=await Promise.all([currentHybridPipedInstances(),currentHybridInvidiousInstances()]);
    known=[...pipedInstances,...invidiousInstances].some(candidate=>{try{return new URL(candidate).origin===instanceOrigin}catch{return false}});
  }
  return known?instanceOrigin:null;
}
async function hybridFetchMediaStream(stream,trustedInstance,range,probe){
  const host=stream.hostname.toLowerCase();
  const androidUA="Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36";
  const desktopUA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";
  const trustedReferer=trustedInstance?trustedInstance+"/":null;
  const profiles=host==="googlevideo.com"||host.endsWith(".googlevideo.com")
    ?[{ua:androidUA,referer:"https://www.youtube.com/",origin:"https://www.youtube.com"},...(trustedReferer?[{ua:androidUA,referer:trustedReferer,origin:trustedInstance}]:[]),{ua:desktopUA}]
    :host.includes("pipedproxy")
      ?[...(trustedReferer?[{ua:androidUA,referer:trustedReferer,origin:trustedInstance}]:[]),{ua:androidUA,referer:"https://piped.video/",origin:"https://piped.video"},{ua:desktopUA}]
      :[...(trustedReferer?[{ua:androidUA,referer:trustedReferer,origin:trustedInstance}]:[]),{ua:androidUA,referer:"https://www.youtube.com/",origin:"https://www.youtube.com"},{ua:desktopUA}];
  let response=null,current=stream,lastStatus=0,lastError="";
  for(let profileIndex=0;profileIndex<profiles.length;profileIndex++){
    current=stream;response=null;
    for(let redirect=0;redirect<4;redirect++){
      const profile=profiles[profileIndex],headers={accept:"*/*","user-agent":profile.ua};
      if(profile.referer)headers.referer=profile.referer;
      if(profile.origin)headers.origin=profile.origin;
      if(range&&/^bytes=\d*-\d*(?:,\d*-\d*)*$/.test(range))headers.range=range;
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),probe?10000:30000);
      try{response=await fetch(current.toString(),{headers,redirect:"manual",signal:controller.signal});}
      catch(error){lastError=String(error?.message||"network error").slice(0,150);response=null;break;}
      finally{clearTimeout(timer);}
      if(![301,302,303,307,308].includes(response.status))break;
      const loc=response.headers.get("location");if(!loc)break;
      const next=hybridMediaUrl(new URL(loc,current).toString(),trustedInstance);
      if(!next){
        await response.body?.cancel().catch(()=>{});
        return {response:null,current,lastStatus:502,lastError:"Redirect stream menuju host yang tidak diizinkan."};
      }
      current=next;
    }
    lastStatus=response?.status||0;
    const responseType=String(response?.headers?.get("content-type")||"").toLowerCase();
    const nonMedia=responseType.startsWith("text/")||responseType.includes("application/json")||responseType.includes("application/xml");
    if(response&&[200,206].includes(response.status)&&response.body&&!nonMedia)return {response,current,lastStatus,lastError:""};
    if(nonMedia){lastError="Provider mengirim halaman teks/JSON, bukan byte media.";lastStatus=502;}
    if(response?.body)await response.body.cancel().catch(()=>{});
    if(response&&![403,404,410,429,500,502,503,504].includes(response.status)&&!nonMedia)break;
  }
  return {response,current,lastStatus,lastError};
}
async function hybridYoutubeFile(request){
  const u=new URL(request.url),rawStream=u.searchParams.get("url")||"",instance=u.searchParams.get("instance")||"";
  const trustedInstance=await hybridTrustedInstanceOrigin(instance);
  const stream=hybridMediaUrl(rawStream,trustedInstance),ext=String(u.searchParams.get("ext")||"mp4").toLowerCase();
  if(!stream)return json({error:"URL stream tidak berasal dari host media yang diizinkan atau instance komunitas tidak dikenal."},400);
  if(!["mp4","m4a","mp3","webm","opus","ogg","wav","flac"].includes(ext))return json({error:"Format file tidak didukung."},400);
  const probe=u.searchParams.get("probe")==="1";
  const title=hybridFilename(u.searchParams.get("title"),ext),range=probe?"bytes=0-15":request.headers.get("range");
  let activeStream=stream,activeInstance=trustedInstance,activeProvider="primary";
  let state=await hybridFetchMediaStream(activeStream,activeInstance,range,probe);
  let response=state.response,current=state.current,lastStatus=state.lastStatus;
  const responseReady=()=>!!response&&[200,206].includes(response.status)&&!!response.body;
  // Googlevideo links are short-lived and can be tied to the egress IP that
  // created them. If a stream returns 403/404, resolve the same video again and
  // try only an exact matching format from another genuine provider/client.
  // This keeps the requested resolution/container and never fabricates media.
  if(!responseReady()&&[0,403,404,410,429,500,502,503,504].includes(lastStatus)){
    const videoId=String(u.searchParams.get("videoId")||"").trim();
    const requestedMode=String(u.searchParams.get("mode")||(ext==="mp4"||ext==="webm"?"video":"audio")).toLowerCase();
    const requestedHeight=Number(u.searchParams.get("height"))||0;
    const validId=/^[A-Za-z0-9_-]{11}$/.test(videoId);
    const validMode=requestedMode==="video"||requestedMode==="audio";
    const validHeight=requestedMode!=="video"||[144,180,240,360,480,720,1080,1440,2160,4320].includes(requestedHeight);
    if(validId&&validMode&&validHeight){
      try{
        const infoUrl=new URL("https://aryanzz.internal/api/youtube/hybrid/info");
        infoUrl.searchParams.set("url","https://www.youtube.com/watch?v="+videoId);
        const infoResponse=await hybridYoutubeInfo(new Request(infoUrl.href));
        const fresh=await infoResponse.json().catch(()=>({}));
        const seen=new Set([stream.href]);
        const candidates=(Array.isArray(fresh.formats)?fresh.formats:[])
          .filter(item=>item?.mode===requestedMode&&String(item.ext||"").toLowerCase()===ext&&
            (requestedMode!=="video"||Number(item.height)===requestedHeight)&&typeof item.url==="string")
          .sort((a,b)=>{
            const rank=item=>item.provider==="Piped"?0:item.provider==="Invidious"?1:item.provider==="YouTube InnerTube"?2:3;
            return rank(a)-rank(b);
          })
          .filter(item=>{if(seen.has(item.url))return false;seen.add(item.url);return true;})
          .slice(0,6);
        for(const candidate of candidates){
          const candidateInstance=String(candidate.instance||"");
          const candidateTrusted=await hybridTrustedInstanceOrigin(candidateInstance);
          const candidateStream=hybridMediaUrl(candidate.url,candidateTrusted);
          if(!candidateStream)continue;
          const attempt=await hybridFetchMediaStream(candidateStream,candidateTrusted,range,probe);
          if(attempt.response&&[200,206].includes(attempt.response.status)&&attempt.response.body){
            activeStream=candidateStream;activeInstance=candidateTrusted;activeProvider=String(candidate.provider||"provider");
            response=attempt.response;current=attempt.current;lastStatus=attempt.lastStatus;
            break;
          }
          if(attempt.response?.body)await attempt.response.body.cancel().catch(()=>{});
          lastStatus=attempt.lastStatus||lastStatus;
        }
      }catch(error){
        state.lastError=String(error?.message||"provider refresh gagal").slice(0,160);
      }
    }
  }
  if(!responseReady()){
    const status=lastStatus||502,host=current?.hostname||stream.hostname;
    const detail=state.lastError?(" · "+state.lastError):"";
    return json({error:"Stream tidak tersedia atau ditolak (HTTP "+status+") dari "+host+". ARYANZZ sudah mencoba pembaruan sumber yang cocok dengan kualitas yang dipilih."+detail},502);
  }
  const size=Number(response.headers.get("content-length")||0);
  if(size>MAX_YOUTUBE_BYTES){await response.body.cancel();return json({error:"File melebihi batas 500 MB."},413)}
  if(probe){
    const contentType=String(response.headers.get("content-type")||"").toLowerCase();
    if(contentType.startsWith("text/")||contentType.includes("application/json")||contentType.includes("application/xml")){
      await response.body.cancel().catch(()=>{});
      return json({error:"Provider mengirim respons non-media saat pemeriksaan stream."},502);
    }
    const reader=response.body.getReader(),chunks=[];let collected=0;
    try{
      while(collected<16){
        const part=await reader.read();
        if(part.done)break;
        if(part.value?.byteLength){chunks.push(part.value);collected+=part.value.byteLength;}
      }
    }catch(e){return json({error:"Gagal membaca byte awal stream: "+String(e.message||"network error").slice(0,120)},502)}
    finally{await reader.cancel().catch(()=>{});}
    const sample=new Uint8Array(Math.min(16,collected));let offset=0;
    for(const chunk of chunks){const take=Math.min(chunk.byteLength,sample.length-offset);if(take>0)sample.set(chunk.subarray(0,take),offset);offset+=take;if(offset>=sample.length)break;}
    const signatureValid=hybridMediaSignatureMatches(sample,ext);
    if(!signatureValid)return json({error:"Byte awal stream tidak cocok dengan format "+ext.toUpperCase()+"."},415);
    const contentRange=response.headers.get("content-range")||"";
    const totalMatch=contentRange.match(/\/(\d+)$/);
    const totalBytes=totalMatch?Number(totalMatch[1]):(response.status===200?size:null);
    return json({ok:true,status:response.status,contentType,contentLength:size||null,contentRange:contentRange||null,totalBytes:totalBytes||null,acceptRanges:response.headers.get("accept-ranges")||null,signatureValid:true,firstChunkBytes:collected,resolvedUrl:current?.toString()||activeStream.toString(),resolvedInstance:activeInstance||"",resolvedProvider:activeProvider});
  }
  const mime=ext==="mp4"?"video/mp4":ext==="m4a"?"audio/mp4":ext==="mp3"?"audio/mpeg":ext==="webm"?"video/webm":ext==="opus"?"audio/ogg":ext==="ogg"?"audio/ogg":ext==="wav"?"audio/wav":"audio/flac";
  const headers=new Headers({"content-type":mime,"content-disposition":"attachment; filename*=UTF-8''"+encodeURIComponent(title),"cache-control":"no-store","x-content-type-options":"nosniff","accept-ranges":response.headers.get("accept-ranges")||"bytes","x-aryanzz-source-provider":activeProvider});
  for(const h of ["content-length","content-range"])if(response.headers.get(h))headers.set(h,response.headers.get(h));
  let received=0;
  const limited=response.body.pipeThrough(new TransformStream({transform(chunk,controller){
    received+=chunk.byteLength;
    if(received>MAX_YOUTUBE_BYTES){controller.error(new Error("File melebihi batas 500 MB."));return;}
    controller.enqueue(chunk);
  }}));
  return new Response(limited,{status:response.status,headers});
}
function hybridThumbnailHostAllowed(url,instanceOrigin){
  const host=url.hostname.toLowerCase();
  const youtubeImage=host==="i.ytimg.com"||host==="img.youtube.com"||host==="yt3.ggpht.com"||host==="yt4.ggpht.com"||host.endsWith(".ytimg.com")||host.endsWith(".googleusercontent.com");
  const instanceImage=!!instanceOrigin&&url.origin===instanceOrigin&&/^\/(?:vi|vi_webp)\//.test(url.pathname);
  return url.protocol==="https:"&&!url.username&&!url.password&&(youtubeImage||instanceImage);
}
async function hybridYoutubeThumbnail(request){
  const u=new URL(request.url),raw=u.searchParams.get("url")||"",instance=u.searchParams.get("instance")||"";
  let image;try{image=new URL(raw)}catch{return json({error:"URL thumbnail tidak valid."},400)}
  let instanceOrigin=null;
  try{
    const candidate=new URL(instance);
    if(candidate.protocol==="https:"&&!candidate.username&&!candidate.password&&!candidate.port&&candidate.pathname==="/"&&!candidate.search&&!candidate.hash){
      const staticInstances=[...PIPED_PUBLIC_INSTANCES,...INVIDIOUS_PUBLIC_INSTANCES];
      let known=staticInstances.some(value=>{try{return new URL(value).origin===candidate.origin}catch{return false}});
      if(!known){
        const [pipedInstances,invidiousInstances]=await Promise.all([currentHybridPipedInstances(),currentHybridInvidiousInstances()]);
        known=[...pipedInstances,...invidiousInstances].some(value=>{try{return new URL(value).origin===candidate.origin}catch{return false}});
      }
      if(known)instanceOrigin=candidate.origin;
    }
  }catch{}
  if(!hybridThumbnailHostAllowed(image,instanceOrigin))return json({error:"Host thumbnail tidak termasuk sumber YouTube yang diizinkan."},400);
  let current=image,response;
  try{
    for(let i=0;i<4;i++){
      response=await fetch(current.toString(),{headers:{accept:"image/avif,image/webp,image/*"},redirect:"manual",cache:"no-store",signal:AbortSignal.timeout(15000)});
      if(![301,302,303,307,308].includes(response.status))break;
      const location=response.headers.get("location");if(!location)return json({error:"Redirect thumbnail tidak memiliki tujuan."},502);
      const next=new URL(location,current);
      if(!hybridThumbnailHostAllowed(next,instanceOrigin))return json({error:"Redirect thumbnail menuju host yang tidak diizinkan."},502);
      current=next;
    }
  }catch(error){return json({error:"Gagal mengambil thumbnail: "+String(error.message||"network error").slice(0,120)},502)}
  if(!response||response.status!==200||!response.body)return json({error:"Thumbnail tidak tersedia (HTTP "+(response?.status||502)+")."},502);
  const contentType=String(response.headers.get("content-type")||"").split(";")[0].toLowerCase();
  if(!contentType.startsWith("image/")){await response.body.cancel().catch(()=>{});return json({error:"Sumber tidak mengirim gambar thumbnail."},502)}
  const size=Number(response.headers.get("content-length")||0);
  if(size>15*1024*1024){await response.body.cancel();return json({error:"Thumbnail melebihi batas 15 MB."},413)}
  const ext=contentType==="image/webp"?"webp":contentType==="image/png"?"png":contentType==="image/avif"?"avif":"jpg";
  const filename=hybridFilename((u.searchParams.get("title")||"aryanzz-thumbnail").replace(/\.[^.]+$/,""),ext);
  let received=0;
  const limited=response.body.pipeThrough(new TransformStream({transform(chunk,controller){received+=chunk.byteLength;if(received>15*1024*1024){controller.error(new Error("Thumbnail melebihi batas 15 MB."));return;}controller.enqueue(chunk)}}));
  return new Response(limited,{status:200,headers:{"content-type":contentType,"content-disposition":"attachment; filename*=UTF-8''"+encodeURIComponent(filename),"cache-control":"no-store","x-content-type-options":"nosniff"}});
}
function youtubeInfoUrl(raw){return isYouTubeUrl(raw)?raw:null;}
async function youtubeInfo(request,env){return hybridYoutubeInfo(request);}
function musicStatus(env){
  const externalExtractorReady=!!(env.PLATFORM_API_ORIGIN&&env.PLATFORM_API_TOKEN);
  const shazamReady=externalExtractorReady;
  const auddReady=!!env.AUDD_API_TOKEN;
  const provider=auddReady?(shazamReady?"AudD + Shazam fallback":"AudD"):shazamReady?"Shazam":"Unavailable";
  return json({ok:true,provider,configured:auddReady||shazamReady,
    auddConfigured:auddReady,shazamFallbackConfigured:shazamReady,shazamFallbackReady:shazamReady,
    videoUrlReady:auddReady||shazamReady||externalExtractorReady,
    videoScanProvider:auddReady?(shazamReady?"AudD Enterprise + Shazam fallback":"AudD Enterprise"):shazamReady?"Shazam multi-segment fallback":"Unavailable",
    extractorRequiredForMusicScan:false,sampleSeconds:12,maxUploadBytes:AUDD_MAX_BYTES,
    maxEnterpriseUploadBytes:50*1024*1024,shazamMaxScanChunks:30,auddMaxScanChunks:100,
    note:"Status konfigurasi menunjukkan server backend tersedia; status ini tidak menguji kuota AudD atau menjalankan pengenalan lagu."});
}
function youtubeSearchText(value){
  if(typeof value==="string")return value.trim();
  if(!value||typeof value!=="object")return "";
  if(typeof value.simpleText==="string")return value.simpleText.trim();
  if(typeof value.content==="string")return value.content.trim();
  if(typeof value.text==="string")return value.text.trim();
  if(value.text&&typeof value.text==="object")return youtubeSearchText(value.text);
  if(Array.isArray(value.runs))return value.runs.map(run=>String(run?.text||"")).join("").trim();
  return String(value.accessibility?.accessibilityData?.label||"").trim();
}
function youtubeSearchDuration(value){
  const text=youtubeSearchText(value);
  if(!text)return null;
  // A bare component is not a clock. Require MM:SS or HH:MM:SS, and
  // reject impossible minute/second components instead of guessing a duration.
  if(!/^\d{1,5}:\d{2}(?::\d{2})?$/.test(text))return null;
  const parts=text.split(":").map(Number);
  if(parts.slice(1).some(part=>part>=60))return null;
  const seconds=parts.reduce((total,part)=>total*60+part,0);
  return seconds>0&&seconds<=86400?seconds:null;
}
function youtubeResultDuration(item){
  // Timestamp is a whole duration. Some adapters also return "seconds"
  // as only the seconds component (e.g. 4:03 and seconds:3).
  const nested=item?.duration;
  for(const value of [nested?.timestamp,nested?.text,nested?.formatted,item?.durationText,item?.duration_text,item?.lengthText,item?.meta,nested]){
    const clock=youtubeSearchDuration(value)||youtubeIsoDurationSeconds(typeof value==="string"?value:undefined);
    if(clock>0&&clock<=86400)return clock;
  }
  const valid=value=>typeof value==="number"||typeof value==="string"&&/^\d+(?:\.\d+)?$/.test(value.trim())
    ?(Number.isFinite(Number(value))&&Number(value)>=0&&Number(value)<=86400?Number(value):null):null;
  for(const value of [item?.durationSeconds,item?.lengthSeconds,item?.length_seconds,nested?.totalSeconds]){
    const seconds=valid(value);if(seconds>0)return Math.floor(seconds);
  }
  if(nested&&typeof nested==="object"&&(nested.minutes!=null||nested.hours!=null)){
    const seconds=valid(nested.seconds??0),minutes=valid(nested.minutes??0),hours=valid(nested.hours??0);
    if(seconds===null||minutes===null||hours===null||seconds>=60||nested.hours!=null&&minutes>=60)return null;
    const total=hours*3600+minutes*60+seconds;
    return total>0&&total<=86400?Math.floor(total):null;
  }
  for(const value of [nested?.seconds,item?.seconds,nested]){
    const seconds=valid(value);if(seconds>0)return Math.floor(seconds);
  }
  return null;
}
function collectYouTubeSearchItems(value,out,seen,depth=0){
  if(depth>22||!value||typeof value!=="object")return;
  if(Array.isArray(value)){for(const item of value)collectYouTubeSearchItems(item,out,seen,depth+1);return;}
  const shortsRenderer=value.reelItemRenderer||value.shortsLockupViewModel||null;
  const renderer=value.videoRenderer||value.gridVideoRenderer||shortsRenderer||null;
  if(renderer){
    const id=String(renderer.videoId||renderer.navigationEndpoint?.watchEndpoint?.videoId||renderer.navigationEndpoint?.reelWatchEndpoint?.videoId||renderer.onTap?.innertubeCommand?.reelWatchEndpoint?.videoId||"").trim();
    const title=youtubeSearchText(renderer.title||renderer.headline||renderer.overlayMetadata?.primaryText);
    if(/^[A-Za-z0-9_-]{11}$/.test(id)&&title&&!seen.has(id)){
      seen.add(id);
      const thumbs=Array.isArray(renderer.thumbnail?.thumbnails)?renderer.thumbnail.thumbnails:
        Array.isArray(renderer.thumbnail?.sources)?renderer.thumbnail.sources:[];
      const thumbnail=thumbs.slice().sort((a,b)=>(Number(b.width)||0)-(Number(a.width)||0))[0]?.url
        ||"https://i.ytimg.com/vi/"+id+"/hqdefault.jpg";
      const channel=youtubeSearchText(renderer.ownerText||renderer.shortBylineText||renderer.longBylineText);
      const duration=youtubeSearchDuration(renderer.lengthText||renderer.thumbnailOverlays?.find(item=>item.thumbnailOverlayTimeStatusRenderer?.text)?.thumbnailOverlayTimeStatusRenderer?.text);
      const views=youtubeSearchText(renderer.viewCountText||renderer.overlayMetadata?.secondaryText);
      const snippet=[channel,views,youtubeSearchText(renderer.publishedTimeText)].filter(Boolean).join(" · ");
      const isShort=!!shortsRenderer||!!renderer.navigationEndpoint?.reelWatchEndpoint||renderer.thumbnailOverlays?.some(x=>x.thumbnailOverlayTimeStatusRenderer?.style==="SHORTS")||false;
      out.push({title,url:"https://www.youtube.com/"+(isShort?"shorts/":"watch?v=")+id,thumbnail,channel,duration,snippet,isShort,kind:isShort?"shorts":"video",platform:"youtube",mediaMode:"video",provider:"YouTube InnerTube",instance:"https://www.youtube.com",searchProvider:"YouTube official search",verified:false,downloadable:false,searchOnly:true});
    }
  }
  for(const [key,item] of Object.entries(value))if(item&&typeof item==="object"&&key!=="videoRenderer"&&key!=="gridVideoRenderer")collectYouTubeSearchItems(item,out,seen,depth+1);
}
function collectYouTubeChannelItems(value,out,seen,depth=0){
  if(depth>22||!value||typeof value!=="object")return;
  if(Array.isArray(value)){for(const item of value)collectYouTubeChannelItems(item,out,seen,depth+1);return;}
  const renderer=value.channelRenderer||value.gridChannelRenderer||null;
  if(renderer){
    const endpoint=renderer.navigationEndpoint||renderer.endpoint||{};
    const browse=endpoint.browseEndpoint||endpoint.browseEndpointContextSupportedConfigs?.browseEndpoint||{};
    const id=String(renderer.channelId||browse.browseId||renderer.contentId||"").trim();
    const title=youtubeSearchText(renderer.title||renderer.headline||renderer.shortBylineText);
    const canonical=String(browse.canonicalBaseUrl||endpoint.commandMetadata?.webCommandMetadata?.url||"").trim();
    let path="";try{path=canonical.startsWith("http")?new URL(canonical).pathname:canonical;}catch{}
    const channelUrl=canonical.startsWith("https://www.youtube.com/")?canonical:
      (path.startsWith("/")?"https://www.youtube.com"+path:(id?"https://www.youtube.com/channel/"+id:""));
    const key=id||channelUrl;
    if(title&&channelUrl&&key&&!seen.has(key)){
      seen.add(key);
      const thumbnails=Array.isArray(renderer.thumbnail?.thumbnails)?renderer.thumbnail.thumbnails:
        Array.isArray(renderer.avatar?.thumbnails)?renderer.avatar.thumbnails:[];
      const avatar=highestYouTubeThumbnail(thumbnails);
      const banner=highestYouTubeThumbnail(renderer.banner?.thumbnails||[]);
      const handle=path.startsWith("/@")?path.split("/")[1]:"";
      out.push({
        id,title,url:channelUrl,handle,avatar,banner,
        subscriberCount:youtubeSearchText(renderer.subscriberCountText||renderer.subscriberCount),
        videoCount:youtubeSearchText(renderer.videoCountText||renderer.videoCount),
        verified:JSON.stringify(renderer.ownerBadges||[]).includes("VERIFIED"),
        platform:"youtube",searchProvider:"YouTube public channel search"
      });
    }
  }
  for(const [key,item] of Object.entries(value)){
    if(item&&typeof item==="object"&&key!=="channelRenderer"&&key!=="gridChannelRenderer")
      collectYouTubeChannelItems(item,out,seen,depth+1);
  }
}

function parseYouTubeInitialData(html){
  for(const pattern of [
    /(?:var\s+ytInitialData|window\[\s*["']ytInitialData["']\s*\])\s*=\s*(\{[\s\S]*?\})\s*;\s*<\/script>/i,
    /(?:var\s+ytInitialData|window\[\s*["']ytInitialData["']\s*\])\s*=\s*(\{[\s\S]*?\})\s*;/i
  ]){
    const found=String(html||"").match(pattern);
    if(found){try{return JSON.parse(found[1]);}catch{}}
  }
  return null;
}

function findYouTubeNode(value,predicate,depth=0){
  if(depth>24||!value||typeof value!=="object")return null;
  if(Array.isArray(value)){for(const item of value){const found=findYouTubeNode(item,predicate,depth+1);if(found)return found;}return null;}
  try{if(predicate(value))return value;}catch{}
  for(const item of Object.values(value)){if(item&&typeof item==="object"){const found=findYouTubeNode(item,predicate,depth+1);if(found)return found;}}
  return null;
}

function highestYouTubeThumbnail(thumbnails){
  if(!Array.isArray(thumbnails))return "";
  return thumbnails.slice().sort((a,b)=>(Number(b.width)||0)-(Number(a.width)||0))[0]?.url||"";
}

function collectYouTubeContinuationTokens(value,out=[],depth=0){
  if(depth>24||!value||typeof value!=="object")return out;
  if(Array.isArray(value)){
    for(const item of value)collectYouTubeContinuationTokens(item,out,depth+1);
    return out;
  }
  const token=String(value.continuationCommand?.token
    ||value.continuationEndpoint?.continuationCommand?.token
    ||"").trim();
  if(token&&token.length<=12000&&!out.includes(token))out.push(token);
  for(const [key,item] of Object.entries(value)){
    if(item&&typeof item==="object"&&key!=="continuationCommand")
      collectYouTubeContinuationTokens(item,out,depth+1);
  }
  return out;
}

const YOUTUBE_HOME_FALLBACK_QUERIES = [
  "podcast Indonesia full episode",
  "dokumenter Indonesia lengkap",
  "gameplay Indonesia full episode",
  "review gadget Indonesia lengkap",
  "tutorial teknologi Indonesia lengkap",
  "edukasi sains Indonesia lengkap",
  "travel vlog Indonesia full",
  "berita Indonesia lengkap",
  "musik Indonesia official video"
];

function youtubeHomeItemDurationSeconds(item){
  const parsed=youtubeResultDuration(item);
  return Number.isFinite(parsed)&&parsed>0&&parsed<=86400?Math.floor(parsed):0;
}
function normalizeYouTubeHomeItem(item){
  const durationSeconds=youtubeHomeItemDurationSeconds(item);
  return {...item,duration:durationSeconds,durationSeconds,kind:"video",isShort:false};
}
function isLongFormHomeItem(item){
  if(!item||typeof item!=="object")return false;
  const url=String(item.url||"").toLowerCase();
  if(item.isShort===true||String(item.kind||"").toLowerCase()==="shorts"||url.includes("/shorts/"))return false;
  // Unknown duration is not proof of long-form content. Home must contain
  // only verified videos longer than three minutes; Shorts stay in their tab.
  return youtubeHomeItemDurationSeconds(item)>180;
}
const YOUTUBE_HOME_FALLBACK_PREFIX = "aryanzz-home-feed:";
const YOUTUBE_HOME_DATA_API_PREFIX = "aryanzz-youtube-data-api:";
const YOUTUBE_HOME_DATA_API_CACHE_SECONDS = 3600;
const YOUTUBE_HOME_TRENDING_CATEGORIES = ["", "1", "10", "17", "20", "22", "23", "24", "25", "26", "27", "28"];

function youtubeDataApiFailureDiagnostic(stage, status, data) {
  const reason = String(data?.error?.errors?.[0]?.reason || data?.error?.status || "provider_error")
    .toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 40);
  return stage + "_http_" + String(Number(status) || 0) + "_" + reason;
}

function youtubeDataApiNetworkDiagnostic(error) {
  const message = String(error?.message || error || "").toLowerCase();
  const category = /home_metadata_budget|too many subrequests|subrequest limit/.test(message) ? "subrequest_budget"
    : /timeout|timed out|abort/.test(message) ? "timeout"
    : /dns|resolve|hostname|host not found/.test(message) ? "dns"
    : /tls|ssl|certificate/.test(message) ? "tls"
    : /connect|socket|fetch/.test(message) ? "connection"
    : "unknown";
  return "network_" + category;
}

// videos.list chart=mostPopular costs one quota unit and returns real durations,
// embeddability and thumbnails in one request. Use it only after free sources fail.
async function youtubeDataApiHomeFeed(env, pageIndex = 0, origin = "https://aryanzz-donwloader.aryanz.workers.dev", homeFetch=null) {
  const apiKey = String(env?.YOUTUBE_API_KEY || env?.YOUTUBE_DATA_API_KEY || "").trim();
  if (!apiKey) return { ok: false, diagnostic: "missing_api_key" };
  if (!Number.isSafeInteger(pageIndex) || pageIndex < 0 || pageIndex >= YOUTUBE_HOME_TRENDING_CATEGORIES.length) return null;

  let cache = null;
  let cacheKey = null;
  try {
    if (typeof caches !== "undefined" && caches.default) {
      cache = caches.default;
      const cacheUrl = new URL("/__cache/youtube-home-trending", origin);
      cacheUrl.searchParams.set("categoryPage", String(pageIndex));
      cacheKey = new Request(cacheUrl.toString(), { method: "GET" });
      const cached = await cache.match(cacheKey);
      if (cached) {
        const data = await cached.json().catch(() => null);
        if (data?.ok === true && Array.isArray(data.results) && data.results.length) return data;
      }
    }
  } catch {}

  try {
    let results = [];
    let selectedIndex = pageIndex;
    for (let offset = 0; offset < (homeFetch?2:8) && pageIndex + offset < YOUTUBE_HOME_TRENDING_CATEGORIES.length; offset++) {
      const currentIndex = pageIndex + offset;
      const categoryId = YOUTUBE_HOME_TRENDING_CATEGORIES[currentIndex];
      const endpoint = new URL("https://www.googleapis.com/youtube/v3/videos");
      endpoint.searchParams.set("part", "snippet,contentDetails,status");
      endpoint.searchParams.set("chart", "mostPopular");
      endpoint.searchParams.set("regionCode", "ID");
      endpoint.searchParams.set("maxResults", "50");
      if (categoryId) endpoint.searchParams.set("videoCategoryId", categoryId);
      endpoint.searchParams.set("key", apiKey);

      let response = null;
      let data = null;
      let lastNetworkError = null;
      let lastHttpFailure = null;
      // Workers can occasionally fail to establish a connection to one Google
      // API hostname. Retry the same official endpoint through Google's
      // service-specific hostname before reporting the Home page unavailable.
      for (const hostname of ["youtube.googleapis.com", "www.googleapis.com"]) {
        const apiEndpoint = new URL(endpoint.href);
        apiEndpoint.hostname = hostname;
        try {
          const candidate = await (homeFetch||fetch)(apiEndpoint.href, {
            headers: { accept: "application/json" },
            signal: AbortSignal.timeout(homeFetch?3500:6500),
            cache: "no-store"
          });
          const candidateData = await candidate.json().catch(() => null);
          if (candidate.ok && Array.isArray(candidateData?.items)) {
            response = candidate;
            data = candidateData;
            break;
          }
          lastHttpFailure = youtubeDataApiFailureDiagnostic("videos", candidate.status, candidateData);
          // Retry only transient server failures; quota/auth/invalid-request
          // responses should not spend another request or hide their cause.
          if (candidate.status < 500) {
            const hint=String(candidate.headers.get("retry-after")||"").trim();
            const indicated=/^\d+$/.test(hint)?Number(hint):Math.ceil((Date.parse(hint)-Date.now())/1000);
            const fallback=candidate.status===403&&/quota|daily|limit/i.test(lastHttpFailure)?3600:candidate.status===401||candidate.status===403?300:45;
            const retryAfterSeconds=Math.min(86400,Math.max(fallback,Number.isFinite(indicated)?indicated:0));
            return { ok: false, diagnostic: lastHttpFailure,retryAfterSeconds };
          }
        } catch (error) {
          lastNetworkError = error;
        }
      }
      if (!response || !Array.isArray(data?.items)) {
        if (lastHttpFailure) return { ok: false, diagnostic: lastHttpFailure };
        return { ok: false, diagnostic: youtubeDataApiNetworkDiagnostic(lastNetworkError) };
      }

      const candidateResults = data.items.map(item => {
        const id = String(item?.id || "");
        if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return null;
        if (item.status?.privacyStatus !== "public" || item.status?.embeddable !== true) return null;
        const durationSeconds = youtubeIsoDurationSeconds(item.contentDetails?.duration);
        if (durationSeconds <= 180 || durationSeconds > 86400) return null;
        const snippet = item.snippet || {};
        const thumbnails = snippet.thumbnails || {};
        const thumbnail = [
          thumbnails.maxres?.url,
          thumbnails.high?.url,
          thumbnails.medium?.url,
          thumbnails.default?.url
        ].find(value => typeof value === "string" && value.startsWith("https://")) || "";
        const title = String(snippet.title || "").trim().slice(0, 220);
        if (!title || !thumbnail) return null;
        return {
          id,
          title,
          url: "https://www.youtube.com/watch?v=" + id,
          thumbnail,
          channel: String(snippet.channelTitle || "").slice(0, 120),
          duration: durationSeconds,
          durationSeconds,
          kind: "video",
          isShort: false,
          platform: "youtube",
          mediaMode: "video",
          verified: false,
          downloadable: false,
          searchOnly: true,
          searchProvider: "YouTube Data API v3 · Most Popular"
        };
      }).filter(Boolean);

      if (candidateResults.length) {
        results = candidateResults;
        selectedIndex = currentIndex;
        break;
      }
    }

    if (!results.length) return { ok: false, diagnostic: "no_public_embeddable_long_form_results" };
    const nextIndex = selectedIndex + 1;
    const nextPage = nextIndex < YOUTUBE_HOME_TRENDING_CATEGORIES.length ? String(nextIndex) : "";
    const result = {
      ok: true,
      results: results.slice(0, 30),
      continuation: nextPage ? YOUTUBE_HOME_DATA_API_PREFIX + nextPage : null,
      hasMore: Boolean(nextPage),
      provider: "YouTube Data API v3 · Most Popular",
      fallbackUsed: true,
      updatedAt: new Date().toISOString()
    };

    if (cache && cacheKey) {
      try {
        await cache.put(cacheKey, new Response(JSON.stringify(result), {
          headers: {
            "content-type": "application/json; charset=utf-8",
            "cache-control": "public, max-age=" + YOUTUBE_HOME_DATA_API_CACHE_SECONDS
          }
        }));
      } catch {}
    }
    return result;
  } catch (error) {
    return { ok: false, diagnostic: youtubeDataApiNetworkDiagnostic(error) };
  }
}

const YOUTUBE_HOME_MAX_SUBREQUESTS=36;
const YOUTUBE_HOME_DEADLINE_MS=15500;
const YOUTUBE_HOME_FAILURE_BACKOFF_SECONDS=45;
// Cloudflare's Free plan permits 50 external subrequests/invocation. Reserve
// capacity for other Worker code; count every Home metadata network call,
// and refuse redirects instead of silently exceeding this fixed budget.
function youtubeHomeMetadataBudget(){
  let used=0;const stopController=new AbortController();
  const deadline=AbortSignal.any([stopController.signal,AbortSignal.timeout(YOUTUBE_HOME_DEADLINE_MS)]);
  const homeFetch=async(url,options={})=>{
    if(deadline.aborted)throw new Error("Home metadata timeout");
    if(used>=YOUTUBE_HOME_MAX_SUBREQUESTS)throw new Error("HOME_METADATA_BUDGET");
    used++;
    const signal=options.signal?AbortSignal.any([options.signal,deadline]):deadline;
    // The Oct 2026 Worker does not support redirect:error. Manual mode
    // consumes exactly one budgeted request and rejects redirects explicitly.
    const response=await fetch(url,{...options,redirect:"manual",signal});
    if(response.status>=300&&response.status<400){await response.body?.cancel().catch(()=>{});throw new Error("HOME_METADATA_REDIRECT");}
    return response;
  };
  homeFetch.remaining=()=>Math.max(0,YOUTUBE_HOME_MAX_SUBREQUESTS-used);
  homeFetch.expired=()=>deadline.aborted;
  homeFetch.stop=()=>stopController.abort();
  return homeFetch;
}
async function youtubeHomeFeedUncached(request, env = {},homeFetch=youtubeHomeMetadataBudget()){
  if(request.method!=="GET")return json({ok:false,error:"Metode tidak didukung."},405);
  const requestUrl=new URL(request.url);
  const continuation=String(requestUrl.searchParams.get("continuation")||"").trim();
  const hasApiKey=Boolean(String(env?.YOUTUBE_API_KEY||env?.YOUTUBE_DATA_API_KEY||"").trim());
  if(continuation.length>12000)return json({ok:false,error:"Token feed tidak valid."},400);
  if(continuation.startsWith(YOUTUBE_HOME_DATA_API_PREFIX)){
    const pageToken=continuation.slice(YOUTUBE_HOME_DATA_API_PREFIX.length);
    const pageIndex=Number(pageToken);
    if(!pageToken||!Number.isSafeInteger(pageIndex)||pageIndex<0||pageIndex>=YOUTUBE_HOME_TRENDING_CATEGORIES.length||String(pageIndex)!==pageToken)
      return json({ok:false,error:"Token halaman rekomendasi tidak valid."},400);
    const dataApiPage=await youtubeDataApiHomeFeed(env,pageIndex,requestUrl.origin,homeFetch);
    if(dataApiPage?.ok===true)return json(dataApiPage);
    return json({ok:false,error:"Halaman rekomendasi YouTube sementara tidak tersedia.",retryable:true,
      fallbackDiagnostic:dataApiPage?.diagnostic||"data_api_fallback_unavailable",retryAfterSeconds:dataApiPage?.retryAfterSeconds||45},502);
  }

  let fallbackIndex=null;
  let fallbackPage=1;
  if(continuation.startsWith(YOUTUBE_HOME_FALLBACK_PREFIX)){
    const rawToken=continuation.slice(YOUTUBE_HOME_FALLBACK_PREFIX.length);
    const parts=rawToken.split(":");
    const rawIndex=parts[0]||"";
    const rawPage=parts[1]||"1";
    if(parts.length>2||!/^\d+$/.test(rawIndex)||!/^\d+$/.test(rawPage))
      return json({ok:false,error:"Token rekomendasi tidak valid."},400);
    fallbackIndex=Number(rawIndex);
    fallbackPage=Number(rawPage);
    if(!Number.isSafeInteger(fallbackIndex)||fallbackIndex<0||fallbackIndex>1000000
      ||!Number.isSafeInteger(fallbackPage)||fallbackPage<1||fallbackPage>20)
      return json({ok:false,error:"Halaman rekomendasi tidak tersedia."},400);
  }

  // Start the proven free public-search fallback while the first-page browse
  // providers are being tried. This prevents a chain of sequential timeouts.
  const earlyFreeHomeFallbackPromise = fallbackIndex === null && !continuation
    ? freeYouTubeSearchItems(YOUTUBE_HOME_FALLBACK_QUERIES[0], null, 3500,homeFetch).catch(() => [])
    : null;

  if(fallbackIndex===null){
    const clients=HYBRID_INNERTUBE_CLIENTS.filter(client=>["ANDROID","IOS","TVHTML5"].includes(client.name));
    const attempts=clients.map(async client=>{
      const context={...client.context,hl:"id",gl:"ID"};
      const payload=continuation
        ?{context:{client:context},continuation}
        :{context:{client:context},browseId:"FEwhat_to_watch"};
      const response=await homeFetch("https://www.youtube.com/youtubei/v1/browse?prettyPrint=false",{
        method:"POST",
        headers:{
          "content-type":"application/json",
          "accept":"application/json",
          "origin":"https://www.youtube.com",
          "referer":"https://www.youtube.com/",
          "user-agent":client.ua,
          "x-youtube-client-name":client.header,
          "x-youtube-client-version":client.version
        },
        body:JSON.stringify(payload),
        signal:AbortSignal.timeout(3500),
        cache:"no-store"
      });
      const data=await response.json().catch(()=>null);
      if(!response.ok||!data)throw new Error("YouTube browse "+client.name+" HTTP "+response.status);
      const results=[],seen=new Set();
      collectYouTubeSearchItems(data,results,seen);
      const longFormResults=results.filter(isLongFormHomeItem).map(normalizeYouTubeHomeItem);
      if(!longFormResults.length)throw new Error("YouTube browse tidak mengembalikan video panjang.");
      const tokens=collectYouTubeContinuationTokens(data);
      return {
        results:longFormResults.slice(0,30),
        continuation:tokens.length?tokens[tokens.length-1]:"",
        provider:"YouTube public home feed"
      };
    });
    // Race the fastest known Piped instance and the known Invidious
    // fallback against YouTube browse. This avoids waiting for broad provider
    // discovery before the first usable Home page can be returned.
    const primaryPipedAttempt = (!hasApiKey&&!continuation?youtubePipedHomeSearch(YOUTUBE_HOME_FALLBACK_QUERIES[0], 1,homeFetch):Promise.resolve(null)).then(fallback => {
      const results = (Array.isArray(fallback?.results) ? fallback.results : [])
        .filter(item => item && typeof item.title === "string" && isYouTubeVideoUrl(item.url) && isLongFormHomeItem(item))
        .slice(0, 30)
        .map(normalizeYouTubeHomeItem);
      if (!results.length) throw new Error("Primary Piped Home fallback returned no long-form videos.");
      return {
        results, continuation: "",
        provider: fallback.provider || "Piped public instances",
        fallbackUsed: true,
        query: fallback.query || YOUTUBE_HOME_FALLBACK_QUERIES[0]
      };
    });
    const primaryInvidiousAttempt = (!hasApiKey&&!continuation?youtubeInvidiousHomeSearch(YOUTUBE_HOME_FALLBACK_QUERIES[0], 1,homeFetch):Promise.resolve(null)).then(fallback => {
      const results = (Array.isArray(fallback?.results) ? fallback.results : [])
        .filter(item => item && typeof item.title === "string" && isYouTubeVideoUrl(item.url) && isLongFormHomeItem(item))
        .slice(0, 30)
        .map(normalizeYouTubeHomeItem);
      if (!results.length) throw new Error("Primary Invidious Home fallback returned no long-form videos.");
      return {
        results, continuation: "",
        provider: fallback.provider || "Invidious public search",
        fallbackUsed: true,
        query: fallback.query || YOUTUBE_HOME_FALLBACK_QUERIES[0]
      };
    });
    const primaryFreeAttempt=(earlyFreeHomeFallbackPromise||Promise.resolve([])).then(items=>{
      const results=items.filter(item=>item&&typeof item.title==="string"&&isYouTubeVideoUrl(item.url)&&isLongFormHomeItem(item))
        .slice(0,30).map(item=>({...normalizeYouTubeHomeItem(item),platform:"youtube",mediaMode:"video",verified:false,downloadable:false,searchOnly:true}));
      if(!results.length)throw new Error("No free long-form recommendations");
      return {results,provider:"YouTube free public search",fallbackUsed:true,query:YOUTUBE_HOME_FALLBACK_QUERIES[0]};
    });
    try {
      const result = await Promise.any([...attempts, primaryPipedAttempt, primaryInvidiousAttempt,primaryFreeAttempt]);
      const continuationToken = result.fallbackUsed
        ? YOUTUBE_HOME_FALLBACK_PREFIX + "1:1"
        : result.continuation || "";
      return json({
        ok: true, results: result.results,
        continuation: continuationToken || null,
        hasMore: Boolean(continuationToken),
        provider: result.provider || "YouTube public home feed",
        ...(result.fallbackUsed ? { fallbackUsed: true, query: result.query } : {}),
        updatedAt: new Date().toISOString()
      });
    } catch {}
  }

  if(fallbackIndex===null&&continuation){
    return json({ok:false,error:"Halaman lanjutan YouTube sementara tidak tersedia.",retryable:true,fallbackDiagnostic:"continuation_unavailable"},502);
  }
  const index=fallbackIndex===null?0:fallbackIndex;
  // Reserve the configured low-quota official metadata route before the long
  // public search cascade can consume the Worker's external subrequest budget.
  // Auth/quota/429 refusals are terminal; no mirror substitution to evade them.
  const dataApiPageIndex=fallbackIndex===null?(continuation?1:0):Math.min(index+3,YOUTUBE_HOME_TRENDING_CATEGORIES.length-1);
  let dataApiDiagnostic="missing_api_key";
  if(hasApiKey){
    const official=await youtubeDataApiHomeFeed(env,dataApiPageIndex,requestUrl.origin,homeFetch);
    if(official?.ok===true)return json(official);
    dataApiDiagnostic=official?.diagnostic||"data_api_fallback_unavailable";
    if(/_http_(?:400|401|403|429)_/.test(dataApiDiagnostic)){
      return json({ok:false,error:"Sumber metadata YouTube membatasi akses. Coba kembali setelah batas layanan pulih.",retryable:true,fallbackDiagnostic:dataApiDiagnostic,retryAfterSeconds:official?.retryAfterSeconds||45},502);
    }
  }
  const normalizeHomeResults=(items,provider)=>(
    (Array.isArray(items)?items:[])
      .filter(item=>item&&typeof item.title==="string"&&isYouTubeVideoUrl(item.url)&&isLongFormHomeItem(item))
      .slice(0,30)
      .map(item=>({
        ...normalizeYouTubeHomeItem(item),
        platform:"youtube",
        mediaMode:"video",
        verified:item.verified===true&&item.downloadable===true,
        downloadable:item.downloadable===true,
        searchOnly:!(item.verified===true&&item.downloadable===true),
        searchProvider:item.searchProvider||item.provider||provider||"YouTube public search"
      }))
  );
  const findFallbackBatch=async(startIndex,useEarlyFree=false,requestedPage=1,sequential=false)=>{
    const candidates=Array.from({length:Math.min(3,YOUTUBE_HOME_FALLBACK_QUERIES.length)},(_,offset)=>{
      const candidateIndex=startIndex+offset;
      return {
        query:YOUTUBE_HOME_FALLBACK_QUERIES[candidateIndex%YOUTUBE_HOME_FALLBACK_QUERIES.length],
        index:candidateIndex,
        page:offset===0?requestedPage:1
      };
    });
    if(sequential){
      // A continuation is already a retry-sensitive request. Search the next
      // topic one at a time so public mirrors are not flooded with three
      // simultaneous multi-provider fan-outs.
      for(const candidate of candidates){
        if(homeFetch.expired()||homeFetch.remaining()<=0)return null;
        let fallback=await youtubePipedHomeSearch(candidate.query,candidate.page,homeFetch);
        let results=normalizeHomeResults(fallback?.results,fallback?.provider||"Piped public instances");
        if(!results.length){
          fallback=await hybridYouTubeSearch(candidate.query,candidate.page,homeFetch);
          results=normalizeHomeResults(fallback?.results,fallback?.provider||"YouTube public instances");
        }
        if(!results.length){
          fallback=await youtubeInvidiousHomeSearch(candidate.query,candidate.page,homeFetch);
          results=normalizeHomeResults(fallback?.results,fallback?.provider||"Invidious public search");
        }
        if(results.length)return {results,query:candidate.query,index:candidate.index,page:fallback?.page||candidate.page,provider:fallback?.provider||"YouTube public instances"};
        if(requestedPage===1){
          const items=await freeYouTubeSearchItems(candidate.query,null,3500,homeFetch);
          const freeResults=normalizeHomeResults(items,"YouTube free public search");
          if(freeResults.length)return {results:freeResults,query:candidate.query,index:candidate.index,page:1,provider:"YouTube free public search"};
        }
      }
      return null;
    }
    const hybridAttempts=candidates.map(async candidate=>{
      let fallback=await hybridYouTubeSearch(candidate.query,candidate.page,homeFetch);
      let results=normalizeHomeResults(fallback?.results,fallback?.provider||"YouTube public instances");
      if(!results.length){
        fallback=await youtubeInvidiousHomeSearch(candidate.query,candidate.page,homeFetch);
        results=normalizeHomeResults(fallback?.results,fallback?.provider||"Invidious public search");
      }
      if(!results.length)throw new Error("No hybrid recommendations for "+candidate.query);
      return {results,query:candidate.query,index:candidate.index,page:fallback?.page||candidate.page,provider:fallback?.provider||"YouTube public instances"};
    });
    // The free downloader search endpoint does not expose a stable page token;
    // use it for first pages only to avoid silently repeating the same results.
    const freeAttempts=requestedPage===1?candidates.map(async(candidate,offset)=>{
      const items=offset===0&&useEarlyFree&&earlyFreeHomeFallbackPromise
        ?await earlyFreeHomeFallbackPromise
        :await freeYouTubeSearchItems(candidate.query,null,3500,homeFetch);
      const results=normalizeHomeResults(items,"YouTube free public search");
      if(!results.length)throw new Error("No free public recommendations for "+candidate.query);
      return {results,query:candidate.query,index:candidate.index,page:1,provider:"YouTube free public search"};
    }):[];
    try{return await Promise.any([...hybridAttempts,...freeAttempts]);}catch{return null;}
  };
  let chosen=null;
  // Some broad categories have no verified long-form results at a given moment.
  // Skip an empty batch and try the next set instead of returning a broken page
  // token that strands the user's Home feed.
  for(let batch=0;batch<3&&!chosen&&!homeFetch.expired()&&homeFetch.remaining()>0;batch++){
    chosen=await findFallbackBatch(index+batch*3,fallbackIndex===null&&batch===0,batch===0?fallbackPage:1,fallbackIndex!==null);
  }
  if(chosen){
    // Advance to the next search topic instead of relying on mirror-specific
    // page=2 support, which is inconsistent across public Invidious/Piped hosts.
    // Each continuation therefore gets a fresh first-page result set.
    const nextIndex=chosen.index+1;
    const next=YOUTUBE_HOME_FALLBACK_PREFIX+nextIndex+":1";
    return json({
      ok:true,results:chosen.results,continuation:next,hasMore:Boolean(next),
      provider:chosen.provider||"YouTube public recommendation fallback",
      fallbackUsed:true,query:chosen.query,updatedAt:new Date().toISOString()
    });
  }
  return json({
    ok:false,error:"Feed YouTube sedang tidak tersedia. Coba muat ulang sebentar lagi.",
    retryable:true,
    fallbackDiagnostic:homeFetch.expired()?"network_timeout":homeFetch.remaining()<=0?"network_subrequest_budget":dataApiDiagnostic
  },502);
}


const YOUTUBE_HOME_FEED_CACHE_SECONDS = 1800;
const YOUTUBE_HOME_FEED_STALE_CACHE_SECONDS = 21600;
export async function youtubeHomeFeed(request, env = {}) {
  if (request.method !== "GET") return youtubeHomeFeedUncached(request, env);
  const requestUrl = new URL(request.url);
  const continuation = String(requestUrl.searchParams.get("continuation") || "").trim();
  let cache = null;
  let cacheKey = null;
  let staleCacheKey = null;
  let errorCacheKey = null;
  let stalePage = null;
  let recentFailure = null;
  try {
    if (typeof caches !== "undefined" && caches.default) {
      cache = caches.default;
      const cacheUrl = new URL("/__cache/youtube-home-feed", requestUrl.origin);
      const staleCacheUrl = new URL("/__cache/youtube-home-feed-stale", requestUrl.origin);
      const errorCacheUrl = new URL("/__cache/youtube-home-feed-backoff", requestUrl.origin);
      if (continuation) {
        cacheUrl.searchParams.set("continuation", continuation);
        staleCacheUrl.searchParams.set("continuation", continuation);
        errorCacheUrl.searchParams.set("continuation", continuation);
      }
      cacheKey = new Request(cacheUrl.toString(), { method: "GET" });
      staleCacheKey = new Request(staleCacheUrl.toString(), { method: "GET" });
      errorCacheKey = new Request(errorCacheUrl.toString(), { method: "GET" });
      const cached = await cache.match(cacheKey);
      if (cached) return cached;
      stalePage = await cache.match(staleCacheKey);
      recentFailure = await cache.match(errorCacheKey);
    }
  } catch {}

  const staleResult=async()=>{
    if(!stalePage)return null;
    try{
      const payload=await stalePage.json();
      if(payload?.ok!==true||!Array.isArray(payload.results)||!payload.results.length||
        !payload.results.every(item=>isYouTubeVideoUrl(item.url)&&isLongFormHomeItem(item)))return null;
      const ageSeconds=Math.max(0,Math.floor((Date.now()-Date.parse(payload.updatedAt))/1000));
      if(!Number.isFinite(ageSeconds)||ageSeconds>YOUTUBE_HOME_FEED_STALE_CACHE_SECONDS)return null;
      const headers=new Headers(stalePage.headers);
      headers.set("x-aryanzz-home-feed-stale","1");
      headers.set("cache-control","no-store");
      return new Response(JSON.stringify({...payload,stale:true,staleAgeSeconds:ageSeconds,cacheStatus:"stale"}),{status:200,headers});
    }catch{return null;}
  };
  const cooldown=payload=>Math.min(86400,Math.max(YOUTUBE_HOME_FAILURE_BACKOFF_SECONDS,Number(payload?.retryAfterSeconds)||0));
  const failureResponse=(payload,retryAfter=cooldown(payload))=>new Response(JSON.stringify(payload),{status:502,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","retry-after":String(retryAfter)}});
  // A recent failure applies only to this exact page token. Repeated refreshes
  // during the cooldown use last-known-good metadata or the same honest error.
  if(recentFailure){
    const saved=await recentFailure.json().catch(()=>null);
    const failure=saved?.failure;
    const remaining=Math.ceil((Number(saved?.retryAt)-Date.now())/1000);
    if(failure?.ok===false&&remaining>0){const stale=await staleResult();return stale||failureResponse(failure,remaining);}
  }
  const homeFetch=youtubeHomeMetadataBudget();
  let response;
  try{response=await youtubeHomeFeedUncached(request, env,homeFetch);}
  finally{homeFetch.stop();}
  if(response.status===502){
    const failure=await response.clone().json().catch(()=>({ok:false,error:"Feed YouTube sementara tidak tersedia.",retryable:true}));
    if(cache&&errorCacheKey)try{
      await cache.put(errorCacheKey,new Response(JSON.stringify({failure,retryAt:Date.now()+cooldown(failure)*1000}),{headers:{"content-type":"application/json","cache-control":"public, max-age="+cooldown(failure)}}));
    }catch{}
    const stale=await staleResult();
    return stale||failureResponse(failure);
  }

  if (cache && cacheKey && response.status === 200) {
    try {
      const payload = await response.clone().json();
      if (payload?.ok === true && Array.isArray(payload.results) && payload.results.length) {
        const body = JSON.stringify(payload);
        const headers = new Headers(response.headers);
        headers.set("cache-control", "public, max-age=" + YOUTUBE_HOME_FEED_CACHE_SECONDS);
        await cache.put(cacheKey, new Response(body, { status: 200, headers }));

        if (staleCacheKey) {
          const staleHeaders = new Headers(headers);
          staleHeaders.set("cache-control", "public, max-age=" + YOUTUBE_HOME_FEED_STALE_CACHE_SECONDS);
          await cache.put(staleCacheKey, new Response(body, { status: 200, headers: staleHeaders }));
        }
      }
    } catch {}
  }
  return response;
}

async function youtubeHtmlChannelSearch(query,parentSignal){
  const url=new URL("https://www.youtube.com/results");url.searchParams.set("search_query",query);
  try{
    const signal=parentSignal?AbortSignal.any([parentSignal,AbortSignal.timeout(9000)]):AbortSignal.timeout(9000);
    const response=await fetch(url.href,{
      headers:{accept:"text/html,application/xhtml+xml","accept-language":"id-ID,id;q=0.9,en-US;q=0.8",
        "user-agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        cookie:"CONSENT=YES+cb"},
      cache:"no-store",signal
    });
    if(!response.ok)return null;
    const data=parseYouTubeInitialData((await response.text()).slice(0,5000000));
    if(!data)return null;
    const channels=[],seen=new Set();
    collectYouTubeChannelItems(data,channels,seen);
    const relevant=channels.filter(item=>publicSearchRelevance(query,item.title+" "+item.handle)>=0.16);
    const tokens=collectYouTubeContinuationTokens(data);
    return relevant.length?{ok:true,results:relevant.slice(0,12),continuation:tokens.length?tokens[tokens.length-1]:"",provider:"YouTube public channel results"}:null;
  }catch{return null;}
}

async function hybridInnerTubeChannelSearch(query,parentSignal,continuation=""){
  const attempts=HYBRID_INNERTUBE_CLIENTS.map(async client=>{
    const timeout=AbortSignal.timeout(9000);
    const signal=parentSignal?AbortSignal.any([parentSignal,timeout]):timeout;
    const response=await fetch("https://www.youtube.com/youtubei/v1/search?prettyPrint=false",{
      method:"POST",
      headers:{"content-type":"application/json","accept":"application/json","origin":"https://www.youtube.com","referer":"https://www.youtube.com/","user-agent":client.ua,"x-youtube-client-name":client.header,"x-youtube-client-version":client.version},
      body:JSON.stringify(continuation
        ?{context:{client:client.context},continuation}
        :{context:{client:client.context},query,params:"EgIQAg%3D%3D"}),
      signal,cache:"no-store"
    });
    const data=await response.json().catch(()=>null);
    if(!response.ok||!data)throw new Error("YouTube channel search HTTP "+response.status);
    const results=[],seen=new Set();
    collectYouTubeChannelItems(data,results,seen);
    const relevant=results.filter(item=>publicSearchRelevance(query,item.title+" "+item.handle)>=0.16);
    if(!relevant.length)throw new Error("YouTube did not return channel results");
    const tokens=collectYouTubeContinuationTokens(data);
    return {ok:true,results:relevant.slice(0,12),continuation:tokens.length?tokens[tokens.length-1]:"",provider:"YouTube official channel search"};
  });
  try{return await Promise.any(attempts);}catch{return null;}
}

// Use the official YouTube Data API only as a fallback. The public HTML and
// InnerTube paths remain quota-free and are always tried first.
async function youtubeDataApiChannelSearch(query,env,continuation=""){
  const apiKey=String(env?.YOUTUBE_API_KEY||env?.YOUTUBE_DATA_API_KEY||"").trim();
  if(!apiKey)return null;
  try{
    const endpoint=new URL("https://www.googleapis.com/youtube/v3/search");
    endpoint.searchParams.set("part","snippet");
    endpoint.searchParams.set("type","channel");
    endpoint.searchParams.set("q",query);
    endpoint.searchParams.set("maxResults","12");
    endpoint.searchParams.set("regionCode","ID");
    endpoint.searchParams.set("safeSearch","moderate");
    endpoint.searchParams.set("key",apiKey);
    if(continuation)endpoint.searchParams.set("pageToken",continuation);
    const response=await fetch(endpoint.href,{
      headers:{accept:"application/json"},
      signal:AbortSignal.timeout(8000),
      cache:"no-store"
    });
    const data=await response.json().catch(()=>null);
    if(!response.ok||!Array.isArray(data?.items))return null;
    const results=[],seen=new Set();
    for(const item of data.items){
      const id=String(item?.id?.channelId||"").trim();
      const title=String(item?.snippet?.title||"").trim();
      if(!/^UC[A-Za-z0-9_-]{22}$/.test(id)||!title||seen.has(id))continue;
      seen.add(id);
      const thumbnails=item.snippet.thumbnails||{};
      const avatar=String(thumbnails.high?.url||thumbnails.medium?.url||thumbnails.default?.url||"");
      results.push({
        id,title,
        url:"https://www.youtube.com/channel/"+id,
        handle:"",
        avatar,banner:"",
        description:String(item.snippet.description||"").slice(0,1000),
        subscriberCount:"",
        videoCount:"",
        verified:false,
        platform:"youtube",
        searchProvider:"YouTube Data API v3 fallback"
      });
    }
    return {
      ok:true,
      results:results.slice(0,12),
      continuation:String(data.nextPageToken||""),
      provider:"YouTube Data API v3 fallback"
    };
  }catch{
    return null;
  }
}

export async function searchYouTubeChannels(request,env){
  let body;try{body=await request.json();}catch{return json({ok:false,error:"Body JSON tidak valid."},400);}
  const query=String(body?.query||"").replace(/\s+/g," ").trim();
  const continuation=String(body?.continuation||"").trim();
  if(query.length<2||query.length>120)return json({ok:false,error:"Masukkan nama channel minimal 2 karakter."},400);
  if(continuation.length>12000)return json({ok:false,error:"Token halaman channel tidak valid."},400);
  const controller=new AbortController();
  let result=null;
  if(continuation){
    try{result=await hybridInnerTubeChannelSearch(query,controller.signal,continuation);}catch{}
  }else{
    const attempts=[
      youtubeHtmlChannelSearch(query,controller.signal).then(value=>{if(!value?.results?.length)throw new Error("No HTML channel results");return value;}),
      hybridInnerTubeChannelSearch(query,controller.signal).then(value=>{if(!value?.results?.length)throw new Error("No InnerTube channel results");return value;})
    ];
    try{result=await Promise.any(attempts);}catch{}
  }
  controller.abort();
  if(!result?.results?.length)result=await youtubeDataApiChannelSearch(query,env,continuation);
  const next=String(result?.continuation||"").trim();
  return json({ok:true,query,results:Array.isArray(result?.results)?result.results:[],
    continuation:next||null,hasMore:Boolean(next),provider:result?.provider||"YouTube public channel search"});
}

function youtubeChannelTabKey(title){
  const value=String(title||"").toLowerCase();
  if(value.includes("short"))return "shorts";
  if(value.includes("live")||value.includes("stream"))return "live";
  if(value.includes("playlist"))return "playlists";
  if(value.includes("community")||value.includes("post"))return "community";
  if(value.includes("video"))return "videos";
  if(value.includes("home")||value.includes("beranda"))return "home";
  return "";
}

function youtubeChannelTabs(data,channelUrl){
  const node=findYouTubeNode(data,value=>Array.isArray(value.tabs)&&value.tabs.some(item=>item?.tabRenderer));
  const tabs=(node?.tabs||[]).map(item=>{
    const renderer=item?.tabRenderer;
    if(!renderer)return null;
    const endpoint=renderer.endpoint?.browseEndpoint||renderer.endpoint?.browseEndpointContextSupportedConfigs?.browseEndpoint||{};
    const path=renderer.endpoint?.commandMetadata?.webCommandMetadata?.url||endpoint.canonicalBaseUrl||"";
    return {title:String(renderer.title||"").trim(),url:path.startsWith("http")?path:"https://www.youtube.com"+path,selected:renderer.selected===true};
  }).filter(item=>item&&item.title);
  const base=String(channelUrl||"").replace(/\/+$/,"");
  if(!tabs.length)return [
    {title:"Beranda",url:base},
    {title:"Video",url:base+"/videos"},
    {title:"Shorts",url:base+"/shorts"},
    {title:"Live",url:base+"/streams"},
    {title:"Playlist",url:base+"/playlists"},
    {title:"Postingan",url:base+"/community"}
  ];
  if(!tabs.some(item=>youtubeChannelTabKey(item.title)==="videos"))tabs.push({title:"Video",url:base+"/videos",selected:false});
  if(!tabs.some(item=>youtubeChannelTabKey(item.title)==="live"))tabs.push({title:"Live",url:base+"/streams",selected:false});
  return tabs;
}

function youtubeChannelTabEndpoint(data,tab){
  const node=findYouTubeNode(data,value=>Array.isArray(value.tabs)&&value.tabs.some(item=>item?.tabRenderer));
  const tabs=node?.tabs||[];
  const match=tabs.find(item=>youtubeChannelTabKey(item?.tabRenderer?.title)===tab)
    ||tabs.find(item=>item?.tabRenderer?.selected===true);
  const renderer=match?.tabRenderer;
  const endpoint=renderer?.endpoint?.browseEndpoint||renderer?.endpoint?.browseEndpointContextSupportedConfigs?.browseEndpoint||{};
  return {browseId:String(endpoint.browseId||"").trim(),params:String(endpoint.params||"").trim()};
}

function collectYouTubeChannelContent(value,out={videos:[],playlists:[],posts:[]},seen={videos:new Set(),playlists:new Set(),posts:new Set()},depth=0){
  if(depth>24||!value||typeof value!=="object")return out;
  if(Array.isArray(value)){
    for(const item of value)collectYouTubeChannelContent(item,out,seen,depth+1);
    return out;
  }
  const addVideo=(renderer,kind="video")=>{
    const id=String(renderer.videoId||renderer.navigationEndpoint?.watchEndpoint?.videoId
      ||renderer.onTap?.innertubeCommand?.reelWatchEndpoint?.videoId||"").trim();
    const title=youtubeSearchText(renderer.title||renderer.headline
      ||renderer.overlayMetadata?.primaryText||renderer.accessibility?.accessibilityData?.label);
    if(!/^[A-Za-z0-9_-]{11}$/.test(id)||!title||seen.videos.has(id))return;
    seen.videos.add(id);
    const thumbs=renderer.thumbnail?.thumbnails||renderer.thumbnail?.sources||[];
    const thumbnail=highestYouTubeThumbnail(thumbs);
    const channel=youtubeSearchText(renderer.ownerText||renderer.shortBylineText||renderer.longBylineText);
    const duration=youtubeSearchDuration(renderer.lengthText||renderer.thumbnailOverlays?.find(item=>item.thumbnailOverlayTimeStatusRenderer?.text)?.thumbnailOverlayTimeStatusRenderer?.text);
    const description=youtubeSearchText(renderer.descriptionSnippet||renderer.description||renderer.detailedMetadataSnippets?.[0]?.snippetText||"");
    const liveSource=JSON.stringify([renderer.badges||[],renderer.thumbnailOverlays||[]]);
    const liveStatus=/live now|sedang live|siaran langsung/i.test(liveSource)?"Sedang live":"";
    const resolvedKind=kind==="video"&&liveStatus?"live":kind;
    const snippet=[channel,youtubeSearchText(renderer.viewCountText),youtubeSearchText(renderer.publishedTimeText)].filter(Boolean).join(" · ");
    out.videos.push({id,title,url:"https://www.youtube.com/watch?v="+id,thumbnail,channel,duration,description,liveStatus,snippet,kind:resolvedKind,contentType:"video"});
  };
  const videoRenderer=value.videoRenderer||value.gridVideoRenderer;
  if(videoRenderer)addVideo(videoRenderer,"video");
  const shortsRenderer=value.reelItemRenderer||value.shortsLockupViewModel;
  if(shortsRenderer)addVideo(shortsRenderer,"shorts");
  const playlistRenderer=value.playlistRenderer||value.gridPlaylistRenderer;
  if(playlistRenderer){
    const id=String(playlistRenderer.playlistId||playlistRenderer.navigationEndpoint?.browseEndpoint?.browseId||"").replace(/^VL/,"").trim();
    const title=youtubeSearchText(playlistRenderer.title||playlistRenderer.headline);
    const key=id||title;
    if(key&&title&&!seen.playlists.has(key)){
      seen.playlists.add(key);
      const thumbNode=findYouTubeNode(playlistRenderer,node=>Array.isArray(node?.thumbnails)&&node.thumbnails.length>0);
      const thumbnails=playlistRenderer.thumbnail?.thumbnails||thumbNode?.thumbnails||[];
      out.playlists.push({
        id,title,url:id?"https://www.youtube.com/playlist?list="+id:"",
        thumbnail:highestYouTubeThumbnail(thumbnails),
        videoCount:youtubeSearchText(playlistRenderer.videoCountText||playlistRenderer.videoCountShortText),
        channel:youtubeSearchText(playlistRenderer.shortBylineText||playlistRenderer.longBylineText),
        contentType:"playlist"
      });
    }
  }
  const postRenderer=value.backstagePostRenderer
    ||value.backstagePostThreadRenderer?.post?.backstagePostRenderer
    ||value.postRenderer;
  if(postRenderer){
    const postId=String(postRenderer.postId||postRenderer.backstagePostId
      ||postRenderer.navigationEndpoint?.commandMetadata?.webCommandMetadata?.url||"").trim();
    const content=youtubeSearchText(postRenderer.contentText||postRenderer.postText
      ||postRenderer.content||postRenderer.text||postRenderer.backstageAttachment?.pollRenderer?.choices?.[0]?.text
      ||postRenderer.backstageAttachment?.image?.accessibility?.accessibilityData?.label);
    const key=postId||content.slice(0,160);
    if(key&&content&&!seen.posts.has(key)){
      seen.posts.add(key);
      const thumbNode=findYouTubeNode(postRenderer,node=>Array.isArray(node?.thumbnails)&&node.thumbnails.length>0);
      out.posts.push({
        id:postId,title:content.slice(0,160),text:content,
        url:postId.startsWith("http")?postId:(postId.startsWith("/post/")?"https://www.youtube.com"+postId:""),
        thumbnail:highestYouTubeThumbnail(thumbNode?.thumbnails||[]),
        publishedAt:youtubeSearchText(postRenderer.publishedTimeText),
        author:youtubeSearchText(postRenderer.authorText),
        contentType:"post"
      });
    }
  }
  const skip=new Set(["videoRenderer","gridVideoRenderer","reelItemRenderer","shortsLockupViewModel",
    "playlistRenderer","gridPlaylistRenderer","backstagePostRenderer","backstagePostThreadRenderer","postRenderer"]);
  for(const [key,item] of Object.entries(value)){
    if(item&&typeof item==="object"&&!skip.has(key))collectYouTubeChannelContent(item,out,seen,depth+1);
  }
  return out;
}

async function youtubeChannelBrowse(browseId,params,continuation,parentSignal){
  const clients=HYBRID_INNERTUBE_CLIENTS.filter(client=>client.name==="ANDROID"||client.name==="IOS");
  const attempts=clients.map(async client=>{
    const timeout=AbortSignal.timeout(10000);
    const signal=parentSignal?AbortSignal.any([parentSignal,timeout]):timeout;
    const context={...client.context,hl:"id",gl:"ID"};
    const payload=continuation
      ?{context:{client:context},continuation}
      :{context:{client:context},browseId,...(params?{params}:{})};
    const response=await fetch("https://www.youtube.com/youtubei/v1/browse?prettyPrint=false",{
      method:"POST",
      headers:{"content-type":"application/json","accept":"application/json","origin":"https://www.youtube.com",
        "referer":"https://www.youtube.com/","user-agent":client.ua,
        "x-youtube-client-name":client.header,"x-youtube-client-version":client.version},
      body:JSON.stringify(payload),signal,cache:"no-store"
    });
    const data=await response.json().catch(()=>null);
    if(!response.ok||!data)throw new Error("YouTube channel browse "+client.name+" HTTP "+response.status);
    if(continuation){
      const content=collectYouTubeChannelContent(data);
      if(!content.videos.length&&!content.playlists.length&&!content.posts.length)throw new Error("Empty channel page");
    }
    return data;
  });
  return await Promise.any(attempts);
}

function youtubeChannelHeader(data,basePath,searchResult=null){
  const metadataNode=findYouTubeNode(data,node=>!!node.channelMetadataRenderer);
  const headerNode=findYouTubeNode(data,node=>!!node.c4TabbedHeaderRenderer);
  const pageHeaderNode=findYouTubeNode(data,node=>!!node.pageHeaderRenderer);
  const metadata=metadataNode?.channelMetadataRenderer||{};
  const header=headerNode?.c4TabbedHeaderRenderer||{};
  const pageHeader=pageHeaderNode?.pageHeaderRenderer||{};
  const viewModel=pageHeader.content?.pageHeaderViewModel||{};
  const dynamicTitle=viewModel.title?.dynamicTextViewModel?.text;
  const avatarNode=findYouTubeNode(data,node=>node.avatar?.thumbnails||node.avatarViewModel?.image?.sources);
  const bannerNode=findYouTubeNode(data,node=>node.banner?.thumbnails||node.image?.bannerViewModel?.image?.sources);
  const avatarCandidates=[
    metadata.avatar?.thumbnails,header.avatar?.thumbnails,
    avatarNode?.avatar?.thumbnails,avatarNode?.avatarViewModel?.image?.sources,
    viewModel.image?.decoratedAvatarViewModel?.avatar?.avatarViewModel?.image?.sources,
    viewModel.image?.avatarViewModel?.image?.sources
  ];
  const bannerCandidates=[
    header.banner?.thumbnails,header.mobileBanner?.thumbnails,
    bannerNode?.banner?.thumbnails,bannerNode?.image?.bannerViewModel?.image?.sources,
    viewModel.banner?.image?.sources,viewModel.banner?.sources
  ];
  const avatar=highestYouTubeThumbnail(avatarCandidates.find(items=>Array.isArray(items)&&items.length)||[]);
  const banner=highestYouTubeThumbnail(bannerCandidates.find(items=>Array.isArray(items)&&items.length)||[]);
  const canonical=String(metadata.vanityChannelUrl||header.navigationEndpoint?.browseEndpoint?.canonicalBaseUrl||"").trim();
  const url=canonical.startsWith("https://")?canonical:
    (canonical.startsWith("/")?"https://www.youtube.com"+canonical:(searchResult?.url||"https://www.youtube.com"+basePath));
  return {
    id:String(metadata.externalId||header.channelId||searchResult?.id||"").trim(),
    title:String(metadata.title||header.title||youtubeSearchText(dynamicTitle)||searchResult?.title||"YouTube Channel").trim(),
    url,handle:basePath.startsWith("/@")?basePath.split("/")[1]:(searchResult?.handle||""),
    avatar:avatar||searchResult?.avatar||"",banner,
    description:String(metadata.description||searchResult?.description||"").trim().slice(0,4000),
    subscriberCount:youtubeSearchText(header.subscriberCountText||header.subscriberCount||searchResult?.subscriberCount),
    videoCount:youtubeSearchText(header.videosCountText||header.videoCountText||searchResult?.videoCount),
    verified:JSON.stringify(header).includes("VERIFIED")||JSON.stringify(pageHeader).includes("VERIFIED")||searchResult?.verified===true
  };
}

// Prefer the documented YouTube Data API for channel uploads and playlists.
async function youtubeChannelApiPage(env,channelId,tab,pageToken="",handle=""){
  const key=String(env?.YOUTUBE_API_KEY||env?.YOUTUBE_DATA_API_KEY||"").trim();
  if(!key||!["home","videos","shorts","playlists","live"].includes(tab))return null;
  async function api(resource,params){
    const u=new URL("https://www.googleapis.com/youtube/v3/"+resource);
    for(const [k,v] of Object.entries({...params,key}))if(v)u.searchParams.set(k,String(v));
    const r=await fetch(u.href,{headers:{accept:"application/json"},signal:AbortSignal.timeout(6500)});
    if(!r.ok)throw new Error("YouTube Data API HTTP "+r.status);
    return await r.json();
  }
  try{
    const identity=await api("channels",{part:"snippet,contentDetails,statistics,brandingSettings",...(/^UC[\w-]{22}$/.test(channelId)?{id:channelId}:{forHandle:handle})});
    const item=identity.items?.[0];
    if(!item||!/^UC[\w-]{22}$/.test(item.id))return null;
    const id=item.id, sn=item.snippet||{}, stats=item.statistics||{};
    const thumbnailOf=th=>highestYouTubeThumbnail(Object.values(th||{}));
    const channel={id,title:sn.title||"YouTube Channel",url:"https://www.youtube.com/channel/"+id,handle:sn.customUrl||handle,description:sn.description||"",avatar:thumbnailOf(sn.thumbnails),banner:item.brandingSettings?.image?.bannerExternalUrl||"",subscriberCount:stats.hiddenSubscriberCount?"":stats.subscriberCount||"",videoCount:stats.videoCount||""};
    const content={videos:[],playlists:[],posts:[]};
    let token="";
    if(tab==="playlists"){
      const data=await api("playlists",{part:"snippet,contentDetails",channelId:id,maxResults:50,pageToken});
      content.playlists=(data.items||[]).map(p=>({id:p.id,title:p.snippet?.title||"",thumbnail:thumbnailOf(p.snippet?.thumbnails),url:"https://www.youtube.com/playlist?list="+p.id,videoCount:String(p.contentDetails?.itemCount||0)+" video"})).filter(p=>p.id&&p.title);
      token=data.nextPageToken||"";
    }else if(tab==="live"){
      // The Live tab should include archived streams, not only a stream that
      // happens to be live at the exact moment the user opens the channel.
      // Try completed broadcasts first, then current and upcoming streams.
      const requested=pageToken.includes("|")?pageToken.split("|",2):["completed",pageToken];
      const eventTypes=pageToken? [requested[0]] : ["completed","live","upcoming"];
      let data=null,selectedEvent="completed";
      for(const eventType of eventTypes){
        const candidate=await api("search",{part:"snippet",channelId:id,type:"video",eventType,maxResults:50,pageToken:requested[1]||""});
        if((candidate.items||[]).length){data=candidate;selectedEvent=eventType;break;}
        if(pageToken) { data=candidate; selectedEvent=eventType; break; }
      }
      if(!data)data={items:[]};
      const liveStatus=selectedEvent==="live"?"Sedang live":selectedEvent==="upcoming"?"Akan dimulai":"Siaran selesai";
      content.videos=(data.items||[]).filter(v=>v.id?.videoId).map(v=>({id:v.id.videoId,title:v.snippet?.title||"",description:v.snippet?.description||"",url:"https://www.youtube.com/watch?v="+v.id.videoId,thumbnail:thumbnailOf(v.snippet?.thumbnails),channel:sn.title,duration:null,kind:"live",liveStatus,contentType:"video"}));
      token=data.nextPageToken?selectedEvent+"|"+data.nextPageToken:"";
    }else if(tab==="shorts"){
      const data=await api("search",{part:"snippet",channelId:id,type:"video",q:"shorts",order:"date",maxResults:50,pageToken});
      const ids=(data.items||[]).map(v=>v.id?.videoId).filter(v=>/^[\w-]{11}$/.test(v));
      if(ids.length){
        const detail=await api("videos",{part:"snippet,contentDetails,status",id:ids.join(",")});
        const byId=new Map((detail.items||[]).map(v=>[v.id,v]));
        content.videos=ids.map(v=>byId.get(v)).filter(v=>v&&v.status?.privacyStatus==="public")
          .map(v=>({id:v.id,title:v.snippet?.title||"",description:v.snippet?.description||"",url:"https://www.youtube.com/shorts/"+v.id,thumbnail:thumbnailOf(v.snippet?.thumbnails),channel:sn.title,duration:youtubeIsoDurationSeconds(v.contentDetails?.duration),kind:"shorts",contentType:"video"}))
          .filter(v=>v.title&&v.duration>0&&v.duration<=180);
      }
      token=data.nextPageToken||"";
    }else{
      const uploads=item.contentDetails?.relatedPlaylists?.uploads;
      if(!uploads)return null;
      const data=await api("playlistItems",{part:"contentDetails",playlistId:uploads,maxResults:50,pageToken});
      const ids=(data.items||[]).map(p=>p.contentDetails?.videoId).filter(v=>/^[\w-]{11}$/.test(v));
      if(ids.length){
        const detail=await api("videos",{part:"snippet,contentDetails,status",id:ids.join(",")});
        const byId=new Map((detail.items||[]).map(v=>[v.id,v]));
        content.videos=ids.map(v=>byId.get(v)).filter(v=>v&&v.status?.privacyStatus==="public")
          .map(v=>({id:v.id,title:v.snippet?.title||"",description:v.snippet?.description||"",url:"https://www.youtube.com/watch?v="+v.id,thumbnail:thumbnailOf(v.snippet?.thumbnails),channel:sn.title,duration:youtubeIsoDurationSeconds(v.contentDetails?.duration),kind:"video",contentType:"video"}))
          .filter(v=>v.title&&v.duration>180);
      }
      token=data.nextPageToken||"";
    }
    const next=token?"data-api:"+id+":"+tab+":"+token:"";
    return {channel,...content,continuation:next||null,hasMore:!!next,provider:"YouTube Data API v3"};
  }catch{return null;}
}

export async function youtubeVideoComments(request,env={}) {
  const requestUrl=new URL(request.url);
  const videoId=String(requestUrl.searchParams.get("videoId")||requestUrl.searchParams.get("id")||"").trim();
  if(!/^[A-Za-z0-9_-]{11}$/.test(videoId))return json({ok:false,error:"ID video YouTube tidak valid."},400);
  const key=String(env?.YOUTUBE_API_KEY||env?.YOUTUBE_DATA_API_KEY||"").trim();
  if(!key)return json({ok:false,error:"Komentar publik belum tersedia karena YouTube Data API belum dikonfigurasi."},503);
  try{
    const endpoint=new URL("https://www.googleapis.com/youtube/v3/commentThreads");
    endpoint.searchParams.set("part","snippet");
    endpoint.searchParams.set("videoId",videoId);
    endpoint.searchParams.set("maxResults","30");
    endpoint.searchParams.set("order","relevance");
    endpoint.searchParams.set("textFormat","plainText");
    endpoint.searchParams.set("key",key);
    const response=await fetch(endpoint.href,{headers:{accept:"application/json"},signal:AbortSignal.timeout(8000),cache:"no-store"});
    const data=await response.json().catch(()=>null);
    if(!response.ok||!data||!Array.isArray(data.items)){
      const reason=String(data?.error?.errors?.[0]?.reason||"");
      const message=/commentsDisabled|forbidden/i.test(reason)
        ?"Komentar untuk video ini dinonaktifkan atau tidak dapat dibaca."
        :"Komentar YouTube sementara tidak dapat dimuat.";
      return json({ok:false,error:message,retryable:response.status>=500},response.status===404?404:502);
    }
    const comments=data.items.map(item=>{
      const snippet=item?.snippet?.topLevelComment?.snippet||{};
      return {
        id:String(item?.id||""),
        author:String(snippet.authorDisplayName||"Pengguna YouTube").slice(0,100),
        authorAvatar:String(snippet.authorProfileImageUrl||"").slice(0,1000),
        text:String(snippet.textDisplay||"").slice(0,4000),
        likeCount:Math.max(0,Number(snippet.likeCount)||0),
        publishedAt:String(snippet.publishedAt||""),
        replyCount:Math.max(0,Number(item?.snippet?.totalReplyCount)||0)
      };
    }).filter(item=>item.id&&item.text);
    return json({ok:true,videoId,comments,total:comments.length,provider:"YouTube Data API v3"});
  }catch(error){
    return json({ok:false,error:"Koneksi komentar YouTube gagal. Coba lagi.",retryable:true},502);
  }
}

export async function youtubeChannelDetail(request,env={}){
  const requestUrl=new URL(request.url);
  const raw=String(requestUrl.searchParams.get("url")||"").trim();
  let channelUrl;
  try{
    channelUrl=new URL(raw);
    if(channelUrl.protocol!=="https:"||!["youtube.com","www.youtube.com","m.youtube.com"].includes(channelUrl.hostname.toLowerCase())
      ||channelUrl.username||channelUrl.password
      ||!(/^\/@[\w.-]+(?:\/|$)/i.test(channelUrl.pathname)||/^\/(?:channel\/UC[\w-]+|c\/[\w.-]+|user\/[\w.-]+)(?:\/|$)/i.test(channelUrl.pathname)))
      throw new Error("invalid channel url");
  }catch{return json({ok:false,error:"Alamat channel YouTube tidak valid."},400);}
  const tab=String(requestUrl.searchParams.get("tab")||"home").toLowerCase();
  const allowedTabs=new Set(["home","videos","shorts","live","streams","playlists","community"]);
  if(!allowedTabs.has(tab))return json({ok:false,error:"Tab channel tidak valid."},400);
  const continuation=String(requestUrl.searchParams.get("continuation")||"").trim();
  if(continuation.length>12000)return json({ok:false,error:"Token halaman channel tidak valid."},400);
  const basePath=channelUrl.pathname.replace(/\/(videos|shorts|live|streams|playlists|community)\/?$/i,"").replace(/\/+$/,"");
  const finalPath=basePath.startsWith("/")?basePath:"/"+basePath;
  const finalChannelUrl="https://www.youtube.com"+finalPath;
  const handle=finalPath.startsWith("/@")?finalPath.slice(2).split("/")[0]:"";
  if(continuation.startsWith("data-api:")){
    const match=continuation.match(/^data-api:(UC[\w-]{22}):(home|videos|shorts|playlists|live):(.+)$/);
    if(!match||match[2]!==tab)return json({ok:false,error:"Token halaman channel tidak valid."},400);
    const result=await youtubeChannelApiPage(env,match[1],tab,match[3]);
    if(result)return json({ok:true,...result,tab,tabs:[],append:true});
    return json({ok:false,error:"Halaman channel sementara tidak tersedia."},502);
  }
  if(continuation){
    try{
      const data=await youtubeChannelBrowse("","",continuation);
      const content=collectYouTubeChannelContent(data);
      if(tab==="live")content.videos=content.videos.map(video=>({...video,kind:"live",liveStatus:video.liveStatus||"Siaran / arsip"}));
      const tokens=collectYouTubeContinuationTokens(data);
      const next=tokens.find(t=>t!==continuation)||"";
      return json({ok:true,channel:null,tabs:[],...content,tab,continuation:next||null,hasMore:Boolean(next),append:true,updatedAt:new Date().toISOString()});
    }catch{
      return json({ok:false,error:"Halaman berikutnya pada channel belum dapat dimuat. Coba lagi."},502);
    }
  }
  const apiFirst=["playlists","live"].includes(tab)
    ?await youtubeChannelApiPage(env,finalPath.match(/^\/channel\/(UC[\w-]+)/i)?.[1]||"",tab,"",handle):null;
  if(apiFirst&&(tab!=="live"||apiFirst.videos.length))return json({ok:true,...apiFirst,tabs:youtubeChannelTabs(null,apiFirst.channel.url),tab,updatedAt:new Date().toISOString()});
  let htmlData=null;
  let searchResult=null;
  const htmlTabPaths=tab==="home"?[""]:tab==="community"?["/posts","/community"]:[tab==="live"?"/streams":"/"+tab];
  for(const suffix of htmlTabPaths){
    try{
      const target=new URL(finalChannelUrl+suffix);
      const response=await fetch(target.href,{
        headers:{accept:"text/html,application/xhtml+xml","accept-language":"id-ID,id;q=0.9,en-US;q=0.8",
          "user-agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          cookie:"CONSENT=YES+cb"},
        cache:"no-store",signal:AbortSignal.timeout(10000)
      });
      if(!response.ok)continue;
      const candidate=parseYouTubeInitialData((await response.text()).slice(0,6000000));
      if(!candidate)continue;
      if(!htmlData)htmlData=candidate;
      if(tab!=="community"||collectYouTubeChannelContent(candidate).posts.length){htmlData=candidate;break;}
    }catch{}
  }
  const pathChannelId=finalPath.match(/^\/channel\/(UC[\w-]+)/i)?.[1]||"";
  let channelId=String(findYouTubeNode(htmlData,node=>!!node.channelMetadataRenderer)?.channelMetadataRenderer?.externalId
    ||findYouTubeNode(htmlData,node=>!!node.c4TabbedHeaderRenderer)?.c4TabbedHeaderRenderer?.channelId
    ||pathChannelId||"").trim();
  if(!channelId&&handle){
    try{
      const result=await hybridInnerTubeChannelSearch(handle);
      const rows=result?.results||[];
      searchResult=rows.find(item=>String(item.handle||"").replace(/^@/,"").toLowerCase()===handle.toLowerCase())
        ||rows.find(item=>publicSearchRelevance(handle,item.title+" "+item.handle)>=0.5)||rows[0]||null;
      channelId=String(searchResult?.id||"").trim();
    }catch{}
  }
  let browseData=null;
  let tabEndpoint=youtubeChannelTabEndpoint(htmlData,tab);
  if(channelId){
    try{
      browseData=await youtubeChannelBrowse(tabEndpoint.browseId||channelId,tabEndpoint.params,"");
      if(!tabEndpoint.params&&tab!=="home"){
        const discovered=youtubeChannelTabEndpoint(browseData,tab);
        if(discovered.params)browseData=await youtubeChannelBrowse(discovered.browseId||channelId,discovered.params,"");
      }
    }catch{}
  }
  const htmlContent=htmlData?collectYouTubeChannelContent(htmlData):{videos:[],playlists:[],posts:[]};
  const browseContent=browseData?collectYouTubeChannelContent(browseData):{videos:[],playlists:[],posts:[]};
  const hasBrowseContent=browseContent.videos.length||browseContent.playlists.length||browseContent.posts.length;
  const data=hasBrowseContent?browseData:(htmlData||browseData);
  const content=hasBrowseContent?browseContent:htmlContent;
  if(tab==="live")content.videos=content.videos.map(video=>({...video,kind:"live",liveStatus:video.liveStatus||"Siaran / arsip"}));
  if(!content.videos.length&&!content.playlists.length&&!content.posts.length){
    const fallback=await youtubeChannelApiPage(env,channelId||pathChannelId,tab,"",handle);
    if(fallback)return json({ok:true,...fallback,tabs:youtubeChannelTabs(null,fallback.channel.url),tab,updatedAt:new Date().toISOString()});
  }
  if(!data&&!hasBrowseContent)return json({ok:false,error:"YouTube belum mengembalikan data channel. Coba lagi sebentar."},502);
  if(tab==="shorts")content.videos=content.videos.filter(v=>v.kind==="shorts");
  if(tab==="videos")content.videos=content.videos.filter(v=>v.kind!=="shorts");
  const headerData=htmlData||browseData;
  const channel=youtubeChannelHeader(headerData,finalPath,searchResult);
  if(!channel.id)channel.id=channelId;
  if(!channel.title&&searchResult?.title)channel.title=searchResult.title;
  const tabs=youtubeChannelTabs(htmlData||browseData,channel.url||finalChannelUrl);
  const tokens=collectYouTubeContinuationTokens(data);
  const next=tokens.length?tokens[tokens.length-1]:"";
  return json({
    ok:true,channel,tabs,
    videos:content.videos,
    playlists:content.playlists,
    posts:content.posts,
    tab,continuation:next||null,hasMore:Boolean(next),
    provider:hasBrowseContent?"YouTube InnerTube channel browse":"YouTube public channel page",
    updatedAt:new Date().toISOString()
  });
}

async function hybridInnerTubeSearch(query,parentSignal,continuation="",homeFetch=null){
  const attempts=(homeFetch?HYBRID_INNERTUBE_CLIENTS.slice(0,1):HYBRID_INNERTUBE_CLIENTS).map(async client=>{
    const timeout=AbortSignal.timeout(7000);
    const signal=parentSignal?AbortSignal.any([parentSignal,timeout]):timeout;
    const response=await (homeFetch||fetch)("https://www.youtube.com/youtubei/v1/search?prettyPrint=false",{
      method:"POST",
      headers:{"content-type":"application/json","accept":"application/json","origin":"https://www.youtube.com","referer":"https://www.youtube.com/","user-agent":client.ua,"x-youtube-client-name":client.header,"x-youtube-client-version":client.version},
      body:JSON.stringify(continuation
        ?{context:{client:client.context},continuation}
        :{context:{client:client.context},query,params:"EgIQAQ%3D%3D"}),
      signal,cache:"no-store"
    });
    const data=await response.json().catch(()=>null);
    if(!response.ok||!data)throw new Error("YouTube search "+client.name+" HTTP "+response.status);
    const results=[],seen=new Set();
    collectYouTubeSearchItems(data,results,seen);
    if(!results.length)throw new Error("YouTube search "+client.name+" tidak mengembalikan video.");
    const tokens=collectYouTubeContinuationTokens(data);
    return {ok:true,results:results.slice(0,20),continuation:tokens.length?tokens[tokens.length-1]:"",provider:"YouTube official InnerTube search"};
  });
  try{return await Promise.any(attempts);}catch{return null;}
}
async function youtubeHtmlSearch(query,parentSignal,homeFetch=null){
  // The public results page embeds real videoRenderer records in ytInitialData.
  // This route does not require a stream extractor or forge media URLs.
  const url=new URL("https://www.youtube.com/results");url.searchParams.set("search_query",query);
  try{
    const signal=parentSignal?AbortSignal.any([parentSignal,AbortSignal.timeout(7000)]):AbortSignal.timeout(7000);
    const response=await (homeFetch||fetch)(url.href,{
      headers:{accept:"text/html,application/xhtml+xml","accept-language":"id-ID,id;q=0.9,en-US;q=0.8",
        "user-agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        cookie:"CONSENT=YES+cb"},
      cache:"no-store",signal
    });
    if(!response.ok){if(homeFetch)await response.body?.cancel().catch(()=>{});return null;}
    const html=(await response.text()).slice(0,5000000);
    let parsed=null;
    for(const pattern of [/(?:var\s+ytInitialData|window\[\s*["']ytInitialData["']\s*\])\s*=\s*(\{[\s\S]*?\})\s*;\s*<\/script>/i,/(?:var\s+ytInitialData|window\[\s*["']ytInitialData["']\s*\])\s*=\s*(\{[\s\S]*?\})\s*;/i]){
      const found=html.match(pattern);
      if(found){try{parsed=JSON.parse(found[1]);break;}catch{}}
    }
    if(!parsed)return null;
    const results=[],seen=new Set();
    collectYouTubeSearchItems(parsed,results,seen);
    const relevant=results.filter(item=>publicSearchRelevance(query,item.title+" "+(item.channel||""))>=0.16);
    if(!relevant.length)return null;
    const tokens=collectYouTubeContinuationTokens(parsed);
    return {ok:true,results:relevant.slice(0,20).map(item=>({...item,searchProvider:"YouTube public results page"})),
      continuation:tokens.length?tokens[tokens.length-1]:"",provider:"YouTube public results page"};
  }catch{return null;}
}
async function hybridYouTubeSearch(query,page=1,homeFetch=null){
  const requestedPage=Number.isSafeInteger(page)&&page>0?Math.min(page,20):1;
  const controller=new AbortController();
  const isRelevant=results=>Array.isArray(results)&&results.some(item=>publicSearchRelevance(query,item.title+" "+(item.channel||""))>=0.16);
  const attempts=[];
  // InnerTube and HTML search are useful for page one, but do not expose a
  // stable page number. Use the public Piped/Invidious page parameter for
  // subsequent pages rather than returning the same first-page results.
  if(requestedPage===1){
    attempts.push(hybridInnerTubeSearch(query,controller.signal,"",homeFetch).then(result=>{
      if(!isRelevant(result?.results))throw new Error("YouTube InnerTube returned no relevant titles");
      controller.abort();
      return result;
    }));
    attempts.push(youtubeHtmlSearch(query,controller.signal,homeFetch).then(result=>{
      if(!isRelevant(result?.results))throw new Error("YouTube results page unavailable");
      controller.abort();
      return result;
    }));
  }
  const [pipedInstances,invidiousSearchInstances]=await Promise.all([currentHybridPipedInstances(homeFetch),currentHybridInvidiousSearchInstances(homeFetch)]);
  const candidates=[
    ...pipedInstances.slice(0,homeFetch?1:2).map(instance=>({instance,provider:"Piped",url:instance+"/search?q="+encodeURIComponent(query)+"&filter=videos&page="+requestedPage})),
    ...invidiousSearchInstances.slice(0,homeFetch?1:3).map(instance=>({instance,provider:"Invidious",url:instance+"/api/v1/search?q="+encodeURIComponent(query)+"&type=video&page="+requestedPage}))
  ];
  const normalize=(item,provider,instance)=>{
    const title=String(item?.title||item?.name||"").trim().slice(0,220);
    const id=String(item?.videoId||item?.video_id||item?.id||"").match(/[A-Za-z0-9_-]{11}/)?.[0]||"";
    let raw=String(item?.url||item?.webpage_url||item?.link||"");
    if(raw.startsWith("/"))raw="https://www.youtube.com"+raw;
    if(!isYouTubeUrl(raw)&&id)raw="https://www.youtube.com/watch?v="+id;
    let url="";try{const parsed=new URL(raw);if(isYouTubeUrl(parsed.href))url=parsed.href;}catch{}
    const thumbnails=Array.isArray(item?.videoThumbnails)?item.videoThumbnails:Array.isArray(item?.thumbnails)?item.thumbnails:[];
    const thumbnail=String(item?.thumbnail||item?.thumbnail_url||thumbnails.find(x=>x?.quality==="medium"||x?.quality==="high")?.url||thumbnails[0]?.url||"");
    const channel=String(item?.uploaderName||item?.author||item?.uploader||item?.channel||"").slice(0,120);
    const duration=youtubeResultDuration(item);
    return title&&isYouTubeVideoUrl(url)?{title,url,thumbnail,channel,duration,provider,instance,platform:"youtube",mediaMode:"video",verified:false,downloadable:false,searchOnly:true,searchProvider:provider+" public search"}:null;
  };
  attempts.push(...candidates.map(async candidate=>{
    const data=await hybridFetchJson(candidate.url,controller.signal,homeFetch);
    const items=Array.isArray(data)?data:Array.isArray(data?.items)?data.items:Array.isArray(data?.results)?data.results:[];
    const results=items.map(item=>normalize(item,candidate.provider,candidate.instance)).filter(Boolean);
    const relevant=results.filter(item=>publicSearchRelevance(query,item.title+" "+(item.channel||""))>=0.16);
    if(!relevant.length)throw new Error(candidate.provider+" tidak menemukan judul yang sesuai.");
    controller.abort();
    return {ok:true,results:relevant.slice(0,8),provider:candidate.provider+" public instances",page:requestedPage};
   }));
  try{return await Promise.any(attempts);}catch{return null;}
}
async function youtubePipedHomeSearch(query,page=1,homeFetch=null){
  const requestedPage=Number.isSafeInteger(page)&&page>0?Math.min(page,20):1;
  const searchInstance=async instance=>{
    const endpoint=new URL("/search",instance);
    endpoint.searchParams.set("q",String(query||"").slice(0,160));
    endpoint.searchParams.set("filter","videos");
    endpoint.searchParams.set("page",String(requestedPage));
    const data=await hybridFetchJson(endpoint.href,null,homeFetch);
    const items=Array.isArray(data)?data:Array.isArray(data?.items)?data.items:Array.isArray(data?.results)?data.results:[];
    const results=items.map(item=>{
      const videoId=String(item?.videoId||item?.video_id||item?.id||"").match(/[A-Za-z0-9_-]{11}/)?.[0]||"";
      let raw=String(item?.url||item?.webpage_url||item?.link||"");
      if(raw.startsWith("/"))raw="https://www.youtube.com"+raw;
      if(!isYouTubeVideoUrl(raw)&&videoId)raw="https://www.youtube.com/watch?v="+videoId;
      const thumbnails=Array.isArray(item?.videoThumbnails)?item.videoThumbnails:Array.isArray(item?.thumbnails)?item.thumbnails:[];
      const thumbnail=String(item?.thumbnail||item?.thumbnail_url
        ||thumbnails.find(value=>value?.quality==="high"||value?.quality==="medium")?.url
        ||thumbnails[0]?.url||(videoId?"https://i.ytimg.com/vi/"+videoId+"/hqdefault.jpg":""));
      const duration=youtubeResultDuration(item)||0;
      const title=String(item?.title||item?.name||"").trim().slice(0,220);
      if(!title||!isYouTubeVideoUrl(raw)||!thumbnail.startsWith("https://"))return null;
      return {
        title,url:raw,thumbnail,
        channel:String(item?.uploaderName||item?.author||item?.uploader||item?.channel||"").slice(0,120),
        duration,durationSeconds:duration,kind:"video",isShort:false,
        platform:"youtube",mediaMode:"video",verified:false,downloadable:false,
        searchOnly:true,searchProvider:"Piped public search"
      };
    }).filter(item=>item&&isLongFormHomeItem(item)).slice(0,30).map(normalizeYouTubeHomeItem);
    if(!results.length)throw new Error("Piped returned no long-form Home videos.");
    return {results,query,page:requestedPage,provider:"Piped public instances"};
  };
  const primary=PIPED_PUBLIC_INSTANCES.slice(0,homeFetch?1:2);
  try{return await Promise.any(primary.map(searchInstance));}catch{}
  if(homeFetch)return null; // Home uses one known metadata instance, no broad mirror rotation.
  const discovered=await currentHybridPipedInstances();
  const additional=[...new Set([...discovered,...PIPED_PUBLIC_INSTANCES])]
    .filter(instance=>!primary.includes(instance)).slice(0,6);
  try{return await Promise.any(additional.map(searchInstance));}catch{return null;}
}

async function youtubeInvidiousHomeSearch(query,page=1,homeFetch=null){
  const requestedPage=Number.isSafeInteger(page)&&page>0?Math.min(page,20):1;
  const discovered=await currentHybridInvidiousSearchInstances(homeFetch);
  const instances=[...new Set([...INVIDIOUS_SEARCH_FALLBACK_INSTANCES,...discovered])].slice(0,homeFetch?2:8);
  const attempts=instances.map(async instance=>{
    const endpoint=new URL("/api/v1/search",instance);
    endpoint.searchParams.set("q",String(query||"").slice(0,160));
    endpoint.searchParams.set("type","video");
    endpoint.searchParams.set("page",String(requestedPage));
    const data=await hybridFetchJson(endpoint.href,null,homeFetch);
    const items=Array.isArray(data)?data:Array.isArray(data?.items)?data.items:Array.isArray(data?.results)?data.results:[];
    const results=items.map(item=>{
      const id=String(item?.videoId||item?.video_id||item?.id||"").match(/[A-Za-z0-9_-]{11}/)?.[0]||"";
      const title=String(item?.title||item?.name||"").trim().slice(0,220);
      const duration=youtubeResultDuration(item)||0;
      const thumbnails=Array.isArray(item?.videoThumbnails)?item.videoThumbnails:Array.isArray(item?.thumbnails)?item.thumbnails:[];
      const thumbnail=String(item?.thumbnail||item?.thumbnail_url||
        thumbnails.find(x=>x?.quality==="high")?.url||
        thumbnails.find(x=>x?.quality==="medium")?.url||
        thumbnails[0]?.url||"");
      if(!id||!title||!thumbnail.startsWith("https://")||item?.liveNow===true||item?.isUpcoming===true)return null;
      return {title,url:"https://www.youtube.com/watch?v="+id,thumbnail,
        channel:String(item?.author||item?.uploader||item?.channel||"").slice(0,120),
        duration,durationSeconds:duration,kind:"video",isShort:false,platform:"youtube",mediaMode:"video",
        verified:false,downloadable:false,searchOnly:true,searchProvider:"Invidious public search"};
    }).filter(item=>item&&isLongFormHomeItem(item));
    if(!results.length)throw new Error("Invidious returned no verified long-form videos");
    return {results:results.slice(0,30),query,page:requestedPage,provider:"Invidious public search"};
  });
  try{return await Promise.any(attempts);}catch{return null;}
}

async function freeYouTubeSearchItems(query,queryVariants=null,timeoutMs=18000,homeFetch=null){
  const variants=Array.isArray(queryVariants)&&queryVariants.length?queryVariants:[query];
  const responses=await Promise.all(variants.slice(0,5).map(async term=>{
    const endpoint=FREE_MEDIA_API+"/api/download/youtube-search?query="+encodeURIComponent(term)+"&limit=12";
    try{
      const response=await (homeFetch||fetch)(endpoint,{headers:{accept:"application/json"},signal:AbortSignal.timeout(Math.max(1000,Number(timeoutMs)||18000)),cache:"no-store"});
      if(!response.ok){if(homeFetch)await response.body?.cancel().catch(()=>{});return [];}
      const data=await response.json().catch(()=>({}));
      if(data?.success===false)return [];
      const items=Array.isArray(data?.normalized?.items)?data.normalized.items:Array.isArray(data?.result)?data.result:[];
      return items.map(item=>{
        const duration=youtubeResultDuration(item);
        return {
          title:String(item?.title||item?.name||"Video tanpa judul").slice(0,220),
          url:String(item?.url||item?.webpage_url||item?.link||""),
          thumbnail:String(item?.thumbnail||item?.thumbnail_url||""),
          channel:String(item?.author?.name||item?.author||item?.channel||item?.uploader||""),
          duration,platform:"youtube",searchProvider:"YouTube public search"
        };
      }).filter(item=>item.title&&isYouTubeVideoUrl(item.url));
    }catch{return []}
  }));
  const seen=new Set(),results=[];
  for(const list of responses)for(const item of list)if(!seen.has(item.url)){seen.add(item.url);results.push(item)}
  return results;
}
async function freeYouTubeSearch(query,queryVariants=null){
  const results=await freeYouTubeSearchItems(query,queryVariants);
  if(!results.length)return json({error:"Sumber pencarian publik YouTube sedang tidak mengembalikan hasil. Coba lagi sebentar."},502);
  return json({ok:true,query,results:results.slice(0,20).map(item=>({...item,platform:"youtube",mediaMode:"video",verified:false,downloadable:false,searchOnly:true,searchProvider:item.searchProvider||"YouTube public search"})),provider:"Public API · pencarian kata kunci terkait",searchOnlyCount:results.length});
}
export async function searchYouTube(request,env={}){
  let body;try{body=await request.json()}catch{return json({error:"Body JSON tidak valid."},400)}
  const query=String(body?.query||"").replace(/\s+/g," ").trim();
  const continuation=String(body?.continuation||"").trim();
  if(query.length<2)return json({error:"Masukkan minimal 2 karakter untuk mencari judul video."},400);
  if(query.length>160)return json({error:"Judul pencarian maksimal 160 karakter."},400);
  if(continuation.length>12000)return json({error:"Token halaman pencarian tidak valid."},400);
  if(primaryMediaEngine(env)){
    if(continuation)return json({ok:false,code:"PRIMARY_PAGE_ENDED",error:"Pencarian sumber utama selesai. Masukkan judul yang lebih spesifik."},400);
    const results=(await youtubeDataApiSearch(query,env,request,6500)).filter(x=>strictTitleIntentScore(query,x.title,x.snippet)>=0.7);
    return json({ok:true,query,results,provider:"YouTube Data API",engine:"primary",continuation:null,hasMore:false,searchOnlyCount:results.length});
  }
  if(continuation){
    const page=await hybridInnerTubeSearch(query,null,continuation);
    if(!page?.results?.length)return json({ok:false,error:"Halaman pencarian berikutnya belum tersedia. Coba muat ulang pencarian.",retryable:true},502);
    const next=String(page.continuation||"").trim();
    return json({ok:true,query,results:page.results,continuation:next||null,hasMore:Boolean(next),
      provider:page.provider||"YouTube official search",fallbackUsed:false});
  }
  const publicFallback=async()=>{
    const primary=await hybridInnerTubeSearch(query);
    if(primary?.results?.length){
      const next=String(primary.continuation||"").trim();
      return json({ok:true,query,results:primary.results.map(item=>({...item,platform:"youtube",mediaMode:"video",
        verified:false,downloadable:false,searchOnly:true,searchProvider:item.searchProvider||primary.provider})),
        continuation:next||null,hasMore:Boolean(next),provider:primary.provider||"YouTube official search"});
    }
    const variants=socialSearchQueryVariants(query).slice(0,5);
    const hybridLists=await Promise.all(variants.map(term=>hybridYouTubeSearch(term)));
    const seen=new Set(),hybridResults=[];
    for(const result of hybridLists)for(const item of result?.results||[])if(!seen.has(item.url)){seen.add(item.url);hybridResults.push(item)}
    if(hybridResults.length)return json({ok:true,query,results:hybridResults.slice(0,20).map(item=>({...item,platform:"youtube",mediaMode:"video",verified:item.verified===true&&item.downloadable===true,downloadable:item.downloadable===true,searchOnly:!(item.verified===true&&item.downloadable===true),searchProvider:item.searchProvider||item.provider||"YouTube public search"})),provider:"YouTube official search + public instances",fallbackUsed:true,searchOnlyCount:hybridResults.filter(item=>item.verified!==true||item.downloadable!==true).length});
    return freeYouTubeSearch(query,variants);
  };
  if(!env.PLATFORM_API_ORIGIN||!env.PLATFORM_API_TOKEN){
    if(socialRateLimited(request))return json({error:"Batas pencarian gratis tercapai. Tunggu satu menit lalu coba lagi."},429);
    return publicFallback();
  }
  let origin;
  try{
    const parsed=new URL(env.PLATFORM_API_ORIGIN);
    if(parsed.protocol!=="https:"||parsed.username||parsed.password)throw new Error("origin tidak aman");
    origin=parsed.origin;
  }catch{return publicFallback()}
  try{
    const response=await fetch(origin+"/api/search",{
      method:"POST",
      headers:{"content-type":"application/json","accept":"application/json","authorization":"Bearer "+env.PLATFORM_API_TOKEN},
      body:JSON.stringify({query}),
      signal:AbortSignal.timeout(18000),
      cache:"no-store"
    });
    const data=await response.json().catch(()=>({}));
    if(response.ok){
      const results=Array.isArray(data.results)?data.results.filter(item=>item&&typeof item.title==="string"&&isYouTubeUrl(item.url)).slice(0,20).map(item=>({...item,duration:youtubeResultDuration(item),platform:"youtube",mediaMode:"video",verified:item.verified===true&&item.downloadable===true,downloadable:item.downloadable===true,searchOnly:!(item.verified===true&&item.downloadable===true),searchProvider:item.searchProvider||"ARYANZZ extraction backend"})):[];
      if(results.length){
        const page=await hybridInnerTubeSearch(query);
        const next=String(page?.continuation||"").trim();
        return json({ok:true,query,results,continuation:next||null,hasMore:Boolean(next),
          provider:"ARYANZZ extraction backend",searchOnlyCount:results.filter(item=>item.searchOnly).length});
      }
    }
  }catch{}
  // A configured backend can still be offline, rate-limited, or return an empty result.
  // Do not leave title search at a dead end: try public Piped/Invidious and free API routes.
  return publicFallback();
}
function musicRateLimited(request){
  const ip=request.headers.get("cf-connecting-ip")||"unknown",now=Date.now();
  let bucket=MUSIC_RATE_BUCKETS.get(ip);
  if(!bucket||now-bucket.started>=60000)bucket={started:now,count:0};
  bucket.count++;MUSIC_RATE_BUCKETS.set(ip,bucket);
  if(MUSIC_RATE_BUCKETS.size>1000){
    for(const [key,value] of MUSIC_RATE_BUCKETS)if(now-value.started>=60000)MUSIC_RATE_BUCKETS.delete(key);
  }
  return bucket.count>8;
}
async function platformMusicSample(url,startSeconds,env){
  if(!isPlatformLink(url))throw new Error("Tautan video belum didukung. Gunakan tautan publik dari platform yang tersedia di ARYANZZ.");
  let response;
  if(!env.PLATFORM_API_ORIGIN||!env.PLATFORM_API_TOKEN)
    throw new Error("Server ekstraksi ARYANZZ belum aktif. Upload video dari perangkat atau gunakan tautan setelah backend aktif.");
  let origin;
  try{const parsed=new URL(env.PLATFORM_API_ORIGIN);if(parsed.protocol!=="https:"||parsed.username||parsed.password)throw new Error("origin tidak aman");origin=parsed.origin;}
  catch{throw new Error("Konfigurasi URL backend harus berupa HTTPS yang valid.");}
  response=await fetch(origin+"/api/music/sample",{
    method:"POST",headers:{"content-type":"application/json","authorization":"Bearer "+env.PLATFORM_API_TOKEN},
    body:JSON.stringify({url,startSeconds,durationSeconds:12}),
    signal:AbortSignal.timeout(180000),cache:"no-store"
  });
  if(!response.ok)throw new Error("Penyedia cuplikan audio tidak tersedia.");
  const length=Number(response.headers.get("content-length")||0);
  if(length>AUDD_MAX_BYTES){if(response.body)response.body.cancel().catch(()=>{});throw new Error("Cuplikan audio melebihi batas 10 MB.");}
  const bytes=await response.arrayBuffer();
  if(!bytes.byteLength)throw new Error("Cuplikan audio dari video kosong.");
  if(bytes.byteLength>AUDD_MAX_BYTES)throw new Error("Cuplikan audio melebihi batas 10 MB.");
  return new Blob([bytes],{type:"audio/mpeg"});
}
async function shazamRecognize(audioBlob,env){
  if(!env.PLATFORM_API_ORIGIN||!env.PLATFORM_API_TOKEN)return null;
  const backendUrl=new URL(env.PLATFORM_API_ORIGIN);if(backendUrl.protocol!=="https:"||backendUrl.username||backendUrl.password)throw new Error("URL backend harus HTTPS.");const origin=backendUrl.origin;
  const bytes=await audioBlob.arrayBuffer();
  const response=await fetch(origin+"/api/music/recognize",{
    method:"POST",headers:{"content-type":"application/octet-stream","authorization":"Bearer "+env.PLATFORM_API_TOKEN},body:bytes,
    signal:AbortSignal.timeout(60000),cache:"no-store"
  });
  const data=await response.json().catch(()=>({}));
  if(!response.ok||data?.ok!==true)return recognitionUnavailable();
  const result=data.result||null;
  const match=data.match===true&&!!result;
  return json({ok:true,match,provider:"Shazam",result:match?result:null,
    message:match?"Lagu ditemukan.":"Lagu belum ditemukan pada cuplikan ini."});
}
async function shazamScan(source,skip,every,limit,env){
  if(!env.PLATFORM_API_ORIGIN||!env.PLATFORM_API_TOKEN)return recognitionUnavailable(503);
  let origin;try{const backendUrl=new URL(env.PLATFORM_API_ORIGIN);if(backendUrl.protocol!=="https:"||backendUrl.username||backendUrl.password)throw new Error("URL backend tidak aman");origin=backendUrl.origin;}catch{return recognitionUnavailable(503);}
  let response;
  try{
    if(source.url){
      response=await fetch(origin+"/api/music/scan",{
        method:"POST",headers:{"content-type":"application/json","authorization":"Bearer "+env.PLATFORM_API_TOKEN},
        body:JSON.stringify({url:source.url,skip,every,limit}),signal:AbortSignal.timeout(300000),cache:"no-store"
      });
    }else{
      response=await fetch(origin+"/api/music/scan",{
        method:"POST",headers:{
          "content-type":"application/octet-stream","authorization":"Bearer "+env.PLATFORM_API_TOKEN,
          "x-media-filename":source.name||"aryanzz-dj-scan.mp4",
          "x-scan-skip":String(skip),"x-scan-every":String(every),"x-scan-limit":String(limit)
        },
        body:await source.file.arrayBuffer(),signal:AbortSignal.timeout(300000),cache:"no-store"
      });
    }
  }catch{return recognitionUnavailable();}
  const data=await response.json().catch(()=>({}));
  if(!response.ok||data?.ok!==true)return recognitionUnavailable();
  const tracks=Array.isArray(data.tracks)?data.tracks:[];
  return json({ok:true,match:tracks.length>0,provider:"Shazam fallback",tracks,
    scannedChunks:Math.max(0,Number(data.scannedChunks)||0),
    message:tracks.length?"Pemindaian selesai.":"Belum ada lagu yang cocok pada segmen yang dipindai."});
}
async function recognizeMusic(request,env){
  if(musicRateLimited(request))return json({error:"Batas pencarian sementara tercapai. Coba lagi sekitar satu menit."},429);
  const contentLength=Number(request.headers.get("content-length")||0);
  if(contentLength>AUDD_MAX_BYTES+1024*1024)return json({error:"Upload terlalu besar. Maksimum cuplikan audio adalah 10 MB."},413);
  let audioBlob=null,audioName="aryanzz-audio-sample.webm";
  const contentType=(request.headers.get("content-type")||"").toLowerCase();
  if(contentType.includes("application/json")){
    let body;try{body=await request.json();}catch{return json({error:"Body JSON tidak valid."},400);}
    const url=String(body?.url||"").trim(),startSeconds=Number(body?.startSeconds??0);
    if(!url||!Number.isFinite(startSeconds)||startSeconds<0||startSeconds>10800)
      return json({error:"Tautan video atau posisi cuplikan tidak valid."},400);
    if(!isPlatformLink(url))return json({error:"Tautan video belum didukung. Gunakan tautan publik dari platform yang tersedia di ARYANZZ."},400);
    try{audioBlob=await platformMusicSample(url,startSeconds,env);audioName="aryanzz-video-sample.mp3";}
    catch{return recognitionUnavailable(503,"Cuplikan audio dari tautan belum dapat diambil. Coba lagi nanti atau pilih file audio.");}
  }else{
    let incoming;try{incoming=await request.formData();}catch{return json({error:"Form upload tidak valid."},400);}
    const file=incoming.get("file");
    if(!file||typeof file.arrayBuffer!=="function")return json({error:"Pilih file audio atau kirim cuplikan audio hasil ekstraksi video."},400);
    const extension=String(file.name||"").split(".").pop().toLowerCase();
    const audioExtensions=new Set(["mp3","m4a","aac","wav","ogg","oga","flac","opus"]);
    if(!String(file.type||"").toLowerCase().startsWith("audio/")&&!audioExtensions.has(extension))
      return json({error:"File harus berupa audio. Untuk video, gunakan fitur ekstraksi dari browser."},415);
    if(!file.size)return json({error:"File audio kosong."},400);
    if(file.size>AUDD_MAX_BYTES)return json({error:"File audio melebihi batas 10 MB. Pilih bagian video/audio yang lebih pendek."},413);
    audioBlob=file;
    audioName=String(file.name||"aryanzz-audio-sample.webm").replace(/[^a-zA-Z0-9._-]/g,"_").slice(0,90);
  }
  if(!audioBlob||!audioBlob.size)return json({error:"Cuplikan audio tidak tersedia."},400);
  if(audioBlob.size>AUDD_MAX_BYTES)return json({error:"Cuplikan audio melebihi batas 10 MB."},413);
  if(!env.AUDD_API_TOKEN){
    if((env.PLATFORM_API_ORIGIN&&env.PLATFORM_API_TOKEN)){
      try{return await shazamRecognize(audioBlob,env);}
      catch{return recognitionUnavailable();}
    }
    return recognitionUnavailable(503);
  }
  const form=new FormData();
  form.append("api_token",env.AUDD_API_TOKEN);
  form.append("file",audioBlob,audioName);
  form.append("return","apple_music,spotify");
  form.append("market","id");
  try{
    const response=await fetch("https://api.audd.io/",{method:"POST",body:form,signal:AbortSignal.timeout(30000),cache:"no-store"});
    const data=await response.json().catch(()=>null);
    if(!response.ok||!data||data.status!=="success"){
      if((env.PLATFORM_API_ORIGIN&&env.PLATFORM_API_TOKEN)&&auddCanFallback(data)){
        try{return await shazamRecognize(audioBlob,env)||recognitionUnavailable();}
        catch{return recognitionUnavailable();}
      }
      return recognitionUnavailable();
    }
    const result=Array.isArray(data.result)?data.result[0]:data.result;
    if(!result)return json({ok:true,match:false,message:"Lagu belum ditemukan. Coba bagian video lain yang musiknya terdengar lebih jelas."});
    return json({ok:true,match:true,provider:"AudD",result:{
      title:String(result.title||"Unknown title").slice(0,300),
      artist:String(result.artist||"Unknown artist").slice(0,300),
      album:String(result.album||"").slice(0,300),
      release_date:String(result.release_date||"").slice(0,40),
      label:String(result.label||"").slice(0,200),
      timecode:String(result.timecode||"").slice(0,40),
      song_link:typeof result.song_link==="string"?result.song_link:null,
      apple_music:result.apple_music||null,spotify:result.spotify||null
    }});
  }catch(error){
    return recognitionUnavailable(502,error?.name==="TimeoutError"?"Pencarian lagu terlalu lama. Coba lagi.":undefined);
  }
}


async function recognizeMusicVideo(request,env){
  const contentLength=Number(request.headers.get("content-length")||0);
  const maxBytes=50*1024*1024;
  if(contentLength>maxBytes+1024*1024)return json({error:"File video/audio melebihi batas 50 MB untuk pemindaian DJ."},413);
  const form=new FormData();
  if(env.AUDD_API_TOKEN){
    form.append("api_token",env.AUDD_API_TOKEN);
    form.append("accurate_offsets","true");
  }
  let skip=4,every=1,limit=60,fallbackSource=null;
  const contentType=(request.headers.get("content-type")||"").toLowerCase();
  if(contentType.includes("application/json")){
    let body;try{body=await request.json();}catch{return json({error:"Body JSON tidak valid."},400);}
    const url=String(body?.url||"").trim();
    if(!isPlatformLink(url))return json({error:"Tautan video tidak valid atau platform belum didukung."},400);
    skip=Number(body?.skip??4);every=Number(body?.every??1);limit=Number(body?.limit??60);
    fallbackSource={url};
    form.append("url",url);
  }else{
    let incoming;try{incoming=await request.formData();}catch{return json({error:"Form upload tidak valid."},400);}
    const file=incoming.get("file");
    if(!file||typeof file.arrayBuffer!=="function")return json({error:"Pilih file video/audio untuk dipindai."},400);
    const extension=String(file.name||"").split(".").pop().toLowerCase();
    const allowed=new Set(["mp4","mov","m4v","webm","mkv","avi","mp3","m4a","aac","wav","ogg","oga","flac","opus"]);
    if(!String(file.type||"").toLowerCase().startsWith("audio/")&&
       !String(file.type||"").toLowerCase().startsWith("video/")&&!allowed.has(extension))
      return json({error:"File harus berupa video atau audio yang didukung."},415);
    if(!file.size)return json({error:"File video/audio kosong."},400);
    if(file.size>maxBytes)return json({error:"File video/audio melebihi batas 50 MB."},413);
    skip=Number(incoming.get("skip")??4);every=Number(incoming.get("every")??1);limit=Number(incoming.get("limit")??60);
    const safeName=String(file.name||"aryanzz-dj-scan.mp4").replace(/[^a-zA-Z0-9._-]/g,"_").slice(0,90);
    fallbackSource={file,name:safeName};
    form.append("file",file,safeName);
  }
  if(!Number.isInteger(skip)||skip<0||skip>29)return json({error:"Interval pemindaian tidak valid."},400);
  if(!Number.isInteger(every)||every<1||every>3)return json({error:"Jumlah segmen berurutan tidak valid."},400);
  if(!Number.isInteger(limit)||limit<1||limit>100)return json({error:"Batas pemindaian harus 1 sampai 100 segmen."},400);
  form.append("skip",String(skip));
  form.append("every",String(every));
  form.append("limit",String(limit));
  if(musicRateLimited(request))return json({error:"Batas pemindaian sementara tercapai. Coba lagi sekitar satu menit."},429);
  if(!env.AUDD_API_TOKEN)return shazamScan(fallbackSource,skip,every,limit,env);
  let response;
  try{
    response=await fetch("https://enterprise.audd.io/",{
      method:"POST",body:form,signal:AbortSignal.timeout(240000),cache:"no-store"
    });
  }catch(error){
    if((env.PLATFORM_API_ORIGIN&&env.PLATFORM_API_TOKEN))return shazamScan(fallbackSource,skip,every,limit,env);
    return recognitionUnavailable(502,error?.name==="TimeoutError"?"Pemindaian video terlalu lama. Coba interval lebih hemat atau video lebih pendek.":undefined);
  }
  const data=await response.json().catch(()=>null);
  if(!response.ok||!data||data.status!=="success"){
    if((env.PLATFORM_API_ORIGIN&&env.PLATFORM_API_TOKEN)&&auddCanFallback(data))
      return shazamScan(fallbackSource,skip,every,limit,env);
    return recognitionUnavailable();
  }
  const groups=Array.isArray(data.result)?data.result:[];
  const tracks=[];
  for(const group of groups){
    const offset=String(group?.offset||"");
    const songs=Array.isArray(group?.songs)?group.songs:(group?.title?[group]:[]);
    for(const song of songs){
      if(!song||!song.title)continue;
      tracks.push({
        offset,
        title:String(song.title||"Unknown title").slice(0,300),
        artist:String(song.artist||"Unknown artist").slice(0,300),
        album:String(song.album||"").slice(0,300),
        release_date:String(song.release_date||"").slice(0,40),
        timecode:String(song.timecode||"").slice(0,40),
        score:Number.isFinite(Number(song.score))?Number(song.score):null,
        song_link:typeof song.song_link==="string"?song.song_link:null,
        apple_music:song.apple_music||null,spotify:song.spotify||null
      });
    }
  }
  const grouped=new Map();
  for(const track of tracks){
    const key=[track.title.toLowerCase(),track.artist.toLowerCase()].join("|");
    if(!grouped.has(key))grouped.set(key,{...track,offsets:track.offset?[track.offset]:[]});
    else if(track.offset&&!grouped.get(key).offsets.includes(track.offset))grouped.get(key).offsets.push(track.offset);
  }
  const unique=[...grouped.values()];
  return json({ok:true,match:unique.length>0,provider:"AudD Enterprise",
    scannedChunks:groups.length,tracks:unique.slice(0,300),
    message:unique.length?"Pemindaian selesai.":"Belum ada lagu yang cocok pada segmen yang dipindai."});
}



const SFL_BYPASS_HOSTS=new Set(["sf1.gl","sfl.gl","sflink.io"]);
function safeBypassUrl(raw){
  let u;try{u=new URL(raw)}catch{return null}
  const h=u.hostname.toLowerCase().replace(/^\[|\]$/g,"");
  if(u.protocol!=="https:"||u.username||u.password||u.port)return null;
  if(h==="localhost"||h.endsWith(".localhost")||h.endsWith(".local")||h==="::"||h==="::1"||/^127\./.test(h)||/^10\./.test(h)||/^192\.168\./.test(h)||/^169\.254\./.test(h)||/^172\.(1[6-9]|2\d|3[01])\./.test(h)||/^fc[0-9a-f]{2}:/i.test(h)||/^fd[0-9a-f]{2}:/i.test(h)||/^fe80:/i.test(h))return null;
  return u;
}
async function bypassSflLink(request){
  const raw=new URL(request.url).searchParams.get("url")||"";
  let current=safeBypassUrl(raw);
  if(!current||!SFL_BYPASS_HOSTS.has(current.hostname.toLowerCase()))return json({ok:false,error:"Masukkan tautan SFL yang didukung (sf1.gl atau sfl.gl)."},400);
  const ip=request.headers.get("cf-connecting-ip")||"unknown";
  const now=Date.now();let bucket=SFL_BYPASS_BUCKETS.get(ip);
  if(!bucket||now-bucket.started>60000)bucket={started:now,count:0};
  bucket.count++;SFL_BYPASS_BUCKETS.set(ip,bucket);
  if(bucket.count>12)return json({ok:false,error:"Batas pemeriksaan sementara tercapai. Coba lagi sebentar."},429);
  let lastStatus=0;
  try{
    for(let hop=0;hop<7;hop++){
      const response=await fetch(current.toString(),{method:"GET",redirect:"manual",cache:"no-store",headers:{accept:"text/html,application/xhtml+xml,*/*;q=0.8","user-agent":"Mozilla/5.0 (compatible; ARYANZZ Link Resolver/1.0)"} ,signal:AbortSignal.timeout(9000)});
      lastStatus=response.status;
      if([301,302,303,307,308,300].includes(response.status)){
        const location=response.headers.get("location");
        if(!location)return json({ok:false,error:"SFL memberi pengalihan tanpa alamat tujuan."},502);
        const next=safeBypassUrl(new URL(location,current).toString());
        if(!next)return json({ok:false,error:"Alamat tujuan tidak aman atau tidak didukung."},400);
        current=next;continue;
      }
      const type=response.headers.get("content-type")||"";
      if(type.includes("text/html")){
        const body=(await response.text()).slice(0,750000);
        const candidates=[
          body.match(/<meta[^>]+http-equiv=["']?refresh["']?[^>]+content=["'][^"']*url=([^"']+)/i)?.[1],
          body.match(/(?:window\.)?location(?:\.href)?\s*=\s*["']([^"']+)["']/i)?.[1],
          body.match(/(?:window\.)?location\.replace\(\s*["']([^"']+)["']\s*\)/i)?.[1],
          body.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i)?.[1]
        ].filter(Boolean);
        for(const candidate of candidates){
          const next=safeBypassUrl(new URL(candidate.replace(/&amp;/g,"&"),current).toString());
          if(next&&next.href!==current.href){current=next;break;}
        }
        if(current.hostname.toLowerCase()===new URL(raw).hostname.toLowerCase())return json({ok:false,error:"Tujuan belum dapat ditemukan otomatis. Halaman ini mungkin memerlukan JavaScript, CAPTCHA, atau verifikasi."},422);
        continue;
      }
      return json({ok:true,url:current.href,host:current.hostname,status:lastStatus,hops:hop+1});
    }
    return json({ok:false,error:"Tautan memiliki terlalu banyak pengalihan."},422);
  }catch(error){return json({ok:false,error:"Gagal memeriksa tautan: "+String(error.message||"jaringan tidak tersedia")},502);}
}
const SFL_BYPASS_BUCKETS=new Map();



function maintenanceWhatsAppNumber(env){
  const value=String(env.ARYANZZ_MAINTENANCE_WHATSAPP||"").trim();
  return /^62[1-9][0-9]{7,12}$/.test(value)?value:"";
}
function maintenanceContactRedirect(env){
  const number=maintenanceWhatsAppNumber(env);
  return number
    ?new Response(null,{status:302,headers:{location:"https://wa.me/"+number,"cache-control":"no-store","referrer-policy":"no-referrer","x-robots-tag":"noindex, nofollow"}})
    :new Response("Kontak pemeliharaan belum tersedia.",{status:404,headers:{"content-type":"text/plain; charset=utf-8","cache-control":"no-store"}});
}
function maintenanceModeActive(env){
  return /^(?:true|1|on)$/i.test(String(env.ARYANZZ_MAINTENANCE_MODE||"").trim());
}
const MAINTENANCE_WHATSAPP_PATH="/api/maintenance/contact/whatsapp";
const MAINTENANCE_SERVICE_PATHS=new Set(["/api/health",MAINTENANCE_WHATSAPP_PATH]);
const MAINTENANCE_WEBHOOK_PATHS=new Set(["/api/membership/webhook","/api/membership/kaskuy/webhook","/api/membership/trakteer/webhook"]);
function maintenanceResponse(request,url,env){
  if(!maintenanceModeActive(env))return null;
  if((request.method==="GET"||request.method==="HEAD")&&MAINTENANCE_SERVICE_PATHS.has(url.pathname))return null;
  // Preserve provider-signed payment callbacks for transactions already in flight;
  // normal signature verification still runs in the existing handler.
  if(request.method==="POST"&&MAINTENANCE_WEBHOOK_PATHS.has(url.pathname))return null;
  const headers={"cache-control":"no-store, max-age=0","retry-after":"900","x-robots-tag":"noindex, nofollow","vary":"Accept"};
  const api=url.pathname.startsWith("/api/")||url.pathname==="/api";
  const document=!api&&(request.method==="GET"||request.method==="HEAD")&&
    (request.headers.get("sec-fetch-mode")==="navigate"||request.headers.get("accept")?.includes("text/html")||!/\.[a-z0-9]{1,12}$/i.test(url.pathname)||/\.html?$/i.test(url.pathname));
  if(!document){
    headers["content-type"]=api?"application/json; charset=utf-8":"text/plain; charset=utf-8";
    return new Response(request.method==="HEAD"?null:api?JSON.stringify({ok:false,code:"MAINTENANCE",error:"Sedang dalam perbaikan"}):"Sedang dalam perbaikan",{status:503,headers});
  }
  headers["content-type"]="text/html; charset=utf-8";
  const whatsapp=maintenanceWhatsAppNumber(env)?'<a class="wa" href="'+MAINTENANCE_WHATSAPP_PATH+'" target="_blank" rel="noopener noreferrer">Hubungi via WhatsApp</a>':"";
  return new Response(request.method==="HEAD"?null:'<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#080911"><title>Sedang dalam perbaikan · Aryanzz</title><style>*{box-sizing:border-box}html{color-scheme:dark}body{margin:0;background:#080911;color:#f8f8ff;font:16px/1.5 system-ui,sans-serif;min-height:100vh;isolation:isolate}.backdrop{position:fixed;inset:0;z-index:-1;overflow:hidden;pointer-events:none;background:#0e1121}.backdrop::before{content:"";position:absolute;inset:-16px;background:radial-gradient(ellipse at 18% 18%,#7356df,transparent 44%),radial-gradient(ellipse at 88% 72%,#176671,transparent 37%);filter:blur(24px);opacity:.5}.shapes{position:absolute;inset:8% 7%;display:grid;grid-template-columns:repeat(3,1fr);grid-template-rows:1fr 2fr 1fr;gap:24px;filter:blur(10px);opacity:.35}.shapes i{background:#4b568b;border:1px solid #a5b2ed;border-radius:30px}.shapes i:first-child,.shapes i:nth-child(2){grid-column:span 3}.shapes i:nth-child(2){background:linear-gradient(110deg,#6557b3,#20848e)}.backdrop::after{content:"";position:absolute;inset:0;background:rgba(0,0,0,.60)}main{display:grid;place-items:center;min-height:100vh;min-height:100svh;padding:24px 16px}.card{width:min(100%,475px);text-align:center;padding:clamp(24px,6vw,38px);border:1px solid #465076;border-radius:25px;background:#13182a;box-shadow:0 24px 85px #000b}.icon{display:grid;place-items:center;margin:0 auto 18px;width:54px;height:54px;border-radius:17px;background:#292348;color:#d1c2ff}.kicker{color:#b9a5ff;font-size:.76rem;font-weight:750;letter-spacing:.16em;text-transform:uppercase}h1{font-size:clamp(1.55rem,6vw,2.05rem);line-height:1.18;margin:8px 0 12px}p{margin:0 auto;color:#d1d6ea;max-width:36ch}.links{display:flex;justify-content:center;flex-wrap:wrap;gap:10px;margin-top:24px}.links a{display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:8px 14px;border-radius:11px;font-size:.93rem;font-weight:700;text-decoration:none;color:#f5f4ff;background:#242d46;border:1px solid #434d6a}.links .wa{background:#32305a;border-color:#655aa0}.links a:hover{filter:brightness(1.17)}.links a:focus-visible{outline:2px solid #c9bdff;outline-offset:3px}@media(max-width:360px){.links a{width:100%}}</style></head><body><div class="backdrop" aria-hidden="true"><div class="shapes"><i></i><i></i><i></i><i></i><i></i></div></div><main><section class="card" aria-labelledby="maintenance-title"><div class="icon" aria-hidden="true"><svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m14.4 6.2 3.4 3.4 3.4-3.4a6 6 0 0 1-7.7 8L6 21.7a2.5 2.5 0 0 1-3.5-3.5l7.5-7.5a6 6 0 0 1 8-7.8z"/></svg></div><div class="kicker">Aryanzz Downloader</div><h1 id="maintenance-title">Sedang dalam perbaikan</h1><p>Semua fitur sementara tidak tersedia. Terima kasih sudah menunggu.</p><div class="links">'+whatsapp+'<a href="https://www.youtube.com/@aryanz2855" target="_blank" rel="noopener noreferrer">YouTube</a></div></section></main></body></html>',{status:503,headers});
}

async function getPublicSitemapPaths(env,request,musicPublic){
  const paths=["/","/panduan","/download-video","/download-mp3","/download-gambar","/tools",...(musicPublic?["/youtube-app.html"]:[])];
  try{
    const asset=await env.ASSETS.fetch(new Request(new URL("/",request.url)));
    if(!asset.ok)return paths;
    const html=await asset.text(),seen=new Set();
    const cards=html.matchAll(/<button\b(?=[^>]*class="tool\b)[^>]*>[\s\S]*?<\/button>/gi);
    const slugify=value=>String(value||"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,64);
    for(const match of cards){
      const end=match[0].indexOf(">"),attrs=match[0].slice(0,end+1);
      if(!/(?:data-panel|data-guide-open)=["']/.test(attrs))continue;
      const title=(match[0].slice(end+1).match(/<b>([\s\S]*?)<\/b>/i)?.[1]||"").replace(/&amp;/g,"&").replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim();
      const panel=attrs.match(/data-panel=["']([^"']+)["']/i)?.[1]||attrs.match(/data-guide-open=["']([^"']+)["']/i)?.[1]||"tool";
      const subtool=attrs.match(/data-v1lt-open=["']([^"']+)["']/i)?.[1]||"";
      let slug=slugify(title)||slugify(panel);
      if(seen.has(slug))slug+="-"+(slugify(subtool||panel)||"tool");
      if(seen.has(slug))slug+="-"+(seen.size+1);
      if(!slug||seen.has(slug))continue;
      seen.add(slug);paths.push("/tools/"+slug);
    }
  }catch{}
  return paths;
}

const workerHandler = {async fetch(request,env){
  const url=new URL(request.url);
  const maintenance=maintenanceResponse(request,url,env);
  if(maintenance)return maintenance;
  const publicOrigin=getPublicOrigin(env);
  if(url.pathname===MAINTENANCE_WHATSAPP_PATH&&(request.method==="GET"||request.method==="HEAD"))return maintenanceContactRedirect(env);
  let moderationResponse=null;
  try {
    moderationResponse=await moderationGate(request,env);
  } catch(error) {
    // If D1 migrations have not been applied, checking device bans can
    // throw "no such table" for anyone with the device-lock cookie. Public
    // pages must still load; do not allow unverified protected API calls.
    console.error("[ARYANZZ_AUTH] moderation_database_unavailable",error instanceof Error?error.name:"unknown");
    if(url.pathname.startsWith("/api/")&&url.pathname!=="/api/auth/config"&&url.pathname!=="/api/health"){
      return json({ok:false,code:"AUTH_DATABASE_UNAVAILABLE",error:"Layanan akun sedang dalam pemeliharaan database. Halaman publik tetap dapat diakses."},503);
    }
  }
  if(moderationResponse)return moderationResponse;
  const ageResponse=await ageGate(request,env);
  if(ageResponse)return ageResponse;
  // The legacy /api/tube routes remain as stable aliases while the app product is ARYANZZ Music.
  const tubePublic=String(env.ARYANZZ_TUBE_PUBLIC_RELEASE||"").toLowerCase()==="true";
  const tubeMinVersion=Number(env.ARYANZZ_TUBE_MIN_PUBLIC_VERSION)||1103;
  const musicPublic=String(env.ARYANZZ_MUSIC_PUBLIC_RELEASE??env.ARYANZZ_TUBE_PUBLIC_RELEASE??"").toLowerCase()==="true";
  const musicMinVersion=Number(env.ARYANZZ_MUSIC_MIN_PUBLIC_VERSION)||200000;
  // The legacy /api/tube route serves two products. Keep their release gates independent.
  const requestedProduct=String(url.searchParams.get("product")||"tube").toLowerCase()==="music"?"music":"tube";
  const requestedReleasePublic=requestedProduct==="music"?musicPublic:tubePublic;
  const pendingTubeRelease=(product=requestedProduct)=>json({ok:true,available:false,product,reason:"no_stable_release"},200);
  const releaseProductConfig=(product,versionCode)=>{
    const isMusic=product==="music";
    const tag="aryanzz-"+(isMusic?"music":"tube")+"-"+versionCode;
    const apkName=isMusic?"aryanzz-music.apk":"aryanzz-tube.apk";
    const metadataName=isMusic?"aryanzz-music-update.json":"aryanzz-tube-update.json";
    const versionName=isMusic?"ARYANZZ Music 2.0."+(versionCode-200000):"ARYANZZ Tube 1.0."+versionCode;
    return {tag,apkName,metadataName,versionName,publicAllowed:isMusic?musicPublic:tubePublic,minVersion:isMusic?musicMinVersion:tubeMinVersion};
  };
  const verifiedTubeRelease=(data)=>{
    const versionCode=Number(data.versionCode);
    const product=String(data.product||"tube").toLowerCase()==="music"?"music":"tube";
    const config=releaseProductConfig(product,versionCode);
    const expectedApkUrl="https://github.com/radithnyahaniphanip/Aryanzz-donwloader/releases/download/"+config.tag+"/"+config.apkName;
    if(!config.publicAllowed||!Number.isSafeInteger(versionCode)||versionCode<config.minVersion||data.apkUrl!==expectedApkUrl||!/^[a-f0-9]{64}$/.test(String(data.sha256||"")))return pendingTubeRelease(product);
    const pinned=new URL("/api/tube/apk",url.origin);pinned.searchParams.set("version",String(versionCode));
    return json({...data,product,downloadUrl:pinned.href});
  };
  // Keep the old short aliases working by sending visitors to the same notice page.
  const isTubeLandingAlias=url.pathname==="/youtube-app"||url.pathname==="/youtube-app/";
  if(isTubeLandingAlias&&(request.method==="GET"||request.method==="HEAD")){
    return Response.redirect(new URL("/youtube-app.html",url),302);
  }
  if(url.pathname==="/youtube-app.html"&&(request.method==="GET"||request.method==="HEAD")){
    // Cloudflare's asset HTML handling canonicalizes .html to the extensionless
    // URL. Fetch that asset directly through the binding, not the public alias.
    const noticeUrl=new URL("/youtube-app",url);
    const notice=await env.ASSETS.fetch(new Request(noticeUrl,{method:request.method,redirect:"manual"}));
    if(!notice.ok||!(notice.headers.get("content-type")||"").includes("text/html")){
      return new Response("Halaman ARYANZZ Music sementara tidak tersedia.",{status:503,headers:{"content-type":"text/plain; charset=utf-8","cache-control":"no-store","x-robots-tag":"noindex, nofollow"}});
    }
    const headers=new Headers(notice.headers);
    headers.set("x-robots-tag",musicPublic?"index, follow":"noindex, nofollow");
    headers.set("cache-control",musicPublic?"public, max-age=300, s-maxage=300, stale-while-revalidate=86400":"no-store, max-age=0, must-revalidate");
    return new Response(request.method==="HEAD"?null:notice.body,{status:200,headers});
  }
  if(url.pathname==="/api/tube/apk"&&(request.method==="GET"||request.method==="HEAD")&&!requestedReleasePublic){
    return json({ok:false,available:false,reason:"private_development",product:requestedProduct,error:"ARYANZZ "+(requestedProduct==="music"?"Music":"Tube")+" masih dalam tahap pengembangan dan belum tersedia untuk publik."},404);
  }
  if(url.pathname==="/api/tube/update"&&(request.method==="GET"||request.method==="HEAD")&&!requestedReleasePublic){
    const payload={ok:true,available:false,reason:"private_development",product:requestedProduct};
    return request.method==="HEAD"?new Response(null,{status:200,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}}):json(payload,200);
  }
  // Serve crawler files explicitly so Google receives deterministic XML/plain-text MIME types.
  if(url.pathname==="/sitemap.xml"&&request.method==="GET"){
    const lastmod=new Date().toISOString().slice(0,10);
    const sitemapPaths=await getPublicSitemapPaths(env,request,musicPublic);
    const xml='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+sitemapPaths.map(path=>'  <url>\n    <loc>'+publicOrigin+path+'</loc>\n    <lastmod>'+lastmod+'</lastmod>\n  </url>').join('\n')+'\n</urlset>\n';
    return new Response(xml,{status:200,headers:{"content-type":"application/xml; charset=utf-8","cache-control":"public, max-age=3600","x-content-type-options":"nosniff"}});
  }
  if(url.pathname==="/sitemap.txt"&&request.method==="GET"){
    const sitemapPaths=await getPublicSitemapPaths(env,request,musicPublic);
    const sitemap=sitemapPaths.map(path=>publicOrigin+path).join("\n")+"\n";
    return new Response(sitemap,{status:200,headers:{"content-type":"text/plain; charset=utf-8","cache-control":"public, max-age=3600","x-content-type-options":"nosniff"}});
  }
  if(url.pathname==="/robots.txt"&&request.method==="GET"){
    const robots="User-agent: *\nAllow: /\nDisallow: /api/\n"+(musicPublic?"":"Disallow: /youtube-app\nDisallow: /youtube-app.html\n")+"\nSitemap: "+publicOrigin+"/sitemap.xml\n";
    return new Response(robots,{status:200,headers:{"content-type":"text/plain; charset=utf-8","cache-control":"public, max-age=3600","x-content-type-options":"nosniff"}});
  }
  if(request.method==="OPTIONS"&&url.pathname.startsWith("/api/"))return new Response(null,{status:204,headers:{"access-control-allow-origin":url.origin,"access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":"Content-Type"}});
  if(url.pathname==="/api/speedtest/ping"&&request.method==="GET")return new Response(null,{status:204,headers:{"cache-control":"no-store","timing-allow-origin":"*"}});
  if(url.pathname==="/api/speedtest/download"&&request.method==="GET"){
    const requested=Number(url.searchParams.get("bytes")||524288);
    const bytes=Math.max(65536,Math.min(4194304,Number.isFinite(requested)?Math.floor(requested):524288));
    const body=new Uint8Array(bytes);
    for(let i=0;i<bytes;i++)body[i]=(i*31+17)&255;
    return new Response(body,{status:200,headers:{"content-type":"application/octet-stream","content-length":String(bytes),"cache-control":"no-store, no-cache, must-revalidate","pragma":"no-cache","timing-allow-origin":"*","x-content-type-options":"nosniff"}});
  }
  if(url.pathname==="/api/speedtest/upload"&&request.method==="POST"){
    const declared=Number(request.headers.get("content-length")||0);
    if(declared>2097152)return json({ok:false,error:"Ukuran tes upload terlalu besar."},413);
    const body=await request.arrayBuffer();
    if(body.byteLength>2097152)return json({ok:false,error:"Ukuran tes upload terlalu besar."},413);
    return json({ok:true,received:body.byteLength});
  }
  if(url.pathname==="/api/tube/apk"&&(request.method==="GET"||request.method==="HEAD")){
    try{
      const manifestUrl=new URL("/api/tube/update",url);
      manifestUrl.searchParams.set("product",requestedProduct);
      const manifest=await workerHandler.fetch(new Request(manifestUrl),env);
      const release=await manifest.json();
      if(!manifest.ok||release.available!==true)return json({ok:false,available:false,reason:"no_stable_release",error:"APK rilis baru belum diterbitkan."},404);
      if(url.searchParams.has("version")&&url.searchParams.get("version")!==String(release.versionCode))return json({ok:false,error:"Versi telah berubah. Muat ulang halaman unduhan."},409);
      const upstreamUrl=release.apkUrl;
      const isHead=request.method==="HEAD";
      const upstreamHeaders={accept:"application/octet-stream","user-agent":"ARYANZZ-Tube-Download"};
      // GitHub's release-asset edge can reject HEAD even when the APK is
      // downloadable. Emulate HEAD with a one-byte GET and validate the
      // complete asset size from Content-Range, without streaming the APK.
      if(isHead)upstreamHeaders.range="bytes=0-0";
      let upstream=await fetch(upstreamUrl,{
        method:isHead?"GET":request.method,headers:upstreamHeaders,
        redirect:"follow"
      });
      if(isHead&&!upstream.ok&&upstream.status===404){
        await upstream.body?.cancel().catch(()=>{});
        delete upstreamHeaders.range;
        upstream=await fetch(upstreamUrl,{method:"GET",headers:upstreamHeaders,redirect:"follow"});
      }
      if(!upstream.ok||(!isHead&&request.method==="GET"&&!upstream.body))return json({ok:false,error:"APK terbaru belum tersedia."},502);
      const finalUrl=new URL(String(upstream.url||upstreamUrl));
      const finalHost=finalUrl.hostname.toLowerCase();
      const trustedHost=finalUrl.protocol==="https:"&&(
        finalHost==="release-assets.githubusercontent.com"||finalHost==="objects.githubusercontent.com"||
        finalHost.endsWith(".githubusercontent.com")||
        (finalHost==="github.com"&&/^\/radithnyahaniphanip\/Aryanzz-donwloader\/releases\/download\/aryanzz-(?:music|tube)-\d+\/aryanzz-(?:music|tube)\.apk$/i.test(finalUrl.pathname))
      );
      const contentType=String(upstream.headers.get("content-type")||"").split(";")[0].trim().toLowerCase();
      const validType=["application/octet-stream","application/vnd.android.package-archive","application/x-android-package-archive"].includes(contentType);
      const contentRange=String(upstream.headers.get("content-range")||"").match(/^bytes\s+\d+-\d+\/(\d+)$/i);
      const length=isHead&&contentRange?Number(contentRange[1]):Number(upstream.headers.get("content-length")||0);
      if(!trustedHost||!validType||(length>0&&(length<1000000||length>150*1024*1024))){
        await upstream.body?.cancel().catch(()=>{});
        return json({ok:false,error:"Sumber APK tidak lolos pemeriksaan keamanan."},502);
      }
      if(isHead)await upstream.body?.cancel().catch(()=>{});
      const headers=new Headers({
        "content-type":"application/vnd.android.package-archive",
        "content-disposition":"attachment; filename=\""+(release.product==="music"?"aryanzz-music.apk":"aryanzz-tube.apk")+"\"",
        "cache-control":"public, max-age=300, s-maxage=3600",
        "x-content-type-options":"nosniff"
      });
      if(length>0)headers.set("content-length",String(length));
      const etag=upstream.headers.get("etag");
      if(etag)headers.set("etag",etag);
      return new Response(request.method==="HEAD"?null:upstream.body,{status:200,headers});
    }catch(error){
      console.error("[ARYANZZ_TUBE_APK] proxy_failed",error instanceof Error?error.name:"unknown");
      return json({ok:false,error:"Unduhan APK belum dapat diproses."},502);
    }
  }
  if(url.pathname==="/api/tube/update"&&request.method==="GET"){
    try{
      const manifestCache=typeof caches!=="undefined"?caches.default:null;
      const manifestCacheUrl=new URL(MUSIC_RELEASE_MANIFEST_CACHE_PATH,url.origin);
      manifestCacheUrl.searchParams.set("product",requestedProduct);
      const manifestCacheKey=new Request(manifestCacheUrl,{method:"GET"});
      if(manifestCache){
        try{
          const cached=await manifestCache.match(manifestCacheKey);
          if(cached)return cached;
        }catch(error){
          console.warn("[ARYANZZ_MUSIC_UPDATE] manifest_cache_read_failed",error instanceof Error?error.name:"unknown");
        }
      }
      const apkProxy=new URL("/api/tube/apk",url.origin);
      apkProxy.searchParams.set("product",requestedProduct);
      const apkProxyUrl=apkProxy.toString();
      const parseReleaseTag=(value)=>{
        const match=String(value||"").match(/^aryanzz-(music|tube)-(\d+)$/i);
        if(!match)return null;
        const product=match[1].toLowerCase();
        if(product!==requestedProduct)return null;
        const versionCode=Number(match[2]);
        return {...releaseProductConfig(product,versionCode),product,versionCode};
      };
      const buildManifest=async(info,release,asset,digest,metadata={})=>{
        const expectedApkUrl="https://github.com/radithnyahaniphanip/Aryanzz-donwloader/releases/download/"+info.tag+"/"+info.apkName;
        const cleanDigest=String(digest||"").replace(/^sha256:/i,"").trim().toLowerCase();
        if(!info||!asset||asset.browser_download_url!==expectedApkUrl||! /^[a-f0-9]{64}$/.test(cleanDigest))return pendingTubeRelease();
        const response=verifiedTubeRelease({
          ok:true,available:true,product:info.product,versionCode:info.versionCode,
          versionName:String(metadata.versionName||release?.name||info.versionName),
          apkUrl:expectedApkUrl,downloadUrl:apkProxyUrl,sha256:cleanDigest,
          releaseNotes:String(metadata.releaseNotes||release?.body||"").slice(0,1200),
          publishedAt:metadata.publishedAt||release?.published_at||null
        });
        // The APK proxy calls this same manifest route internally. Cache only
        // a verified release for 60 seconds so the proxy does not spend a
        // second GitHub API request (and hit the unauthenticated rate limit).
        if(manifestCache&&response instanceof Response&&response.status===200){
          try{
            const payload=await response.clone().json();
            if(payload?.available===true){
              response.headers.set("cache-control","public, max-age:"+MUSIC_RELEASE_MANIFEST_CACHE_TTL+", s-maxage:"+MUSIC_RELEASE_MANIFEST_CACHE_TTL);
              await manifestCache.put(manifestCacheKey,response.clone());
            }
          }catch(error){
            console.warn("[ARYANZZ_MUSIC_UPDATE] manifest_cache_write_failed",error instanceof Error?error.name:"unknown");
          }
        }
        return response;
      };

      // Prefer the latest published Music release. The same endpoint remains
      // compatible with the previous Tube package so it can upgrade in place.
      try{
        const releaseResponse=await fetch("https://api.github.com/repos/radithnyahaniphanip/Aryanzz-donwloader/releases/latest",{
          headers:{accept:"application/vnd.github+json","user-agent":"ARYANZZ-Music-Update-Check"}
        });
        if(releaseResponse.ok){
          const release=await releaseResponse.json();
          if(!release.draft&&!release.prerelease){
            const info=parseReleaseTag(release.tag_name);
            const asset=info?(Array.isArray(release.assets)?release.assets:[]).find(item=>item.name===info.apkName):null;
            const digest=String(asset?.digest||"").replace(/^sha256:/i,"").toLowerCase();
            if(info&&asset?.browser_download_url&&/^[a-f0-9]{64}$/.test(digest)){
              return buildManifest(info,release,asset,digest);
            }
          }
        }else{
          console.warn("[ARYANZZ_MUSIC_UPDATE] github_api_unavailable",releaseResponse.status);
        }
      }catch(error){
        console.warn("[ARYANZZ_MUSIC_UPDATE] github_api_fetch_failed",error instanceof Error?error.name:"unknown");
      }

      // Recover the immutable tag from GitHub's public latest-release page if
      // the REST latest endpoint is rate-limited or returns an edge 404.
      try{
        const pageResponse=await fetch("https://github.com/radithnyahaniphanip/Aryanzz-donwloader/releases/latest",{
          headers:{accept:"text/html","user-agent":"ARYANZZ-Music-Update-Check"}
        });
        if(pageResponse.ok){
          const pageHtml=await pageResponse.text();
          const pageUrl=String(pageResponse.url||"");
          const pageTag=(pageUrl+" "+pageHtml).match(/aryanzz-(music|tube)-(\d+)/i);
          const info=pageTag?parseReleaseTag("aryanzz-"+pageTag[1]+"-"+pageTag[2]):null;
          if(info){
            const expectedApkUrl="https://github.com/radithnyahaniphanip/Aryanzz-donwloader/releases/download/"+info.tag+"/"+info.apkName;
            const metadataUrl="https://github.com/radithnyahaniphanip/Aryanzz-donwloader/releases/download/"+info.tag+"/"+info.metadataName;
            try{
              const metadataResponse=await fetch(metadataUrl,{
                headers:{accept:"application/json","user-agent":"ARYANZZ-Music-Update-Check"}
              });
              if(metadataResponse.ok){
                const metadata=await metadataResponse.json();
                const digest=String(metadata.sha256||"").trim().toLowerCase();
                if(metadata.ok===true&&String(metadata.product||info.product)===info.product
                    &&Number(metadata.versionCode)===info.versionCode&&metadata.apkUrl===expectedApkUrl
                    &&/^[a-f0-9]{64}$/.test(digest)){
                  const asset={browser_download_url:expectedApkUrl,name:info.apkName};
                  return buildManifest(info,null,asset,digest,metadata);
                }
              }
            }catch(error){
              console.warn("[ARYANZZ_MUSIC_UPDATE] release_metadata_asset_failed",error instanceof Error?error.name:"unknown");
            }

            try{
              const taggedResponse=await fetch(
                "https://api.github.com/repos/radithnyahaniphanip/Aryanzz-donwloader/releases/tags/"+info.tag,
                {headers:{accept:"application/vnd.github+json","user-agent":"ARYANZZ-Music-Update-Check"}}
              );
              if(taggedResponse.ok){
                const taggedRelease=await taggedResponse.json();
                const asset=(Array.isArray(taggedRelease.assets)?taggedRelease.assets:[]).find(item=>item.name===info.apkName);
                const digest=String(asset?.digest||"").replace(/^sha256:/i,"").toLowerCase();
                if(!taggedRelease.draft&&!taggedRelease.prerelease&&taggedRelease.tag_name===info.tag
                    &&asset?.browser_download_url&&/^[a-f0-9]{64}$/.test(digest)){
                  return buildManifest(info,taggedRelease,asset,digest);
                }
              }
            }catch(error){
              console.warn("[ARYANZZ_MUSIC_UPDATE] github_tag_lookup_failed",error instanceof Error?error.name:"unknown");
            }
          }
        }
      }catch(error){
        console.warn("[ARYANZZ_MUSIC_UPDATE] github_release_page_failed",error instanceof Error?error.name:"unknown");
      }

      // Atom feed fallback still resolves only a tagged release whose APK
      // asset carries a GitHub SHA-256 digest.
      try{
        const feedResponse=await fetch("https://github.com/radithnyahaniphanip/Aryanzz-donwloader/releases.atom",{
          headers:{accept:"application/atom+xml","user-agent":"ARYANZZ-Music-Update-Check"}
        });
        if(feedResponse.ok){
          const feed=await feedResponse.text();
          const entries=Array.from(feed.matchAll(/<entry\b[^>]*>([\s\S]*?)<\/entry>/gi),match=>match[1]);
          const musicEntry=entries.find(item=>/<id[^>]*>[^<]*aryanzz-music-\d+[^<]*<\/id>/i.test(item));
          const legacyEntry=entries.find(item=>/<id[^>]*>[^<]*aryanzz-tube-\d+[^<]*<\/id>/i.test(item));
          const entry=musicEntry||legacyEntry;
          const tagMatch=entry?.match(/<id[^>]*>[^<]*aryanzz-(music|tube)-(\d+)[^<]*<\/id>/i);
          const info=tagMatch?parseReleaseTag("aryanzz-"+tagMatch[1]+"-"+tagMatch[2]):null;
          if(info){
            const taggedResponse=await fetch(
              "https://api.github.com/repos/radithnyahaniphanip/Aryanzz-donwloader/releases/tags/"+info.tag,
              {headers:{accept:"application/vnd.github+json","user-agent":"ARYANZZ-Music-Update-Check"}}
            );
            if(taggedResponse.ok){
              const taggedRelease=await taggedResponse.json();
              const asset=(Array.isArray(taggedRelease.assets)?taggedRelease.assets:[]).find(item=>item.name===info.apkName);
              const digest=String(asset?.digest||"").replace(/^sha256:/i,"").toLowerCase();
              if(!taggedRelease.draft&&!taggedRelease.prerelease&&taggedRelease.tag_name===info.tag
                  &&asset?.browser_download_url&&/^[a-f0-9]{64}$/.test(digest)){
                return buildManifest(info,taggedRelease,asset,digest);
              }
            }
          }
        }
      }catch(error){
        console.warn("[ARYANZZ_MUSIC_UPDATE] release_feed_fallback_failed",error instanceof Error?error.name:"unknown");
      }
      return pendingTubeRelease();
    }catch(error){
      console.error("[ARYANZZ_MUSIC_UPDATE] manifest_unavailable",error instanceof Error?error.name:"unknown");
      return json({ok:false,error:"Pemeriksaan pembaruan belum tersedia."},503);
    }
  }
  if(url.pathname.startsWith("/api/donghua/"))return handleDonghuaApi(request,env);
  if(url.pathname.startsWith("/api/i18n/"))return handleTranslationApi(request,env);
  if(url.pathname==="/api/music/lyrics-search")return handleLyricSearch(request);
  if(url.pathname==="/api/apify/store")return handleApifyStore(request);
  if(url.pathname==="/api/playlist/search"&&request.method==="GET"&&String(url.searchParams.get("platform")||"youtube").toLowerCase()==="youtube"){
    const primary=await playlistApi(request,env);
    const primaryData=await primary.clone().json().catch(()=>({}));
    if(primary.status<500&&(primary.status!==200||Array.isArray(primaryData.items)&&primaryData.items.length>0))return primary;
    // The newer playlist workspace and the established AI playlist search use
    // independent YouTube discovery paths. Keep the richer route first, then
    // reuse the already-tested public/Data API fallback instead of returning
    // an empty playlist panel when only one provider is having trouble.
    const query=String(url.searchParams.get("query")||"").replace(/\s+/g," ").trim().slice(0,150);
    try{
      const fallbackRequest=new Request("https://aryanzz.internal/api/media/playlist-search",{
        method:"POST",headers:{"content-type":"application/json","accept":"application/json"},
        body:JSON.stringify({query})
      });
      const fallback=await searchYouTubePlaylists(fallbackRequest,env);
      const data=await fallback.json().catch(()=>({}));
      if(fallback.ok&&data.ok===true&&Array.isArray(data.results)&&data.results.length){
        return json({ok:true,query,platform:"youtube",items:data.results.slice(0,25),
          source:data.provider||"YouTube public playlist search",fallbackUsed:true,
          note:"Hasil ditemukan melalui jalur pencarian playlist cadangan yang terverifikasi."});
      }
    }catch(error){
      console.warn("[PLAYLIST_PUBLIC_SEARCH_FALLBACK]",error instanceof Error?error.name:"unknown");
    }
    return primary;
  }
  if(url.pathname==="/api/music/search"&&request.method==="GET"){
    const primary=await playlistApi(request,env);
    const primaryData=await primary.clone().json().catch(()=>({}));
    const primaryItems=Array.isArray(primaryData.results)?primaryData.results:[];
    if(primary.status<500&&primaryItems.length)return primary;
    if(primary.status<500&&primary.status!==200)return primary;
    const query=String(url.searchParams.get("query")||"").replace(/\s+/g," ").trim().slice(0,140);
    try{
      const fallbackRequest=new Request("https://aryanzz.internal/api/social/search",{
        method:"POST",headers:{"content-type":"application/json","accept":"application/json",
          ...(request.headers.get("cf-connecting-ip")?{"cf-connecting-ip":request.headers.get("cf-connecting-ip")}:{})},
        body:JSON.stringify({platform:"spotify",query,mediaType:"audio"})
      });
      const fallback=await searchSocial(fallbackRequest,env);
      const data=await fallback.json().catch(()=>({}));
      const tracks=(Array.isArray(data.results)?data.results:[]).flatMap(item=>{
        let parsed;try{parsed=new URL(String(item?.url||""))}catch{return []}
        if(parsed.protocol!=="https:"||parsed.hostname!=="open.spotify.com")return [];
        const match=parsed.pathname.match(/^\/(?:intl-[a-z]{2}\/)?track\/([A-Za-z0-9]{22})(?:\/|$)/i);
        if(!match)return [];
        const id=match[1],trackUrl="https://open.spotify.com/track/"+id;
        return [{id,title:String(item.title||"Track Spotify").slice(0,180),
          artist:"",channel:"Spotify",url:trackUrl,
          embedUrl:"https://open.spotify.com/embed/track/"+id,
          thumbnail:/^https:\/\//i.test(String(item.thumbnail||""))?String(item.thumbnail).slice(0,550):null,
          duration:null,platform:"spotify",mediaMode:"audio",type:"audio",
          verified:false,downloadable:false,searchOnly:true,canDownload:false}];
      });
      const unique=tracks.filter((item,index,array)=>array.findIndex(other=>other.id===item.id)===index).slice(0,20);
      if(fallback.ok&&unique.length){
        return json({ok:true,query,platform:"spotify",results:unique,items:unique,
          source:"Spotify public track search",fallbackUsed:true,canDownload:false,mp3ExportFromSpotify:false,
          note:"Hasil publik diputar melalui embed resmi Spotify. Login atau akses wilayah mungkin diperlukan; MP3 penuh tidak disediakan oleh embed."});
      }
    }catch(error){
      console.warn("[SPOTIFY_PUBLIC_TRACK_SEARCH_FALLBACK]",error instanceof Error?error.name:"unknown");
    }
    return primary;
  }
  if(url.pathname==="/api/playlist/search"&&request.method==="GET"&&String(url.searchParams.get("platform")||"").toLowerCase()==="spotify"){
    const primary=await playlistApi(request,env);
    const primaryData=await primary.clone().json().catch(()=>({}));
    const primaryItems=Array.isArray(primaryData.items)?primaryData.items:[];
    if(primary.status<500&&primaryItems.length)return primary;
    if(primary.status<500&&primary.status!==200)return primary;
    const query=String(url.searchParams.get("query")||"").replace(/\s+/g," ").trim().slice(0,140);
    try{
      const fallbackRequest=new Request("https://aryanzz.internal/api/social/search",{
        method:"POST",headers:{"content-type":"application/json","accept":"application/json",
          ...(request.headers.get("cf-connecting-ip")?{"cf-connecting-ip":request.headers.get("cf-connecting-ip")}:{})},
        body:JSON.stringify({platform:"spotify",query,mediaType:"audio"})
      });
      const fallback=await searchSocial(fallbackRequest,env);
      const data=await fallback.json().catch(()=>({}));
      const playlists=(Array.isArray(data.results)?data.results:[]).flatMap(item=>{
        let parsed;try{parsed=new URL(String(item?.url||""))}catch{return []}
        if(parsed.protocol!=="https:"||parsed.hostname!=="open.spotify.com")return [];
        const match=parsed.pathname.match(/^\/(?:intl-[a-z]{2}\/)?(playlist|album)\/([A-Za-z0-9]{22})(?:\/|$)/i);
        if(!match)return [];
        const type=match[1].toLowerCase(),id=match[2];
        return [{platform:"spotify",id,type,title:String(item.title||"Playlist Spotify").slice(0,180),
          description:String(item.snippet||"").slice(0,220),
          url:"https://open.spotify.com/"+type+"/"+id,source:"Spotify public search"}];
      });
      const unique=playlists.filter((item,index,array)=>array.findIndex(other=>other.id===item.id)===index).slice(0,20);
      if(fallback.ok&&unique.length){
        return json({ok:true,query,platform:"spotify",items:unique,source:"Spotify public search",
          fallbackUsed:true,canDownload:false,note:"Playlist dibuka melalui pemutar resmi Spotify. Daftar lagu lengkap mengikuti izin metadata dan akses Spotify."});
      }
    }catch(error){
      console.warn("[SPOTIFY_PUBLIC_PLAYLIST_SEARCH_FALLBACK]",error instanceof Error?error.name:"unknown");
    }
    return primary;
  }
  if(url.pathname.startsWith("/api/playlist/")||url.pathname==="/api/music/search")return playlistApi(request,env);
  if(url.pathname.startsWith("/api/apk-builder/"))return handleApkBuilderRequest(request,env);
  if(url.pathname==="/api/link-bypass"&&request.method==="GET")return bypassSflLink(request);
  if(url.pathname==="/api/music/scan-video"&&request.method==="POST")return recognizeMusicVideo(request,env);
  if(url.pathname==="/api/music/status"&&request.method==="GET")return musicStatus(env);
  if(url.pathname==="/api/media/playlist-search"&&request.method==="POST")return searchYouTubePlaylists(request,env);
  if(url.pathname==="/api/search"&&request.method==="POST")return searchYouTube(request,env);
  if(url.pathname==="/api/social/search"&&request.method==="POST")return searchSocial(request,env);
  if(url.pathname==="/api/social/images"&&request.method==="POST")return socialImageInfo(request);
  if(url.pathname==="/api/social/image-search"&&request.method==="POST")return socialImageSearch(request,env);
  if(url.pathname==="/api/social-image-file"&&request.method==="GET")return socialImageFile(request);
  if(url.pathname==="/api/image/search"&&request.method==="POST")return socialImageSearch(request,env);
  if(url.pathname==="/api/image/extract"&&request.method==="GET")return imageExtractV81(request);
  if(url.pathname==="/api/image/file"&&request.method==="GET")return imageFile(request);
  if(url.pathname==="/api/music/recognize"&&request.method==="POST")return recognizeMusic(request,env);
  if(url.pathname==="/api/scrapr/status"&&request.method==="GET")return scraprBridgeStatusResponse(env);
  if(url.pathname==="/api/scrapr/catalog"&&request.method==="GET")return scraprBridgeCatalogResponse(env);
  if(url.pathname==="/api/scrapr/resolve"&&request.method==="POST")return scraprBridgeResolveResponse(request,env);
  if(url.pathname==="/api/platform/status"&&request.method==="GET")return platformStatus(env);
  if(url.pathname==="/api/youtube/home-feed"&&request.method==="GET")return youtubeHomeFeed(request,env);
  if(url.pathname==="/api/youtube/channels/search"&&request.method==="POST")return searchYouTubeChannels(request,env);
   if(url.pathname==="/api/youtube/channels/detail"&&request.method==="GET")return youtubeChannelDetail(request,env);
  if(url.pathname==="/api/youtube/comments"&&request.method==="GET")return youtubeVideoComments(request,env);
   if(url.pathname==="/api/youtube/metadata"&&request.method==="GET")return youtubePublicMetadata(request,env);
  if(url.pathname==="/api/youtube/status"&&request.method==="GET")return json({ok:true,service:"ARYANZZ YouTube Backend",youtubeDownloader:true,provider:"Dynamic Piped + Invidious hybrid",paidProvider:false,cobalt:false,supportedAudio:["M4A","MP3","WEBM","OPUS"],supportedVideo:["144","180","240","360","480","720","1080","1440","2160","4320"]});
  if(url.pathname==="/api/youtube/hybrid/info"&&request.method==="GET")return hybridYoutubeInfo(request);
  if(url.pathname==="/api/youtube/hybrid/validate"&&request.method==="GET")return hybridYoutubeValidate(request);
   if(url.pathname==="/api/youtube/hybrid/file"&&request.method==="GET")return hybridYoutubeFile(request);
   if(url.pathname==="/api/youtube/hybrid/thumbnail"&&request.method==="GET")return hybridYoutubeThumbnail(request);
  if(url.pathname==="/api/youtube/info"&&request.method==="GET")return youtubeInfo(request,env);
    if(url.pathname==="/api/security/status"&&request.method==="GET")return json({ok:true,security:{active:true,mode:"worker-edge-defense",controls:["origin-validation","method-allowlist","content-type-validation","request-size-guard","per-ip-endpoint-rate-limits","content-security-policy","strict-transport-security","frame-protection","mime-sniffing-protection","request-id","sanitized-error-handling"],events:{blockedOrigin:SECURITY_EVENTS.blockedOrigin,rateLimited:SECURITY_EVENTS.rateLimited,oversizedRequest:SECURITY_EVENTS.oversizedRequest,blockedMethod:SECURITY_EVENTS.blockedMethod},note:"Event counters are per Worker isolate and are not a global security incident log."}});
  if(url.pathname.startsWith("/api/tube/nobar/")){
      const roomNamespace=env.MEMBERSHIP_STORE;
      if(!roomNamespace||typeof roomNamespace.idFromName!=="function")return json({ok:false,error:"Layanan room Nobar belum dikonfigurasi."},503);
      const roomId=roomNamespace.idFromName("aryanzz-tube-nobar-global-v1");
      return roomNamespace.get(roomId).fetch(request);
    }
    if(url.pathname.startsWith("/api/membership/")){
      const membershipNamespace=env.MEMBERSHIP_STORE;
      if(!membershipNamespace||typeof membershipNamespace.idFromName!=="function")return json({ok:false,error:"MembershipStore belum dikonfigurasi pada Worker."},503);
      const membershipId=membershipNamespace.idFromName("aryanzz-membership-global-v1");
      return membershipNamespace.get(membershipId).fetch(request);
    }
    if(url.pathname.startsWith("/api/cosmetics/")||url.pathname.startsWith("/api/redeem/"))return json({ok:false,error:"Fitur ini belum tersedia."},410);
  if(url.pathname.startsWith("/api/aryanzz/v1/")){
    try{return await handleAryanzzPublicAPI(request,env);}
    catch(error){console.error("[ARYANZZ_GATEWAY] request_failed",error?.name||"error");return json({ok:false,error:"ARYANZZ API Gateway tidak tersedia."},503);}
  }
  if(url.pathname.startsWith("/api/ai/")){
     try{return await handleAIStudio(request,env);}
     catch(error){
       console.error("[ARYANZZ_AI] request_failed",error instanceof Error?error.name:"unknown");
       return json({ok:false,code:"AI_STUDIO_UNAVAILABLE",error:"AI Studio belum tersedia. Periksa binding AI, database D1 dan migrasi."},503);
     }
   }
  if(url.pathname.startsWith("/api/auth/")){
    try{return await handleAuthRequest(request,env);}
    catch(error){
      // Do not mislabel a password KDF/platform error as missing D1 tables.
      // Production screenshots exposed this exact misdiagnosis.
      const code=publicAuthFailureClass(error);
      console.error("[ARYANZZ_AUTH] request_unhandled",code,error instanceof Error?error.name:"unknown");
      return json({ok:false,code,error:code==="AUTH_PASSWORD_ENGINE_ERROR"?
        "Mesin hash password Cloudflare sedang bermasalah. Pengelola perlu memeriksa batas PBKDF2 Worker.":
        code.startsWith("AUTH_D1")?
        "Operasi database akun gagal. Periksa log D1 dan migrasi tanpa menghapus akun.":
        "Layanan akun belum menyelesaikan permintaan. Muat ulang dan periksa kode kesalahan; akun lama tidak perlu dihapus."},503);
    }
  }
  if(url.pathname==="/api/open-media/discover")return discoverOpenMedia(request,{primary:primaryMediaEngine(env)});
  if(url.pathname==="/api/open-video/search")return searchCuratedVideos(request);
  if(url.pathname==="/api/open-video/file")return getCuratedVideoFile(request);
  if(url.pathname==="/api/open-audio/search")return searchCuratedAudio(request);
  if(url.pathname==="/api/open-audio/file")return getCuratedAudioFile(request);
  if(url.pathname==="/api/health"&&request.method==="GET"){
    const maintenanceActive=maintenanceModeActive(env);
    const maintenanceMessage=String(env.ARYANZZ_MAINTENANCE_MESSAGE||"Beberapa layanan ARYANZZ sedang dipelihara. Fitur lain yang tidak terdampak tetap dapat digunakan.").replace(/[<>]/g,"").slice(0,300);
    const maintenance={
      active:maintenanceActive,
      id:maintenanceActive?String(env.ARYANZZ_MAINTENANCE_ID||env.ARYANZZ_MAINTENANCE_STARTS_AT||maintenanceMessage).slice(0,100):"",
      message:maintenanceActive?maintenanceMessage:"",
      startsAt:maintenanceActive?String(env.ARYANZZ_MAINTENANCE_STARTS_AT||"").slice(0,40):"",
      endsAt:maintenanceActive?String(env.ARYANZZ_MAINTENANCE_ENDS_AT||"").slice(0,40):""
    };
    const downloaderBackendReady=platformBackendConfigured(env);
    return json({ok:true,service:"ARYANZZ",version:"V2",publicVersion:"V2",buildId:env.ARYANZZ_BUILD_VERSION||BUILD_VERSION,securityActive:true,mode:downloaderBackendReady?"cloudflare-worker-self-hosted-hybrid":"cloudflare-worker-zero-server-hybrid",directMediaDownload:true,selfHostedDownloader:downloaderBackendReady,platformBackendConfigured:downloaderBackendReady,youtubeDownloader:true,youtubeApiKeyConfigured:!!String(env.YOUTUBE_API_KEY||env.YOUTUBE_DATA_API_KEY||"").trim(),cobalt:false,paidYoutubeProvider:false,musicRecognitionConfigured:!!env.AUDD_API_TOKEN,musicFallbackReady:false,musicVideoRecognitionReady:false,platformExtraction:true,platformBackend:downloaderBackendReady?"self-hosted-yt-dlp-ffmpeg":"public-free-community-api",maintenance});
  }
  if(url.pathname==="/api/social-file"&&request.method==="GET")return socialMediaFile(request,env);
  if(url.pathname==="/api/threads/direct"&&request.method==="GET")return threadsDirectMediaInfo(request);
  if(url.pathname==="/api/platform/info"&&request.method==="POST")return platformMediaInfo(request,env);
  if(url.pathname.startsWith("/api/youtube/server/")){
    if(request.method==="POST"&&/\/jobs$/.test(url.pathname)&&socialRateLimited(request))return json({ok:false,error:"Batas pembuatan unduhan YouTube tercapai. Tunggu sebentar lalu coba lagi."},429);
    const proxied=await handleScraprYoutubeRoute(request,env,url.pathname);
    if(proxied)return proxied;
    return json({ok:false,error:"Rute unduhan YouTube tidak ditemukan."},404);
  }
  if(url.pathname==="/api/info"&&request.method==="POST"){const proxied=await proxyPlatform(request,env,"/api/info");if(proxied)return proxied;return info(request);}
  if(url.pathname==="/api/direct-file"&&request.method==="GET")return download(request);
  if(url.pathname==="/api/download"&&request.method==="GET"){
    const proxied=await proxyPlatformDownload(request,env);
    if(proxied)return proxied;
    return download(request);
  }
  if(url.pathname==="/api/download"&&request.method==="POST"){const proxied=await proxyPlatform(request,env,"/api/download");if(proxied)return proxied;return download(request);}
  // A direct, public GET recovery entry uses the same account/maintenance
  // middleware as Home. Historical service workers already leave /api/
  // requests to the network, so a stale navigation cache cannot substitute
  // an old shell. No storage or user data is modified by visiting this URL.
  const isFreshUiRoute=url.pathname==="/api/ui/latest"&&(request.method==="GET"||request.method==="HEAD");
  if(url.pathname.startsWith("/api/")&&!isFreshUiRoute)return json({error:"Endpoint tidak ditemukan."},404);

  const isDedicatedToolRoute=/^\/tools(?:\/[a-z0-9-]+)?\/?$/i.test(url.pathname);
  const creatorPath="/tools/aryanzz-creator-studio";
  const isCreatorEntry=/^\/tools\/(?:aryanzz-creator-studio|aryanzz-motion-studio)\/?$/i.test(url.pathname)&&(request.method==="GET"||request.method==="HEAD");
  if(isCreatorEntry&&url.pathname!==creatorPath){
    const canonical=new URL(creatorPath,url);
    if(url.searchParams.get("embed")==="1")canonical.searchParams.set("embed","1");
    return new Response(null,{status:308,headers:{location:canonical.href,"cache-control":"no-store"}});
  }
  const assetRequest=(isDedicatedToolRoute||isFreshUiRoute)?new Request(new URL(isCreatorEntry?"/creator-studio":"/",url),request):request;
  const assetResponse=await env.ASSETS.fetch(assetRequest);
  const canonicalHtmlPaths=new Set(["/","/index.html","/panduan","/download-video","/download-mp3","/download-gambar"]);
  if((request.method==="GET"||request.method==="HEAD")&&(canonicalHtmlPaths.has(url.pathname)||isDedicatedToolRoute||isFreshUiRoute)&&assetResponse.ok&&(assetResponse.headers.get("content-type")||"").toLowerCase().includes("text/html")){
    const html=(await assetResponse.text()).replaceAll(DEFAULT_PUBLIC_ORIGIN,publicOrigin);
    const headers=new Headers(assetResponse.headers);
    headers.set("cache-control","no-store, no-cache, must-revalidate, max-age=0");
    headers.set("pragma","no-cache");
    headers.set("expires","0");
    if(isFreshUiRoute)headers.set("x-robots-tag","noindex, nofollow");
    return new Response(request.method==="HEAD"?null:html,{status:assetResponse.status,statusText:assetResponse.statusText,headers});
  }
  if(request.method==="GET"&&["/","/index.html","/sw.js","/release.json","/release-manifest.json","/manifest.webmanifest","/robots.txt","/sitemap.xml"].includes(url.pathname)){
    const headers=new Headers(assetResponse.headers);
    headers.set("cache-control","no-store, no-cache, must-revalidate, max-age=0");
    headers.set("pragma","no-cache");
    headers.set("expires","0");
    if(url.pathname==="/sw.js"&&ageGateEnabled(env)&&assetResponse.ok){
      headers.delete("content-length");headers.delete("etag");
      return new Response((await assetResponse.text()).replace("const AGE_GATE_REQUIRED=false;","const AGE_GATE_REQUIRED=true;"),{status:assetResponse.status,statusText:assetResponse.statusText,headers});
    }
    return new Response(assetResponse.body,{status:assetResponse.status,statusText:assetResponse.statusText,headers});
  }
  return assetResponse;
}};

const SECURITY_BUCKETS=new Map();
const SECURITY_EVENTS={blockedOrigin:0,rateLimited:0,oversizedRequest:0,blockedMethod:0};
const SECURITY_LIMITS=[
  {match:/^\/api\/open-video\/file$/,limit:6},
  {match:/^\/api\/open-video\/search$/,limit:30},
  {match:/^\/api\/open-media\/discover$/,limit:20},
  {match:/^\/api\/open-audio\/file$/,limit:6},
  {match:/^\/api\/open-audio\/search$/,limit:30},
  {match:/^\/api\/(?:social\/search|social\/image-search|image\/search|search)$/,limit:30},
  {match:/^\/api\/(?:social-file|image\/file|social-image-file|direct-file)$/,limit:90},
  {match:/^\/api\//,limit:90}
];
function securityClientKey(request){
  const ip=request.headers.get("cf-connecting-ip")||"unknown";
  return ip.length<=80?ip:"unknown";
}
function securityRateLimit(request,url){
  const now=Date.now(),path=url.pathname,rule=SECURITY_LIMITS.find(item=>item.match.test(path));
  if(!rule)return false;
  const key=securityClientKey(request)+"|"+path;
  let bucket=SECURITY_BUCKETS.get(key);
  if(!bucket||now-bucket.started>=60000)bucket={started:now,count:0};
  bucket.count++;SECURITY_BUCKETS.set(key,bucket);
  if(SECURITY_BUCKETS.size>5000){
    for(const [entry,value] of SECURITY_BUCKETS)if(now-value.started>=120000)SECURITY_BUCKETS.delete(entry);
  }
  return bucket.count>rule.limit;
}
// Keep this official iframe allowlist aligned with public/_headers (static and Pages).
const OFFICIAL_FRAME_SOURCES=["'self'","https://challenges.cloudflare.com","https://open.spotify.com","https://platform.twitter.com","https://player.vimeo.com","https://w.soundcloud.com","https://www.dailymotion.com","https://www.instagram.com","https://www.openstreetmap.org","https://www.tiktok.com","https://www.youtube-nocookie.com"].join(" ");
function securityHeaders(response,requestId,pathname=""){
  const headers=new Headers(response.headers);
  const embeddableToolPage=/^\/tools\/[a-z0-9-]+\/?$/i.test(String(pathname||""));
  headers.set("x-content-type-options","nosniff");
  headers.set("x-frame-options",embeddableToolPage?"SAMEORIGIN":"DENY");
  headers.set("referrer-policy","strict-origin-when-cross-origin");
  headers.set("permissions-policy","camera=(self), microphone=(self), geolocation=()");
  headers.set("strict-transport-security","max-age=15552000; includeSubDomains");
  headers.set("cross-origin-opener-policy","same-origin");
  headers.set("content-security-policy","default-src 'self' https: data: blob:; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https: blob:; style-src 'self' 'unsafe-inline' https:; img-src 'self' https: data: blob:; media-src 'self' https: blob:; connect-src 'self' https: wss: blob:; worker-src 'self' blob:; frame-src "+OFFICIAL_FRAME_SOURCES+"; object-src 'none'; base-uri 'self'; form-action 'self' https:; frame-ancestors "+(embeddableToolPage?"'self'":"'none'")+"; upgrade-insecure-requests");
  headers.set("x-robots-tag",headers.get("x-robots-tag")||"index, follow");
  headers.set("x-request-id",requestId);
  headers.delete("server");
  headers.delete("x-powered-by");
  return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}
function securityError(message,status,requestId){
  return securityHeaders(json({ok:false,error:message,requestId},status),requestId);
}
async function securityFetch(request,env){
  const url=new URL(request.url);
  // Short, exact alias for creator setup. Keep validation and rate limits on the canonical route.
  if(request.method==="POST"&&url.pathname==="/trakteer"){
    url.pathname="/api/membership/trakteer/webhook";
    request=new Request(url,request);
  }
  const requestId=crypto.randomUUID();
  if(!["GET","HEAD","POST","OPTIONS"].includes(request.method)){
    SECURITY_EVENTS.blockedMethod++;
    return securityError("Metode permintaan tidak diizinkan.",405,requestId);
  }
  if(url.pathname.startsWith("/api/")){
    if(url.search.length>8192)return securityError("Parameter permintaan terlalu panjang.",414,requestId);
    const origin=request.headers.get("origin");
    const signedAirPayWebhook=["/api/membership/webhook","/api/membership/kaskuy/webhook"].includes(url.pathname)&&request.method==="POST";
    if(origin&&!signedAirPayWebhook){
      let parsedOrigin;
      try{parsedOrigin=new URL(origin)}catch{SECURITY_EVENTS.blockedOrigin++;return securityError("Origin permintaan tidak valid.",403,requestId)}
      if(parsedOrigin.origin!==url.origin){
        SECURITY_EVENTS.blockedOrigin++;
        return securityError("Permintaan lintas situs diblokir oleh perlindungan ARYANZZ.",403,requestId);
      }
    }
    if(request.method==="OPTIONS"){
      const headers=new Headers({
        "access-control-allow-origin":url.origin,
        "access-control-allow-methods":"GET,POST,OPTIONS",
        "access-control-allow-headers":"Content-Type",
        "access-control-max-age":"600",
        "vary":"Origin"
      });
      return securityHeaders(new Response(null,{status:204,headers}),requestId);
    }
    if(request.method==="POST"){
      const contentType=(request.headers.get("content-type")||"").toLowerCase();
      if(contentType&&!(/^(application\/json|application\/octet-stream|multipart\/form-data)(?:;|$)/.test(contentType))){
        return securityError("Jenis konten permintaan tidak diizinkan.",415,requestId);
      }
      const length=Number(request.headers.get("content-length")||0);
      // Only these two authenticated handlers independently cap stream bytes
      // before parsing. Share their JSON limits to allow bounded base64 data.
      const jsonMaxBytes=url.pathname==="/api/ai/chat"?AI_CHAT_BODY_LIMIT:
        url.pathname==="/api/ai/vision"?AI_VISION_BODY_LIMIT:2*1024*1024;
      const maxBytes=contentType.startsWith("application/json")?jsonMaxBytes:105*1024*1024;
      if(Number.isFinite(length)&&length>maxBytes){
        SECURITY_EVENTS.oversizedRequest++;
        return securityError("Ukuran permintaan melebihi batas keamanan.",413,requestId);
      }
    }
    if(securityRateLimit(request,url)){
      SECURITY_EVENTS.rateLimited++;
      return securityError("Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.",429,requestId);
    }
  }
  try{
    let response=await workerHandler.fetch(request,env);
    if(ageGateEnabled(env)&&response.ok&&(response.headers.get("content-type")||"").includes("text/html")){
      const expires=await ageNavigationExpiry(request,env);
      if(expires){const h=new Headers(response.headers);h.set("x-aryanzz-age-expires",String(expires));response=new Response(response.body,{status:response.status,statusText:response.statusText,headers:h});}
    }
    return securityHeaders(response,requestId,url.pathname);
  }catch(error){
    // Request URLs, personal data and provider credentials can appear in
    // arbitrary exception messages. Log only the request ID and a fixed class.
    const allowedErrorNames=new Set(["Error","TypeError","RangeError","SyntaxError","AbortError","TimeoutError","NetworkError"]);
    const errorClass=error instanceof Error&&allowedErrorNames.has(error.name)?error.name:"unknown";
    console.error("[ARYANZZ_SECURITY] worker_exception",requestId,errorClass);
    return securityError("Layanan sementara tidak tersedia. Coba lagi nanti.",500,requestId);
  }
}
export { MembershipStore };
export default {fetch:securityFetch};

