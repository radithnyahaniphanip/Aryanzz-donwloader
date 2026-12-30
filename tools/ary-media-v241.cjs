// Media-only diff: run with the existing V23 Worker source, not a replacement for the Worker itself.
// Compile narrowly scoped replacements onto the exact V23 Worker in place.
// Never infer file permission from title text, route, MIME or model label.
function aryUi24(source){
 let s=source;
 const once=(a,b)=>{if(s.split(a).length!==2)throw Error("UI24 mismatch: "+a.slice(0,68));s=s.replace(a,()=>b)};
 once('  async function checkLink(url, button, options={}) {',String.raw`  async function checkLink(url, button, options={}) {
    if(/^(?:(?:www|m)\.)?tiktok\.com$/i.test(url.hostname)&&!url.username&&!url.password&&!url.port&&url.protocol==="https:"&&/^\/share\/(video|photo)\/\d{8,24}\/?$/i.test(url.pathname)){
      const local=new URL(url.href);local.pathname=local.pathname.slice(6).toLowerCase();local.hostname="www.tiktok.com";url=local;
    }`);
 once('const m=u.pathname.match(/^\\/@[A-Za-z0-9_.-]+\\/(video|photo)\\/\\d{8,24}\\/?$/)', 'const m=u.pathname.match(/^\\/(?:@[A-Za-z0-9_.-]+\\/|share\\/)?(video|photo)\\/\\d{8,24}\\/?$/i)');
 once('const routeFromSource=String(sourceRouteInfo?.routeHint||mediaKinds?.routeHint?.(canonicalTikTok?.href)||"");','const routeFromSource=String(sourceRouteInfo?.routeHint||aryCanonicalTikTok21(canonicalTikTok?.href)?.routeHint||mediaKinds?.routeHint?.(canonicalTikTok?.href)||"");');
 once('checkedTikTokPage.pathname.match(/^\\/@[^/]+\\/video\\/(\\d{8,})\\/?$/)', 'checkedTikTokPage.pathname.match(/^\\/(?:@[^/]+\\/)?video\\/(\\d{8,24})\\/?$/i)');
 once("const shouldEscalateFast=!stopExtraction", "const shouldEscalateFast=![400,404,410,428].includes(Number(info?.httpStatus))&&info?.code!=='PRIMARY_SOURCE_UNAVAILABLE'&&!stopExtraction");
 once("if(tikTokVideoId&&fast&&!deepAttempted&&", "if(tikTokVideoId&&fast&&!deepAttempted&&![400,404,410,428].includes(Number(info?.httpStatus))&&info?.code!=='PRIMARY_SOURCE_UNAVAILABLE'&&");
 // A successful metadata response may contain only audio. Never display its
 // success string as the reason why the video is missing.
 const left=s.indexOf('        const message=mediaAccessRestricted(info)?"TikTok');
 const end=s.indexOf('        return;',left);
 if(left<0||end-left>820||end<0)throw Error('video notice');
 s=s.slice(0,left)+String.raw`        const denied=mediaAccessRestricted(info);
        const message=denied?(info.code==="CREATOR_DOWNLOAD_DISABLED"?"Kreator menonaktifkan unduhan.":"Akses ke video dibatasi."):matchingMedia17(info,"audio")?"Sumber hanya menyediakan audio, bukan MP4.":info.httpStatus===404?"Postingan tidak ditemukan.":"Sumber belum menyediakan MP4.";
        box.replaceChildren(make("b","youtube-title","Video TikTok"),make("p","warning",message));
        if(!denied&&info.thumbnail)sharedThumbnail9(box,info.thumbnail,info.title||"Video TikTok");
        if(!denied&&![404,410,428].includes(Number(info.httpStatus)))retrySource24();
`+s.slice(end);
 once('const tiktokPhotoOnly=(isTikTokPhotoPost||isTikTokResolvedPhotoPost)&&!imageGallery;', `const tiktokPhotoOnly=(isTikTokPhotoPost||isTikTokResolvedPhotoPost)&&!imageGallery;
      function retrySource24(){
        if(analysisSignal.aborted||runId!==analysisRunId)return;
        const retry=make("button","tag","Periksa lagi");retry.type="button";retry.style.minHeight="44px";
        retry.addEventListener("click",()=>{if(activeDownloadController||runId!==analysisRunId)return;retry.disabled=true;checkLink(new URL(url.href),button,{...options,deep:true});},{once:true});box.append(retry);
      }
      if(tiktokPhotoOnly){
        const restricted=stopExtraction||[401,403,429].includes(Number(imageData.httpStatus))||["CREATOR_DOWNLOAD_DISABLED","PRIMARY_SOURCE_RESTRICTED"].includes(imageData.code);
        const text=imageData.code==="CREATOR_DOWNLOAD_DISABLED"?"Kreator menonaktifkan unduhan foto.":restricted?"Akses ke galeri dibatasi.":imageData.officialPhotoStatus?.reason==="official_redirect_not_accessed"?"TikTok mengalihkan tautan tanpa mengirim galeri asli.":"Foto dikenali, tetapi file asli belum tersedia.";
        box.replaceChildren(make("b","youtube-title","Foto TikTok · Photo Mode"),make("p","warning",text));
        if(!restricted&&![404,410,428].includes(Number(imageData.httpStatus)))retrySource24();
        return;
      }`);
 once('return {ok:response.ok&&data.ok!==false,data};','return {ok:response.ok&&data.ok!==false,data:{...data,httpStatus:response.status}};');
 // Only listen for session expiry on media routes. Never submit any age,
 // redirect, store user links, or touch login, payments or third-party requests.
 const session=function(){
  if(window.__ary24Age||!window.fetch)return;
  window.__ary24Age=true;
  const previous=window.fetch;
  window.fetch=async function(...args){
   const res=await previous.apply(this,args);
   if(res.status!==428)return res;
   try{
    const u=new URL(args[0]?.url||args[0],location.origin);
    if(u.origin!==location.origin||!/^\/api\/(?:social|platform|playlist|image|search|info|download|direct-file|social-file|social-image-file|youtube|media)(?:\/|$)/.test(u.pathname))return res;
    if((await res.clone().json()).code!=="AGE_REQUIRED"||document.getElementById("arySession24"))return res;
    const notice=document.createElement("aside");notice.id="arySession24";notice.setAttribute("role","alert");
    notice.style.cssText="position:fixed;z-index:2147483646;left:50%;top:calc(12px + env(safe-area-inset-top,0px));transform:translateX(-50%);background:#2d2331;color:white;padding:12px 16px;border-radius:17px;max-width:95vw;width:max-content;box-shadow:0 4px 20px #0004";
    const link=document.createElement("a");link.href="/age-check";link.textContent="Konfirmasi usia untuk melanjutkan";link.style.cssText="color:#ffd49c;font-weight:bold;line-height:44px";
    const close=document.createElement("button");close.type="button";close.textContent="×";close.setAttribute("aria-label","Tutup");close.style.cssText="margin-left:8px;background:transparent;color:white;border:none;font-size:22px;width:40px;height:44px";close.onclick=()=>notice.remove();
    notice.append(link,close);document.body.append(notice);
   }catch{}
   return res;
  };
 };
 return ";("+session.toString()+")();\n"+s;
}
function fix24(s){
 const once=(a,b)=>{if(s.split(a).length!==2)throw Error('V24 expected 1 anchor: '+a.slice(0,61));s=s.replace(a,()=>b)};
 once('function aryPatchDownloaderProgress(s){',aryUi24.toString()+'\nfunction aryPatchDownloaderProgress(s){');
 once('patched=aryFlow23(aryMeasured22(aryTidyResult21(aryLatencyDownloader21(patched))));','patched=aryFlow23(aryMeasured22(aryTidyResult21(aryLatencyDownloader21(patched))));patched=aryUi24(patched);');
 once('h.set("x-ary-flow","23");','h.set("x-ary-flow","24");');
 once('"21","22","23"].includes(url.searchParams.get("transfer"))','"21","22","23","24"].includes(url.searchParams.get("transfer"))');
 once('|20|21|22)(?=["&])/g,(_,p)=>p+"23")','|20|21|22|23)(?=["&])/g,(_,p)=>p+"24")');
 once('function primaryCanonicalUrl(source) {\n  const copy = new URL(source.href);',String.raw`function primaryCanonicalUrl(source) {
  const copy = new URL(source.href);
  if(/^(?:(?:www|m)\.)?tiktok\.com$/.test(copy.hostname)&&/^\/share\/(photo|video)\/\d{8,24}\/?$/i.test(copy.pathname))copy.pathname=copy.pathname.slice(6).toLowerCase();`);
 once('if(!source||primarySourceFamily(source)!=="tiktok")return json11({ok:false,code:"PRIMARY_INVALID_SOURCE",error:"Pemeriksaan rute ini khusus tautan TikTok.",metadataOnly:true},400);',String.raw`if(!source||primarySourceFamily(source)!=="tiktok"){
    // Only URL analysis here. Do not fetch an arbitrary address or assume
    // that a page, filename, cover or estimated class grants a download.
    const neutral={metadataOnly:true,formats:[],downloadAvailable:false,providerReady:false};
    const u=safePublicMediaUrl(raw);
    if(!u||u.port||u.username||u.password||u.protocol!=="https:"||!u.hostname.includes(".")||/^(?:[0-9.]+)$|:|\.(?:internal|invalid|local|localhost|test)$/i.test(u.hostname)||/(^|\.)(?:spotify\.com|spotify\.link|spoti\.fi)$/i.test(u.hostname))
      return json11({...neutral,ok:false,code:"PRIMARY_INVALID_SOURCE",error:"Tautan tidak didukung."},400);
    if(source){
      const canonical=primaryCanonicalUrl(source),hint=primaryRouteKind(canonical);
      const ev=primaryLinkEvidence({source:canonical,original:source,resolved:canonical.href!==source.href,route:hint});
      if(primarySourceFamily(source)==="youtube"&&/^\/playlist\/?$/i.test(canonical.pathname)&&canonical.searchParams.has("list"))Object.assign(ev,{routeHint:"playlist",contentKind:"playlist",sourceKind:"playlist"});
      if(!ev.contentKind&&/^\/(?:photos?|gallery|album|images?)\//i.test(canonical.pathname))Object.assign(ev,{contentKind:"photo",sourceKind:"photo",routeHint:"photo-route"});
      return json11({...ev,...neutral,ok:true});
    }
    const ext=(u.pathname.match(/\.([a-z0-9]+)$/i)||[])[1]?.toLowerCase()||"";
    const kind=["jpg","jpeg","png","webp","bmp","avif","gif"].includes(ext)?"photo":["mp4","webm","m4v","mov"].includes(ext)?"video":["mp3","wav","ogg","m4a","flac"].includes(ext)?"audio":null;
    if(!kind)return json11({...neutral,ok:false,code:"PRIMARY_INVALID_SOURCE",error:"Jenis sumber belum didukung."},400);
    return json11({...neutral,ok:true,sourceKind:kind,contentKind:kind,sourceKindBasis:"extension-only",verified:false});
  }`);
 // Run all/video's existing social index and dedicated title index together.
 const begin=s.indexOf('  if(primaryMediaEngine(env)&&desiredMode!=="image"){',s.indexOf("async function searchSocial("));
 const stop=s.indexOf('Pencarian dihentikan tanpa provider alternatif.',begin);
 const after=s.indexOf("\n  }",stop);
 if(begin<0||stop<0||after<0||after-begin>3500)throw Error("index range");
 const old=s.slice(begin,after);
 const inner=old.slice(old.indexOf('{')+1).replace("AbortSignal.timeout(5500)", "AbortSignal.timeout(alsoTitle?2800:5500)");
 s=s.slice(0,begin)+`  if(primaryMediaEngine(env)&&desiredMode!=="image"){
    const alsoTitle=canonicalPlatform==="all"&&desiredMode==="video";
    const ordinary=async()=>{`+inner+`
    };
    if(!alsoTitle)return ordinary();
    const [rss,items]=await Promise.all([ordinary(),youtubeDataApiSearch(query,env,request2,6500).catch(()=>[])]);
    const titleHits=items.filter(x=>strictTitleIntentScore(query,x.title,x.snippet)>=.7);
    if(!titleHits.length)return rss;
    const original=rss.ok?await rss.json().catch(()=>null):null;
    const results=[],seen=new Set();
    for(const x of [...(original?.results||[]),...titleHits.map(x=>({...x,platform:"youtube"}))]){
      let key;try{const url=new URL(x.url);if(url.protocol!=="https:"||url.username||url.password)continue;
        url.hash="";key=x.platform==="youtube"&&url.searchParams.get("v")?"yt:"+url.searchParams.get("v"):url.href;}catch{continue;}
      if(seen.has(key))continue;seen.add(key);
      results.push({...x,mediaMode:"video",verified:false,downloadable:false,searchOnly:true});
    }
    return json11({ok:true,platform,query,mediaType:"video",results,engine:"primary",provider:original?.results?.length?"Public title index + YouTube Data API":"YouTube Data API",searchOnlyCount:results.length});
`+s.slice(after);
 once('if(resolved.status||!source||!source.pathname.includes("/video/"))return aryOriginalMetadata(raw,requestUrl,env,resolved);',`if(!resolved.status&&source&&primaryRouteKind(source)==="photo-mode")return primaryPhotoInfo(source.href,requestUrl,env);
  if(resolved.status||!source||!source.pathname.includes("/video/"))return aryOriginalMetadata(raw,requestUrl,env,resolved);`);
 once('const reason=diagnostic.reason;\n    if(official?.downloadDisallowed)',`const reason=diagnostic.reason;
    if(!official?.images?.length&&!official?.downloadDisallowed&&platformBackendConfigured(env)&&
       ((reason==="official_redirect_not_accessed"&&["same-item","non-post-page","homepage-or-feed"].includes(diagnostic.redirectKind))||
       reason==="official_gallery_metadata_absent"&&diagnostic.permission==="allowed")){
      // An empty landing page is not a gallery. Only the configured primary
      // may supply an independently authorized, complete, exact-post gallery.
      const alt=await requestPrimaryMetadata(env,source.href);
      const x=alt.data||{};
      if([401,403,429].includes(alt.status)||x.downloadAllowed===false||x.creatorDownloadDisabled||x.isPrivate||x.private){
       return json11({ok:false,...evidence,images:[],formats:[],code:"PRIMARY_SOURCE_RESTRICTED",retryable:false,error:"Akses galeri dibatasi."},alt.status===429?429:403);
      }
      if(alt.status===200&&x.downloadAllowed===true&&Array.isArray(x.images)&&x.images.length>0&&x.images.length<=35){
       const exact=z=>{const v=primarySameFamily(z,source);return v&&primaryRouteKind(v)==="photo-mode"&&v.pathname.split("/").filter(Boolean).pop()===source.pathname.split("/").filter(Boolean).pop()};
       const locs=[x.webpage_url,x.canonicalUrl,x.sourceUrl].filter(Boolean);
       if(locs.length&&locs.every(exact)&&x.images.every(p=>p&&p.verified===true&&p.downloadAllowed!==false&&(!p.sourceUrl||exact(p.sourceUrl)))){
        const images=primaryAuthorizedImages(x,source,requestUrl);
        if(images.length===x.images.length&&images.every(a=>/(^|\\.)(?:tiktokcdn(?:-us|-eu)?\\.com|tiktok\\.com)$/.test(new URL(a.url).hostname))){
         return json11({ok:true,...evidence,images,title:String(x.title||"Foto TikTok").slice(0,240),sourceUrl:source.href,contentKind:images.length>1?"photo-carousel":"photo-mode",photoCount:images.length,formats:[],provider:"primary",verified:true,fileBytesVerified:false});
        }
       }
      }
    }
    if(official?.downloadDisallowed)`);
 once(' || !/photomode/i.test(safe.pathname)) continue;', ` || safe.protocol!=="https:" || safe.username || safe.password || safe.port || /(?:thumbnail|avatar|favicon|profile|cover|sprite)/i.test(safe.pathname) || (!/photomode/i.test(safe.pathname)&&!slide?.imageURL&&!slide?.imageUrl&&!slide?.originImage)) continue;`);
 once('  if (control.allowDownload === false) {mark("official_download_disabled"','  if (control.allowDownload === false || item2.allowDownload === false) {mark("official_download_disabled"');
 once('  if (control.allowDownload !== true) {mark("official_download_permission_unknown"','  if (control.allowDownload !== true && item2.allowDownload !== true) {mark("official_download_permission_unknown"');
 once('scoped=JSON.parse(script[1])?.__DEFAULT_SCOPE__?.["webapp.video-detail"];','const defs=JSON.parse(script[1])?.__DEFAULT_SCOPE__;scoped=defs?.["webapp.photo-detail"]||defs?.["webapp.video-detail"];');
 once('if(data.formats?.some(f=>f.mode==="video")||!native)return result;',`if(data.formats?.some(f=>f.mode==="video"))return result;
  if(!native){
   if(result.ok&&data?.formats?.length&&data.formats.every(f=>f.mode==="audio"))return json11({...data,contentKind:"video",sourceKind:"video",videoAvailable:false,audioAvailable:true,downloadAvailable:false,message:"Video dikenali. Sumber hanya menyediakan audio, bukan MP4."});
   return result;
  }`);
 return s;
}

function hot241(s){
 const once=(a,b)=>{if(s.split(a).length!==2)throw Error('24.1 anchor missing: '+a.slice(0,80));s=s.replace(a,()=>b)};
 // Keep unknown distinct from an affirmative permission or an explicit denial.
 // Rechecking sanitized metadata must preserve the same decision and bounds.
 once('audioAvailable:d.audioAvailable===true,downloadAllowed:d.downloadAllowed===true,formats:(Array.isArray(d.formats)?d.formats:[]).slice(0,40).map(x=>({mode:x?.mode,ext:x?.ext,height:Number(x?.height)||0,downloadAllowed:x?.downloadAllowed===true}))',
      'audioAvailable:d.audioAvailable===true,downloadAllowed:typeof d.downloadAllowed==="boolean"?d.downloadAllowed:null,formats:(Array.isArray(d.formats)?d.formats:[]).filter(x=>x&&x.downloadAllowed!==false).slice(0,40).map(x=>({mode:x.mode,ext:x.ext,height:Number(x.height)||0,downloadAllowed:typeof x.downloadAllowed==="boolean"?x.downloadAllowed:null}))');
 // Redactions also apply for supported non-TikTok posts.
 const denial='    if(d.downloadAllowed===false||d.creatorDownloadDisabled===true||d.private===true||d.isPrivate===true)return json11(';
 const gate='  if(primarySourceFamily(source)==="tiktok"&&primaryRouteKind(source)==="video"){';
 const at=s.indexOf(gate+'\n'+denial);
 if(at<0)throw Error('expected authorization logic');
 const end=s.indexOf('\n',at+gate.length+1);
 const check=s.slice(at+gate.length+1,end);
 once(gate+'\n'+check,check+'\n'+gate);
 // A short probe and an explicit, longer user-driven retry for a missing gallery.
 once('async function requestPrimaryMetadata(env,raw){','async function requestPrimaryMetadata(env,raw,budgetMs=0){');
 once('AbortSignal.timeout(isYouTubeUrl(raw)?24500:20000)','AbortSignal.timeout(budgetMs||(isYouTubeUrl(raw)?24500:20000))');
 once('const alt=await requestPrimaryMetadata(env,source.href);','const alt=await requestPrimaryMetadata(env,source.href,new URL(requestUrl).searchParams.get("recheck")==="1"?16600:4750);');
 once('patched=aryUi24(patched);h.set("x-ary-size"',`patched=aryUi24(patched).replace('const imageCheckTimeout=fast?9000','const imageCheckTimeout=fast?((isTikTokPhotoPost||isTikTokShortLink)?14200:9000)').replace('const endpoint="/api/image/extract?url="+encodeURIComponent(inspectionUrl);','const endpoint="/api/image/extract?url="+encodeURIComponent(inspectionUrl)+(fast?"":"&recheck=1");');h.set("x-ary-repair","24.1");h.set("x-ary-size"`);
 return s;
}

module.exports=function updateV23(source){return hot241(fix24(source))};
