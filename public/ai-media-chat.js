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
  const explicitAction=/\b(?:cariin|cari|carikan|search|temukan|play|putar|puter|setel|nyetel|dengar|dengarkan|tonton|nonton|lihat|liat)\b/i.test(input);
  if(!explicitAction)return null;
  const playlist=/\b(playlist|playlists|daftar putar|kumpulan video)\b/i.test(input);
  const lyrics=/\b(?:lirik|lyrics|potongan lirik|kata-kata lagu)\b/i.test(input);
  const wantsMedia=/\b(cariin|cari|carikan|search|temukan|play|putar|puter|setel|nyetel|dengar|dengarkan|tonton|nonton|lihat|liat|lagu|musik|music|video|dj|remix|genre|artis|penyanyi)\b/i.test(input);
  if(!playlist&&!wantsMedia)return null;
  let query="";
  const named=input.match(/(?:genre(?:\s*nya)?|judul(?:\s*(?:lagu|musik|video))?|lagu(?:\s*nya)?)\s*[:=-]\s*["'“]?([^"'”?.!]+)["'”]?/i);
  if(!playlist&&named)query=named[1];
  if(playlist){
   query=input.replace(/^.*?\b(?:playlist|playlists|daftar putar|kumpulan video)\b/i,"");
   query=query.replace(/^\s*(?:(?:dari|milik|punya|yang|si|channel|youtuber|akun|semua|seluruh)\s+)*/i,"");
  }else if(!query){
   query=input.replace(/^(?:tolong|coba|bisa(?:kah)?|aku|saya|gue|gua|gw|mau|ingin|pengen|pingin|pengin|please|dong|yang|carikan|cariin|cari|search|temukan|play|putar|puter|setel|nyetel|dengarkan|dengar|tonton|nonton|lihat|liat|musik|music|lagu|video|dj|remix|artis|penyanyi|dari|judul|genrenya|\s|[:,"'“”?.!])+/i,"");
  }
  query=query.replace(/\b(?:bisa\s+(?:di)?play|bisa\s+di(?:putar|tonton)|langsung\s+di\s+sini|disini|di\s+sini|dong|ya|tolong|semuanya|semua\s+(?:platform|media\s+sosial)|semua\s+playlist)\b.*$/i,"");
  query=query.replace(/[?!.,;:"'“”]+$/g,"").replace(/\b(?:dong|ya|nih|deh|aja|saja)\s*$/i,"").replace(/\s+/g," ").trim().slice(0,120);
  if(!query||/^(?:musik|lagu|music|video|playlist|genre|semua|apa|ini|itu)$/i.test(query)){
   return {kind:"media",query:"lagu Indonesia official music",displayQuery:"Rekomendasi lagu",recommendations:true};
  }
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
  const mediaUrl=new URL(src);
  if(mediaUrl.hostname==="www.youtube-nocookie.com")mediaUrl.searchParams.set("autoplay","1");
  iframe.src=mediaUrl.href;iframe.title="Pemutar resmi platform asal: "+String(item.title||"Video");
  iframe.loading="lazy";iframe.referrerPolicy="strict-origin-when-cross-origin";
  iframe.allow="autoplay; encrypted-media; picture-in-picture; fullscreen";
  iframe.setAttribute("allowfullscreen","");
  const detail=el("small","ary-ai-media-provider-note","Pemutar resmi · beberapa rekaman mungkin dibatasi penyedia.");
  player.append(iframe,detail);
  row.classList.add("ary-ai-media-playing");
  player.hidden=false;
  player.scrollIntoView?.({block:"nearest",behavior:"smooth"});
 }
 // A public search result is not a downloadable MP3/MP4. Show direct
 // download only for a verified source file with the matching real format.
 function verifiedDirectFile(item,desiredMode){
  if(item?.verified!==true||item?.downloadable!==true)return null;
  const url=validHttps(item.downloadUrl);
  if(!url||url.origin!==window.location.origin)return null;
  if(!["/api/social-file","/api/youtube/hybrid/file"].includes(url.pathname))return null;
  const type=String(item.mediaMode||item.mode||item.type||"").toLowerCase();
  const mime=String(item.mimeType||item.mime||"").split(";")[0].toLowerCase();
  const ext=String(item.ext||item.extension||"").toLowerCase();
  if(desiredMode==="audio"&&!(type==="audio"&&(mime==="audio/mpeg"||ext==="mp3")))return null;
  if(desiredMode==="video"&&!(type==="video"&&(mime==="video/mp4"||ext==="mp4")))return null;
  return url.href;
 }

 function platformKey(source){
  const host=source.hostname.toLowerCase();
  if(ytId(source.href))return "youtube";
  if(host.endsWith("soundcloud.com"))return "soundcloud";
  if(host.endsWith("tiktok.com"))return "tiktok";
  if(host.endsWith("instagram.com"))return "instagram";
  if(host.endsWith("vimeo.com"))return "vimeo";
  if(host.endsWith("dailymotion.com")||host==="dai.ly")return "dailymotion";
  return null;
 }
 async function directFileFor(item,mode){
  let direct=verifiedDirectFile(item,mode);
  let target=direct?new URL(direct):null;
  if(!target){
   const source=validHttps(item?.url),platform=source&&platformKey(source);
   if(!source||!platform)throw Error("Sumber ini tidak mendukung unduhan langsung.");
   const isAudio=mode==="audio",ext=isAudio?"mp3":"mp4";
   if(platform==="youtube"){
    const response=await fetch("/api/youtube/hybrid/info?url="+encodeURIComponent(source.href),
     {credentials:"same-origin",cache:"no-store",signal:AbortSignal.timeout(30000)});
    const data=await response.json().catch(()=>({}));
    const itemFormat=Array.isArray(data.formats)?data.formats.find(f=>
     f?.mode===mode&&String(f.ext||"").toLowerCase()===ext&&f.videoOnly!==true&&f.url):null;
    if(!response.ok||!itemFormat)throw Error("Belum ada file "+ext.toUpperCase()+" langsung dari sumber ini.");
    target=new URL("/api/youtube/hybrid/file",window.location.origin);
    target.searchParams.set("url",itemFormat.url);
    target.searchParams.set("instance",itemFormat.instance||data.instance||"");
    target.searchParams.set("title",String(data.title||item.title||"media").slice(0,85));
    target.searchParams.set("ext",ext);
   }else{
    const response=await fetch("/api/platform/info",{method:"POST",credentials:"same-origin",
     cache:"no-store",headers:{"content-type":"application/json"},
     body:JSON.stringify({url:source.href,expectedPlatform:platform,fast:true}),
     signal:AbortSignal.timeout(30000)});
    const data=await response.json().catch(()=>({}));
    const f=Array.isArray(data.formats)?data.formats.find(f=>
     f?.mode===mode&&String(f.ext||"").toLowerCase()===ext&&f.videoOnly!==true&&f.downloadUrl):null;
    if(!response.ok||!f)throw Error("Sumber belum menyediakan file "+ext.toUpperCase()+" yang bisa diunduh.");
    target=validHttps(f.downloadUrl);
    if(!target||target.origin!==window.location.origin||
      !["/api/social-file","/api/direct-file"].includes(target.pathname))
     throw Error("Tautan unduhan belum tersedia atau tidak aman.");
   }
  }
  if(target.origin!==window.location.origin)throw Error("Unduhan harus melalui ARYANZZ.");
  const probe=new URL(target.href);probe.searchParams.set("probe","1");
  const response=await fetch(probe.href,{credentials:"same-origin",cache:"no-store",
   signal:AbortSignal.timeout(25000)});
  const check=await response.json().catch(()=>({}));
  if(!response.ok||!(check.valid===true||check.signatureValid===true))
   throw Error("File belum lolos pemeriksaan format; unduhan tidak dimulai.");
  const kind=mode==="audio"?"mp3":"mp4";
  const proofExt=String(check.extension||"").toLowerCase();
  const proofMime=String(check.mimeType||check.contentType||"").toLowerCase();
  if(kind==="mp3"&&proofExt!=="mp3"&&!proofMime.startsWith("audio/mpeg"))
   throw Error("Sumber tidak menghasilkan MP3 asli.");
  if(kind==="mp4"&&proofExt!=="mp4"&&!proofMime.startsWith("video/mp4"))
   throw Error("Sumber tidak menghasilkan MP4 asli.");
  return target.href;
 }
 async function downloadFromCard(item,mode,button,feedback,progressBar,progressLabel,progressWrap){
  const extension=mode==="audio"?"MP3":"MP4";
  if(button.disabled)return;
  // Reuse ARYANZZ's self-hosted yt-dlp/FFmpeg MP3 engine rather than looking
  // only for an existing MP3 when the source audio is actually M4A/AAC.
  const mp3=window.ARYANZZAudioMP3;
  if(mode==="audio"&&mp3?.canDownload?.(item?.url)){
   progressWrap.hidden=false;progressBar.value=0;
   progressLabel.textContent="0% · Antrean MP3";
   const report=({percent,stage})=>{
    const value=Math.max(0,Math.min(100,Number(percent)||0));
    progressBar.value=value;
    progressLabel.textContent=value+"% · "+(stage==="ready"?"File MP3 siap":stage==="queued"?"Antrean MP3":"Konversi MP3");
   };
   try{
    const success=await mp3.downloadSmart({url:item.url},button,feedback,192,report);
    if(!success)progressLabel.textContent="MP3 belum selesai — lihat keterangan";
   }catch(error){
    feedback.textContent=String(error?.message||"Mesin MP3 tidak tersedia.");
    progressLabel.textContent="Konversi MP3 gagal";
   }
   return;
  }
  button.disabled=true;button.textContent="Memeriksa "+extension+"…";
  feedback.textContent="Memeriksa format file asli…";
  progressWrap.hidden=true;progressLabel.textContent="";
  try{
   const url=await directFileFor(item,mode);
   const link=el("a");link.href=url;
   link.download="aryanzz-media."+extension.toLowerCase();
   link.rel="noopener noreferrer";
   document.body.append(link);link.click();link.remove();
   feedback.textContent="Unduhan "+extension+" dikirim ke Chrome.";
  }catch(error){
   feedback.textContent=String(error?.message||"File belum tersedia.");
  }finally{button.disabled=false;button.textContent="↓ Unduh "+extension;}
 }
 function scoreMatch(item,query){
  const q=String(query||"").trim().toLowerCase();
  const title=String(item.title||"").toLowerCase();
  const channel=String(item.channel||item.author||"").toLowerCase();
  if(!q||q==="lagu indonesia official music")return 0;
  let score=0;
  if(channel===q||channel.startsWith(q+" "))score+=12;
  if(title.startsWith(q+" - ")||title.startsWith(q+" — "))score+=9;
  if(title.includes(q))score+=5;
  if(/\b(official|resmi|official music video|official audio)\b/.test(title))score+=2;
  if(!/\b(cover|karaoke|tribute|reaction|lirik|lyrics|playlist|kompilasi)\b/.test(q)&&
   /\b(cover|karaoke|tribute|reaction|lirik|lyrics|playlist|kompilasi)\b/.test(title))score-=7;
  if(Number(item.duration)>0&&Number(item.duration)<30)score-=2;
  return score;
 }

 function resultCard(item,kind,threadId=null,featured=false){
  const url=validHttps(item?.url);
  if(!url||!["youtube.com","www.youtube.com","m.youtube.com","youtu.be","tiktok.com","www.tiktok.com","m.tiktok.com","vimeo.com","www.vimeo.com","player.vimeo.com","dailymotion.com","www.dailymotion.com","dai.ly","soundcloud.com","www.soundcloud.com","open.spotify.com","instagram.com","www.instagram.com","bandcamp.com","archive.org","audiomack.com","mixcloud.com","spreaker.com","podbean.com"].some(host=>url.hostname.toLowerCase()===host||url.hostname.toLowerCase().endsWith("."+host)))return null;
  const row=el("article","ary-ai-media-result"+(featured?" ary-ai-media-featured":""));
  const imageUrl=validHttps(item.thumbnail);
  const artwork=el("div","ary-ai-media-artwork");
  if(imageUrl&&/(\.|^)ytimg\.com$|(\.|^)googleusercontent\.com$|(\.|^)ggpht\.com$/i.test(imageUrl.hostname)){
   const image=el("img","ary-ai-media-cover");
   image.src=imageUrl.href;image.alt="Sampul "+String(item.title||"");
   image.loading="lazy";image.decoding="async";artwork.append(image);
  }else artwork.append(el("span","ary-ai-media-cover ary-ai-media-cover-placeholder",kind==="playlist"?"☷":"♫"));
  const bars=el("span","ary-ai-music-bars");bars.setAttribute("aria-hidden","true");
  for(let i=0;i<6;i++)bars.append(el("i"));
  artwork.append(bars);row.append(artwork);
  const info=el("div","ary-ai-media-item-info");
  const title=el("strong","ary-ai-media-title",String(item.title||"Tanpa judul").slice(0,180));
  const seconds=Number(item.duration)||0;
  const byline=el("small","ary-ai-media-byline",[item.channel||item.author||item.platform||url.hostname,kind==="playlist"?"Playlist":seconds>=30?duration(seconds):""].filter(Boolean).join(" · "));
  const buttons=el("div","ary-ai-media-item-buttons");
  const play=el("button","ary-ai-media-play","▶ Putar di sini");play.type="button";
  const player=el("div","ary-ai-media-player");player.hidden=true;
  if(playerFor(item,kind)){play.addEventListener("click",()=>chooseResult(row,player,item,kind,threadId));buttons.append(play);}
  else byline.textContent+=" · Pemutar tidak tersedia";
  const feedback=el("div","ary-ai-media-download-status","");
  feedback.setAttribute("role","status");feedback.setAttribute("aria-live","polite");
  const progressWrap=el("div","ary-ai-media-convert-progress");progressWrap.hidden=true;
  const progressBar=el("progress","ary-ai-media-convert-bar");progressBar.max=100;progressBar.value=0;
  progressBar.setAttribute("aria-label","Progres konversi MP3");
  const progressLabel=el("small","ary-ai-media-convert-label","0%");
  progressWrap.append(progressBar,progressLabel);
  if(kind!=="playlist"){
   for(const [desiredMode,label] of [["audio","↓ Unduh MP3"],["video","↓ Unduh MP4"]]){
    const download=el("button","ary-ai-media-download",label);download.type="button";
    download.title="Periksa file yang tersedia dan unduh lewat Chrome tanpa berpindah halaman.";
    download.addEventListener("click",()=>downloadFromCard(item,desiredMode,download,feedback,progressBar,progressLabel,progressWrap));
    buttons.append(download);
   }
  }
  const source=el("a","ary-ai-media-source","Sumber");source.href=url.href;source.rel="noopener noreferrer";source.target="_blank";
  buttons.append(source);
  info.append(title,byline,buttons,progressWrap,feedback,player);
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
 async function attach(card,userText,serverIntent=null){
  const intent=serverIntent&&["media","video","playlist"].includes(serverIntent.kind)&&typeof serverIntent.query==="string"?
   serverIntent:intentOf(userText);
  if(!intent||!card||!card.isConnected||card.querySelector(".ary-ai-media-finder"))return;
  // Replace previous discovery cards in this view when the user changes
  // artist or title. Saved user messages are never rewritten.
  host.querySelectorAll(".ary-ai-media-finder").forEach(old=>old.remove());
  const area=el("section","ary-ai-media-finder");
  area.setAttribute("aria-label","Pencarian lagu, video dan playlist");area.setAttribute("aria-live","polite");
  const title=el("strong","ary-ai-media-heading",intent.kind==="playlist"?"☷ Playlist":
   intent.kind==="video"?"▶ "+String(intent.displayQuery||"Video").slice(0,60):
   intent.recommendations?"♫ Pilihan lagu":"♫ "+String(intent.displayQuery||"Hasil lagu").slice(0,60));
  const hint=el("p","ary-ai-media-hint","Mencari lagu di sumber publik…");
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
    const isArtist=intent.kind!=="video"&&String(query||"").trim().split(/\s+/).length<=3&&intent.kind!=="lyrics";
    const searches=await Promise.allSettled([
     search("/api/search",query),
     ...(isArtist?[search("/api/search",query+" official music video")]:[]),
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
   const clean=(found.results||[]).filter(item=>validHttps(item?.url)&&playerFor(item,kind))
    .sort((a,b)=>scoreMatch(b,intent.query)-scoreMatch(a,intent.query)).slice(0,8);
   if(!clean.length){
    hint.textContent="Belum ditemukan "+(intent.kind==="playlist"?"playlist":"video atau lagu")+" yang dapat diputar dari hasil pencarian publik.";
    return;
   }
   hint.textContent=intent.kind==="video"?"Pilih Putar untuk menonton di sini. Unduhan memakai format sumber yang tersedia.":
    "Tekan Putar untuk mendengarkan. MP3 dibuat dari audio sumber jika mesin mengizinkan.";
   for(const item of clean.slice(0,intent.recommendations?3:4)){
    const result=resultCard(item,kind,card.dataset.threadId,results.childElementCount===0);if(result)results.append(result);
   }
  }catch(error){
   if(area.isConnected)hint.textContent="Konten belum ditemukan: "+String(error?.message||"sumber tidak tersedia").slice(0,110);
  }
 }
 async function execute(card,action){
  if(!card||!card.isConnected||action?.kind!=="download"||
    !["mp3","mp4"].includes(action.format)||!validHttps(action.url))return false;
  const src=validHttps(action.url);
  const item={url:src.href,title:"Media pilihanmu · "+src.hostname,platform:src.hostname};
  const row=resultCard(item,"media",card.dataset.threadId,true);
  if(!row)return false;
  const area=el("section","ary-ai-media-finder");
  area.setAttribute("aria-label","Unduhan langsung dari permintaan chat");
  area.append(el("strong","ary-ai-media-heading","↓ Menyiapkan "+action.format.toUpperCase()),row);
  card.append(area);
  const actions=row.querySelectorAll(".ary-ai-media-download");
  const button=actions[action.format==="mp3"?0:1];
  // The user explicitly requested a download in the current chat message.
  // This invokes the same verified job as the ordinary MP3/MP4 button.
  if(button)button.click();
  return !!button;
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
 window.ARYANZZMediaChat=Object.freeze({attach,intentOf,restore,execute});
})();
