let data,searchFailure=null;
let primarySearchFailed=false,primarySearchMessage="";
let primaryNonYoutubeCount=0,primaryYoutubeFallbackCount=0,primaryYoutubeFallback=false,supplementalYoutubeResults=0,partialSearchMessage="";
youtubeContinuation="";youtubeSearchQuery=kind==="video"?q:"";
const requestBody={query:q,platform:selected,mediaType:kind};
const requestUrl=spotifyAudioSearch?endpoint+"?query="+encodeURIComponent(q):endpoint;
const requestOptions=spotifyAudioSearch
 ?{method:"GET",cache:"no-store",signal}
 :{...options,body:JSON.stringify(directYoutubeVideoSearch?{query:q}:requestBody),signal};
const response=await fetch(requestUrl,requestOptions);
data=await response.json().catch(()=>({}));
primaryNonYoutubeCount=Array.isArray(data.results)?data.results.filter(item=>!searchResultBelongsTo(item,"youtube")).length:0;
primaryYoutubeFallbackCount=Array.isArray(data.results)?data.results.filter(item=>searchResultBelongsTo(item,"youtube")).length:0;
primaryYoutubeFallback=selected==="all"&&data.searchScope==="selected-platform-with-youtube-fallback"&&primaryYoutubeFallbackCount>0;
if(!response.ok||data.ok===false){
 searchFailure=new Error(response.status===429
  ?"Terlalu banyak pencarian ke sumber publik. Tunggu sebentar sebelum mencoba lagi."
  :data.error||"Pencarian "+target.name+" belum tersedia (HTTP "+response.status+").");
 // Smart Search can still return the dedicated YouTube catalogue when a
 // secondary social index is rate-limited; it never treats that as a full
 // cross-platform result or claims that missing sources do not exist.
 if(selected==="all"&&(kind==="video"||kind==="audio")){
  primarySearchFailed=true;
  primarySearchMessage=searchFailure.message;
  data={ok:true,results:[],unavailableCount:0,fallbackUsed:true};
 }else throw searchFailure;
}
if(requestId!==searchRequestId)return;
if(directYoutubeVideoSearch)youtubeContinuation=String(data.continuation||"").trim();
let mediaItems=[],imageItems=[],unavailable=Number(data.unavailableCount)||0;
if(kind==="image"){
imageItems=(data.results||[]).flatMap(group=>(Array.isArray(group?.images)?group.images:[]).map(item=>({...item,platform:item.platform||group.platform,sourceUrl:item.sourceUrl||group.sourceUrl}))).filter(item=>searchResultBelongsTo({url:item.sourceUrl},selected));
if(!imageItems.length)throw new Error("Belum ada gambar yang cocok dari "+target.name+". Tidak ada hasil dari platform lain yang akan ditampilkan.");
}else{
mediaItems=(Array.isArray(data.results)?data.results:[]).filter(item=>searchResultBelongsTo(item,selected));
if(kind==="audio"){
 const found=new Set();
 mediaItems=mediaItems.filter(item=>{
   const host=String(item.platform||selected).toLowerCase();
   const title=String(item.title||"").normalize("NFKC").toLowerCase()
     .replace(/[^\p{L}\p{N}]+/gu," ").trim();
   if(!title)return false;
   const identity=host+"|"+title;
   if(found.has(identity))return false;
   found.add(identity);return true;
 }).slice(0,12);
}
const hasYoutubeResult=mediaItems.some(item=>searchResultBelongsTo(item,"youtube"));
const shouldTryYoutube=kind==="audio"&&selected==="all"&&!hasYoutubeResult;
if(shouldTryYoutube){
 // The supplemental YouTube lookup may add candidates, but never replaces
 // results already returned by the other selected platforms.
 try{
  const fallbackResponse=await fetch(endpoint,{...options,
   body:JSON.stringify({query:q,platform:"youtube",mediaType:kind}),signal});
  const fallbackData=await fallbackResponse.json().catch(()=>({}));
  if(fallbackResponse.ok&&fallbackData.ok!==false){
   const fallbackItems=(Array.isArray(fallbackData.results)?fallbackData.results:[])
    .filter(item=>searchResultBelongsTo(item,"youtube"));
   if(fallbackItems.length){
    const fresh=fallbackItems.filter(item=>!mediaItems.some(existing=>existing?.url===item?.url));
    mediaItems=[...mediaItems,...fresh];
    supplementalYoutubeResults+=fresh.length;
    data.fallbackUsed=true;
    unavailable=Number(fallbackData.unavailableCount)||unavailable;
   }
  }
 }catch{}
}
// For all-platform video discovery, the dedicated YouTube index is a second
// supplemental source. It is not used when the user explicitly selected YouTube.
if(selected==="all"&&kind==="video"){
 try{
  const youtubeResponse=await fetch("/api/search",{...options,body:JSON.stringify({query:q}),signal});
  const youtubeData=await youtubeResponse.json().catch(()=>({}));
  if(youtubeResponse.ok&&youtubeData.ok!==false){
   const youtubeItems=(Array.isArray(youtubeData.results)?youtubeData.results:[])
    .filter(item=>searchResultBelongsTo(item,"youtube"));
   const fresh=youtubeItems.filter(item=>!mediaItems.some(existing=>existing?.url===item?.url));
   mediaItems=[...mediaItems,...fresh];
   supplementalYoutubeResults+=fresh.length;
   youtubeContinuation=String(youtubeData.continuation||"").trim();
   if(fresh.length)data.fallbackUsed=true;
  }
 }catch{}
}
// YouTube-specific audio searches get a second independent search engine.
// Discovery is not a claim that a source file can be downloaded.
if(kind==="audio"&&(selected==="youtube"||selected==="all")&&!mediaItems.some(item=>window.ARYANZZAudioMP3?.videoId?.(item.url))){
 try{
  const alternate=await fetch("/api/search",{method:"POST",headers:{"content-type":"application/json"},
   body:JSON.stringify({query:q}),signal,cache:"no-store"});
  const alternateData=await alternate.json().catch(()=>({}));
  if(alternate.ok&&Array.isArray(alternateData.results)){
   const alternateItems=alternateData.results.filter(item=>window.ARYANZZAudioMP3?.videoId?.(item.url))
    .map(item=>({...item,platform:"youtube",mediaMode:"audio",verified:false,
      downloadable:false,searchOnly:true,channel:item.channel||"YouTube · kandidat audio"}));
   const fresh=alternateItems.filter(item=>!mediaItems.some(existing=>existing.url===item.url));
   mediaItems=[...mediaItems,...fresh];
   supplementalYoutubeResults+=fresh.length;
  }
 }catch{}
}
if(requestId!==searchRequestId)return;
if(!mediaItems.length)throw searchFailure||new Error(
 selected==="tiktok"||selected==="tiktoklite"
 ?"Penyedia indeks TikTok tidak mengirim hasil untuk kata kunci ini. Video mungkin tetap ada di aplikasi TikTok; buka pencarian TikTok asli lalu tempel tautan publiknya di ARYANZZ."
 :"Belum ada hasil publik yang cocok dari "+target.name+". Hasil dari platform lain tidak akan ditampilkan."
);
}
if(selected==="all"&&((primarySearchFailed&&supplementalYoutubeResults>0)||primaryYoutubeFallback||(supplementalYoutubeResults>0&&primaryNonYoutubeCount===0))){
 const youtubeOnlyCount=primaryYoutubeFallback?primaryYoutubeFallbackCount:supplementalYoutubeResults;
 partialSearchMessage=primarySearchFailed
  ?primarySearchMessage+" Menampilkan "+youtubeOnlyCount+" hasil tambahan dari YouTube saja; pencarian lintas platform belum berhasil."
  :primaryYoutubeFallback&&primaryNonYoutubeCount>0
   ?"Pencarian lintas platform menyertakan "+primaryYoutubeFallbackCount+" hasil cadangan dari YouTube. Hasil dari platform lain yang tidak muncul belum tentu tidak tersedia."
   :"Platform lain tidak mengembalikan hasil untuk pencarian ini. Menampilkan "+youtubeOnlyCount+" hasil tambahan dari YouTube saja.";
}
render(mediaItems,target,q,unavailable,imageItems);
if(partialSearchMessage){
 const partialNotice=document.createElement("p");
 partialNotice.className="v674-search-partial-notice";
 partialNotice.setAttribute("role","status");
 partialNotice.textContent=partialSearchMessage;
 results.insertBefore(partialNotice,results.firstChild);
 if(help)help.textContent=partialSearchMessage;
}
let resultCards=[...results.querySelectorAll(".v674-search-result,.v674-audio-inline-result,.aryanzz-inline-image-card")];
const pager=document.createElement("div");pager.className="v674-pagination";
const size=document.createElement("select");size.className="field";size.setAttribute("aria-label","Jumlah hasil per halaman");
[10,20,50,100].forEach(n=>{const o=document.createElement("option");o.value=String(n);o.textContent=n+" hasil/halaman";o.selected=n===pageSize;size.append(o)});
const status=document.createElement("span");status.className="v674-title-help";
const prev=document.createElement("button");prev.type="button";prev.className="tag";prev.textContent="‹ Sebelumnya";