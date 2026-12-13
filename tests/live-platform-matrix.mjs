import { writeFileSync } from "node:fs";
import { PLATFORM_CATALOG } from "../src/platform-catalog.js";

const base=(process.env.WORKER_URL||"https://aryanzz-donwloader.aryanz.workers.dev").replace(/\/$/,"");
const dedicated=PLATFORM_CATALOG.filter(platform=>platform.providerKey!=="aio");
const imagePlatforms=dedicated.filter(platform=>!platform.aliasOf&&platform.mediaModes?.includes("image"));
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const sampleLinks={youtube:"https://www.youtube.com/watch?v=BaW_jenozKc",tiktok:"https://vm.tiktok.com/ZMkyTWLpV/",instagram:"https://www.instagram.com/reel/DUtY_OyjMwq/",threads:"https://www.threads.com/share/_hmjQ-mLv",soundcloud:"https://soundcloud.com/monstercat/alone",snackvideo:"https://s.snackvideo.com/p/ztwycdXp",spotify:"https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M"};
const titleSearchQueries={youtube:"Tabola Bale",tiktok:"kucing lucu",tiktoklite:"kucing lucu",instagram:"travel Bali",instagramlite:"travel Bali",snackvideo:"video lucu",capcut:"template capcut viral",pinterest:"aesthetic wallpaper",facebook:"video lucu Indonesia",facebooklite:"video lucu Indonesia",x:"Indonesia trending",threads:"travel Bali",reddit:"cats",vimeo:"short film",soundcloud:"lofi hip hop",spotify:"lofi hip hop",douyin:"抖音 搞笑",cocofun:"video lucu",kuaishou:"搞笑视频"};
const imageSearchQueries={tiktok:"kucing lucu",tiktoklite:"kucing lucu",instagram:"kucing lucu",instagramlite:"kucing lucu",capcut:"wallpaper aesthetic",pinterest:"aesthetic wallpaper",facebook:"kucing lucu",facebooklite:"kucing lucu",x:"wallpaper",threads:"aesthetic"};

async function probeImage(rawUrl){
  const url=new URL(rawUrl,base);
  if(url.origin!==new URL(base).origin)throw new Error("Image URL tidak berasal dari Worker ARYANZZ.");
  const response=await fetch(url.href,{headers:{accept:"image/*"},cache:"no-store",signal:AbortSignal.timeout(18000)});
  const mime=String(response.headers.get("content-type")||"").split(";")[0].toLowerCase();
  const disposition=String(response.headers.get("content-disposition")||"");
  const reader=response.body?.getReader();
  let first=null;
  if(reader){
    try{const part=await reader.read();first=part.value||null}
    finally{await reader.cancel().catch(()=>{})}
  }
  const bytes=first||new Uint8Array();
  const signatureValid=
    (bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff)||
    (bytes[0]===0x89&&bytes[1]===0x50&&bytes[2]===0x4e&&bytes[3]===0x47)||
    (bytes[0]===0x47&&bytes[1]===0x49&&bytes[2]===0x46)||
    (bytes[0]===0x52&&bytes[1]===0x49&&bytes[2]===0x46&&bytes[8]===0x57&&bytes[9]===0x45&&bytes[10]===0x42&&bytes[11]===0x50)||
    (bytes[0]===0x42&&bytes[1]===0x4d)||
    (bytes[4]===0x66&&bytes[5]===0x74&&bytes[6]===0x79&&bytes[7]===0x70&&(/avif|avis/.test(String.fromCharCode(...bytes.slice(8,16)).toLowerCase())));
  return {status:response.status,mime,disposition,firstChunkBytes:bytes.byteLength,signatureValid};
}


function mediaSignature(bytes,ext){
 const text=(a,b)=>String.fromCharCode(...bytes.subarray(a,b));
 if(ext==="mp4"||ext==="m4a")return bytes.length>=12&&text(4,8)==="ftyp";
 if(ext==="mp3")return bytes.length>=4&&(text(0,3)==="ID3"||(bytes[0]===255&&(bytes[1]&224)===224));
 if(ext==="flac")return text(0,4)==="fLaC";
 if(ext==="wav")return text(0,4)==="RIFF"&&text(8,12)==="WAVE";
 if(ext==="ogg"||ext==="opus")return text(0,4)==="OggS";
 if(ext==="webm"||ext==="mkv")return bytes.length>=4&&bytes[0]===26&&bytes[1]===69&&bytes[2]===223&&bytes[3]===163;
 if(ext==="mov")return bytes.length>=12&&text(4,8)==="ftyp";
 if(ext==="aac")return bytes.length>=2&&bytes[0]===255&&(bytes[1]&246)===240;
 return false;
}
async function probeMediaTransfer(rawUrl,ext){
 const url=new URL(rawUrl,base);
 if(url.origin!==new URL(base).origin||url.pathname!=="/api/social-file")
  throw new Error("Media URL is not the same-origin verified download proxy.");
 const response=await fetch(url.href,{headers:{accept:"video/*,audio/*,application/octet-stream",range:"bytes=0-65535"},cache:"no-store",signal:AbortSignal.timeout(14000)});
 const mime=String(response.headers.get("content-type")||"").split(";")[0].toLowerCase();
 const disposition=String(response.headers.get("content-disposition")||"");
 const range=response.headers.get("content-range")||"";
 const reader=response.body?.getReader();let first=null;
 if(reader){try{const part=await reader.read();first=part.value||null;}finally{await reader.cancel().catch(()=>{});}}
 const bytes=first||new Uint8Array();
 const statusOk=response.status===200||response.status===206;
 const rangeOk=response.status!==206||/^bytes 0-\d+\/(?:\d+|\*)$/.test(range);
 const signatureValid=mediaSignature(bytes,ext);
 return {status:response.status,mime,disposition,range,firstChunkBytes:bytes.byteLength,signatureValid,
  transferReady:statusOk&&rangeOk&&mime.startsWith(ext==="mp4"||ext==="webm"||ext==="mov"||ext==="mkv"?"video/":"audio/")&&signatureValid,
  error:!statusOk?"HTTP "+response.status:!rangeOk?"Invalid Content-Range":!signatureValid?"Media signature mismatch":""};
}

const rows=dedicated.map(platform=>({
  platform:platform.id,
  providerKey:platform.providerKey,
  aliasOf:platform.aliasOf||null,
  mediaModes:platform.mediaModes||[],
  searchMode:platform.id==="pinterest"?"image":platform.mediaModes?.includes("video")?"video":"audio",
  query:titleSearchQueries[platform.id]||(platform.mediaModes?.includes("video")?"Tabola Bale":"lofi hip hop"),
  searchStatus:"not-run",
  searchResults:0,
  sourceUrl:null,
  extractStatus:"not-run",
  extractFormats:0,
  extractDuration:null,
  extractor:null,
  providerDiagnostics:null,
  embedAvailable:false,
  mediaProbe:null,
  mediaTransferProbe:null,
  imageSearchStatus:"not-run",
  imageResults:0,
  imagePreview:null,
  imageDownload:null,
  imageDownloadReady:false,
  detail:""
}));

for(const row of rows){
  const platform=PLATFORM_CATALOG.find(item=>item.id===row.platform);
  try{
    const spotify=row.platform==="spotify";
    const query=titleSearchQueries[row.platform]||(spotify||row.searchMode==="audio"?"lofi hip hop":"Tabola Bale");
    row.query=query;
    const searchUrl=spotify?base+"/api/music/search?query="+encodeURIComponent(query):base+"/api/social/search";
    const search=await fetch(searchUrl,spotify?{
      headers:{"accept":"application/json"},cache:"no-store",signal:AbortSignal.timeout(18000)
    }:{
      method:"POST",
      headers:{"content-type":"application/json","accept":"application/json"},
      body:JSON.stringify({platform:row.platform,query,mediaType:row.searchMode}),
      cache:"no-store",signal:AbortSignal.timeout(18000)
    });
    const data=await search.json().catch(()=>({}));
    const searchItems=Array.isArray(data.results)?data.results:Array.isArray(data.items)?data.items:[];
    row.searchStatus=spotify&&search.status===404?"production-route-not-deployed":search.ok&&data.ok!==false?"ok":"http-"+search.status;
    row.searchResults=searchItems.length;
    row.providerDiagnostics=data.providerDiagnostics||null;
    if(spotify&&search.status===404)row.detail="The current production Worker does not expose /api/music/search yet; the branch adds this route, but it is not deployed.";
    else if(!search.ok||data.ok===false)row.detail=String(data.error||"Title search failed").slice(0,180);
    const candidate=row.platform==="youtube"&&sampleLinks.youtube?{url:sampleLinks.youtube,platform:"youtube"}:searchItems.find(item=>item?.url&&(item.platform||spotify))||(sampleLinks[row.platform]?{url:sampleLinks[row.platform],platform:row.platform}:null);
    if(candidate){
      row.sourceUrl=candidate.url;
      try{
        let response;
        if(row.platform==="youtube"){
          const url=new URL("/api/youtube/hybrid/info",base);
          url.searchParams.set("url",candidate.url);
          response=await fetch(url,{cache:"no-store",signal:AbortSignal.timeout(18000)});
        }else{
          response=await fetch(base+"/api/platform/info",{
            method:"POST",
            headers:{"content-type":"application/json","accept":"application/json"},
            body:JSON.stringify({url:candidate.url,expectedPlatform:row.platform}),
            cache:"no-store",
            signal:AbortSignal.timeout(22000)
          });
        }
        const info=await response.json().catch(()=>({}));
        row.embedAvailable=Boolean(info.embedUrl);
        row.extractStatus=row.platform==="spotify"&&row.embedAvailable?"official-embed-only":
          response.ok&&info.ok!==false&&Array.isArray(info.formats)&&info.formats.length>0?"ok":
          response.ok?"no-media-formats":"http-"+response.status;
        row.extractFormats=Array.isArray(info.formats)?info.formats.length:0;
        row.extractDuration=Number(info.duration)||null;
        row.extractor=info.extractor||info.providerName||null;
        const probeCandidate=(info.formats||[]).find(item=>{
          if(!item?.downloadUrl||item.mode!==row.searchMode)return false;
          try{const candidateUrl=new URL(item.downloadUrl,base);return candidateUrl.origin===new URL(base).origin&&candidateUrl.pathname==="/api/social-file"}catch{return false}
        });
        if(probeCandidate){
          try{
            const probeUrl=new URL(probeCandidate.downloadUrl,base);probeUrl.searchParams.set("probe","1");
            const probeResponse=await fetch(probeUrl,{headers:{accept:"application/json"},cache:"no-store",signal:AbortSignal.timeout(18000)});
            const probeData=await probeResponse.json().catch(()=>({}));
            row.mediaProbe={http:probeResponse.status,valid:probeResponse.ok&&probeData.valid===true,
              mimeType:probeData.mimeType||null,extension:probeData.extension||null,
              bytes:probeData.bytes||probeData.contentLength||null,
              error:String(probeData.error||"").slice(0,180)};
            if(row.mediaProbe.valid===true){
              try{row.mediaTransferProbe=await probeMediaTransfer(probeCandidate.downloadUrl,probeCandidate.ext);}
              catch(error){row.mediaTransferProbe={transferReady:false,error:String(error?.message||error).slice(0,180)};}
            }
          }catch(error){row.mediaProbe={error:String(error?.message||error).slice(0,180)}}
        }
        if(row.platform==="spotify"&&row.embedAvailable)row.detail=(row.detail?row.detail+" | ":"")+"Official Spotify embed only; direct MP3 export is not available.";
        else if(!response.ok||info.ok===false)row.detail=(row.detail?row.detail+" | ":"")+String(info.error||"Link extraction did not return media").slice(0,180);
      }catch(error){
        row.extractStatus="timeout-or-network";
        row.detail=(row.detail?row.detail+" | ":"")+String(error?.message||error).slice(0,180);
      }
    }else{
      row.extractStatus="no-search-result";
      row.detail=(row.detail?row.detail+" | ":"")+"No public title-search result to use as an extraction sample.";
    }
  }catch(error){
    row.searchStatus="timeout-or-network";
    row.detail=String(error?.message||error).slice(0,180);
  }
  console.log("[PLATFORM-VIDEO-AUDIO] "+JSON.stringify(row));
  await wait(1200);
}

for(const row of rows.filter(item=>imagePlatforms.some(platform=>platform.id===item.platform))){
  try{
    const response=await fetch(base+"/api/image/search",{
      method:"POST",
      headers:{"content-type":"application/json","accept":"application/json"},
      body:JSON.stringify({platform:row.platform,query:imageSearchQueries[row.platform]||"cat meme"}),
      cache:"no-store",
      signal:AbortSignal.timeout(25000)
    });
    const data=await response.json().catch(()=>({}));
    row.imageSearchStatus=response.ok&&data.ok!==false?"ok":"http-"+response.status;
    row.imageResults=Number(data.imageCount)||0;
    const group=(data.results||[]).find(item=>Array.isArray(item.images)&&item.images.length);
    const image=group?.images?.find(item=>item.previewUrl&&item.downloadUrl);
    if(image){
      const [preview,download]=await Promise.all([
        probeImage(image.previewUrl).catch(error=>({error:String(error?.message||error).slice(0,160)})),
        probeImage(image.downloadUrl).catch(error=>({error:String(error?.message||error).slice(0,160)}))
      ]);
      row.imagePreview=preview;
      row.imageDownload=download;
      row.imageDownloadReady=preview.status===200&&preview.mime?.startsWith("image/")&&preview.signatureValid===true&&download.status===200&&download.mime?.startsWith("image/")&&download.signatureValid===true&&/attachment/i.test(download.disposition||"");
    }
    if(!response.ok||data.ok===false)row.detail=(row.detail?row.detail+" | ":"")+String(data.error||"Image search failed").slice(0,180);
  }catch(error){
    row.imageSearchStatus="timeout-or-network";
    row.detail=(row.detail?row.detail+" | ":"")+String(error?.message||error).slice(0,180);
  }
  console.log("[PLATFORM-IMAGE] "+JSON.stringify({platform:row.platform,providerKey:row.providerKey,imageSearchStatus:row.imageSearchStatus,imageResults:row.imageResults,imagePreview:row.imagePreview,imageDownload:row.imageDownload,imageDownloadReady:row.imageDownloadReady,detail:row.detail}));
  await wait(800);
}

const live={platformStatus:null,searchEngineDiagnostics:null,globalSearches:{},playlists:{}};
try{
  const response=await fetch(base+"/api/platform/status",{cache:"no-store",signal:AbortSignal.timeout(18000)});
  const data=await response.json().catch(()=>({}));
  const platforms=Array.isArray(data.platforms)?data.platforms:[];
  live.platformStatus={
    http:response.status,ok:response.ok&&data.ok===true,
    platformCount:Number(data.platformCount)||platforms.length,
    dedicatedCount:Number(data.dedicatedCount)||0,
    experimentalCount:Number(data.experimentalCount)||0,
    pasteLinkReady:platforms.filter(item=>item.pasteLink===true).length,
    titleSearchReady:platforms.filter(item=>item.titleSearch===true).length,
    videoSearchReady:platforms.filter(item=>item.searchModes?.includes("video")).length,
    audioSearchReady:platforms.filter(item=>item.searchModes?.includes("audio")).length,
    imageSearchReady:platforms.filter(item=>item.searchModes?.includes("image")).length,
    message:String(data.message||"").slice(0,400)
  };
}catch(error){live.platformStatus={error:String(error?.message||error).slice(0,180)}}

async function searchEngineProbe(url){
  try{
    const response=await fetch(url,{headers:{accept:"text/html,application/xhtml+xml","user-agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36"},cache:"no-store",signal:AbortSignal.timeout(10000)});
    const html=(await response.text()).slice(0,800000);
    const title=html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.replace(/<[^>]+>/g," ").replace(/\s+/g," ").trim().slice(0,140)||"";
    const resultBlocks=(html.match(/b_algo|result__a|iusc/gi)||[]).length;
    const hosts=[...new Set([...html.matchAll(/<a\b[^>]*href=["']([^"']+)["']/gi)].slice(0,80).map(match=>{try{return new URL(match[1],url).hostname}catch{return ""}}).filter(Boolean))].slice(0,12);
    return {http:response.status,bytes:html.length,title,resultBlocks,hosts,
      challenge:/captcha|verify you are human|unusual traffic|access denied/i.test(title+" "+html.slice(0,12000))};
  }catch(error){return {error:String(error?.message||error).slice(0,160)}}
}
live.searchEngineDiagnostics={
  bing:await searchEngineProbe("https://www.bing.com/search?q="+encodeURIComponent('site:soundcloud.com "lofi hip hop"')),
  duckduckgo:await searchEngineProbe("https://html.duckduckgo.com/html/?q="+encodeURIComponent('site:soundcloud.com "lofi hip hop"')),
  google:await searchEngineProbe("https://www.google.com/search?q="+encodeURIComponent('site:soundcloud.com "lofi hip hop"'))
};
console.log("[SEARCH-ENGINE-DIAGNOSTICS] "+JSON.stringify(live.searchEngineDiagnostics));

async function globalSearch(kind,query){
  const endpoint=kind==="image"?"/api/image/search":"/api/social/search";
  const response=await fetch(base+endpoint,{
    method:"POST",headers:{"content-type":"application/json","accept":"application/json"},
    body:JSON.stringify(kind==="image"?{platform:"all",query}:{platform:"all",query,mediaType:kind}),
    cache:"no-store",signal:AbortSignal.timeout(22000)
  });
  const data=await response.json().catch(()=>({}));
  const items=Array.isArray(data.results)?data.results:[];
  const platformCounts={};
  for(const item of items){
    const platform=String(item?.platform||"unknown");
    platformCounts[platform]=(platformCounts[platform]||0)+1;
  }
  return {http:response.status,ok:response.ok&&data.ok!==false,
    results:items.length||Number(data.imageCount)||0,
    source:data.source||null,searchScope:data.searchScope||null,
    fallbackUsed:data.fallbackUsed===true,
    youtubeFallbackCandidateCount:Number(data.youtubeFallbackCandidateCount)||0,
    platformCounts,providerDiagnostics:data.providerDiagnostics||null,
    error:String(data.error||"").slice(0,180)};
}
for(const [kind,query] of [["video","Tabola Bale"],["audio","lofi hip hop"],["image","cat"]]){
  try{live.globalSearches[kind]=await globalSearch(kind,query)}
  catch(error){live.globalSearches[kind]={error:String(error?.message||error).slice(0,180)}}
  console.log("[GLOBAL-SEARCH] "+JSON.stringify({kind,...live.globalSearches[kind]}));
}

live.imageLink=null;
if(sampleLinks.instagram){
  try{
    const url=new URL("/api/image/extract",base);url.searchParams.set("url",sampleLinks.instagram);
    const response=await fetch(url,{cache:"no-store",signal:AbortSignal.timeout(22000),headers:{accept:"application/json"}});
    const data=await response.json().catch(()=>({}));
    const images=Array.isArray(data.images)?data.images:[];
    const candidate=images.find(item=>item.previewUrl&&item.downloadUrl);
    const probes=candidate?await Promise.all([
      probeImage(candidate.previewUrl).catch(error=>({error:String(error?.message||error).slice(0,160)})),
      probeImage(candidate.downloadUrl).catch(error=>({error:String(error?.message||error).slice(0,160)}))
    ]):[];
    live.imageLink={http:response.status,ok:response.ok&&data.ok!==false,
      title:data.title||null,imageCount:images.length,
      preview:probes[0]||null,download:probes[1]||null,
      error:String(data.error||"").slice(0,180)};
  }catch(error){live.imageLink={error:String(error?.message||error).slice(0,180)}}
  console.log("[IMAGE-LINK] "+JSON.stringify(live.imageLink));
}
try{
  const response=await fetch(base+"/api/playlist/status",{cache:"no-store",signal:AbortSignal.timeout(15000)});
  live.playlists.status={http:response.status,...await response.json().catch(()=>({}))};
}catch(error){live.playlists.status={error:String(error?.message||error).slice(0,180)}}
async function legacyYoutubePlaylistSearch(query){
  const response=await fetch(base+"/api/media/playlist-search",{
    method:"POST",headers:{"content-type":"application/json","accept":"application/json"},
    body:JSON.stringify({query}),cache:"no-store",signal:AbortSignal.timeout(18000)
  });
  const data=await response.json().catch(()=>({}));
  const items=Array.isArray(data.results)?data.results:[];
  return {http:response.status,ok:response.ok&&data.ok===true,
    provider:data.provider||null,results:items.length,
    first:items[0]?{title:items[0].title||null,url:items[0].url||null}:null,
    error:String(data.error||"").slice(0,180)};
}
async function playlistSearch(platform,query){
  const url=new URL("/api/playlist/search",base);
  url.searchParams.set("platform",platform);url.searchParams.set("query",query);
  const response=await fetch(url,{cache:"no-store",signal:AbortSignal.timeout(22000)});
  const data=await response.json().catch(()=>({}));
  const items=Array.isArray(data.items)?data.items:[];
  const result={http:response.status,ok:response.ok&&data.ok===true,
    source:data.source||null,results:items.length,
    first:items[0]?{title:items[0].title||null,url:items[0].url||null,total:items[0].total||null}:null,
    error:String(data.error||"").slice(0,180)};
  if(platform==="youtube"&&items[0]?.url){
    try{
      const resolveUrl=new URL("/api/playlist/resolve",base);resolveUrl.searchParams.set("url",items[0].url);
      const resolved=await fetch(resolveUrl,{cache:"no-store",signal:AbortSignal.timeout(25000)});
      const playlist=await resolved.json().catch(()=>({}));
      result.resolve={http:resolved.status,ok:resolved.ok&&playlist.ok===true,
        title:playlist.title||null,total:Number(playlist.total)||0,
        itemCount:Array.isArray(playlist.items)?playlist.items.length:0,
        error:String(playlist.error||"").slice(0,180)};
    }catch(error){result.resolve={error:String(error?.message||error).slice(0,180)}}
  }
  return result;
}
for(const platform of ["youtube","spotify"]){
  const queries=platform==="youtube"?["lofi hip hop","Top 50 Indonesia"]:["lofi hip hop"];
  try{
    live.playlists[platform]={attempts:[]};
    for(const query of queries){
      const result=await playlistSearch(platform,query);
      live.playlists[platform].attempts.push({query,...result});
      if(result.results>0||platform==="spotify"||result.http===503)break;
    }
    live.playlists[platform].ok=live.playlists[platform].attempts.some(item=>item.results>0);
    if(platform==="youtube"&&!live.playlists[platform].ok){
      try{
        live.playlists[platform].legacyFallback=await legacyYoutubePlaylistSearch("lofi hip hop");
        if(live.playlists[platform].legacyFallback.results>0)live.playlists[platform].ok=true;
      }catch(error){live.playlists[platform].legacyFallback={error:String(error?.message||error).slice(0,180)}}
    }
  }catch(error){live.playlists[platform]={error:String(error?.message||error).slice(0,180)}}
  console.log("[PLAYLIST-SEARCH] "+JSON.stringify({platform,...live.playlists[platform]}));
}

const summary={
  generatedAt:new Date().toISOString(),
  catalogPlatformCount:PLATFORM_CATALOG.length,
  dedicatedPlatformCount:dedicated.length,
  imagePlatformCount:imagePlatforms.length,
  titleSearchOk:rows.filter(row=>row.searchStatus==="ok").length,
  titleSearchWithResults:rows.filter(row=>row.searchResults>0).length,
  videoSearchOk:rows.filter(row=>row.searchMode==="video"&&row.searchStatus==="ok").length,
  videoSearchWithResults:rows.filter(row=>row.searchMode==="video"&&row.searchResults>0).length,
  audioSearchOk:rows.filter(row=>row.searchMode==="audio"&&row.searchStatus==="ok").length,
  audioSearchWithResults:rows.filter(row=>row.searchMode==="audio"&&row.searchResults>0).length,
  mediaExtractionOk:rows.filter(row=>row.extractStatus==="ok").length,
  videoExtractionOk:rows.filter(row=>row.searchMode==="video"&&row.extractStatus==="ok").length,
  audioExtractionOk:rows.filter(row=>row.searchMode==="audio"&&row.extractStatus==="ok").length,
  verifiedMediaFiles:rows.filter(row=>row.mediaProbe?.valid===true).length,
  verifiedVideoFiles:rows.filter(row=>row.searchMode==="video"&&row.mediaProbe?.valid===true).length,
  verifiedAudioFiles:rows.filter(row=>row.searchMode==="audio"&&row.mediaProbe?.valid===true).length,
  mediaTransferReady:rows.filter(row=>row.mediaTransferProbe?.transferReady===true).length,
  mediaTransferProbed:rows.filter(row=>row.mediaTransferProbe!==null).length,
  catalogCoverage:{
    entries:PLATFORM_CATALOG.length,
    dedicatedEntries:dedicated.length,
    dedicatedPrimary:dedicated.filter(item=>!item.aliasOf).length,
    aliases:dedicated.filter(item=>item.aliasOf).map(item=>({id:item.id,aliasOf:item.aliasOf})),
    genericAutoDetectOnly:PLATFORM_CATALOG.filter(item=>item.providerKey==="aio").map(item=>item.id)
  },
  imageSearchOk:rows.filter(row=>row.imageSearchStatus==="ok").length,
  imageSearchWithResults:rows.filter(row=>row.imageResults>0).length,
  imageDownloadReady:rows.filter(row=>row.imageDownloadReady).length,
  imageLink:live.imageLink,
  spotifyEmbedAvailable:rows.some(row=>row.platform==="spotify"&&row.embedAvailable),
  live,
  rows
};
writeFileSync("platform-matrix.json",JSON.stringify(summary,null,2)+"\n");
console.log("[PLATFORM-MATRIX-SUMMARY] "+JSON.stringify({
  catalogPlatformCount:summary.catalogPlatformCount,
  dedicatedPlatformCount:summary.dedicatedPlatformCount,
  imagePlatformCount:summary.imagePlatformCount,
  titleSearchOk:summary.titleSearchOk,
  titleSearchWithResults:summary.titleSearchWithResults,
  videoSearchOk:summary.videoSearchOk,
  videoSearchWithResults:summary.videoSearchWithResults,
  audioSearchOk:summary.audioSearchOk,
  audioSearchWithResults:summary.audioSearchWithResults,
  mediaExtractionOk:summary.mediaExtractionOk,
  videoExtractionOk:summary.videoExtractionOk,
  audioExtractionOk:summary.audioExtractionOk,
  verifiedMediaFiles:summary.verifiedMediaFiles,
  verifiedVideoFiles:summary.verifiedVideoFiles,
  verifiedAudioFiles:summary.verifiedAudioFiles,
  mediaTransferReady:summary.mediaTransferReady,
  mediaTransferProbed:summary.mediaTransferProbed,
  catalogCoverage:summary.catalogCoverage,
  imageSearchOk:summary.imageSearchOk,
  imageSearchWithResults:summary.imageSearchWithResults,
  imageDownloadReady:summary.imageDownloadReady,
  imageLink:summary.imageLink,
  spotifyEmbedAvailable:summary.spotifyEmbedAvailable,
  platformStatus:summary.live.platformStatus,
  globalSearches:summary.live.globalSearches,
  playlists:summary.live.playlists
}));