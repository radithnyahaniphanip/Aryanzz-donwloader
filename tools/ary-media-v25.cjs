// V25: keep validation and the save path independent from optional prediction.
function aryBridge25(s){
 const one=(from,to)=>{if(s.split(from).length!==2)throw new Error('V25 anchor: '+from.slice(0,60));s=s.replace(from,()=>to)};
 // V17's batch gate ran for one URL too and only accepted audio/video.
 one('const direct=!privateHost&&!!directMediaDescriptorForUrl(u);','const direct=!privateHost&&(!!directMediaDescriptorForUrl(u)||isDirectImageLink(u,null,"Direct Media URL"));');
 one('if(direct)status.textContent=String(direct.extension).toUpperCase();','if(direct)status.textContent=String(direct.extension).toUpperCase();else if(isDirectImageLink(item.url,null,"Direct Media URL"))status.textContent="Foto";');
 // A range probe checks direct MP4/audio. Do not then fetch the whole
 // preview in parallel with the user's download. Use native play intent.
 one('player.controls=true;player.preload="metadata";','player.controls=true;player.preload="none";');
 one('preview.preload="auto";','preview.preload=info.directMedia===true?"none":"auto";');
 one('setPreviewCandidate(0,false,"Memuat pratinjau video");',`if(info.directMedia===true){
             const initial=previewSourceFor(previewCandidates[0]);
             if(initial){
               previewStatus.textContent="";
               preview.addEventListener("play",()=>{if(isCurrentPreview()&&preview.readyState<1)armPreviewWatchdog();},{once:true});
               preview.src=initial.href;
             }else showUnavailablePreview();
           }else setPreviewCandidate(0,false,"Memuat pratinjau video");`);
 const helpers=String.raw`
  function safeHints25(){
    let model;
    try{model=window.ARYANZZLinkMediaKinds;}catch{}
    const label=(title,note="")=>{
      const a=document.getElementById("linkMediaKindTitle"),d=document.getElementById("linkMediaKindHelp");
      if(a)a.textContent=title;if(d)d.textContent=note;
    };
    const rule=(v={})=>{
      const d=v.info||{},route=String(d.sourceKind||d.contentKind||d.routeHint||v.route||"");
      const photo=route==="photo-mode"||!!d.isPhotoMode,video=!!v.video||route==="video"||route==="video-short";
      const id=photo?"photo-mode":v.photos>0?"photo":v.live?"live":video?"video":v.audio?"audio":"unknown";
      return {id,known:id!=="unknown",label:({"photo-mode":"Foto TikTok",photo:"Foto",live:"LIVE",video:"Video",audio:"Audio"})[id]||""};
    };
    const call=(op,arg)=>{
      try{
        const r=model?.[op]?.(arg);
        if(r&&typeof r.then==="function"){Promise.resolve(r).catch(()=>{});return null;}
        if(op==="routeHint")return typeof r==="string"?r:"";
        if(r&&typeof r==="object"&&typeof r.label==="string")return {label:r.label,known:r.known===true,id:r.id,inferred:r.inferred===true};
      }catch{}
      return null;
    };
    return {
      start(){label("Memeriksa tautan…")},
      routeHint:url=>call("routeHint",url)||"",
      classify:data=>call("classify",data)||rule(data),
      report(data){const r=call("report",data);if(r)return r;const base=rule(data);label(base.label||"Tautan diperiksa");return base}
    };
  }
  let originalImage25=null;
  function releaseOriginal25(){
    if(originalImage25){URL.revokeObjectURL(originalImage25.local);originalImage25=null;}
  }
  window.addEventListener("pagehide",e=>{if(!e.persisted)releaseOriginal25()});
  function rememberOriginal25(item,blob){
    if(!blob||blob.size>8*1024*1024)return;
    const preview=safeGalleryImageProxy(item?.previewUrl),download=safeGalleryImageProxy(item?.downloadUrl);
    if(!preview||!download||download.pathname!=="/api/image/file"||download.searchParams.has("preview"))return;
    const x=new URL(preview);x.searchParams.delete("preview");
    const y=new URL(download);y.searchParams.delete("preview");
    if(!x.searchParams.get("url")||x.href!==y.href)return;
    try{originalImage25={display:preview.href,target:download.href,blob,local:URL.createObjectURL(blob)};}catch{}
  }
`;
 one('  function safeGalleryImageProxy(raw){',helpers+'\n  function safeGalleryImageProxy(raw){');
 one('const metadata=window.ARYANZZLinkMediaKinds,checks=[];', 'const metadata=safeHints25(),checks=[];');
 one('const mediaKinds=window.ARYANZZLinkMediaKinds;', 'const mediaKinds=safeHints25();');
 one('const runId=++analysisRunId;', 'const runId=++analysisRunId;releaseOriginal25();');
 one('if(activeDownloadController)return;const run=++analysisRunId;', 'if(activeDownloadController)return;releaseOriginal25();const run=++analysisRunId;');
 // The optional model can supply presentation hints, not route authority.
 one('sourceRouteInfo?.routeHint||aryCanonicalTikTok21(canonicalTikTok?.href)?.routeHint||mediaKinds?.routeHint?.(canonicalTikTok?.href)||""','sourceRouteInfo?.routeHint||aryCanonicalTikTok21(canonicalTikTok?.href)?.routeHint||""');
 one('const response=await fetch(preview.href,{credentials:"same-origin",redirect:"error",cache:"no-store",signal});','const original=safeGalleryImageProxy(item.downloadUrl);const response=await fetch(original.href,{credentials:"same-origin",redirect:"error",cache:"no-store",signal});');
 one('if(!allowed.has(mime))return {ok:false,reason:"format"};', 'if(response.status!==200||response.headers.has("content-range")||!allowed.has(mime))return {ok:false,reason:"format"};');
 one('return bitmap.width>0&&bitmap.height>0?{ok:true}:{ok:false,reason:"decode"};', 'const total=aryTotal22(response);if(total&&blob.size!==total)return {ok:false,reason:"network"};return bitmap.width>0&&bitmap.height>0?{ok:true,blob}:{ok:false,reason:"decode"};');
 one('        if(!verified.ok){\n          mediaKinds?.report', '        if(verified.ok)rememberOriginal25(item,verified.blob);\n        if(!verified.ok){\n          mediaKinds?.report');
 one('img.src=u.href;', 'img.src=originalImage25?.display===u.href?originalImage25.local:u.href;');
 one('picture.src=u.href;', 'picture.src=originalImage25?.display===u.href?originalImage25.local:u.href;');
 one('if(nativeRetry20.get(status)===u.href+"|"+filename)',`if(originalImage25?.target===u.href){
      const saved=originalImage25;status.textContent="100%";
      await paintProgress20();
      if(saved!==originalImage25||!status.isConnected)return;
      await saveBrowserBlob(saved.blob,filename,status);return;
    }
    if(nativeRetry20.get(status)===u.href+"|"+filename)`);
 return s;
}
function worker25(s){
 const one=(a,b)=>{if(s.split(a).length!==2)throw Error('Worker25 anchor mismatch: '+a.slice(0,40));s=s.replace(a,()=>b)};
 one('function aryPatchDownloaderProgress(s){',aryBridge25.toString()+'\nfunction aryPatchDownloaderProgress(s){');
 one('h.set("x-ary-repair","24.1");','patched=aryBridge25(patched);h.set("x-ary-repair","25");');
 one('"22","23","24"].includes(url.searchParams.get("transfer"))','"22","23","24","25"].includes(url.searchParams.get("transfer"))');
 one('|21|22|23)(?=["&])/g,(_,p)=>p+"24")','|21|22|23|24)(?=["&])/g,(_,p)=>p+"25")');
 return s;
}
module.exports={aryBridge25,worker25};
