(()=>{"use strict";
const $=id=>document.getElementById(id);
const tab=$("downloadPlaylistMode"),panel=$("playlistModePanel"),form=$("playlistSearchForm");
if(!tab||!panel||!form)return;
const linkTab=$("downloadLinkMode"),titleTab=$("downloadTitleMode");
const query=$("playlistQuery"),status=$("playlistStatus"),searchResults=$("playlistSearchResults");
const items=$("playlistItems"),next=$("playlistNext");
let current=null,controller=null,openController=null,requestId=0,modeOn=false;
const seenItems=new Set();
const element=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
const setStatus=(message,warning=false,pending=false)=>{status.textContent=message;status.classList.toggle("warning",warning);status.classList.toggle("ary-quiet-loading",pending);panel.dataset.pending=String(pending);};
const sourceOf=(value)=>{
 try{
  const u=new URL(value),host=u.hostname.toLowerCase().replace(/^www\./,"");
  if(u.protocol!=="https:"||u.username||u.password||u.port||u.href.length>2000)return null;
  if(["youtube.com","m.youtube.com","music.youtube.com","youtu.be","youtube-nocookie.com"].includes(host)&&/^[A-Za-z0-9_-]{10,90}$/.test(u.searchParams.get("list")||""))return "youtube";
  if(host==="open.spotify.com"&&/^\/(?:intl-[a-z]{2}\/)?(playlist|album)\/[A-Za-z0-9]{22}\/?$/i.test(u.pathname))return "spotify";
 }catch{}
 return null;
};
const selectedPlatform=()=>window.aryanzzSelectedPlatform?.()||"all";
const reset=()=>{requestId++;controller?.abort();controller=null;openController?.abort();openController=null;searchResults.replaceChildren();items.replaceChildren();next.hidden=true;next.disabled=false;current=null;seenItems.clear();};
function activate(shouldActivate=true){
 if(shouldActivate){
  if(!modeOn){reset();document.dispatchEvent(new Event("aryanzz:playlist-mode"));setStatus("Cari playlist melalui tautan atau judul.");}
  modeOn=true;
  window.ARYANZZPlaylistMode=true;
  document.body.dataset.aryanzzMediaMode="playlist";
  const mediaCard=document.querySelector("#home .v674-download");
  if(mediaCard)mediaCard.dataset.mode="playlist";
  panel.hidden=false;
  $("linkModePanel").hidden=true;$("titleModePanel").hidden=true;
  const stale=$("downloadResult");
  if(stale){
   stale.querySelectorAll("video,audio").forEach(player=>{try{player.pause();player.removeAttribute("src");player.load()}catch{}});
   stale.replaceChildren();stale.hidden=true;stale.style.setProperty("display","none","important");
  }
  const titleResults=$("titleSearchResults");if(titleResults)titleResults.hidden=true;
  for(const b of [linkTab,titleTab,tab]){b.classList.toggle("active",b===tab);b.setAttribute("aria-selected",String(b===tab))}
  $("aryWorkspaceHeadline").textContent="Jelajahi playlist dan media";
 }else if(modeOn){
  modeOn=false;window.ARYANZZPlaylistMode=false;reset();panel.hidden=true;query.value="";
  // Tear down only the playlist. The destination mode controls its own
  // heading, tab selection and panels; never overwrite Cari judul with Link.
  delete document.body.dataset.aryanzzMediaMode;
  tab.classList.remove("active");
  tab.setAttribute("aria-selected","false");
  $("downloadResult")?.style.removeProperty("display");
 }
}
panel.hidden=true;
tab.addEventListener("click",()=>activate(true));
for(const button of [linkTab,titleTab])button?.addEventListener("click",()=>activate(false),true);
// One platform-change listener below handles query and pending request reset.
async function api(url){
 controller?.abort();const ctl=new AbortController();controller=ctl;
 const timer=setTimeout(()=>ctl.abort(),16000);
 try{
  const response=await fetch(url,{cache:"no-store",headers:{accept:"application/json"},signal:ctl.signal});
  const data=await response.json().catch(()=>({ok:false,error:"Server playlist tidak mengirim respons yang dapat dibaca."}));
  if(!response.ok||data.ok===false)throw new Error(data.error||"HTTP "+response.status);
  return data;
 }finally{clearTimeout(timer);}
}
function openAudio(item){
 const src=String(item.url||"");
 if(item.platform!=="youtube"||!src.startsWith("https://www.youtube.com/watch?v=")){
  setStatus("Tidak ada MP3 yang bisa diverifikasi dari sumber ini. File privat/Spotify tidak dapat diunduh sebagai MP3.",true);
  return;
 }
 handoff(item,"audio");
}
function handoff(item,kind,save=false){
 const dest=String(item.url||"");
 if(!/^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}$/.test(dest)){
  setStatus("Sumber item ini tidak bisa diperiksa dengan pengunduh saat ini.",true);return;
 }
 activate(false);
 // Use the existing single-file verification engine instead of a second MP4/MP3 downloader.
 linkTab?.click();
 // A playlist may be selected while YouTube is on another catalog page.
 // Use the platform controller rather than a tile that may be paginated away.
 if(typeof window.aryanzzAutoSelectPlatform==="function")window.aryanzzAutoSelectPlatform("youtube");
 else $("platformPicker")?.querySelector('[data-platform="youtube"]')?.click();
 const input=$("url"),analyze=$("analyze");
 if(!input||!analyze)return;
 input.value=dest;input.dispatchEvent(new Event("input",{bubbles:true}));
 const requested=kind==="audio"?"audio":"video";
 window.ARYANZZMediaIntent={url:dest,mode:requested};
 if(save)window.ARYANZZMediaIntent.save=true;
 window.ARYANZZ_REQUESTED_MEDIA_MODE=requested;
 analyze.click();
 const result=$("downloadResult");result?.scrollIntoView?.({behavior:"smooth",block:"start"});
}
// Official on-demand embeds work without an ARYANZZ API key. The provider
// decides which public tracks are playable; embeds are never downloadable MP3.
function officialEmbed(raw){
 let url;try{url=new URL(raw)}catch{return null}
 const host=url.hostname.toLowerCase().replace(/^www\./,"");
 if(["youtube.com","m.youtube.com","music.youtube.com","youtu.be"].includes(host)){
  const id=String(url.searchParams.get("list")||"");
  if(!/^[A-Za-z0-9_-]{10,90}$/.test(id))return null;
  return {src:"https://www.youtube-nocookie.com/embed/videoseries?list="+encodeURIComponent(id),
   label:"▶ Putar playlist YouTube (tanpa API key)",platform:"youtube"};
 }
 if(host==="open.spotify.com"){
  const match=url.pathname.match(/^\/(?:intl-[a-z]{2}\/)?(playlist|album)\/([A-Za-z0-9]{22})(?:\/|$)/i);
  if(!match)return null;
  return {src:"https://open.spotify.com/embed/"+match[1].toLowerCase()+"/"+match[2],
   label:"▶ Putar playlist Spotify (embed resmi)",platform:"spotify"};
 }
 return null;
}
function addOfficialPlayer(target,sourceUrl){
 const embed=officialEmbed(sourceUrl);if(!embed)return false;
 const wrap=element("div","ary-playlist-official-embed");
 const button=element("button","tag",embed.label);button.type="button";
 const note=element("small","muted","Pemutaran resmi tergantung akses sumber, wilayah, login, dan izin embed. Ini bukan file MP3/MP4 unduhan.");
 button.addEventListener("click",()=>{
  const current=wrap.querySelector("iframe");
  if(current){current.remove();button.textContent=embed.label;return;}
  const frame=element("iframe","ary-playlist-player");
  frame.src=embed.src;frame.loading="lazy";frame.title=embed.platform==="spotify"?"Pemutar Spotify resmi":"Pemutar playlist YouTube resmi";
  frame.referrerPolicy="strict-origin-when-cross-origin";
  frame.allow="encrypted-media; picture-in-picture; fullscreen";
  frame.allowFullscreen=true;wrap.append(frame);button.textContent="Tutup pemutar";
 });
 wrap.append(button,note);target.append(wrap);return true;
}
function showMetadataFallback(sourceUrl,error){
 items.replaceChildren();next.hidden=true;
 const wrapper=element("div","ary-playlist-fallback");
 wrapper.append(element("b","","Daftar media belum tersedia dari penyedia."));
 wrapper.append(element("p","muted","Gunakan pemutar resmi yang disematkan di ARYANZZ. Format MP3/MP4 hanya muncul ketika file yang valid tersedia."));
 const offered=addOfficialPlayer(wrapper,sourceUrl);
 if(offered&&sourceOf(sourceUrl)!=="youtube"){
  const link=element("a","tag","Buka playlist di platform resmi");
  link.href=sourceUrl;link.target="_blank";link.rel="noopener noreferrer";wrapper.append(link);
 }
 items.append(wrapper);
 setStatus("Metadata playlist gagal dimuat: "+String(error?.message||error||"sumber tidak merespons").slice(0,150)+
  (offered?" · Pemutar resmi tersedia sebagai alternatif.":""),true);
}
function renderItems(data,append=false){
 if(!append)items.replaceChildren();
 current=data;
 const rows=Array.isArray(data.items)?data.items:[];
 if(!rows.length){
  const empty=element("p","muted",data.error||"Daftar item belum bisa dibaca. Metadata playlist saja yang tersedia.");
  items.append(empty);
 }
 const heading=element("h3","",data.title||"Daftar Playlist");
 if(!append){
  items.append(heading);
  if(data.url)addOfficialPlayer(items,data.url);
  if(data.thumbnail&&/^https:\/\//.test(String(data.thumbnail))){
   const cover=element("img","ary-playlist-thumb");cover.src=String(data.thumbnail);
   cover.alt="Sampul playlist";cover.loading="lazy";
   items.append(cover);
  }
 }
 let count=0;
 for(const item of rows){
  const identity=String(item.url||item.id||"");
  if(seenItems.has(identity))continue;
  seenItems.add(identity);
  const card=element("article","ary-playlist-item");
  const art=String(item.thumbnail||"");
  if(/^https:\/\//.test(art)){
   const image=element("img","ary-playlist-thumb");image.src=art;image.alt="";
   image.loading="lazy";image.referrerPolicy="no-referrer";card.append(image);
  }
  const body=element("div","ary-playlist-body");
  const title=element("b","",item.title||"Item playlist");
  const artist=element("small","muted",item.artist||data.platform||"");
  const actions=element("div","ary-playlist-actions");
  if(item.platform==="youtube"){
   for(const [kind,enabled,label] of [["video",item.canInspectMp4,"↓ MP4"],["audio",item.canInspectAudio,"↓ MP3"]]){
    if(!enabled)continue;
    const save=element("button","tag",label);save.type="button";
    save.setAttribute("aria-label","Unduh "+label.slice(2)+" · "+title.textContent);
    save.addEventListener("click",()=>handoff(item,kind,true));actions.append(save);
   }
   if(/^https:\/\/i[0-9]*\.ytimg\.com\//.test(art)){
    const picture=element("a","tag","↓ Gambar");
    picture.href="/api/youtube/hybrid/thumbnail?"+new URLSearchParams({url:art,title:title.textContent});
    picture.download="thumbnail.jpg";actions.append(picture);
   }
  }
  if(item.canInspectMp4){
   const video=element("button","tag","Periksa MP4");video.type="button";
   video.addEventListener("click",()=>handoff(item,"video"));actions.append(video);
   const watch=element("button","tag","▶ Lihat video");watch.type="button";
   watch.addEventListener("click",()=>{
    const old=body.querySelector("iframe");
    if(old){old.remove();watch.textContent="▶ Lihat video";return;}
    const id=String(item.id||"");
    if(!/^[A-Za-z0-9_-]{11}$/.test(id))return;
    const frame=element("iframe","ary-playlist-player");
    frame.src="https://www.youtube-nocookie.com/embed/"+id+"?rel=0";
    frame.title="Pratinjau "+String(item.title||"video");frame.loading="lazy";
    frame.allow="accelerometer; autoplay; encrypted-media; picture-in-picture; fullscreen";
    frame.allowFullscreen=true;body.append(frame);watch.textContent="Tutup video";
   });actions.append(watch);
  }
  if(item.canInspectAudio){
   const audio=element("button","tag","Periksa MP3 / Audio");audio.type="button";
   audio.addEventListener("click",()=>openAudio(item));actions.append(audio);
  }
  if(!item.canInspectAudio&&!item.canInspectMp4){
   actions.append(element("small","muted","Metadata saja · file MP3 tidak diberikan oleh sumber"));
  }
  body.append(title,artist,actions);card.append(body);items.append(card);count++;
 }
 const suffix=data.limited
  ?" "+String(data.note||"Hanya metadata terbatas dari sumber publik yang tersedia.").slice(0,200)
  :data.partial||data.hasMore?" Sebagian item sudah dimuat; sisanya bergantung pada akses API sumber.":"";
 setStatus(append?seenItems.size+" item playlist ditampilkan · "+count+" item baru."+suffix:
  count+" item playlist berhasil ditampilkan."+suffix);
 next.hidden=!(data.hasMore&&data.platform==="youtube");
 next.disabled=false;
}
async function resolvePlaylist(url,page=1,pageToken=""){
 const target=sourceOf(url);
 if(!target){setStatus("Gunakan tautan playlist YouTube atau Spotify yang valid.",true);return;}
 const append=page>1;
 if(!append){
  reset();
  // A recognized playlist link selects its own provider, just like a media link.
  if(selectedPlatform()!==target)window.aryanzzAutoSelectPlatform?.(target);
 }else{
  if(next.disabled)return;
  next.disabled=true;controller?.abort();
 }
 const id=++requestId;setStatus(append?"Memuat item berikutnya…":"Memeriksa playlist…",false,true);
 try{
  const params=new URLSearchParams({url,page:String(page)});if(pageToken)params.set("pageToken",pageToken);
  const response=await api("/api/playlist/resolve?"+params);
  if(id!==requestId||!modeOn)return;
  renderItems(response,append);
 }catch(error){
  if(id!==requestId||!modeOn)return;
  if(!append){showMetadataFallback(url,error);return;}
  // Keep the previous page, player, and continuation token available for retry.
  next.hidden=false;next.disabled=false;
  setStatus("Item berikutnya gagal dimuat. "+seenItems.size+" item sebelumnya tetap tampil. Tekan Muat lagu berikutnya untuk mencoba lagi.",true);
 }
}
async function findPlaylists(term){
 reset();const id=++requestId;
 const catalog=window.ARYANZZVerifiedOpenMedia;
 const openRows=selectedPlatform()==="all"?catalog?.collection(term)||[]:[];
 if(openRows.length){
  catalog.mount(items,null,openRows,row=>{
   activate(false);linkTab?.click();window.aryanzzAutoSelectPlatform?.("all");
   const input=$("url"),analyze=$("analyze");if(!input||!analyze)return;
   input.value=row.url;input.dispatchEvent(new Event("input",{bubbles:true}));
   window.ARYANZZMediaIntent={url:row.url,mode:row.kind};window.ARYANZZ_REQUESTED_MEDIA_MODE=row.kind;analyze.click();
  },{playlist:true});
  setStatus(openRows.length+" rekaman asli yang dapat diperiksa dan diputar di ARYANZZ.");
  return;
 }
 if(selectedPlatform()==="all"&&catalog?.discover){
  const ctl=new AbortController();openController=ctl;
  void catalog.discover(term,"playlist",ctl.signal).then(groups=>{
   if(id!==requestId||!modeOn||ctl.signal.aborted)return;
   for(const group of groups.slice(0,3)){
    catalog.mount(items,null,group.items,row=>{
     activate(false);linkTab?.click();window.aryanzzAutoSelectPlatform?.("all");
     const input=$("url"),analyze=$("analyze");if(!input||!analyze)return;
     input.value=row.url;input.dispatchEvent(new Event("input",{bubbles:true}));
     window.ARYANZZMediaIntent={url:row.url,mode:row.kind};window.ARYANZZ_REQUESTED_MEDIA_MODE=row.kind;analyze.click();
    },{playlist:true,heading:group.title+(group.partial?" · sebagian bab":" · Buku audio LibriVox"),discovery:true});
   }
  });
 }
 const chosen=selectedPlatform()==="spotify"?"spotify":"youtube";
 const provider=chosen==="spotify"?"Spotify":"YouTube";
 setStatus("Mencari playlist…",false,true);
 try{
  let response,usedFallback=false;
  try{
   response=await api("/api/playlist/search?query="+encodeURIComponent(term)+"&platform="+chosen);
  }catch(primaryError){
   if(id!==requestId||!modeOn)return;
   if(chosen!=="youtube")throw primaryError;
   const fallbackCtl=new AbortController();controller=fallbackCtl;
   const fallbackTimer=setTimeout(()=>fallbackCtl.abort(),16000);
   let fallbackResponse,fallbackData;
   try{fallbackResponse=await fetch("/api/media/playlist-search",{
    method:"POST",headers:{"content-type":"application/json","accept":"application/json"},
    body:JSON.stringify({query:term}),cache:"no-store",signal:fallbackCtl.signal
   });
   fallbackData=await fallbackResponse.json().catch(()=>({}));
   }finally{clearTimeout(fallbackTimer);}
   if(!fallbackResponse.ok||fallbackData.ok===false)throw primaryError;
   const fallbackItems=(Array.isArray(fallbackData.results)?fallbackData.results:[]).filter(item=>{
    try{
     const url=new URL(item?.url||"");
     return url.protocol==="https:"&&url.hostname==="www.youtube.com"&&
      url.pathname==="/playlist"&&/^[A-Za-z0-9_-]{10,80}$/.test(url.searchParams.get("list")||"");
    }catch{return false}
   });
   if(!fallbackItems.length)throw primaryError;
   response={items:fallbackItems,source:"YouTube public search fallback"};
   usedFallback=true;
  }
  if(id!==requestId||!modeOn)return;
  searchResults.replaceChildren();
  const matches=(Array.isArray(response.items)?response.items:[]).filter(item=>sourceOf(item?.url)===chosen);
  for(const item of matches){
   const card=element("article","ary-playlist-result");
   card.append(element("b","",item.title||"Playlist"));
   const open=element("button","primary","Lihat semua item");open.type="button";
   open.addEventListener("click",()=>{query.value=item.url;resolvePlaylist(item.url)});
   card.append(open);searchResults.append(card);
  }
  setStatus(matches.length?matches.length+" playlist "+provider+" ditemukan."+(usedFallback?" · hasil cadangan":""):
   "Belum ada playlist "+provider+" yang cocok. Coba judul lain atau tempel tautannya.");
 }catch(error){
  if(id!==requestId||!modeOn)return;
  setStatus("Pencarian otomatis belum tersedia dari penyedia saat ini. Kamu tetap bisa menemukan playlist di sumber resmi, kemudian tempel tautannya di sini.",true);
  searchResults.replaceChildren();
  const note=element("small","muted","Salin tautan playlist publik dari layanan resmi, lalu tempel kembali ke kolom Playlist ARYANZZ. Pencarian YouTube eksternal tidak dibuka; pemutaran playlist YouTube tetap memakai embed resmi di dalam ARYANZZ.");
   if(selectedPlatform()==="spotify"){
    const searchLink=element("a","tag","Cari playlist di Spotify");
    searchLink.href="https://open.spotify.com/search/"+encodeURIComponent(term);
    searchLink.target="_blank";searchLink.rel="noopener noreferrer";
    searchResults.append(searchLink,note);
   }else{
    searchResults.append(note);
   }
 }
}
form.addEventListener("submit",e=>{
 e.preventDefault();if(!modeOn)activate(true);
 const val=query.value.trim();if(!val){reset();setStatus("Masukkan judul atau tautan playlist.",true);return;}
 if(sourceOf(val))resolvePlaylist(val);
 else if(/^https?:\/\//i.test(val)){reset();setStatus("Gunakan tautan playlist YouTube atau Spotify yang valid.",true);}
 else findPlaylists(val);
});
next.addEventListener("click",()=>{
 if(!current?.url)return;
 const val=current.url,page=(Number(current.page)||1)+1;resolvePlaylist(val,page,String(current.nextToken||""));
});
document.addEventListener("aryanzz:platform-change",()=>{
 if(!modeOn)return;
 query.value="";reset();setStatus("Platform berganti. Masukkan ulang judul atau tautan playlist.");
});
// A pasted playlist URL must enter Playlist mode, not the single-video MP4 engine.
const check=$("analyze"),linkInput=$("url");
check?.addEventListener("click",event=>{
 const value=String(linkInput?.value||"").trim();
 let isOnlyPlaylist=false;
 try{
  const target=new URL(value);
  isOnlyPlaylist=sourceOf(value)!==null&&
    (target.hostname.endsWith("spotify.com")||target.pathname.toLowerCase().includes("/playlist")||
      (target.searchParams.has("list")&&!target.searchParams.has("v")));
 }catch{}
 if(!isOnlyPlaylist)return;
 event.preventDefault();event.stopImmediatePropagation();
 window.ARYANZZPlaylist.open(value);
},{capture:true});
window.ARYANZZPlaylist={open:url=>{
 activate(true);query.value=String(url||"");
 if(sourceOf(query.value))resolvePlaylist(query.value);
 else if(query.value) findPlaylists(query.value);
}};
})();