/* ARYANZZ AI: show real public media search results directly in chat.
   No fake audio files or invented URLs. Playback uses the official embed. */
(()=>{
 "use strict";
 const host=document.getElementById("aiStudio");
 if(!host)return;
 const CHOICE_PREFIX="aryanzz:ai:player:v1:";
 const validThread=id=>/^[a-f0-9-]{36}$/i.test(String(id||""));
 function saveChoice(id,item,kind){
  const url=validHttps(item?.url);if(!validThread(id)||!url)return;
  try{localStorage.setItem(CHOICE_PREFIX+id,JSON.stringify({
   url:url.href,title:String(item.title||"Musik / video").slice(0,160),
   platform:String(item.platform||"").slice(0,60),kind,
   thumbnail:validHttps(item.thumbnail)?.href||""
  }));}catch{}
 }
 function savedChoice(id){
  if(!validThread(id))return null;
  try{const value=JSON.parse(localStorage.getItem(CHOICE_PREFIX+id)||"null");
   return value&&validHttps(value.url)&&["media","playlist"].includes(value.kind)?value:null;
  }catch{return null;}
 }
 function intentOf(value){
  const input=String(value||"").trim();
  if(!input||input.length>500)return null;
  // "Buatkan musik original" is a generation task, not title search.
  if(/(?:buat|bikin|generate|ciptakan|produksi)\s+(?:aku\s+|saya\s+|sebuah\s+)?(?:musik|lagu|music|jingle|backsound)\b/i.test(input)
   &&!/cari\s+(?:lagu|musik|music)/i.test(input))return null;
  // Mentioning a song or video is not permission to search or start playback.
  const explicitAction=/\b(?:cari|carikan|search|temukan|play|putar|puter|setel|nyetel|dengar|dengarkan|tonton|nonton|lihat|liat)\b/i.test(input);
  if(!explicitAction)return null;
  const playlist=/\b(playlist|playlists|daftar putar|kumpulan video)\b/i.test(input);
  const lyrics=/\b(?:lirik|lyrics|potongan lirik|kata-kata lagu)\b/i.test(input);
  const wantsMedia=/\b(cari|carikan|search|temukan|play|putar|puter|setel|nyetel|dengar|dengarkan|tonton|nonton|lihat|liat|lagu|musik|music|video|dj|remix|genre|artis|penyanyi)\b/i.test(input);
  if(!playlist&&!wantsMedia)return null;
  let query="";
  const named=input.match(/(?:genre(?:\s*nya)?|judul(?:\s*(?:lagu|musik|video))?|lagu(?:\s*nya)?)\s*[:=-]\s*["'“]?([^"'”?.!]+)["'”]?/i);
  if(!playlist&&named)query=named[1];
  if(playlist){
   query=input.replace(/^.*?\b(?:playlist|playlists|daftar putar|kumpulan video)\b/i,"");
   query=query.replace(/^\s*(?:(?:dari|milik|punya|yang|si|channel|youtuber|akun|semua|seluruh)\s+)*/i,"");
  }else if(!query){
   query=input.replace(/^(?:tolong|coba|bisa(?:kah)?|aku|saya|gue|gua|gw|mau|ingin|pengen|pingin|pengin|please|dong|yang|carikan|cari|search|temukan|play|putar|puter|setel|nyetel|dengarkan|dengar|tonton|nonton|lihat|liat|musik|music|lagu|video|dj|remix|artis|penyanyi|dari|judul|genrenya|\s|[:,"'“”?.!])+/i,"");
  }
  query=query.replace(/\b(?:bisa\s+(?:di)?play|bisa\s+di(?:putar|tonton)|langsung\s+di\s+sini|disini|di\s+sini|dong|ya|tolong|semuanya|semua\s+(?:platform|media\s+sosial)|semua\s+playlist)\b.*$/i,"");
  query=query.replace(/[?!.,;:"'“”]+$/g,"").replace(/\s+/g," ").trim().slice(0,120);
  if(!query||/^(?:musik|lagu|music|video|playlist|genre|semua|apa|ini|itu)$/i.test(query))return null;
  const dj=!playlist&&/\b(dj|remix|sped\s*up|slowed|koplo)\b/i.test(input);
  const search=playlist?query:query+(dj&&!/\b(dj|remix|koplo)\b/i.test(query)?" DJ Remix":"");
  return {kind:playlist?"playlist":lyrics?"lyrics":"media",query:search};
 }
 const el=(tag,className,text)=>{
  const node=document.createElement(tag);
  if(className)node.className=className;
  if(text!==undefined)node.textContent=text;
  return node;
 };
 function validHttps(value){
  try{const url=new URL(String(value||""));return url.protocol==="https:"?url:null;}catch{return null;}
 }
 function ytId(value){
  const url=validHttps(value);if(!url)return null;
  const host=url.hostname.toLowerCase();
  if(!["youtube.com","www.youtube.com","m.youtube.com","youtu.be"].includes(host))return null;
  const id=host==="youtu.be"?url.pathname.split("/").filter(Boolean)[0]:
   url.searchParams.get("v")||url.pathname.match(/^\/(?:shorts|live|embed)\/([^/?]+)/)?.[1];
  return /^[A-Za-z0-9_-]{11}$/.test(String(id||""))?id:null;
 }
 function ytPlaylist(value){
  const url=validHttps(value);if(!url)return null;
  if(!["youtube.com","www.youtube.com","m.youtube.com"].includes(url.hostname.toLowerCase()))return null;
  const id=url.searchParams.get("list");
  return /^[A-Za-z0-9_-]{10,80}$/.test(String(id||""))?id:null;
 }
 function playerFor(item,kind){
  const url=validHttps(item?.url);if(!url)return null;
  const hostname=url.hostname.toLowerCase();
  if(kind==="playlist"){
   const id=ytPlaylist(item.url)||(/^[A-Za-z0-9_-]{10,80}$/.test(item.id||"")?item.id:null);
   if(id)return "https://www.youtube-nocookie.com/embed/videoseries?list="+encodeURIComponent(id);
   if(["soundcloud.com","www.soundcloud.com"].includes(hostname)&&url.pathname.includes("/sets/"))
    return "https://w.soundcloud.com/player/?url="+encodeURIComponent(url.href);
   if(hostname==="open.spotify.com"&&/^\/playlist\/[a-zA-Z0-9]{22}/.test(url.pathname))
    return "https://open.spotify.com/embed"+url.pathname;
   return null;
  }
  const id=ytId(item.url);
  if(id)return "https://www.youtube-nocookie.com/embed/"+id;
  if(["tiktok.com","www.tiktok.com","m.tiktok.com"].includes(hostname)){
   const v=url.pathname.match(/\/video\/(\d{12,24})(?:\/|$)/)?.[1];
   return v?"https://www.tiktok.com/embed/v2/"+v:null;
  }
  if(["vimeo.com","www.vimeo.com","player.vimeo.com"].includes(hostname)){
   const v=url.pathname.match(/\/(?:video\/)?(\d+)(?:\/|$)/)?.[1];
   return v?"https://player.vimeo.com/video/"+v:null;
  }
  if(["dailymotion.com","www.dailymotion.com","dai.ly"].includes(hostname)){
   const v=(hostname==="dai.ly"?url.pathname.slice(1):url.pathname.match(/\/video\/([A-Za-z0-9]+)/)?.[1])||"";
   return /^[A-Za-z0-9]{4,20}$/.test(v)?"https://www.dailymotion.com/embed/video/"+v:null;
  }
  if(["soundcloud.com","www.soundcloud.com"].includes(hostname)&&url.pathname.split("/").filter(Boolean).length>=2)
   return "https://w.soundcloud.com/player/?url="+encodeURIComponent(url.href);
  if(hostname==="open.spotify.com"&&/^\/(?:track|album)\/[a-zA-Z0-9]{22}/.test(url.pathname))
   return "https://open.spotify.com/embed"+url.pathname;
  if(["instagram.com","www.instagram.com"].includes(hostname)){
   const match=url.pathname.match(/^\/(reel|p)\/([A-Za-z0-9_-]{5,30})(?:\/|$)/);
   return match?"https://www.instagram.com/"+match[1]+"/"+match[2]+"/embed":null;
  }
  return null;
 }
 function duration(seconds){
  const n=Number(seconds);if(!Number.isFinite(n)||n<=0)return "";
  return Math.floor(n/60)+":"+String(Math.floor(n%60)).padStart(2,"0");
 }
 function chooseResult(row,player,item,kind,threadId=null){
  const src=playerFor(item,kind);
  if(!src)return;
  if(threadId)saveChoice(threadId,item,kind);
  // Only one ARYANZZ chat inline media player streams at a time.
  host.querySelectorAll("iframe.ary-ai-media-frame").forEach(frame=>{frame.src="about:blank";frame.remove();});
  host.querySelectorAll(".ary-ai-media-playing").forEach(node=>node.classList.remove("ary-ai-media-playing"));
  player.replaceChildren();
  const iframe=el("iframe","ary-ai-media-frame");
  iframe.src=src;iframe.title="Pemutar resmi platform asal: "+String(item.title||"Video");
  iframe.loading="lazy";iframe.referrerPolicy="strict-origin-when-cross-origin";
  iframe.allow="autoplay; encrypted-media; picture-in-picture; fullscreen";
  iframe.setAttribute("allowfullscreen","");
  const detail=el("small","ary-ai-media-provider-note","Pemutar resmi platform asal. Video atau musik mungkin dibatasi pemilik, login, wilayah, durasi, atau hak akses.");
  player.append(iframe,detail);
  row.classList.add("ary-ai-media-playing");
  player.hidden=false;
  player.scrollIntoView?.({block:"nearest",behavior:"smooth"});
 }
 function openDownloader(item,desiredMode){
  const url=validHttps(item?.url);
  if(!url||!["video","audio"].includes(desiredMode))return;
  const input=document.getElementById("url"),analyze=document.getElementById("analyze");
  if(!input||!analyze||typeof window.aryanzzShowPanel!=="function")return;
  // The downloader must verify a real source format before triggering the
  // browser download; this intent comes from an explicit user click.
  window.ARYANZZChatDownloadIntent={url:url.href,mode:desiredMode};
  window.aryanzzShowPanel("home");
  input.value=url.href;input.dispatchEvent(new Event("input",{bubbles:true}));
  analyze.click();
 }
 function resultCard(item,kind,threadId=null){
  const url=validHttps(item?.url);
  if(!url||!["youtube.com","www.youtube.com","m.youtube.com","youtu.be","tiktok.com","www.tiktok.com","m.tiktok.com","vimeo.com","www.vimeo.com","player.vimeo.com","dailymotion.com","www.dailymotion.com","dai.ly","soundcloud.com","www.soundcloud.com","open.spotify.com","instagram.com","www.instagram.com"].includes(url.hostname.toLowerCase()))return null;
  const row=el("article","ary-ai-media-result");
  const imageUrl=validHttps(item.thumbnail);
  if(imageUrl&&/(\.|^)ytimg\.com$|(\.|^)googleusercontent\.com$|(\.|^)ggpht\.com$/i.test(imageUrl.hostname)){
   const image=el("img","ary-ai-media-cover");
   image.src=imageUrl.href;image.alt="Sampul "+String(item.title||"");
   image.loading="lazy";image.decoding="async";row.append(image);
  }else row.append(el("span","ary-ai-media-cover ary-ai-media-cover-placeholder",kind==="playlist"?"☷":"♫"));
  const info=el("div","ary-ai-media-item-info");
  const title=el("strong","ary-ai-media-title",String(item.title||"Tanpa judul").slice(0,180));
  const byline=el("small","ary-ai-media-byline",[item.channel||item.author||item.platform||url.hostname,kind==="playlist"?"Playlist":duration(item.duration)].filter(Boolean).join(" · "));
  const buttons=el("div","ary-ai-media-item-buttons");
  const play=el("button","ary-ai-media-play","▶ Putar di sini");play.type="button";
  const player=el("div","ary-ai-media-player");player.hidden=true;
  if(playerFor(item,kind)){play.addEventListener("click",()=>chooseResult(row,player,item,kind,threadId));buttons.append(play);}
  else byline.textContent+=" · Pemutar tidak tersedia";
  if(kind!=="playlist"){
   for(const [desiredMode,label] of [["video","↓ Unduh MP4"],["audio","↓ Unduh MP3"]]){
    const download=el("button","ary-ai-media-download",label);download.type="button";
    download.title="Mulai unduh setelah sumber publik menyediakan format yang benar-benar tersedia.";
    download.addEventListener("click",()=>openDownloader(item,desiredMode));
    buttons.append(download);
   }
  }
  const source=el("a","ary-ai-media-source","Sumber");source.href=url.href;source.rel="noopener noreferrer";source.target="_blank";
  buttons.append(source);
  info.append(title,byline,buttons,player);
  row.append(info);return row;
 }
 async function search(endpoint,query,extra={}){
  const timeout=typeof AbortSignal.timeout==="function"?AbortSignal.timeout(24000):undefined;
  const res=await fetch(endpoint,{method:"POST",credentials:"same-origin",cache:"no-store",
   headers:{"content-type":"application/json"},body:JSON.stringify({query,...extra}),signal:timeout});
  const data=await res.json().catch(()=>({}));
  if(!res.ok||data.ok===false)throw Error(String(data.error||"Pencarian media tidak tersedia."));
  if(!Array.isArray(data.results))throw Error("Format hasil pencarian tidak valid.");
  return data;
 }
 async function attach(card,userText){
  const intent=intentOf(userText);
  if(!intent||!card||!card.isConnected||card.querySelector(".ary-ai-media-finder"))return;
  const area=el("section","ary-ai-media-finder");
  area.setAttribute("aria-label","Pencarian lagu, video dan playlist");area.setAttribute("aria-live","polite");
  const title=el("strong","ary-ai-media-heading",intent.kind==="playlist"?"☷ Playlist yang ditemukan":"♫ Hasil musik & video");
  const hint=el("p","ary-ai-media-hint","Mencari konten publik yang benar-benar tersedia…");
  const results=el("div","ary-ai-media-results");
  area.append(title,hint,results);card.append(area);
  try{
   let found=null,kind=intent.kind;
   if(kind==="playlist"){
    try{found=await search("/api/media/playlist-search",intent.query);}
    catch(error){
     kind="media";
     found=await search("/api/search",intent.query+" playlist");
     hint.textContent="Playlist terverifikasi belum tersedia. Ini adalah video terkait hasil pencarian, bukan daftar playlist lengkap.";
    }
   }else{
    let query=intent.query;
    if(intent.kind==="lyrics"){
     try{
      const resp=await fetch("/api/music/lyrics-search",{method:"POST",credentials:"same-origin",
       headers:{"content-type":"application/json"},body:JSON.stringify({text:query,mode:"lyrics"}),
       signal:typeof AbortSignal.timeout==="function"?AbortSignal.timeout(12000):undefined});
      const lyricData=await resp.json().catch(()=>({}));
      const best=lyricData?.matches?.[0];
      if(best?.title&&best?.artist){
       query=best.title+" "+best.artist;
       hint.textContent="Kemiripan lirik dari LRCLIB: "+best.title+" — "+best.artist+
        ". Periksa versi aslinya, remix dan DJ sebelum memutar.";
      }else hint.textContent="Lirik belum teridentifikasi. Menampilkan hasil judul/kata kunci terkait.";
     }catch{hint.textContent="Indeks lirik belum tersedia. Mencari rekaman terkait lewat judul/kata kunci.";}
    }
    const searches=await Promise.allSettled([
     search("/api/search",query),
     search("/api/social/search",query,{platform:"all",mediaType:"video"})
    ]);
    const sources=searches.filter(x=>x.status==="fulfilled").map(x=>x.value);
    if(!sources.length)throw Error("Pencarian publik sedang tidak tersedia.");
    const seen=new Set(),combined=[];
    for(const source of sources)for(const item of source.results||[]){
     const url=validHttps(item?.url);if(!url||seen.has(url.href))continue;
     seen.add(url.href);combined.push(item);
    }
    found={results:combined,provider:sources.map(x=>x.provider||"sumber publik").join(" + ")};
   }
   if(!area.isConnected)return;
   const clean=(found.results||[]).filter(item=>validHttps(item?.url)).slice(0,24);
   if(!clean.length){
    hint.textContent="Belum ditemukan "+(intent.kind==="playlist"?"playlist":"video atau lagu")+" yang dapat diputar dari hasil pencarian publik.";
    return;
   }
   if(kind===intent.kind&&intent.kind!=="lyrics"){
    hint.textContent=clean.length+" hasil dari "+String(found.provider||"pencarian publik")+
     " · pilih Putar di sini jika pemutar resmi tersedia; sumber lain tetap dapat dibuka secara resmi.";
   }
   for(const item of clean){
    const result=resultCard(item,kind,card.dataset.threadId);if(result)results.append(result);
   }
  }catch(error){
   if(area.isConnected)hint.textContent="Pencarian belum berhasil: "+String(error?.message||"koneksi tidak tersedia")+
    " Coba kata kunci yang lebih spesifik, atau cari lewat alat Unduh/Pencarian ARYANZZ.";
  }
 }
 function restore(card,threadId){
  const selected=savedChoice(threadId);
  if(!selected||!card||!card.isConnected)return false;
  const row=resultCard(selected,selected.kind,threadId);if(!row)return false;
  const area=el("section","ary-ai-media-finder");
  area.setAttribute("aria-label","Pemutar terakhir dalam percakapan");
  area.append(el("strong","ary-ai-media-heading","♫ Pemutar terakhir"),
   el("p","ary-ai-media-hint","Pilihan musik atau video dari percakapan ini tersimpan di perangkat. Tekan Putar jika pemutaran otomatis diblokir."),
   row);
  card.append(area);
  // Never load an embed on page load. Playback requires an explicit click on Putar.
  return true;
 }
 window.ARYANZZMediaChat=Object.freeze({attach,intentOf,restore});
})();
