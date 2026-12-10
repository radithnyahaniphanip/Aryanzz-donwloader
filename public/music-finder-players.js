/* Music Finder V4: inline, official YouTube and Spotify embeds.
   Never mislabels search results as audio-fingerprint matches.
   Playback rights and availability are controlled by the source service. */
(()=>{"use strict";
 const $=id=>document.getElementById(id);
 const results=$("musicYoutubeResults"),status=$("musicYoutubeStatus");
 if(!results||!status)return;
 const holder=$("musicYoutubePlayer"),spotifyHolder=$("musicSpotifyPlayer");
 function playerFrame(id,parent,title,caps,url,fullscreen=false){
  const frame=$(id)||document.createElement("iframe");
  frame.id=id;frame.title=title;frame.loading="lazy";
  frame.allow=caps;frame.referrerPolicy="strict-origin-when-cross-origin";
  if(fullscreen)frame.setAttribute("allowfullscreen","");
  frame.src=url;
  if(!frame.isConnected)parent.append(frame);
  return frame;
 }
 let requestSerial=0;
 function note(s,warning=false){status.textContent=s;status.classList.toggle("is-warning",warning)}
 function youtubeId(url){
  try{
   const u=new URL(String(url));
   const host=u.hostname.toLowerCase();
   let id="";
   if(["www.youtube.com","youtube.com","m.youtube.com","music.youtube.com","www.youtube-nocookie.com"].includes(host))id=u.pathname==="/watch"?u.searchParams.get("v")||"":u.pathname.startsWith("/shorts/")||u.pathname.startsWith("/embed/")?u.pathname.split("/")[2]||"":"";
   else if(["youtu.be","www.youtu.be"].includes(host))id=u.pathname.slice(1).split("/")[0];
   return /^[A-Za-z0-9_-]{11}$/.test(id)?id:null;
  }catch{return null}
 }
 function playback(id,title){
  if(!/^[A-Za-z0-9_-]{11}$/.test(id))return;
  holder.hidden=false;
  playerFrame("musicYoutubeFrame",holder,"YouTube: "+title,
   "autoplay; encrypted-media; picture-in-picture; fullscreen",
   "https://www.youtube-nocookie.com/embed/"+id+"?rel=0&playsinline=1",true);
  holder.scrollIntoView({behavior:"smooth",block:"nearest"});
 }
 function homeLink(url){
  if(!youtubeId(url))return;
  if(typeof window.aryanzzShowPanel==="function")window.aryanzzShowPanel("home");
  const input=$("url");
  if(input){
   input.value=url;input.dispatchEvent(new Event("input",{bubbles:true}));
   const tab=$("downloadLinkMode");tab?.click();
   input.focus();
   // Reuse ARYANZZ's existing media URL inspection and supported formats.
   // This performs discovery only, not automatic downloading or DRM bypass.
   $("analyze")?.click();
  }
 }
 function textButton(label,action,cls="music-inline-button"){
  const b=document.createElement("button");b.type="button";b.className=cls;b.textContent=label;b.addEventListener("click",action);return b;
 }
 function itemRow(item,seq){
  const id=youtubeId(item?.url||"");
  if(!id)return null;
  const row=document.createElement("article");row.className="music-video-result";
  const thumb=document.createElement("img");thumb.loading="lazy";thumb.decoding="async";
  thumb.src="https://i.ytimg.com/vi/"+id+"/mqdefault.jpg";
  thumb.alt="Thumbnail YouTube";thumb.width=120;thumb.height=68;
  const body=document.createElement("div");body.className="music-video-result-body";
  const title=document.createElement("b");title.textContent=String(item.title||"Video YouTube").slice(0,180);
  const channel=document.createElement("small");channel.textContent="YouTube"+(item.channel?" · "+String(item.channel).slice(0,80):"")+" · Kandidat pencarian, belum diverifikasi";
  const actions=document.createElement("div");actions.className="music-result-links";
  actions.append(textButton("▶ Putar di sini",()=>playback(id,title.textContent)));
  actions.append(textButton("Periksa di ARYANZZ",()=>homeLink("https://www.youtube.com/watch?v="+id)));
  body.append(title,channel,actions);row.append(thumb,body);return row;
 }
 function normalize(text){return String(text||"").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^\p{L}\p{N}]+/gu," ").trim()}
 function prioritize(query,items){
  const keys=normalize(query).split(/\s+/).filter(s=>s.length>2);
  const weighted=items.map((item,index)=>{
   const inTitle=normalize(item.title+" "+(item.channel||""));
   const score=keys.length?keys.filter(t=>inTitle.includes(t)).length/keys.length:0;
   return {item,index,score};
  });
  return weighted.sort((a,b)=>b.score-a.score||a.index-b.index).slice(0,5).map(x=>x.item);
 }
 async function search(query){
  const term=String(query||"").trim().replace(/\s+/g," ").slice(0,150);
  if(term.length<3){note("Isi lirik, judul, atau artis untuk mencari video.",true);return}
  const id=++requestSerial;
  holder.hidden=true;$("musicYoutubeFrame")?.remove();
  results.replaceChildren();note("Mencari video YouTube yang mungkin terkait…");
  try{
   const response=await fetch("/api/search",{
    method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify({query:term}),credentials:"same-origin",cache:"no-store",
    signal:AbortSignal.timeout(30000)
   });
   const data=await response.json().catch(()=>({}));
   if(id!==requestSerial)return;
   if(!response.ok||data.ok===false)throw Error(data.error||"Pencarian video sedang tidak tersedia.");
   const entries=prioritize(term,Array.isArray(data.results)?data.results:[]);
   const distinct=new Set(),valid=[];
   for(const item of entries){
    const k=youtubeId(item.url);
    if(k&&!distinct.has(k)){distinct.add(k);valid.push(item)}
   }
   if(!valid.length){
    note("Belum ada video yang tersedia dari pencarian. Gunakan pencarian judul atau periksa kembali teksnya.",true);
    return;
   }
   for(const item of valid){const row=itemRow(item);if(row)results.append(row)}
   note(valid.length+" video YouTube kandidat ditemukan. Tekan Putar untuk menonton di ARYANZZ; pastikan video memang lagu yang dicari.");
  }catch(error){if(id!==requestSerial)return;note(String(error?.message||error),true)}
 }
 function spotifyEmbed(value){
  try{
   const u=new URL(String(value||"").trim());
   if(u.protocol!=="https:"||u.hostname!=="open.spotify.com")return null;
   const segments=u.pathname.split("/").filter(Boolean);
   const kind=segments[0]==="intl-id"?segments[1]:segments[0];
   const id=segments[0]==="intl-id"?segments[2]:segments[1];
   if(!["track","album","playlist","episode","show"].includes(kind)||!(/^[A-Za-z0-9]{22}$/.test(id)))return null;
   return "https://open.spotify.com/embed/"+kind+"/"+id+"?utm_source=generator&theme=0";
  }catch{return null}
 }
 function playSpotify(){
  const input=$("musicSpotifyLink");
  const url=spotifyEmbed(input?.value);
  const feedback=$("musicSpotifyStatus");
  if(!url){feedback.textContent="Tempel tautan Spotify resmi, misalnya https://open.spotify.com/track/...";spotifyHolder.hidden=true;$("musicSpotifyFrame")?.remove();return}
  spotifyHolder.hidden=false;
  playerFrame("musicSpotifyFrame",spotifyHolder,"Spotify pemutar resmi",
   "autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture",url);
  feedback.textContent="Pemutar resmi Spotify dimuat di ARYANZZ. Pemutaran penuh atau cuplikan ditentukan oleh Spotify dan status login.";
 }
 $("musicSpotifyPlay")?.addEventListener("click",playSpotify);
 $("musicYoutubeSearch")?.addEventListener("click",()=>{
   const text=$("musicLyricsInput")?.value||"";
   search(text+($("musicPreferRemix")?.checked?" DJ remix":""));
 });
 $("musicYoutubeClose")?.addEventListener("click",()=>{holder.hidden=true;$("musicYoutubeFrame")?.remove();});
 window.ARYANZZMusicPlayers=Object.freeze({search,youtubeId,spotifyEmbed});
})();